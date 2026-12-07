// Test tự động cho đợt 3 vòng test-fix (KB11 khớp Gmail theo ngân hàng,
// KB12 Bỏ qua bền, KB15 đổi tên/xóa danh mục, dòng trạng thái quét Gmail).
// Chạy bằng `node scripts/test-batch3-fixes.cjs` (sau `npm ci` để có typescript).
// Chỉ dùng dữ liệu giả, không chạm production.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const modules = new Map();
function load(filename) {
  const file = path.resolve(filename);
  if (modules.has(file)) return modules.get(file);
  const exports = {};
  modules.set(file, exports);
  const requireLocal = name => {
    if (!name.startsWith('@/') && !name.startsWith('.')) return require(name);
    const root = name.startsWith('@/') ? path.resolve('src', name.slice(2)) : path.resolve(path.dirname(file), name);
    return load(fs.existsSync(root + '.ts') ? root + '.ts' : path.join(root, 'index.ts'));
  };
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  vm.runInNewContext(outputText, {
    exports, require: requireLocal, Date, TextEncoder, URL, Buffer,
    setTimeout, clearTimeout, console, process: { env: {}, cwd: process.cwd },
  }, { filename: file });
  return exports;
}

const { TransactionType, WalletType } = load('src/types/index.ts');
const { getBankBranding } = load('src/lib/constants/bankBranding.ts');
const { matchAlertWallet, describeAlertWalletMismatch } = load('src/lib/email-parsers/index.ts');
const { shouldQueueItem } = load('src/lib/utils/manualGmailReconcile.ts');
const { gmailMailboxSettings } = load('src/lib/server/gmailImap.ts');
const { fallbackCategory, reassignCategoryTransactions } = load('src/lib/utils/autoCategorize.ts');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

const mbAlert = { bankCode: 'MB', last4: '2615', walletType: WalletType.CREDIT, direction: 'DEBIT', amount: 94530, currency: 'VND', merchantOrNote: '9PAY*TikTok Shop Seller', occurredAt: '2026-12-06T10:00:00+07:00' };
const card2615 = { id: 'w-test-2615', name: 'Thẻ Test 2615', type: WalletType.CREDIT, currency: 'VND', accountNumber: '2615', creditLimit: 10000000, balance: 0 };

// KB11: suy ra ngân hàng từ tên khi tạo/sửa ví mà chưa chọn ngân hàng.
check('KB11: tên có MB thì suy ra MB dù bankId đang OTHER', () => {
  assert.equal(getBankBranding('OTHER', 'MB •4433').id, 'MB');
  assert.equal(getBankBranding('OTHER', 'Thẻ MB Mastercard').id, 'MB');
});
check('KB11: tên không nhắc ngân hàng thì không suy bừa', () => {
  assert.equal(getBankBranding('OTHER', 'Thẻ Test 2615').id, 'OTHER');
  assert.equal(getBankBranding('OTHER', 'Thẻ Tín Dụng VPBank').id, 'VPBANK');
});
check('KB11: ngân hàng đã chọn rõ thì tên không lấn át', () => {
  assert.equal(getBankBranding('MB', 'Thẻ Test').id, 'MB');
  assert.equal(getBankBranding('VIB', 'Thẻ MB').id, 'VIB');
});

// KB11: khớp thư theo tên ngân hàng khi bankId chưa kịp lưu.
check('KB11: thẻ tên "MB •2615" khớp thư MB dù bankId OTHER', () => {
  const wallet = { ...card2615, name: 'MB •2615', bankId: 'OTHER' };
  assert.equal(matchAlertWallet(mbAlert, [wallet])?.id, 'w-test-2615');
});
check('KB11: thẻ tên trơ trụi + bankId OTHER thì không khớp (đúng, phải chọn ngân hàng)', () => {
  const wallet = { ...card2615, bankId: 'OTHER' };
  assert.equal(matchAlertWallet(mbAlert, [wallet]), undefined);
  assert.match(describeAlertWalletMismatch(mbAlert, [wallet, { ...card2615, id: 'w-mb-2', name: 'MB •1374', bankId: 'MB', accountNumber: '1374' }]), /không ví.*nào có 4 số cuối 2615/);
});
check('KB11: thẻ chọn MB rõ thì khớp dù tên không nhắc MB', () => {
  const wallet = { ...card2615, bankId: 'MB' };
  assert.equal(matchAlertWallet(mbAlert, [wallet])?.id, 'w-test-2615');
});

