// Regression tests cho toàn bộ 9 lỗi đã kiểm chứng từ bản audit Antigravity.
// Chạy bằng `node scripts/test-antigravity-audit-fixes.cjs` (tự động chạy trong verify.sh).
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

// Mock ImapFlow để test scanMailbox với thư reconcile:<id> mà không chạm Gmail thật.
let imapMessages = [];
class MockImapFlow {
  on() {}
  async connect() {}
  async mailboxOpen() { return { uidValidity: 99n }; }
  async search() { return imapMessages.map(m => m.uid); }
  async fetchOne(uidStr) {
    const found = imapMessages.find(m => String(m.uid) === String(uidStr));
    if (!found) return null;
    return {
      uid: found.uid,
      emailId: found.emailId,
      size: Buffer.byteLength(found.raw, 'utf8'),
      source: Buffer.from(found.raw, 'utf8'),
      internalDate: found.internalDate,
    };
  }
  close() {}
}

const local = new Map();
const localStorageMock = {
  getItem: key => (local.has(key) ? local.get(key) : null),
  setItem: (key, val) => local.set(key, String(val)),
  removeItem: key => local.delete(key),
};

const modules = new Map();
function load(filename, extraEnv = {}) {
  const file = path.resolve(filename);
  if (modules.has(file)) return modules.get(file);
  const exports = {};
  modules.set(file, exports);
  const requireLocal = name => {
    if (name === 'imapflow') return { ImapFlow: MockImapFlow };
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
  const env = { ...extraEnv };
  vm.runInNewContext(outputText, {
    exports, require: requireLocal, Date, TextEncoder, URL, Buffer, BigInt,
    setTimeout, clearTimeout, console, localStorage: localStorageMock,
    process: { env, cwd: process.cwd },
  }, { filename: file });
  return exports;
}

const { WalletType, TransactionType, Member } = load('src/types/index.ts');
const { commonSavingsFund, householdMoney, savingsContribution, COMMON_SAVINGS_FUND_INITIAL, isCommonSavingsFundWalletName } = load('src/lib/utils/financeFlows.ts');
const { mergeFullState } = load('src/lib/sync/merger.ts');
const { buildReconcileItem } = load('src/lib/utils/manualGmailReconcile.ts');
const { ingestBankAlert, resolveReconcileItem, gmailReceipt } = load('src/lib/server/bankIngest.ts');
const { syncGmailManual } = load('src/lib/server/gmailImap.ts', {
  GMAIL_USER: 'test@gmail.com',
  GMAIL_APP_PASSWORD: 'abcd1234efgh5678',
});
const { useFinanceStore } = load('src/store/useFinanceStore.ts');

function baseFamilyData(overrides = {}) {
  return {
    wallets: [
      { id: 'w-mb', name: 'Tài khoản MB', type: WalletType.CHECKING, owner: Member.HUSBAND, balance: 20_000_000, initialBalance: 20_000_000, currency: 'VND', bankId: 'MB', accountNumber: '0889082668', color: '#3b82f6', icon: 'Landmark', isArchived: false, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
      { id: 'w-vib', name: 'Tài khoản VIB', type: WalletType.CHECKING, owner: Member.HUSBAND, balance: 10_000_000, initialBalance: 10_000_000, currency: 'VND', bankId: 'VIB', accountNumber: '098795861', color: '#0ea5e9', icon: 'Landmark', isArchived: false, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
      { id: 'w-sieulai', name: 'TK Siêu lãi ngày MB', type: WalletType.SAVINGS, owner: Member.HUSBAND, balance: 35_000_000, initialBalance: 35_000_000, currency: 'VND', color: '#0284c7', icon: 'PiggyBank', isArchived: false, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
      { id: 'w-cash', name: 'Ví Tiền Mặt', type: WalletType.CASH, owner: Member.FAMILY, balance: 3_000_000, initialBalance: 3_000_000, currency: 'VND', color: '#f59e0b', icon: 'Banknote', isArchived: false, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
      { id: 'w-mb-visa', name: 'MB Visa •1374', type: WalletType.CREDIT, owner: Member.HUSBAND, balance: -11_282_308, initialBalance: -11_282_308, creditLimit: 100_000_000, currency: 'VND', bankId: 'MB', accountNumber: '1374', color: '#6366f1', icon: 'CreditCard', isArchived: false, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
    ],
    transactions: [],
    categories: [
      { id: 'cat-other-exp', name: 'Chi tiêu khác', type: 'EXPENSE', color: '#64748b', icon: 'MoreHorizontal', isDefault: true, keywords: [] },
      { id: 'cat-other-inc', name: 'Thu nhập khác', type: 'INCOME', color: '#64748b', icon: 'Coins', isDefault: true, keywords: [] },
      { id: 'cat-housing', name: 'Nhà ở & Tiền thuê', type: 'EXPENSE', color: '#0e7490', icon: 'Home', isDefault: true, keywords: ['tien nha', 'thue nha'] },
      { id: 'cat-market', name: 'Đi chợ & Siêu thị', type: 'EXPENSE', color: '#f97316', icon: 'ShoppingCart', isDefault: true, keywords: ['winmart'] },
    ],
    members: [
      { id: 'HUSBAND', name: 'NGUYỄN THÀNH NAM', avatar: '👨', color: '#3b82f6', isDefault: false },
      { id: 'WIFE', name: 'NGUYỄN NHẬT HÀ', avatar: '👩', color: '#ec4899', isDefault: false },
      { id: 'FAMILY', name: 'Cả nhà (Chung)', avatar: '👨‍👩‍👧', color: '#10b981', isDefault: true },
    ],
    deletedTxIds: {},
    deletedWalletIds: {},
    deletedCategoryIds: {},
    deletedMemberIds: {},
    lastUpdated: '2026-12-09T00:00:00.000Z',
    updatedBy: 'TEST',
    bankAutomation: {},
    ...overrides,
  };
}

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log(`ok - ${name}`);
}

(async () => {
  // 1. P0 #2 — Tiền vào từ ngoài app không được gắn "Chi tiêu khác", chi ra có từ khóa giữ đúng danh mục
  await check('P0 #2: CREDIT ngoài app không gắn cat-other-exp và không tự xác nhận; DEBIT có từ khóa giữ đúng danh mục', async () => {
    db.data = baseFamilyData();
    const extCredit = await ingestBankAlert('FAM', {
      receipt: { externalId: 'gmail:ext-credit-1', keys: ['gmail:ext-credit-1'] },
      alert: {
        bankCode: 'MB', last4: '2668', walletType: WalletType.CHECKING, direction: 'CREDIT',
        amount: 15_000_000, currency: 'VND', merchantOrNote: 'Chuyen tien ban may tu quy den',
        occurredAt: '2026-12-10T05:00:00.000Z', counterLast4: '9999', isTransfer: true,
      },
      source: 'PARSER_EMAIL', mode: 'manual',
    });
    assert.equal(extCredit.status, 'pending', 'tiền vào từ tài khoản ngoài phải chờ xác nhận');
    assert.equal(extCredit.tx.type, TransactionType.INCOME);
    assert.equal(extCredit.tx.categoryId, undefined, 'tiền vào tuyệt đối không được gắn cat-other-exp');
    assert.equal(extCredit.tx.triageStatus, 'PENDING_TRIAGE');

    const extDebitHousing = await ingestBankAlert('FAM', {
      receipt: { externalId: 'gmail:ext-debit-housing', keys: ['gmail:ext-debit-housing'] },
      alert: {
        bankCode: 'MB', last4: '2668', walletType: WalletType.CHECKING, direction: 'DEBIT',
        amount: 8_000_000, currency: 'VND', merchantOrNote: 'Chuyen khoan thanh toan tien nha thang 12',
        occurredAt: '2026-12-10T06:00:00.000Z', counterLast4: '8888', isTransfer: true,
      },
      source: 'PARSER_EMAIL', mode: 'manual',
    });
    assert.equal(extDebitHousing.status, 'success');
    assert.equal(extDebitHousing.tx.type, TransactionType.EXPENSE);
    assert.equal(extDebitHousing.tx.categoryId, 'cat-housing', 'DEBIT khớp từ khóa danh mục phải giữ đúng danh mục');

    const extDebitGeneric = await ingestBankAlert('FAM', {
      receipt: { externalId: 'gmail:ext-debit-generic', keys: ['gmail:ext-debit-generic'] },
      alert: {
        bankCode: 'MB', last4: '2668', walletType: WalletType.CHECKING, direction: 'DEBIT',
        amount: 5_000_000, currency: 'VND', merchantOrNote: 'Chuyen tien sang quy den',
        occurredAt: '2026-12-10T07:00:00.000Z', counterLast4: '7777', isTransfer: true,
      },
      source: 'PARSER_EMAIL', mode: 'manual',
    });
    assert.equal(extDebitGeneric.status, 'success');
    assert.equal(extDebitGeneric.tx.categoryId, 'cat-other-exp', 'DEBIT chuyển ra ngoài không rõ danh mục vẫn ghi Chi tiêu khác');
  });

  // 2. P0 #3 — 2 lần chuyển khoản nội bộ hoặc rút ATM thật cùng số tiền cùng ngày đều được ghi; 2 thư đối ứng vẫn chỉ ghi 1
  await check('P0 #3: 2 lần chuyển khoản MB→VIB cùng số tiền cùng ngày ghi đủ 2; 2 thư đối ứng của mỗi lần không trùng', async () => {
    db.data = baseFamilyData();
    const mb1 = await ingestBankAlert('FAM', {
      receipt: { externalId: 'gmail:mb-out-1', keys: ['gmail:mb-out-1'] },
      alert: {
        bankCode: 'MB', last4: '2668', walletType: WalletType.CHECKING, direction: 'DEBIT',
        amount: 5_000_000, currency: 'VND', merchantOrNote: 'Chuyen VIB lan 1',
        occurredAt: '2026-12-10T02:00:00.000Z', counterLast4: '5861', isTransfer: true,
      },
      source: 'PARSER_EMAIL', mode: 'manual',
    });
    const mb2 = await ingestBankAlert('FAM', {
      receipt: { externalId: 'gmail:mb-out-2', keys: ['gmail:mb-out-2'] },
      alert: {
        bankCode: 'MB', last4: '2668', walletType: WalletType.CHECKING, direction: 'DEBIT',
        amount: 5_000_000, currency: 'VND', merchantOrNote: 'Chuyen VIB lan 2',
        occurredAt: '2026-12-10T06:00:00.000Z', counterLast4: '5861', isTransfer: true,
      },
      source: 'PARSER_EMAIL', mode: 'manual',
    });
    assert.equal(mb1.status, 'success');
    assert.equal(mb2.status, 'success', 'lần chuyển thứ 2 cùng chiều trong ngày phải được ghi');
    assert.equal(db.data.transactions.length, 2);

    // 2 thư VIB CREDIT đối ứng đến sau: mỗi thư khớp đúng 1 lần chuyển, không tạo thêm giao dịch
    const vib1 = await ingestBankAlert('FAM', {
      receipt: { externalId: 'gmail:vib-in-1', keys: ['gmail:vib-in-1'] },
      alert: {
        bankCode: 'VIB', last4: '5861', walletType: WalletType.CHECKING, direction: 'CREDIT',
        amount: 5_000_000, currency: 'VND', merchantOrNote: 'Nhan tu MB lan 1',
        occurredAt: '2026-12-10T02:01:00.000Z', counterLast4: '2668', isTransfer: true,
      },
      source: 'PARSER_EMAIL', mode: 'manual',
    });
    const vib2 = await ingestBankAlert('FAM', {
      receipt: { externalId: 'gmail:vib-in-2', keys: ['gmail:vib-in-2'] },
      alert: {
        bankCode: 'VIB', last4: '5861', walletType: WalletType.CHECKING, direction: 'CREDIT',
        amount: 5_000_000, currency: 'VND', merchantOrNote: 'Nhan tu MB lan 2',
        occurredAt: '2026-12-10T06:01:00.000Z', counterLast4: '2668', isTransfer: true,
      },
      source: 'PARSER_EMAIL', mode: 'manual',
    });
    assert.equal(vib1.status, 'duplicate', 'thư đối ứng 1 không tạo giao dịch trùng');
    assert.equal(vib2.status, 'duplicate', 'thư đối ứng 2 khớp lần chuyển 2 và không tạo giao dịch trùng');
    assert.equal(db.data.transactions.length, 2);
    assert.equal(db.data.wallets.find(w => w.id === 'w-mb').balance, 10_000_000);
    assert.equal(db.data.wallets.find(w => w.id === 'w-vib').balance, 20_000_000);

    // Thư đối ứng từng bị kẹt trong reconcileQueue khi quét lại gặp existingTransfer
    // phải tự gỡ khỏi reconcileQueue và thay dấu reconcile:<id> bằng txId thật
    db.data.bankAutomation.reconcileQueue = {
      'gmail:vib-queued': {
        externalId: 'gmail:vib-queued', reason: 'unmatched_wallet', receiptKeys: ['gmail:vib-queued'],
        occurredAt: '2026-12-10T02:02:00.000Z', note: 'Queued VIB', candidateTxIds: [], createdAt: '2026-12-10T02:02:00.000Z',
      },
    };
    db.data.bankAutomation.processedMessageIds['gmail:vib-queued'] = 'reconcile:gmail:vib-queued';
    // Thêm 1 giao dịch MB→VIB mới (chỉ có 1 chiều DEBIT) để thư queued phía VIB ghép đối ứng
    const mb3 = await ingestBankAlert('FAM', {
      receipt: { externalId: 'gmail:mb-out-3', keys: ['gmail:mb-out-3'] },
      alert: {
        bankCode: 'MB', last4: '2668', walletType: WalletType.CHECKING, direction: 'DEBIT',
        amount: 2_000_000, currency: 'VND', merchantOrNote: 'Chuyen VIB lan 3',
        occurredAt: '2026-12-10T09:00:00.000Z', counterLast4: '5861', isTransfer: true,
      },
      source: 'PARSER_EMAIL', mode: 'manual',
    });
    const vibQueuedRes = await ingestBankAlert('FAM', {
      receipt: { externalId: 'gmail:vib-queued', keys: ['gmail:vib-queued'] },
      alert: {
        bankCode: 'VIB', last4: '5861', walletType: WalletType.CHECKING, direction: 'CREDIT',
        amount: 2_000_000, currency: 'VND', merchantOrNote: 'Nhan tu MB lan 3',
        occurredAt: '2026-12-10T09:01:00.000Z', counterLast4: '2668', isTransfer: true,
      },
      source: 'PARSER_EMAIL', mode: 'manual',
    });
    assert.equal(vibQueuedRes.status, 'duplicate');
    assert.equal(db.data.bankAutomation.reconcileQueue['gmail:vib-queued'], undefined, 'phải gỡ khỏi reconcileQueue sau khi ghép trùng');
    assert.equal(db.data.bankAutomation.processedMessageIds['gmail:vib-queued'], mb3.tx.id, 'phải thay dấu reconcile:<id> bằng txId thật');
  });

  await check('P0 #3: rút ATM 2 lần cách >10 phút ghi đủ 2; tạo mã ATM 2 lần trong <=10 phút dedup thành 1', async () => {
    db.data = baseFamilyData();
    const atm1 = await ingestBankAlert('FAM', {
      receipt: { externalId: 'gmail:atm-1', keys: ['gmail:atm-1'] },
      alert: {
        bankCode: 'MB', last4: '2668', walletType: WalletType.CHECKING, direction: 'DEBIT',
        amount: 3_000_000, currency: 'VND', merchantOrNote: 'Tạo mã rút tiền ATM MB',
        occurredAt: '2026-12-10T02:00:00.000Z', isAtmWithdrawal: true,
      },
      source: 'PARSER_EMAIL', mode: 'manual',
    });
    const atmRetry = await ingestBankAlert('FAM', {
      receipt: { externalId: 'gmail:atm-retry', keys: ['gmail:atm-retry'] },
      alert: {
        bankCode: 'MB', last4: '2668', walletType: WalletType.CHECKING, direction: 'DEBIT',
        amount: 3_000_000, currency: 'VND', merchantOrNote: 'Tạo mã rút tiền ATM MB',
        occurredAt: '2026-12-10T02:05:00.000Z', isAtmWithdrawal: true,
      },
      source: 'PARSER_EMAIL', mode: 'manual',
    });
    const atmLater = await ingestBankAlert('FAM', {
      receipt: { externalId: 'gmail:atm-later', keys: ['gmail:atm-later'] },
      alert: {
        bankCode: 'MB', last4: '2668', walletType: WalletType.CHECKING, direction: 'DEBIT',
        amount: 3_000_000, currency: 'VND', merchantOrNote: 'Tạo mã rút tiền ATM MB',
        occurredAt: '2026-12-10T08:00:00.000Z', isAtmWithdrawal: true,
      },
      source: 'PARSER_EMAIL', mode: 'manual',
    });
    assert.equal(atm1.status, 'success');
    assert.equal(atmRetry.status, 'duplicate', 'tạo mã lại sau 5 phút phải bị dedup');
    assert.equal(atmLater.status, 'success', 'rút ATM thật lần 2 sau 6 giờ phải được ghi');
    assert.equal(db.data.transactions.length, 2);
    assert.equal(db.data.wallets.find(w => w.id === 'w-cash').balance, 9_000_000);
  });

  // 3. P0 #1 — Sửa giao dịch quỹ (fundOnly) giữ nguyên fundOnly/fundFlow và không làm lệch quỹ/ví
  await check('P0 #1: sửa giao dịch fundOnly không làm mất fundFlow hay lệch số quỹ/ví', () => {
    const seed = baseFamilyData();
    useFinanceStore.setState({
      wallets: seed.wallets,
      transactions: [],
      categories: seed.categories,
      members: seed.members,
      commonFundInitial: COMMON_SAVINGS_FUND_INITIAL,
      familySyncCode: '',
    });
    const created = useFinanceStore.getState().addTransaction({
      type: TransactionType.TRANSFER,
      amount: 1_000_000,
      fundOnly: true,
      fundFlow: 'IN',
      flowType: 'INTERNAL',
      note: 'Nạp vào Quỹ tiết kiệm chung',
      member: Member.FAMILY,
      date: '2026-12-10',
      source: 'MANUAL',
      triageStatus: 'CONFIRMED',
    });
    assert.equal(commonSavingsFund(useFinanceStore.getState().transactions, useFinanceStore.getState().commonFundInitial), 6_000_000);

    // Kịch bản lỗi cũ: updateTransaction nhận fundFlow: undefined + walletId/toWalletId
    useFinanceStore.getState().updateTransaction(created.id, {
      note: 'Hà đưa thêm tiết kiệm',
      fundFlow: undefined,
      walletId: 'w-mb',
      toWalletId: 'w-cash',
    });
    const afterNoteEdit = useFinanceStore.getState().transactions.find(tx => tx.id === created.id);
    assert.equal(afterNoteEdit.fundOnly, true);
    assert.equal(afterNoteEdit.fundFlow, 'IN', 'không được xóa mất fundFlow khi sửa giao dịch fundOnly');
    assert.equal(afterNoteEdit.walletId, undefined);
    assert.equal(afterNoteEdit.toWalletId, undefined);
    assert.equal(commonSavingsFund(useFinanceStore.getState().transactions, useFinanceStore.getState().commonFundInitial), 6_000_000, 'số quỹ không bị tụt');
    assert.equal(useFinanceStore.getState().wallets.find(w => w.id === 'w-mb').balance, 20_000_000, 'số dư ví không bị chạm');

    // Sửa số tiền & đổi chiều IN → OUT chủ động
    useFinanceStore.getState().updateTransaction(created.id, { amount: 2_000_000, fundFlow: 'OUT' });
    assert.equal(commonSavingsFund(useFinanceStore.getState().transactions, useFinanceStore.getState().commonFundInitial), 3_000_000);

    // Kiểm tra code hiển thị đồng bộ fundOnly ở MonthlyReportView & Push
    const reportSrc = fs.readFileSync(path.resolve('src/components/reports/MonthlyReportView.tsx'), 'utf8');
    assert.ok(reportSrc.includes('tx.fundOnly') && reportSrc.includes('Nạp vào Quỹ tiết kiệm chung'));
    const syncRouteSrc = fs.readFileSync(path.resolve('src/app/api/v1/sync/route.ts'), 'utf8');
    assert.ok(syncRouteSrc.includes('tx.fundOnly') && syncRouteSrc.includes('Nạp Quỹ tiết kiệm'));
  });

  // 4. P1 #7(b) — resolveReconcileItem create chặn card_payment và giữ cờ chuyển khoản/ATM/walletType
  await check('P1 #7(b): resolveReconcileItem create chặn card_payment, giữ cờ transfer/ATM/walletType', async () => {
    db.data = baseFamilyData();
    const cardPayExt = 'gmail:mb-card-pay-1';
    const cardPayItem = buildReconcileItem({
      externalId: cardPayExt,
      receiptKeys: [cardPayExt],
      alert: {
        bankCode: 'MB', last4: '1374', walletType: WalletType.CREDIT, direction: 'CREDIT',
        amount: 11_282_308, currency: 'VND',
        merchantOrNote: 'Giao dịch hoàn hạn mức do thanh toán sao kê thẻ tín dụng.',
        occurredAt: '2026-12-10T02:13:00.000Z',
        reviewReason: 'Thư trả sao kê thẻ',
      },
      walletId: 'w-mb-visa',
      occurredAt: '2026-12-10T02:13:00.000Z',
      note: 'Giao dịch hoàn hạn mức do thanh toán sao kê thẻ tín dụng.',
      candidateTxIds: [],
      reason: 'card_payment',
      at: '2026-12-10T02:13:00.000Z',
    });
    db.data.bankAutomation = {
      reconcileQueue: { [cardPayExt]: cardPayItem },
      processedMessageIds: { [cardPayExt]: `reconcile:${cardPayExt}` },
    };
    await assert.rejects(
      () => resolveReconcileItem('FAM', cardPayExt, 'create'),
      /Chuyển \/ Trả thẻ/,
      'card_payment không được tạo INCOME trên thẻ',
    );
    assert.equal(db.data.transactions.length, 0);

    // Mục chuyển khoản nội bộ bị kẹt ở reconcileQueue (vd multiple): bấm Tạo vẫn giữ isTransfer & counterLast4
    const transferExt = 'gmail:queued-transfer-1';
    const transferItem = buildReconcileItem({
      externalId: transferExt,
      receiptKeys: [transferExt],
      alert: {
        bankCode: 'MB', last4: '2668', walletType: WalletType.CHECKING, direction: 'DEBIT',
        amount: 4_000_000, currency: 'VND', merchantOrNote: 'Chuyen sang VIB',
        occurredAt: '2026-12-10T03:00:00.000Z', counterLast4: '5861', isTransfer: true,
      },
      walletId: 'w-mb',
      occurredAt: '2026-12-10T03:00:00.000Z',
      note: 'Chuyen sang VIB',
      candidateTxIds: [],
      reason: 'multiple',
      at: '2026-12-10T03:00:00.000Z',
    });
    db.data.bankAutomation.reconcileQueue[transferExt] = transferItem;
    const createdTransfer = await resolveReconcileItem('FAM', transferExt, 'create');
    assert.equal(createdTransfer.tx.type, TransactionType.TRANSFER, 'phải giữ cờ isTransfer và tạo TRANSFER');
    assert.equal(createdTransfer.tx.walletId, 'w-mb');
    assert.equal(createdTransfer.tx.toWalletId, 'w-vib');

    // UI BankTriageInbox mở form Chuyển/Trả thẻ cho card_payment thay vì nút Tạo giao dịch mới
    const triageSrc = fs.readFileSync(path.resolve('src/components/dashboard/BankTriageInbox.tsx'), 'utf8');
    assert.ok(triageSrc.includes("item.reason === 'card_payment'") && triageSrc.includes('onOpenCardPayment'));
  });

  // 5. P1 #7(a) — Xóa đối ứng PENDING_TRIAGE phải tính lại số dư ví ngay trên server
  await check('P1 #7(a): xóa giao dịch đối ứng PENDING_TRIAGE tính lại đúng số dư ví trên server', async () => {
    db.data = baseFamilyData({
      transactions: [{
        id: 'tx-pending-vib', type: TransactionType.INCOME, amount: 2_000_000, walletId: 'w-vib',
        date: '2026-12-10', note: 'Nhan tien', source: 'PARSER_EMAIL', triageStatus: 'PENDING_TRIAGE',
        createdAt: '2026-12-10T02:00:00.000Z', updatedAt: '2026-12-10T02:00:00.000Z',
      }],
    });
    const res = await ingestBankAlert('FAM', {
      receipt: { externalId: 'gmail:cp-fix-1', keys: ['gmail:cp-fix-1'] },
      alert: {
        bankCode: 'MB', last4: '2668', walletType: WalletType.CHECKING, direction: 'DEBIT',
        amount: 2_000_000, currency: 'VND', merchantOrNote: 'Chuyen VIB',
        occurredAt: '2026-12-10T03:00:00.000Z', counterLast4: '5861', isTransfer: true,
      },
      source: 'PARSER_EMAIL', mode: 'manual',
    });
    assert.equal(res.status, 'success');
    assert.equal(db.data.transactions.length, 1);
    assert.equal(db.data.wallets.find(w => w.id === 'w-vib').balance, 12_000_000, 'VIB chỉ cộng 1 lần (+2tr), không bị 14tr');
    assert.equal(db.data.wallets.find(w => w.id === 'w-mb').balance, 18_000_000);
  });

  // 6. P1 #4 — Thư trong reconcileQueue (card_payment / multiple) không sinh log parse_error giả
  await check('P1 #4: thư đánh dấu reconcile:<id> không sinh log parse_error giả khi quét lại', async () => {
    const uid = 42;
    const rec = gmailReceipt('test@gmail.com', 99n, uid, '<cardpay-42@mbbank.com.vn>');
    db.data = baseFamilyData({
      bankAutomation: {
        reconcileQueue: {
          [rec.externalId]: {
            externalId: rec.externalId, receiptKeys: rec.keys, bankCode: 'MB', last4: '1374',
            walletId: 'w-mb-visa', amount: 11_282_308, currency: 'VND', direction: 'CREDIT',
            occurredAt: '2026-12-10T02:13:00.000Z', note: 'Hoàn hạn mức', candidateTxIds: [],
            reason: 'card_payment', at: '2026-12-10T02:13:00.000Z',
          },
        },
        processedMessageIds: Object.fromEntries(rec.keys.map(k => [k, `reconcile:${rec.externalId}`])),
        logs: [],
      },
    });
    imapMessages = [{
      uid,
      emailId: '123456789',
      internalDate: new Date('2026-12-10T02:14:00.000Z'),
      raw: 'From: mbcard@mbbank.com.vn\r\nSubject: Thong bao\r\n\r\nTest',
    }];
    const scanRes = await syncGmailManual('FAM');
    assert.equal(scanRes.status, 'complete');
    const parseErrors = (db.data.bankAutomation.logs || []).filter(l => l.status === 'parse_error');
    assert.equal(parseErrors.length, 0, 'không được ghi log parse_error giả cho thư đang ở reconcileQueue');
    assert.equal(Object.keys(db.data.bankAutomation.failedMessageIds || {}).length, 0);
  });

  // 7. P1 #5 — Chặn tạo ví "Quỹ Tiết Kiệm Chung" / "Quỹ Tiết Kiệm", vẫn cho tạo "TK Siêu lãi ngày MB"
  await check('P1 #5: addWallet chặn tên Quỹ Tiết Kiệm Chung nhưng vẫn cho tạo TK Siêu lãi ngày MB', () => {
    assert.equal(isCommonSavingsFundWalletName('Quỹ Tiết Kiệm Chung'), true);
    assert.equal(isCommonSavingsFundWalletName('quỹ tiết kiệm'), true);
    assert.equal(isCommonSavingsFundWalletName('TK Siêu lãi ngày MB'), false);

    useFinanceStore.setState({ wallets: [], transactions: [], familySyncCode: '' });
    assert.throws(() => {
      useFinanceStore.getState().addWallet({
        name: 'Quỹ Tiết Kiệm Chung', type: WalletType.SAVINGS, balance: 5_000_000,
        currency: 'VND', color: '#0284c7', icon: 'PiggyBank', isArchived: false,
      });
    }, /không phải là ví riêng/);
    assert.equal(useFinanceStore.getState().wallets.length, 0);

    const ok = useFinanceStore.getState().addWallet({
      name: 'TK Siêu lãi ngày MB', type: WalletType.SAVINGS, balance: 35_000_000,
      currency: 'VND', color: '#0284c7', icon: 'PiggyBank', isArchived: false,
    });
    assert.equal(ok.name, 'TK Siêu lãi ngày MB');

    const walletListSrc = fs.readFileSync(path.resolve('src/components/wallets/WalletList.tsx'), 'utf8');
    assert.equal(walletListSrc.includes("'VD: Quỹ Tiết Kiệm Chung'"), false, 'không còn placeholder gợi tạo ví Quỹ Tiết Kiệm Chung');
    assert.ok(walletListSrc.includes('Không tạo ví cho Quỹ tiết kiệm chung'));
  });

  // 8. P1 #6 — clearAllDataToZero đưa quỹ = 0, spendable = 0, đồng bộ được, khôi phục lại về 5tr, có đủ 3 cảnh báo
  await check('P1 #6: clearAllDataToZero đưa quỹ và tiền được phép tiêu về 0, khôi phục về 5tr, đủ 3 cảnh báo', () => {
    const seed = baseFamilyData();
    useFinanceStore.setState({
      wallets: seed.wallets,
      transactions: [],
      categories: seed.categories,
      members: seed.members,
      snapshots: [],
      commonFundInitial: COMMON_SAVINGS_FUND_INITIAL,
      commonFundInitialUpdatedAt: undefined,
      familySyncCode: '',
    });
    assert.equal(useFinanceStore.getState().clearAllDataToZero('XAC NHAN'), true);
    const wiped = useFinanceStore.getState();
    const fundAfterWipe = commonSavingsFund(wiped.transactions, wiped.commonFundInitial);
    const moneyAfterWipe = householdMoney(wiped.wallets, fundAfterWipe);
    assert.equal(fundAfterWipe, 0, 'sau khi xóa sạch về 0đ, quỹ phải là 0');
    assert.equal(moneyAfterWipe.spendable, 0, 'sau khi xóa sạch về 0đ, tiền được phép tiêu phải là 0');
    assert.equal(moneyAfterWipe.total, 0);
    assert.equal(moneyAfterWipe.netWorth, 0);

    // Đồng bộ với máy khác vẫn giữ mốc 5tr cũ: mốc mới hơn (0) phải thắng
    const merged = mergeFullState(
      { wallets: seed.wallets, transactions: [], categories: seed.categories, commonFundInitial: 5_000_000, commonFundInitialUpdatedAt: '2026-12-09T00:00:00.000Z' },
      { wallets: wiped.wallets, transactions: [], categories: wiped.categories, commonFundInitial: wiped.commonFundInitial, commonFundInitialUpdatedAt: wiped.commonFundInitialUpdatedAt },
    );
    assert.equal(merged.commonFundInitial, 0);

    // Khôi phục từ điểm khôi phục tự động → quỹ quay lại 5.000.000đ
    const snapId = wiped.snapshots[0].id;
    assert.equal(useFinanceStore.getState().restoreSnapshot(snapId, 'XAC NHAN'), true);
    assert.equal(commonSavingsFund(useFinanceStore.getState().transactions, useFinanceStore.getState().commonFundInitial), 5_000_000);

    const settingsSrc = fs.readFileSync(path.resolve('src/components/settings/SettingsView.tsx'), 'utf8');
    assert.ok(settingsSrc.includes('Nguy hiểm — Xóa toàn bộ giao dịch trên Cloud'));
    assert.ok(settingsSrc.includes('MỌI thiết bị khác'));
    assert.ok(settingsSrc.includes('chỉ lưu cục bộ trên trình duyệt/thiết bị này'));
    assert.ok(settingsSrc.includes('KHÔNG reset trạng thái quét Gmail'));
  });

  // 9. P1 #8 — savingsContribution chỉ tính theo fundFlow (+IN / −OUT), bỏ qua chuyển sang Siêu lãi MB và PENDING_TRIAGE
  await check('P1 #8: savingsContribution chỉ tính fundFlow (+IN / −OUT), không cộng chuyển tiền bán máy vào Siêu lãi MB', () => {
    const seed = baseFamilyData();
    const txs = [
      { id: 't-sl', type: TransactionType.TRANSFER, amount: 35_000_000, walletId: 'w-mb', toWalletId: 'w-sieulai', date: '2026-12-10', source: 'MANUAL', createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z' },
      { id: 't-in', type: TransactionType.INCOME, amount: 5_000_000, walletId: 'w-mb', fundFlow: 'IN', date: '2026-12-10', source: 'MANUAL', createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z' },
      { id: 't-out', type: TransactionType.EXPENSE, amount: 2_000_000, walletId: 'w-mb', fundFlow: 'OUT', date: '2026-12-10', source: 'MANUAL', createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z' },
      { id: 't-pend', type: TransactionType.INCOME, amount: 9_000_000, walletId: 'w-mb', fundFlow: 'IN', triageStatus: 'PENDING_TRIAGE', date: '2026-12-10', source: 'PARSER_EMAIL', createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z' },
    ];
    const walletById = new Map(seed.wallets.map(w => [w.id, w]));
    assert.equal(savingsContribution(txs[0], walletById), 0);
    assert.equal(savingsContribution(txs[1], walletById), 5_000_000);
    assert.equal(savingsContribution(txs[2], walletById), -2_000_000);
    assert.equal(savingsContribution(txs[3], walletById), 0);

    useFinanceStore.setState({ wallets: seed.wallets, transactions: txs, categories: seed.categories, members: seed.members });
    const summary = useFinanceStore.getState().getMonthlySummary(2026, 12);
    assert.equal(summary.savingsContributions, 3_000_000, 'tiết kiệm ròng tháng = +5tr − 2tr = 3tr (không cộng 35tr Siêu lãi MB hay 9tr pending)');
  });

  console.log(`\nPASS: ${passed} nhóm kiểm tra hồi quy lỗi audit Antigravity đã PASS.`);
})().catch(error => {
  console.error('[FAIL] test-antigravity-audit-fixes');
  console.error(error);
  process.exit(1);
});
