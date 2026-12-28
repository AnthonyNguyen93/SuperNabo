// Test tự động cho:
// 1. AI Transaction Agent (sanitizeAgentResult, prompt, validation)
// 2. Gemini Email Fallback Parser (sanitizeGeminiEmailAlert)
// 3. Tối ưu hóa quét Gmail IMAP hàng loạt (fetchAll) + fallback Gemini khi regex không đọc được
// Chạy bằng: node scripts/test-ai-agent-and-gmail-opt.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function createLoader(overrides = {}) {
  const modules = new Map();
  function load(filename) {
    const file = path.resolve(filename);
    if (modules.has(file)) return modules.get(file);
    const exports = {};
    modules.set(file, exports);
    const requireLocal = (name) => {
      if (overrides[name]) return overrides[name];
      if (!name.startsWith('@/') && !name.startsWith('.')) return require(name);
      const root = name.startsWith('@/')
        ? path.resolve('src', name.slice(2))
        : path.resolve(path.dirname(file), name);
      const target = fs.existsSync(root + '.ts') ? root + '.ts' : path.join(root, 'index.ts');
      if (overrides[target]) return overrides[target];
      return load(target);
    };
    const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    });
    vm.runInNewContext(outputText, {
      exports,
      require: requireLocal,
      Date,
      TextEncoder,
      URL,
      Buffer,
      setTimeout,
      clearTimeout,
      console,
      AbortSignal,
      process: overrides.__process || { env: {}, cwd: process.cwd },
    }, { filename: file });
    return exports;
  }
  return load;
}

