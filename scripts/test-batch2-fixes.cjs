// Test tự động cho đợt 2 vòng test-fix (KB9 ngân sách Tổng quan, KB10 trả nợ thẻ).
// Chạy bằng `node scripts/test-batch2-fixes.cjs` (sau `npm ci` để có typescript).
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
const { keepPurposeTarget, transferPair } = load('src/lib/parser/walletMatching.ts');
const { monthlyCategorySpending } = load('src/lib/utils/reportMetrics.ts');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

// --- KB10: bấm chip mục đích chuyển tiền không được đổi ví đích đã chọn sẵn ---
const wallets = [
  { id: 'mb', type: WalletType.CHECKING, isArchived: false },
  { id: 'vp2450', type: WalletType.CREDIT, isArchived: false },
  { id: 'vp4992', type: WalletType.CREDIT, isArchived: false },
  { id: 'sav', type: WalletType.SAVINGS, isArchived: false },
  { id: 'cash', type: WalletType.CASH, isArchived: false },
];

check('KB10: chip Trả nợ thẻ giữ đích là thẻ đã mở từ nút Trả nợ (VPBank •4992)', () => {
  assert.equal(keepPurposeTarget('card', 'vp4992', wallets), true);
  // transferPair cũ luôn chọn thẻ tín dụng đầu tiên — chính hành vi gây trả nhầm thẻ.
  assert.equal(transferPair(wallets, 'card', 'mb', '').toWalletId, 'vp2450');
});
check('KB10: chip Trả nợ thẻ giữ đích khi đích đã là thẻ khác', () => {
  assert.equal(keepPurposeTarget('card', 'vp2450', wallets), true);
});
check('KB10: chip Trả nợ thẻ đổi đích khi đích hiện tại không phải thẻ', () => {
  assert.equal(keepPurposeTarget('card', 'mb', wallets), false);
  assert.equal(keepPurposeTarget('card', '', wallets), false);
  assert.equal(keepPurposeTarget('card', 'khong-co', wallets), false);
});
check('KB10: chip Gửi tiết kiệm / Rút tiền mặt giữ đích đúng loại', () => {
  assert.equal(keepPurposeTarget('saving', 'sav', wallets), true);
  assert.equal(keepPurposeTarget('saving', 'vp4992', wallets), false);
  assert.equal(keepPurposeTarget('cash', 'cash', wallets), true);
  assert.equal(keepPurposeTarget('cash', 'sav', wallets), false);
});
check('KB10: chip Chuyển nội bộ giữ mọi ví đích đã chọn', () => {
  assert.equal(keepPurposeTarget('internal', 'mb', wallets), true);
  assert.equal(keepPurposeTarget('internal', '', wallets), false);
});

// --- KB9: chi tiêu theo danh mục trong tháng (Tổng quan dùng để cảnh báo vượt) ---
const txs = [
  { type: TransactionType.EXPENSE, categoryId: 'food', date: '2026-12-05', amount: 600000, flowType: 'FAMILY' },
  { type: TransactionType.EXPENSE, categoryId: 'food', date: '2026-11-30', amount: 100000, flowType: 'FAMILY' },
  { type: TransactionType.EXPENSE, categoryId: 'food', date: '2026-12-06', amount: 50000, flowType: 'FAMILY', triageStatus: 'PENDING_TRIAGE' },
  { type: TransactionType.INCOME, categoryId: 'food', date: '2026-12-07', amount: 1000000, flowType: 'FAMILY' },
  { type: TransactionType.EXPENSE, categoryId: 'food', date: '2026-12-08', amount: 200000, flowType: 'RESALE' },
  { type: TransactionType.EXPENSE, categoryId: 'transport', date: '2026-12-09', amount: 300000, flowType: 'FAMILY' },
  { type: TransactionType.EXPENSE, date: '2026-12-10', amount: 70000, flowType: 'FAMILY' },
];

check('KB9: chỉ tính chi gia đình trong tháng, bỏ tháng khác / chờ xác nhận / thu nhập / không danh mục', () => {
  const spent = monthlyCategorySpending(txs, 2026, 12, false);
  assert.equal(spent.get('food'), 600000);
  assert.equal(spent.get('transport'), 300000);
  assert.equal(spent.size, 2);
});
check('KB9: includeResale=true thì tính cả chi mua bán máy', () => {
  const spent = monthlyCategorySpending(txs, 2026, 12, true);
  assert.equal(spent.get('food'), 800000);
});
check('KB9: tháng không có chi thì rỗng', () => {
  assert.equal(monthlyCategorySpending(txs, 2027, 1, false).size, 0);
});

console.log(`\nTất cả ${passed} nhóm kiểm tra đợt 2 PASS.`);
