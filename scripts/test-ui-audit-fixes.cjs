// Regression tests cho các lỗi UI/UX đợt 2 đã kiểm chứng (P0-1..P0-5, P1, P2).
// Tự động chạy trong .github/codex/verify.sh qua glob scripts/test-*.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const db = { data: null };
const cloudDbMock = {
  CloudDbManager: {
    getFamilyData: async () => db.data,
    updateFamilyData: async (_familyCode, update) => {
      const { data, result } = update(db.data);
      if (data) db.data = data;
      return result;
    },
  },
};
const pushMock = { PushNotificationManager: { sendFamilyPush: async () => {} } };

const modules = new Map();
function load(filename, extraEnv = {}) {
  const file = path.resolve(filename);
  if (modules.has(file)) return modules.get(file);
  const exports = {};
  modules.set(file, exports);
  const requireLocal = name => {
    if (name === 'imapflow') return { ImapFlow: class {} };
    if (!name.startsWith('@/') && !name.startsWith('.')) return require(name);
    const root = name.startsWith('@/') ? path.resolve('src', name.slice(2)) : path.resolve(path.dirname(file), name);
    const resolved = fs.existsSync(root + '.ts') ? root + '.ts' : path.join(root, 'index.ts');
    if (resolved.endsWith(`${path.sep}cloudDb.ts`)) return cloudDbMock;
    if (resolved.endsWith(`${path.sep}pushManager.ts`)) return pushMock;
    return load(resolved, extraEnv);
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
    BigInt,
    setTimeout,
    clearTimeout,
    console,
    process: { env: { ...extraEnv }, cwd: process.cwd },
  }, { filename: file });
  return exports;
}

const { WalletType, TransactionType } = load('src/types/index.ts');
const { creditWalletSignedBalance } = load('src/lib/utils/financeFlows.ts');
const { formatFundDeduction, formatFundInlineFormula } = load('src/lib/utils/formatters.ts');
const { cashbackTagLabel } = load('src/lib/utils/creditInsights.ts');
const { resolveLatestGmailScan } = load('src/lib/utils/gmailClient.ts');
const { BankParserEngine } = load('src/lib/parser/bankParser.ts');
const { automationSettings, acquireGmailSync, finishManualGmailSync } = load('src/lib/server/bankIngest.ts');
const { gmailMailboxSettings } = load('src/lib/server/gmailImap.ts');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