async function run() {
  const load = createLoader();
  const { WalletType, TransactionType } = load('src/types/index.ts');
  const { sanitizeAgentResult, buildAgentSystemPrompt } = load('src/lib/server/aiTransactionAgent.ts');
  const { sanitizeGeminiEmailAlert } = load('src/lib/server/aiEmailParser.ts');

  const ctx = {
    today: '2026-12-28',
    defaultMember: 'FAMILY',
    wallets: [
      { id: 'w-cash', name: 'Tiền mặt', type: WalletType.CASH, owner: 'FAMILY' },
      { id: 'w-mb', name: 'MB Thanh toán', type: WalletType.CHECKING, owner: 'HUSBAND' },
      { id: 'w-mb-card', name: 'MB Tín dụng', type: WalletType.CREDIT, owner: 'HUSBAND' },
    ],
    categories: [
      { id: 'cat-food', name: 'Ăn uống', type: 'EXPENSE' },
      { id: 'cat-gas', name: 'Đi lại', type: 'EXPENSE' },
      { id: 'cat-salary', name: 'Lương', type: 'INCOME' },
    ],
    members: [
      { id: 'FAMILY', name: 'Gia đình' },
      { id: 'HUSBAND', name: 'Chồng' },
      { id: 'WIFE', name: 'Vợ' },
    ],
  };

  // 1. Prompt includes wallet/category/member metadata without sensitive balances
  const prompt = buildAgentSystemPrompt(ctx);
  assert.ok(prompt.includes('w-mb'), 'Prompt phải chứa ID ví');
  assert.ok(prompt.includes('cat-food'), 'Prompt phải chứa ID danh mục');
  assert.ok(prompt.includes('2026-12-28'), 'Prompt phải chứa ngày hôm nay');

  // 2. Sanitize ready response with typo corrections and invalid ID fallbacks
  const sanitized = sanitizeAgentResult(
    {
      status: 'ready',
      reply: 'Đã hiểu 2 giao dịch.',
      corrections: ["'do xag' → Đổ xăng"],
      transactions: [
        {
          type: 'EXPENSE',
          amount: 70000,
          walletId: 'w-mb',
          categoryId: 'cat-gas',
          member: 'HUSBAND',
          date: '2026-12-27',
          note: 'đổ xăng',
          rawText: 'hom qua do xag 70k mb',
          confidence: 0.96,
        },
        {
          // Unknown walletId, invalid date, unknown category -> must fallback safely
          type: 'INCOME',
          amount: 500000,
          walletId: 'w-mb-card', // CREDIT not allowed for INCOME -> fallback to checking/cash
          categoryId: 'cat-nonexistent',
          member: 'UNKNOWN_MEMBER',
          date: 'invalid-date',
          note: 'thưởng',
        },
        {
          // Invalid amount -> must be dropped
          type: 'EXPENSE',
          amount: -100,
          walletId: 'w-cash',
          date: '2026-12-28',
          note: 'invalid',
        },
      ],
    },
    ctx,
  );
  assert.equal(sanitized.status, 'ready');
  assert.equal(sanitized.items.length, 2);
  assert.equal(sanitized.items[0].note, 'Đổ xăng');
  assert.equal(sanitized.items[0].date, '2026-12-27');
  assert.equal(sanitized.items[1].walletId, 'w-cash');
  assert.equal(sanitized.items[1].categoryId, 'cat-salary');
  assert.equal(sanitized.items[1].date, '2026-12-28');
  assert.deepEqual(sanitized.corrections, ["'do xag' → Đổ xăng"]);

  // 3. Incomplete transfer (missing toWalletId) forces needs_clarification
  const incompleteTransfer = sanitizeAgentResult(
    {
      status: 'ready',
      reply: 'Chuyển 2 triệu',
      quickReplies: ['MB Tín dụng', 'Tiền mặt'],
      transactions: [
        {
          type: 'TRANSFER',
          amount: 2000000,
          walletId: 'w-mb',
          toWalletId: 'w-mb', // same as source -> invalid
          member: 'HUSBAND',
          date: '2026-12-28',
          note: 'Chuyển tiền',
        },
      ],
    },
    ctx,
  );
  assert.equal(incompleteTransfer.status, 'needs_clarification');
  assert.equal(incompleteTransfer.items[0].toWalletId, undefined);
  assert.deepEqual(incompleteTransfer.quickReplies, ['MB Tín dụng', 'Tiền mặt']);

  // 4. Gemini email fallback sanitizer
  const fallbackDate = new Date('2026-12-27T10:00:00+07:00');
  const validAlert = sanitizeGeminiEmailAlert(
    {
      isTransactionAlert: true,
      last4: 'xxxx2831',
      walletType: 'CREDIT',
      direction: 'DEBIT',
      amount: 125000,
      currency: 'vnd',
      merchantOrNote: 'Highlands Coffee',
      occurredAt: '2026-12-27T09:15:00+07:00',
    },
    'MB',
    fallbackDate,
  );
  assert.ok(validAlert);
  assert.equal(validAlert.last4, '2831');
  assert.equal(validAlert.amount, 125000);
  assert.equal(validAlert.direction, 'DEBIT');
  assert.equal(validAlert.walletType, WalletType.CREDIT);

  const promoAlert = sanitizeGeminiEmailAlert({ isTransactionAlert: false, amount: 500000, last4: '1234', direction: 'DEBIT' }, 'MB', fallbackDate);
  assert.equal(promoAlert, undefined, 'Email quảng cáo không được tạo alert');

  // 5. Gmail IMAP batch fetchAll optimization + Gemini fallback test
  let fetchAllCalls = 0;
  let fetchOneCalls = 0;
  let aiFallbackCalls = 0;
  const ingestedAlerts = [];

  class MockImapFlow {
    on() {}
    async connect() {}
    async mailboxOpen() { return { uidValidity: 99n }; }
    close() {}
    async search() { return [101, 102, 103]; }
    async fetchAll(seq, query) {
      fetchAllCalls++;
      const uids = seq.split(',').map(Number);
      if (!query.source) {
        return uids.map((uid) => ({
          uid,
          internalDate: new Date('2026-12-27T10:00:00+07:00'),
          size: 512,
        }));
      }
      return uids.map((uid) => ({
        uid,
        emailId: `eid-${uid}`,
        size: 512,
        internalDate: new Date('2026-12-27T10:00:00+07:00'),
        source: Buffer.from(
          `From: alert@mbbank.com.vn\r\n` +
          `Authentication-Results: mx.google.com; dmarc=pass header.from=mbbank.com.vn\r\n` +
          `Subject: Thong bao giao dich moi #${uid}\r\n\r\n` +
          `Mau thu moi chua co trong regex ${uid}`,
        ),
      }));
    }
    async fetchOne() {
      fetchOneCalls++;
      throw new Error('Không nên gọi fetchOne khi có fetchAll');
    }
  }

  const gmailLoader = createLoader({
    imapflow: { ImapFlow: MockImapFlow },
    [path.resolve('src/lib/server/aiEmailParser.ts')]: {
      parseBankAlertWithGemini: async ({ subject }) => {
        aiFallbackCalls++;
        return {
          bankCode: 'MB',
          last4: '2668',
          walletType: WalletType.CHECKING,
          direction: 'DEBIT',
          amount: 150000,
          currency: 'VND',
          merchantOrNote: subject || 'Gemini rescued',
          occurredAt: '2026-12-27T10:00:00+07:00',
        };
      },
    },
    [path.resolve('src/lib/server/cloudDb.ts')]: {
      CloudDbManager: {
        getFamilyData: async () => ({ bankAutomation: {} }),
      },
    },
    [path.resolve('src/lib/server/bankIngest.ts')]: {
      GMAIL_PARSER_VERSION: 2,
      acquireGmailSync: async () => 'lock-1',
      digest: (s) => Buffer.from(s).toString('hex').slice(0, 12),
      finishGmailSync: async () => {},
      finishManualGmailSync: async () => {},
      gmailMailboxProgress: () => ({}),
      gmailReceipt: (user, uv, uid) => ({ externalId: `uid:${uid}`, uidKey: `uid:${uid}` }),
      ingestBankAlert: async (_family, payload) => {
        if (payload.alert) ingestedAlerts.push(payload.alert);
        return { status: 'added', tx: { id: `tx-${ingestedAlerts.length}` } };
      },
      pushBankAlert: async () => {},
      recordGmailConnections: async () => {},
      reprocessPendingTriage: async () => {},
      reconcileCardPayments: async () => ({ matched: 0, converted: 0 }),
    },
    __process: {
      env: {
        GMAIL_USER: 'test@gmail.com',
        GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
      },
      cwd: process.cwd,
    },
  });

  const { syncGmailManual } = gmailLoader('src/lib/server/gmailImap.ts');
  const scanRes = await syncGmailManual('FAM_TEST');
  assert.equal(scanRes.status, 'complete');
  assert.equal(fetchAllCalls, 2, 'Phải gom 3 email thành đúng 2 lần fetchAll (metadata + source)');
  assert.equal(fetchOneCalls, 0, 'Không được gọi fetchOne khi fetchAll khả dụng');
  assert.equal(aiFallbackCalls, 3, 'Phải gọi Gemini fallback cho 3 thư mẫu mới từ ngân hàng tin cậy');
  assert.equal(ingestedAlerts.length, 3, 'Cả 3 thư được Gemini giải cứu phải được ingest thành công');

  console.log('✅ All AI Agent & Gmail Batch Optimization tests passed!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