// KB12: Bỏ qua bền — mục đã bỏ qua không được đưa lại vào Hộp Chờ.
check('KB12: shouldQueueItem chặn mục đã bỏ qua, cho mục chưa bỏ qua', () => {
  const dismissed = { 'gmail:abc123': '2026-12-07T01:48:00.000Z' };
  assert.equal(shouldQueueItem('gmail:abc123', dismissed), false);
  assert.equal(shouldQueueItem('gmail:khac', dismissed), true);
  assert.equal(shouldQueueItem('gmail:abc123', undefined), true);
});

// Dòng trạng thái quét Gmail: lần quét tay mới nhất phải hiện số của nó,
// không lấy số của lịch tự động (tránh báo "lưu 0" khi quét tay vừa lưu 1).
check('Gmail: gmailMailboxSettings cộng dồn số quét tay (checked/added)', () => {
  const settings = gmailMailboxSettings({
    manualGmailMailboxes: {
      'gmail-1': { lastManualAt: '2026-12-07T08:00:28+07:00', checked: 2, added: 1, matched: 0, needsReview: 0, lastScanStatus: 'complete' },
      'gmail-2': { lastManualAt: '2026-12-07T08:00:28+07:00', checked: 1, added: 0, matched: 0, needsReview: 0, lastScanStatus: 'complete' },
    },
  });
  assert.equal(settings.manualChecked, 3);
  assert.equal(settings.manualAdded, 1);
  assert.equal(settings.manualLastAt, '2026-12-07T08:00:28+07:00');
});

// KB15: xóa danh mục có giao dịch phải biết đích chuyển (Chi tiêu khác / Thu nhập khác).
check('KB15: fallback danh mục chi là "Chi tiêu khác", thu là "Thu nhập khác"', () => {
  const categories = [
    { id: 'cat-other-exp', name: 'Chi tiêu khác', type: 'EXPENSE' },
    { id: 'cat-other-inc', name: 'Thu nhập khác', type: 'INCOME' },
    { id: 'cat-food', name: 'Ăn uống', type: 'EXPENSE' },
  ];
  assert.equal(fallbackCategory('EXPENSE', categories)?.id, 'cat-other-exp');
  assert.equal(fallbackCategory('INCOME', categories)?.id, 'cat-other-inc');
});
check('KB15: xóa danh mục chuyển GD sang danh mục mặc định, GD khác không đổi', () => {
  const txs = [
    { id: 'tx-1', categoryId: 'cat-food', amount: 30000 },
    { id: 'tx-2', categoryId: 'cat-food', amount: 50000 },
    { id: 'tx-3', categoryId: 'cat-other-exp', amount: 10000 },
  ];
  const moved = reassignCategoryTransactions(txs, 'cat-food', 'cat-other-exp');
  assert.equal(moved.find(tx => tx.id === 'tx-1')?.categoryId, 'cat-other-exp');
  assert.equal(moved.find(tx => tx.id === 'tx-2')?.categoryId, 'cat-other-exp');
  assert.equal(moved.find(tx => tx.id === 'tx-3')?.categoryId, 'cat-other-exp');
  assert.equal(moved.find(tx => tx.id === 'tx-1')?.amount, 30000);
  // Không có danh mục đích thì giữ nguyên, không bỏ trống.
  assert.deepEqual(reassignCategoryTransactions(txs, 'cat-food', undefined), txs);
});

console.log(`\n${passed} nhóm PASS`);