async function testAsync(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

const read = rel => fs.readFileSync(path.resolve(rel), 'utf8');

async function main() {
  // 1. P0-1: Sửa thẻ tín dụng trả thừa không bị ép âm; giữ ô sửa tay + công tắc 2 chiều
  test('P0-1 creditWalletSignedBalance preserves credit overpayment vs debt sign', () => {
    assert.equal(creditWalletSignedBalance(1_000_000, 'credit'), 1_000_000);
    assert.equal(creditWalletSignedBalance(-1_000_000, 'credit'), 1_000_000);
    assert.equal(creditWalletSignedBalance(5_753_290, 'debt'), -5_753_290);
    assert.equal(creditWalletSignedBalance(-5_753_290, 'debt'), -5_753_290);
    assert.equal(creditWalletSignedBalance(0, 'debt'), 0);
    assert.equal(creditWalletSignedBalance(0, 'credit'), 0);
    assert.equal(creditWalletSignedBalance(NaN, 'credit'), 0);
  });

  test('P0-1 WalletList exposes Đang nợ thẻ / Số dư có (trả thừa) toggle and keeps manual input', () => {
    const src = read('src/components/wallets/WalletList.tsx');
    assert.match(src, /Đang nợ thẻ/);
    assert.match(src, /Số dư có \(trả thừa\)/);
    assert.match(src, /setEditCreditBalanceMode\(wallet\.balance > 0 \? 'credit' : 'debt'\)/);
    assert.match(src, /creditWalletSignedBalance\(balanceNum, editCreditBalanceMode\)/);
    assert.match(src, /value=\{editBalance\}/);
  });

  // 2. P0-2: Quỹ âm không hiện 2 dấu trừ ("− -1.000.000 ₫")
  test('P0-2 formatFundDeduction & formatFundInlineFormula handle negative common fund without double minus', () => {
    const negRow = formatFundDeduction(-1_000_000);
    assert.ok(!negRow.includes('− -') && !negRow.includes('- -'), `Unexpected double minus: ${negRow}`);
    assert.ok(negRow.startsWith('+ '), `Expected positive sign for negative fund deduction: ${negRow}`);
    assert.ok(negRow.includes('(quỹ đang âm)'), `Expected note in: ${negRow}`);

    const posRow = formatFundDeduction(5_000_000);
    assert.ok(posRow.startsWith('− '), `Expected deduction sign: ${posRow}`);
    assert.ok(!posRow.includes('quỹ đang âm'));

    const inlineNeg = formatFundInlineFormula(90_000_000, -1_000_000);
    assert.ok(!inlineNeg.includes('− -') && !inlineNeg.includes('- -'), `Unexpected double minus: ${inlineNeg}`);
    assert.ok(inlineNeg.includes(' + ') && inlineNeg.includes('(quỹ đang âm)'), `Expected + with note: ${inlineNeg}`);

    const inlinePos = formatFundInlineFormula(90_000_000, 5_000_000);
    assert.ok(inlinePos.includes(' − ') && !inlinePos.includes('(quỹ đang âm)'), `Expected − without note: ${inlinePos}`);
  });

  // 3. P0-3: Dòng kết quả Gmail cập nhật lastAttemptAt, đếm live từ Hộp Chờ + Cần đối chiếu, so manualLastAt với lastSyncedAt
  await testAsync('P0-3 finishManualGmailSync updates lastAttemptAt and automationSettings exposes reconcileQueueCount', async () => {
    const startMs = Date.parse('2026-12-10T05:11:48.000Z');
    const finishMs = Date.parse('2026-12-10T05:12:07.000Z');
    const finishIso = new Date(finishMs).toISOString();
    db.data = {
      version: 1,
      updatedAt: '2026-12-10T05:11:48.000Z',
      wallets: [],
      transactions: [],
      categories: [],
      members: [],
      bankAutomation: {
        processedIds: [],
        logs: [],
        reconcileQueue: {
          'rec-1': { id: 'rec-1', amount: 100000 },
          'rec-2': { id: 'rec-2', amount: 200000 },
        },
        gmailMailboxes: {
          'mb-1': {
            completedAt: '2026-12-10T05:11:48.000Z',
            lastConnectedAt: '2026-12-10T05:13:00.000Z',
          },
        },
        lastAttemptAt: '2026-12-10T05:11:48.000Z',
        lastSyncedAt: '2026-12-10T05:11:48.000Z',
        lastConnectedAt: '2026-12-10T05:13:00.000Z',
        triageThreshold: 100_000,
      },
    };

    const token = await acquireGmailSync('TEST-FAMILY', startMs);
    assert.ok(token, 'acquireGmailSync should return lock token');

    await finishManualGmailSync('TEST-FAMILY', token, {
      'mb-1': {
        lastManualAt: finishIso,
        lastManualStatus: 'complete',
        lastManualImported: 1,
        lastManualNeedsReview: 2,
      },
    }, false, false, finishMs);

    const payload = {
      ...gmailMailboxSettings(db.data.bankAutomation),
      ...automationSettings(db.data),
    };
    assert.equal(payload.lastAttemptAt, finishIso, 'lastAttemptAt should update when manual sync finishes');
    assert.equal(payload.reconcileQueueCount, 2, 'reconcileQueueCount should reflect actual queue length');

    // Khi lastConnectedAt (IMAP check) mới hơn manualLastAt nhưng lastSyncedAt cũ hơn, manualIsLatest vẫn phải là true!
    const scan = resolveLatestGmailScan({
      ...payload,
      manualLastAt: finishIso,
    });
    assert.equal(scan.manualIsLatest, true, 'manualLastAt must compare against lastSyncedAt, not lastConnectedAt');
    assert.equal(scan.latestScanAt, finishIso);
  });

  test('P0-3 resolveLatestGmailScan switches to cron when cron lastSyncedAt is newer than manualLastAt', () => {
    const scan = resolveLatestGmailScan({
      lastSyncedAt: '2026-12-10T06:00:00.000Z',
      lastAttemptAt: '2026-12-10T06:00:00.000Z',
      manualLastAt: '2026-12-10T05:12:07.000Z',
      lastConnectedAt: '2026-12-10T06:05:00.000Z',
    });
    assert.equal(scan.manualIsLatest, false);
    assert.equal(scan.latestScanAt, '2026-12-10T06:00:00.000Z');
  });

  test('P0-3 GmailSettings counts liveNeedsReview from pendingTriageCount + reconcileQueueCount', () => {
    const src = read('src/components/settings/GmailSettings.tsx');
    assert.match(src, /const liveNeedsReview = pendingTriageCount \+ \(data\?\.reconcileQueueCount \?\? 0\)/);
    assert.match(src, /resolveLatestGmailScan\(data\)/);
  });

  // 4. P0-4: Hộp Chờ dùng nhãn động Thu gia đình / Chi gia đình và formatDisplayDate
  test('P0-4 BankTriageInbox uses dynamic familyActionLabel for INCOME vs EXPENSE and formatDisplayDate', () => {
    const src = read('src/components/dashboard/BankTriageInbox.tsx');
    assert.match(src, /Thu gia đình/);
    assert.match(src, /Chi gia đình/);
    assert.match(src, /formatDisplayDate\(tx\.date\)/);
    assert.match(src, /formatDisplayDate\(item\.occurredAt\)/);
  });

  // 5. P0-5: Smart Paste nhận diện "nhận tiền" là INCOME và không hiện dấu "+" với TRANSFER
  test('P0-5 BankParserEngine classifies "nhận tiền" as INCOME', () => {
    const wallets = [
      { id: 'w-mb', name: 'Tài khoản MB', type: WalletType.CHECKING, balance: 0, owner: 'HUSBAND' },
    ];
    const categories = [
      { id: 'cat-inc', name: 'Thu nhập khác', type: 'INCOME', keywords: ['thu nhập'] },
      { id: 'cat-exp', name: 'Chi tiêu khác', type: 'EXPENSE', keywords: [] },
    ];
    const parsed = BankParserEngine.parse('nhận tiền đối tác 25tr MB', wallets, categories, new Date('2026-12-10T05:00:00Z'), 'HUSBAND');
    assert.ok(parsed, 'Parser should recognize "nhận tiền đối tác 25tr MB"');
    assert.equal(parsed.type, TransactionType.INCOME);
    assert.equal(parsed.amount, 25_000_000);
  });

  test('P0-5 & P2-5 & P2-6 SmartPasteModal omits + for TRANSFER, counts transferCount, and removes alert()', () => {
    const src = read('src/components/transactions/SmartPasteModal.tsx');
    assert.match(src, /it\.type === TransactionType\.TRANSFER\s*\?\s*formatVND\(it\.amount\)/);
    assert.match(src, /transferCount/);
    assert.ok(!/\balert\(/.test(src), 'SmartPasteModal must not use window.alert()');
  });

  // 6. P1-4, P1-5, P1-6, P2-3, P2-6, P2-9 guards
  test('P1-4 obsolete card payment reserve fields removed from WalletList and SummaryCards', () => {
    const walletSrc = read('src/components/wallets/WalletList.tsx');
    const summarySrc = read('src/components/dashboard/SummaryCards.tsx');
    assert.ok(!walletSrc.includes('Dành toàn bộ số dư để trả thẻ'));
    assert.ok(!walletSrc.includes('Tiền cầm hộ trả thẻ'));
    assert.ok(!summarySrc.includes('Tiền để riêng trả thẻ'));
  });

  test('P1-5 CommonSavingsFundCard guards duplicate Cả nhà (Chung) option', () => {
    const src = read('src/components/wallets/CommonSavingsFundCard.tsx');
    assert.match(src, /!members\.some\(\(m\) => m\.id === Member\.FAMILY\)/);
  });

  test('P1-3 & P2-9 SummaryCards enlarges InfoButton touch target, preserves stopPropagation, and updates Tiền đang có formula', () => {
    const src = read('src/components/dashboard/SummaryCards.tsx');
    assert.match(src, /h-11 w-11/);
    assert.match(src, /event\.stopPropagation\(\)/);
    assert.match(src, /Tổng số dư tất cả tài khoản ngân hàng \+ tiền mặt \+ số dư có của thẻ/);
  });

  test('P1-2 & P1-6 & PR#23 guard: mobile hides small row icons and WalletDetailModal preserves transfer color direction', () => {
    const reportSrc = read('src/components/reports/MonthlyReportView.tsx');
    const detailSrc = read('src/components/wallets/WalletDetailModal.tsx');
    assert.match(reportSrc, /hidden sm:flex/);
    assert.match(detailSrc, /hidden sm:flex/);
    // KHÔNG đổi màu chuyển khoản ở WalletDetailModal (đã chốt theo PR #23: vào xanh lá, ra đỏ)
    assert.match(detailSrc, /isIncome \|\| isIncomingTransfer[\s\S]*?'text-emerald-600 dark:text-emerald-400'[\s\S]*?'text-rose-600 dark:text-rose-400'/);
  });

  test('P2-3 cashbackTagLabel returns Vietnamese labels', () => {
    assert.equal(cashbackTagLabel('shopee'), 'Shopee');
    assert.equal(cashbackTagLabel('tiktok'), 'TikTok');
    assert.equal(cashbackTagLabel('dining'), 'Ăn uống');
    assert.equal(cashbackTagLabel('supermarket'), 'Siêu thị');
    assert.equal(cashbackTagLabel('online'), 'Mua online');
    assert.equal(cashbackTagLabel('all'), 'Tất cả');
  });

  test('P2-6 no alert() in WithdrawCashModal or SettingsView, and SettingsView confirms snapshot delete', () => {
    const withdrawSrc = read('src/components/transactions/WithdrawCashModal.tsx');
    const settingsSrc = read('src/components/settings/SettingsView.tsx');
    assert.ok(!/\balert\(/.test(withdrawSrc), 'WithdrawCashModal must not use alert()');
    assert.ok(!/\balert\(/.test(settingsSrc), 'SettingsView must not use alert()');
    assert.match(settingsSrc, /snapshotToDelete/);
  });

  // 7. Kiến trúc Modal & Mobile Viewport thống nhất (chống che đầu bởi Dynamic Island / che đáy bởi bàn phím iOS)
  test('Architecture guard: every modal/popup uses unified AppModal (zero raw <dialog> or fixed inset-0 overlays)', () => {
    const walk = (dir) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const files = [];
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) files.push(...walk(full));
        else if (entry.name.endsWith('.tsx')) files.push(full);
      }
      return files;
    };
    const tsxFiles = walk(path.resolve('src'));
    const rawDialogs = [];
    const rawOverlays = [];
    for (const file of tsxFiles) {
      const rel = path.relative(process.cwd(), file);
      const src = fs.readFileSync(file, 'utf8');
      if (/<dialog\b/.test(src)) rawDialogs.push(rel);
      if (/fixed\s+inset-0/.test(src) && rel !== 'src/components/ui/AppModal.tsx') rawOverlays.push(rel);
    }
    assert.deepEqual(rawDialogs, [], `Found raw <dialog> outside AppModal: ${rawDialogs.join(', ')}`);
    assert.deepEqual(rawOverlays, [], `Found raw fixed inset-0 overlay outside AppModal: ${rawOverlays.join(', ')}`);
  });

  test('Architecture guard: VisualViewportSync mounted in layout.tsx, AppModal uses Portal + live visualViewport + top safe-area', () => {
    const layoutSrc = read('src/app/layout.tsx');
    const modalSrc = read('src/components/ui/AppModal.tsx');
    const cssSrc = read('src/app/globals.css');
    const syncSrc = read('src/components/ui/VisualViewportSync.tsx');

    assert.match(layoutSrc, /<VisualViewportSync\s*\/>/);
    assert.match(modalSrc, /createPortal/);
    assert.match(modalSrc, /app-modal-backdrop/);
    assert.match(syncSrc, /window\.visualViewport/);
    assert.match(syncSrc, /--vvh/);
    assert.match(syncSrc, /--vvt/);
    assert.match(syncSrc, /--kb/);
    assert.match(cssSrc, /top:\s*var\(--vvt/);
    assert.match(cssSrc, /height:\s*var\(--vvh/);
    assert.match(cssSrc, /env\(safe-area-inset-top/);
    assert.match(cssSrc, /font-size:\s*16px\s*!important/);
    assert.match(cssSrc, /data-keyboard-open="true"\s*\]\s*\.app-bottom-nav/);
  });

  console.log(`\nALL ${passed} UI audit regression tests passed!`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
