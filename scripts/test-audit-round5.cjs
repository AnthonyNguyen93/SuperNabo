// Test hồi quy cho đợt audit round 5:
// 1. Gemini client: default gemini-3.5-flash-lite, normalize models/, fallback chain khi gặp 404
// 2. Icon & PWA integrity: tất cả PNG có magic bytes hợp lệ, manifest có 512x512 PNG + ?v=neon2, layout có apple-touch-icon ?v=neon2, /api/icon không immutable
// 3. isStatementMail: không bỏ qua thư xác nhận thanh toán sao kê, vẫn bỏ qua sao kê tháng
// 4. Non-MB credit card payment alert (VPBank) gắn reviewReason
// 5. Card payment pairing (ingestBankAlert + reconcileCardPayments) & statement.paid update & complete_card_payment
// Chạy bằng: node scripts/test-audit-round5.cjs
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
      fetch: overrides.__fetch || (() => { throw new Error('Unexpected fetch'); }),
      process: overrides.__process || { env: {}, cwd: process.cwd },
    }, { filename: file });
    return exports;
  }
  return load;
}

async function run() {
  // --- 1. Gemini client: normalizeModelName, default model & 404 fallback chain ---
  {
    const calledUrls = [];
    const mockFetch = async (url) => {
      calledUrls.push(String(url));
      if (calledUrls.length === 1) {
        return {
          ok: false,
          status: 404,
          json: async () => ({ error: { message: 'Model not found' } }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ ok: true }) }] } }],
        }),
      };
    };

    const load = createLoader({
      __fetch: mockFetch,
      __process: { env: { GEMINI_API_KEY: 'test-key-123' }, cwd: process.cwd },
    });
    const gemini = load('src/lib/server/geminiClient.ts');
    assert.equal(gemini.normalizeModelName('models/gemini-3.5-flash-lite'), 'gemini-3.5-flash-lite');
    assert.equal(gemini.geminiModel(), 'gemini-3.5-flash-lite');
    assert.ok(gemini.FALLBACK_GEMINI_MODELS.includes('gemini-3.8-flash'));

    const res = await gemini.generateGeminiJson({
      systemInstruction: 'test',
      contents: [{ role: 'user', parts: [{ text: 'hi' }] }],
    });
    assert.equal(res.ok, true);
    assert.deepEqual(Object.keys(res), ['ok']);
    assert.equal(calledUrls.length, 2, 'Phải thử model dự phòng thứ 2 khi model đầu trả 404');
    assert.match(calledUrls[0], /\/gemini-3\.5-flash-lite:generateContent$/);
    assert.match(calledUrls[1], /\/gemini-3\.8-flash:generateContent$/);
    console.log('PASS 1: Gemini default model, normalize models/, và 404 fallback chain');
  }

  // --- 2. Icon & PWA integrity ---
  {
    const pngPaths = [
      'public/apple-touch-icon.png',
      'public/icon-192.png',
      'public/icon-512.png',
      'src/app/apple-icon.png',
      'src/app/icon.png',
    ];
    for (const p of pngPaths) {
      const buf = fs.readFileSync(p);
      assert.equal(buf[0], 0x89, `${p} byte 0 phải là 0x89`);
      assert.equal(buf[1], 0x50, `${p} byte 1 phải là P`);
      assert.equal(buf[2], 0x4e, `${p} byte 2 phải là N`);
      assert.equal(buf[3], 0x47, `${p} byte 3 phải là G`);
    }

    const manifest = JSON.parse(fs.readFileSync('public/manifest.json', 'utf8'));
    assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.type === 'image/png' && i.src.includes('?v=neon2')),
      'manifest.json phải có icon PNG 512x512 với ?v=neon2');
    assert.ok(manifest.icons[0].type === 'image/png', 'manifest.json phải ưu tiên icon PNG trước SVG');

    const layoutSrc = fs.readFileSync('src/app/layout.tsx', 'utf8');
    assert.ok(layoutSrc.includes('/apple-touch-icon.png?v=neon2'), 'layout.tsx phải trỏ tới /apple-touch-icon.png?v=neon2');
    assert.ok(layoutSrc.includes('/manifest.json?v=neon2'), 'layout.tsx phải cache-bust manifest.json');

    const routeSrc = fs.readFileSync('src/app/api/icon/[size]/route.ts', 'utf8');
    assert.ok(!routeSrc.includes('immutable'), '/api/icon/[size]/route.ts không được dùng immutable');

    const smartPasteSrc = fs.readFileSync('src/components/transactions/SmartPasteModal.tsx', 'utf8');
    assert.ok(smartPasteSrc.includes('setChatTurns(previousTurns)'), 'SmartPasteModal phải rollback user turn khi lỗi để tránh bong bóng trùng');
    console.log('PASS 2: Icon PNG magic bytes, manifest, layout cache-bust, và SmartPaste rollback');
  }

  // --- 3 & 4. isStatementMail & non-MB credit card payment reviewReason ---
  {
    const load = createLoader();
    const { isStatementMail, parseBankAlertWithReason } = load('src/lib/email-parsers/index.ts');
    const { WalletType } = load('src/types/index.ts');

    assert.equal(isStatementMail('Thông báo thanh toán sao kê thẻ tín dụng', 'mbcard@mbbank.com.vn'), false);
    assert.equal(isStatementMail('Da thanh toan du no sao ke the', 'customercare@care.vpb.com.vn'), false);
    assert.equal(isStatementMail('Sao kê thẻ tín dụng BIDV tháng 12/2026', 'saokethebidv@bidv.com.vn'), true);
    assert.equal(isStatementMail('Sao kê thẻ tín dụng - MC S REWARDS CREDIT', 'customercare@care.vpb.com.vn'), true);

    const vpPayment = parseBankAlertWithReason({
      bankCode: 'VPBANK',
      sender: 'customercare@care.vpb.com.vn',
      subject: 'Thông báo thanh toán sao kê thẻ tín dụng',
      plainText: 'Thẻ tín dụng VPBank *2450\nSố tiền giao dịch: +2,500,000 VND\nNội dung: Thanh toan sao ke the tin dung\nNgày giao dịch: 27/12/2026 10:00:00',
      receivedAt: new Date('2026-12-27T10:05:00+07:00'),
    });
    assert.ok(vpPayment.alert, 'Thư thanh toán sao kê VPBank phải parse được');
    assert.equal(vpPayment.alert.walletType, WalletType.CREDIT);
    assert.equal(vpPayment.alert.direction, 'CREDIT');
    assert.ok(vpPayment.alert.reviewReason, 'Thư thanh toán sao kê VPBank phải gắn reviewReason');
    console.log('PASS 3 & 4: isStatementMail giữ thư trả sao kê và non-MB card payment gắn reviewReason');
  }

  // --- 5. Card payment pairing (ingestBankAlert + reconcileCardPayments) & statement.paid & complete_card_payment ---
  {
    const db = { data: null };
    const cloudDbMock = {
      CloudDbManager: {
        getFamilyData: async () => db.data,
        updateFamilyData: async (_family, update) => {
          const { data, result } = update(db.data);
          if (data) db.data = data;
          return result;
        },
      },
    };
    const pushMock = { PushNotificationManager: { sendFamilyPush: async () => {} } };
    const load = createLoader({
      __process: { env: { NEXT_PUBLIC_DATA_SANDBOX: 'true' }, cwd: process.cwd },
      'zustand/middleware': { ...require('zustand/middleware'), createJSONStorage: () => ({
        getItem: () => null, setItem() {}, removeItem() {},
      }) },
      [path.resolve('src/lib/server/cloudDb.ts')]: cloudDbMock,
      [path.resolve('src/lib/server/pushManager.ts')]: pushMock,
    });
    const { ingestBankAlert, reconcileCardPayments, resolveReconcileItem } = load('src/lib/server/bankIngest.ts');
    const { buildReconcileItem } = load('src/lib/utils/manualGmailReconcile.ts');
    const { WalletType, TransactionType, Member } = load('src/types/index.ts');

    const baseWallets = () => ([
      {
        id: 'w-mb', name: 'Tài khoản MB', type: WalletType.CHECKING, owner: Member.HUSBAND,
        balance: 20_000_000, initialBalance: 20_000_000, currency: 'VND', bankId: 'MB', accountNumber: '0889082668',
        isArchived: false, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'w-mb-visa', name: 'Thẻ MB Visa', type: WalletType.CREDIT, owner: Member.HUSBAND,
        balance: -5_000_000, initialBalance: -5_000_000, currency: 'VND', bankId: 'MB', accountNumber: '472615....1374',
        creditDetails: {
          statement: { period: '2026-12', dueDate: '2027-01-03', amount: 5_000_000, paid: 0 },
        },
        isArchived: false, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
      },
    ]);

    // 5a. Pair card_payment email with existing manual TRANSFER -> matched + updates statement.paid
    db.data = {
      wallets: baseWallets(),
      transactions: [{
        id: 'tx-transfer-1', type: TransactionType.TRANSFER, source: 'MANUAL',
        walletId: 'w-mb', toWalletId: 'w-mb-visa', amount: 5_000_000, date: '2026-12-27',
        note: 'Tra no MB Visa', member: Member.HUSBAND, flowType: 'INTERNAL', triageStatus: 'CONFIRMED',
        createdAt: '2026-12-27T08:00:00Z', updatedAt: '2026-12-27T08:00:00Z',
      }],
      categories: [],
      members: [],
      bankAutomation: {},
    };
    const matchRes = await ingestBankAlert('FAM', {
      receipt: { externalId: 'gmail:cp-manual', keys: ['gmail:cp-manual'] },
      alert: {
        bankCode: 'MB', last4: '1374', walletType: WalletType.CREDIT, direction: 'CREDIT',
        amount: 5_000_000, currency: 'VND',
        merchantOrNote: 'Giao dịch hoàn hạn mức do thanh toán sao kê thẻ tín dụng.',
        occurredAt: '2026-12-27T09:00:00+07:00',
        reviewReason: 'Thư trả sao kê thẻ',
      },
      source: 'PARSER_EMAIL', mode: 'manual',
    });
    assert.equal(matchRes.status, 'matched');
    assert.equal(db.data.wallets.find((w) => w.id === 'w-mb-visa').creditDetails.statement.paid, 5_000_000);
    assert.equal(Object.keys(db.data.bankAutomation.reconcileQueue || {}).length, 0);

    // The first fixture is a legacy transfer with paid=0. Exercise the real store too:
    // a partial payment is already reflected in both the statement and the balances.
    const store = load('src/store/useFinanceStore.ts').useFinanceStore;
    const manualTransfer = db.data.transactions[0];
    const paymentMail = (id, mode = 'manual') => ({
      receipt: { externalId: id, keys: [id, 'uid:' + id] },
      alert: {
        bankCode: 'MB', last4: '1374', walletType: WalletType.CREDIT, direction: 'CREDIT',
        amount: 1_000_000, currency: 'VND', merchantOrNote: 'Trả thẻ',
        occurredAt: '2026-12-27T09:00:00+07:00', reviewReason: 'Thư trả sao kê thẻ',
      },
      source: 'PARSER_EMAIL', mode,
    });
    for (const mode of ['manual', 'cron', 'queued']) {
      const wallets = baseWallets();
      const initialPaid = mode === 'manual' ? 0 : 250_000;
      wallets[1].creditDetails.statement.paid = initialPaid;
      store.setState({ wallets, transactions: [], commonFundInitial: 300_000 });
      db.data = { wallets, transactions: [], categories: [], members: [], bankAutomation: {} };
      if (mode === 'queued') assert.equal((await ingestBankAlert('FAM', paymentMail('pending'))).queued, true);
      const tx = store.getState().addTransaction({ ...manualTransfer, amount: 1_000_000 });
      db.data = { ...db.data, wallets: store.getState().wallets, transactions: store.getState().transactions };
      const paid = () => db.data.wallets.find(w => w.id === tx.toWalletId).creditDetails.statement.paid;
      assert.equal(paid(), initialPaid + 1_000_000);
      const snapshot = () => JSON.stringify([db.data.wallets, db.data.transactions]);
      const before = snapshot();
      if (mode === 'queued') {
        assert.equal((await reconcileCardPayments('FAM')).matched, 1);
        assert.equal((await reconcileCardPayments('FAM')).matched, 0);
      } else {
        assert.equal((await ingestBankAlert('FAM', paymentMail('first', mode))).status, 'matched');
        assert.equal((await ingestBankAlert('FAM', paymentMail('first', mode))).status, 'duplicate');
      }
      assert.equal(paid(), initialPaid + 1_000_000, mode + ': matching a receipt must not repay the card');
      assert.equal((await ingestBankAlert('FAM', paymentMail('copy'))).status, 'matched');
      assert.equal(db.data.bankAutomation.processedMessageIds['uid:copy'], tx.id);
      assert.equal(snapshot(), before, 'receipts leave wallets, statement and ledger unchanged');
      store.setState({ wallets: db.data.wallets, transactions: db.data.transactions });
      store.getState().updateTransaction(tx.id, { amount: 600_000 });
      assert.equal(store.getState().wallets.find(w => w.id === tx.toWalletId).creditDetails.statement.paid, initialPaid + 600_000);
      store.getState().deleteTransaction(tx.id);
      assert.equal(store.getState().wallets.find(w => w.id === tx.toWalletId).creditDetails.statement.paid, initialPaid);
    }

    // 5b. reconcileCardPayments converts unique checking PARSER_EMAIL EXPENSE into TRANSFER + updates balances & statement.paid
    db.data = {
      wallets: baseWallets(),
      transactions: [{
        id: 'tx-chk-debit-1', type: TransactionType.EXPENSE, source: 'PARSER_EMAIL',
        walletId: 'w-mb', amount: 3_000_000, date: '2026-12-27',
        note: 'Trich no thanh toan the tin dung MB', member: Member.HUSBAND,
        triageStatus: 'PENDING_TRIAGE',
        createdAt: '2026-12-27T08:00:00Z', updatedAt: '2026-12-27T08:00:00Z',
      }],
      categories: [],
      members: [],
      bankAutomation: {
        reconcileQueue: {
          'gmail:cp-queued': buildReconcileItem({
            externalId: 'gmail:cp-queued',
            receiptKeys: ['gmail:cp-queued', 'uid:cp-queued'],
            bankCode: 'MB',
            walletId: 'w-mb-visa',
            alert: {
              bankCode: 'MB', last4: '1374', walletType: WalletType.CREDIT, direction: 'CREDIT',
              amount: 3_000_000, currency: 'VND',
              merchantOrNote: 'Hoan han muc do thanh toan sao ke',
              occurredAt: '2026-12-27T09:00:00+07:00',
            },
            occurredAt: '2026-12-27T09:00:00+07:00',
            note: 'Hoan han muc do thanh toan sao ke',
            candidateTxIds: [],
            reason: 'card_payment',
            at: '2026-12-27T09:00:00+07:00',
          }),
        },
        processedMessageIds: { 'uid:cp-queued': 'reconcile:gmail:cp-queued' },
      },
    };
    const recRes = await reconcileCardPayments('FAM');
    assert.equal(recRes.matched, 0);
    assert.equal(recRes.converted, 1);
    assert.equal(db.data.transactions.length, 1);
    assert.equal(db.data.transactions[0].type, TransactionType.TRANSFER);
    assert.equal(db.data.transactions[0].toWalletId, 'w-mb-visa');
    assert.equal(db.data.transactions[0].triageStatus, 'CONFIRMED');
    assert.equal(db.data.wallets.find((w) => w.id === 'w-mb').balance, 17_000_000);
    assert.equal(db.data.wallets.find((w) => w.id === 'w-mb-visa').balance, -2_000_000);
    assert.equal(db.data.wallets.find((w) => w.id === 'w-mb-visa').creditDetails.statement.paid, 3_000_000);
    assert.equal(Object.keys(db.data.bankAutomation.reconcileQueue || {}).length, 0);

    store.setState({ wallets: db.data.wallets, transactions: db.data.transactions });
    const convertedId = db.data.transactions[0].id;
    const convertedPaid = () => store.getState().wallets.find(w => w.id === 'w-mb-visa').creditDetails.statement.paid;
    store.getState().updateTransaction(convertedId, { amount: 600_000 });
    assert.equal(convertedPaid(), 600_000);
    store.getState().deleteTransaction(convertedId);
    assert.equal(convertedPaid(), 0);

    // 5c. complete_card_payment clears reconcileQueue and marks processedMessageIds
    db.data.bankAutomation.reconcileQueue = {
      'gmail:cp-manual-ui': buildReconcileItem({
        externalId: 'gmail:cp-manual-ui',
        receiptKeys: ['gmail:cp-manual-ui', 'uid:cp-manual-ui'],
        alert: { bankCode: 'MB', amount: 900000, currency: 'VND', direction: 'CREDIT' },
        bankCode: 'MB',
        walletId: 'w-mb-visa',
        occurredAt: '2026-12-27T09:00:00+07:00',
        note: 'Hoan han muc',
        candidateTxIds: [],
        reason: 'card_payment',
        at: '2026-12-27T09:00:00+07:00',
      }),
    };
    const complete = () => resolveReconcileItem('FAM', 'gmail:cp-manual-ui', 'complete_card_payment', { txId: 'tx-ui-123' });
    const payment = { id: 'tx-ui-123', type: TransactionType.TRANSFER, walletId: 'w-mb',
      toWalletId: 'w-mb-visa', amount: 900000, date: '2026-12-27' };
    await assert.rejects(complete, /cloud/);
    for (const invalid of [{amount: 100}, {toWalletId: 'other'}, {type: 'EXPENSE'}, {triageStatus: 'PENDING_TRIAGE'}]) {
      db.data.transactions.push({...payment, ...invalid});
      await assert.rejects(complete, /cloud/);
      db.data.transactions.pop();
      assert.ok(db.data.bankAutomation.reconcileQueue['gmail:cp-manual-ui']);
      assert.equal(db.data.bankAutomation.processedMessageIds['uid:cp-manual-ui'], undefined);
    }
    db.data.transactions.push(payment);
    const before = JSON.stringify([db.data.wallets, db.data.transactions]);
    const done = await complete();
    assert.equal((await complete()).status, 'matched');
    assert.equal(JSON.stringify([db.data.wallets, db.data.transactions]), before);
    assert.equal(done.status, 'matched');
    assert.equal(db.data.bankAutomation.reconcileQueue['gmail:cp-manual-ui'], undefined);
    assert.equal(db.data.bankAutomation.processedMessageIds['gmail:cp-manual-ui'], 'tx-ui-123');
    assert.equal(db.data.bankAutomation.processedMessageIds['uid:cp-manual-ui'], 'tx-ui-123');
    console.log('PASS 5: card payment auto-pairing, checking conversion, statement.paid, và complete_card_payment');
  }

  console.log('\n✅ ALL ROUND 5 AUDIT TESTS PASSED!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
