// Test tự động cho mô hình tiền Tổng quan + Quỹ tiết kiệm chung (chốt 09/12/2026).
// Chạy bằng `node scripts/test-dashboard-money-model.cjs` (sau `npm ci`).
// Chỉ dùng dữ liệu giả theo đúng số liệu thật trên production ngày 09/12/2026,
// không chạm production.
//
// Công thức đã chốt:
// - Tiền đang có = tổng số dư tất cả tài khoản ngân hàng + tiền mặt.
// - Tài sản ròng = Tiền đang có − Tổng nợ thẻ (trừ hết nợ chưa trả, kể cả
//   phần chưa đến hạn; máy chưa bán không tính).
// - Tiền được phép tiêu = Tài sản ròng − Quỹ tiết kiệm chung.
// - Quỹ tiết kiệm chung: số ban đầu 5.000.000đ, chỉ đổi bằng giao dịch
//   (nạp/rút quỹ, thu nhập "Cho vào Quỹ", chi tiêu "Rút từ Quỹ"); ví
//   "Quỹ Tiết Kiệm Chung" (w-saving) đã bị XÓA hoàn toàn — không còn sửa
//   tay được số quỹ qua ví nữa, mọi dữ liệu cũ đều loại ví đó và ghi
//   tombstone để đồng bộ không hợp nhất nó trở lại.
// - Siêu lãi MB (35.269.027đ) và VIB KHÔNG phải quỹ tiết kiệm — đó là tiền
//   bán máy chờ trả thẻ, không được trừ khỏi Tiền được phép tiêu.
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
    const resolved = fs.existsSync(root + '.ts') ? root + '.ts' : path.join(root, 'index.ts');
    return load(resolved);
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

const { commonSavingsFund, householdMoney, savingsContribution, COMMON_SAVINGS_FUND_INITIAL } = load('src/lib/utils/financeFlows.ts');
const { recalculateWalletBalances, dropRetiredWallets, mergeFullState, RETIRED_WALLET_IDS } = load('src/lib/sync/merger.ts');
const { DEFAULT_CLEAN_WALLETS } = load('src/lib/constants/seedData.ts');
const { WalletType, TransactionType } = load('src/types/index.ts');
const { sourceWallets, transferPair } = load('src/lib/parser/walletMatching.ts');

function wallet(id, name, type, balance, extra = {}) {
  return { id, name, type, balance, initialBalance: balance, currency: 'VND', color: '#fff', icon: 'x', isArchived: false,
    createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', ...extra };
}

// --- Ví đúng như production ngày 09/12/2026 (11 ví — ví "Quỹ Tiết Kiệm
// Chung" đã bị xóa, quỹ chỉ còn là số tiền khái niệm tính từ giao dịch) ---
const prodWallets = [
  wallet('w-mb', 'Tài khoản MB', WalletType.CHECKING, 3616682, { accountNumber: '0889082668' }),
  wallet('w-vib', 'Tài khoản VIB', WalletType.CHECKING, 50500000, { accountNumber: '098795861' }),
  wallet('w-cash', 'Ví Tiền Mặt', WalletType.CASH, 3000000),
  wallet('w-sieulai', 'TK Siêu lãi ngày MB', WalletType.SAVINGS, 35269027),
  wallet('w-vibmax', 'VIB MAX', WalletType.CREDIT, -37914000, { accountNumber: '0982' }),
  wallet('w-vp4992', 'VPBank Mastercard •4992', WalletType.CREDIT, -5753350, { accountNumber: '4992' }),
  wallet('w-visa', 'MB Visa •1374', WalletType.CREDIT, -5672650, { accountNumber: '1374' }),
  wallet('w-jcb', 'MB JCB •9009', WalletType.CREDIT, -1431713, { accountNumber: '9009' }),
  wallet('w-mc', 'MB Mastercard •4433', WalletType.CREDIT, -7836000, { accountNumber: '4433' }),
  wallet('w-bidv', 'Tài khoản BIDV', WalletType.CHECKING, 0),
  wallet('w-vp2450', 'Thẻ Tín Dụng VPBank •2450', WalletType.CREDIT, 0, { accountNumber: '2450' }),
];

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok - ${name}`);
}

// 1. Số quỹ ban đầu là 5.000.000đ khi chưa có giao dịch quỹ nào.
check('quỹ ban đầu 5.000.000đ', () => {
  assert.equal(COMMON_SAVINGS_FUND_INITIAL, 5000000);
  assert.equal(commonSavingsFund([]), 5000000);
});

// 2. Công thức Tổng quan với đúng số liệu production 09/12/2026.
check('tổng tài sản 92.385.709đ, nợ thẻ 58.607.713đ, ròng 33.777.996đ, được phép tiêu 28.777.996đ', () => {
  const fund = commonSavingsFund([]);
  const money = householdMoney(prodWallets, fund);
  assert.equal(money.total, 92385709, 'tiền đang có phải gồm cả tiền mặt 3tr');
  assert.equal(money.cardDebt, 58607713);
  assert.equal(money.netWorth, 33777996);
  assert.equal(money.spendable, 28777996);
  // Công thức cũ (total − otherReserved) cho ra 57.116.682đ là SAI — không
  // được trừ Siêu lãi MB, phải trừ nợ thẻ và quỹ.
  assert.notEqual(money.spendable, 57116682);
});

// 3. Siêu lãi MB (SAVINGS) vẫn nằm trong otherReserved nhưng KHÔNG trừ khỏi
// Tiền được phép tiêu nữa.
check('siêu lãi MB không trừ khỏi tiền được phép tiêu', () => {
  const money = householdMoney(prodWallets, 5000000);
  assert.equal(money.otherReserved, 35269027, 'otherReserved vẫn tính Siêu lãi để tham chiếu');
  assert.equal(money.spendable, 28777996);
});

// 4. Quỹ đổi theo giao dịch: Hà đưa thêm 5tr cho vào quỹ (thu nhập gắn quỹ)
// thì tổng tài sản +5tr, quỹ +5tr, tiền được phép tiêu giữ nguyên.
check('thu nhập cho vào quỹ: quỹ +5tr, tiền được phép tiêu giữ nguyên', () => {
  const txs = [{ fundFlow: 'IN', amount: 5000000 }];
  assert.equal(commonSavingsFund(txs), 10000000);
  // Chỉ cập nhật quỹ mà chưa ghi thu nhập thì tiền được phép tiêu tạm tụt
  // 5tr (đang trừ quỹ 10tr trong khi tiền mới chưa vào tài khoản) — vì vậy
  // phải ghi thu nhập VÀ cập nhật quỹ trong cùng một lần.
  assert.equal(householdMoney(prodWallets, commonSavingsFund(txs)).spendable, 23777996);
  // Tổng tài sản lúc này đã +5tr tiền mới vào (97.385.709), ròng 38.777.996.
  const withNewMoney = prodWallets.map(w => w.id === 'w-mb' ? { ...w, balance: w.balance + 5000000 } : w);
  const money2 = householdMoney(withNewMoney, commonSavingsFund(txs));
  assert.equal(money2.total, 97385709);
  assert.equal(money2.netWorth, 38777996);
  assert.equal(money2.spendable, 28777996);
});

// 5. Nạp/rút quỹ thuần túy: quỹ tăng/giảm, tiền được phép tiêu đổi ngược chiều.
check('nạp 2tr vào quỹ rồi rút 3tr ra tiêu: quỹ 5tr → 7tr → 4tr', () => {
  const afterDeposit = [{ fundFlow: 'IN', amount: 2000000 }];
  assert.equal(commonSavingsFund(afterDeposit), 7000000);
  assert.equal(householdMoney(prodWallets, commonSavingsFund(afterDeposit)).spendable, 26777996);
  const afterWithdraw = [...afterDeposit, { fundFlow: 'OUT', amount: 3000000 }];
  assert.equal(commonSavingsFund(afterWithdraw), 4000000);
  assert.equal(householdMoney(prodWallets, commonSavingsFund(afterWithdraw)).spendable, 29777996);
});

// 6. Chi tiêu gắn "Rút từ Quỹ": quỹ giảm theo, tiền được phép tiêu không đổi
// (ròng và quỹ cùng giảm một lượng).
check('chi 3tr rút từ quỹ: quỹ −3tr, tiền được phép tiêu giữ nguyên', () => {
  const txs = [{ fundFlow: 'OUT', amount: 3000000 }];
  assert.equal(commonSavingsFund(txs), 2000000);
  const spent = prodWallets.map(w => w.id === 'w-mb' ? { ...w, balance: w.balance - 3000000 } : w);
  const money = householdMoney(spent, commonSavingsFund(txs));
  assert.equal(money.netWorth, 30777996);
  assert.equal(money.spendable, 28777996);
});

// 7. Giao dịch nạp/rút quỹ (fundOnly) không chạm số dư ví.
check('giao dịch fundOnly không đổi số dư ví', () => {
  const base = [
    wallet('w-mb', 'Tài khoản MB', WalletType.CHECKING, 3616682),
    wallet('w-cash', 'Ví Tiền Mặt', WalletType.CASH, 3000000),
  ];
  const txs = [
    { id: 'tx-fund-in', type: TransactionType.TRANSFER, amount: 5000000, fundOnly: true, fundFlow: 'IN', date: '2026-12-09', createdAt: '2026-12-09T00:00:00.000Z', updatedAt: '2026-12-09T00:00:00.000Z' },
    { id: 'tx-fund-out', type: TransactionType.TRANSFER, amount: 2000000, fundOnly: true, fundFlow: 'OUT', date: '2026-12-10', createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z' },
  ];
  const recalculated = recalculateWalletBalances(base, txs);
  assert.equal(recalculated.find(w => w.id === 'w-mb').balance, 3616682);
  assert.equal(recalculated.find(w => w.id === 'w-cash').balance, 3000000);
  assert.equal(commonSavingsFund(txs), 8000000, '5tr ban đầu + 5tr nạp − 2tr rút');
});

// 8. Ví "Quỹ Tiết Kiệm Chung" (w-saving) đã bị xóa hoàn toàn: không còn
// trong dữ liệu mẫu, và dữ liệu cũ có ví đó cũng bị loại — không còn chỗ
// nào sửa tay được số quỹ qua ví nữa.
check('ví quỹ đã bị xóa khỏi dữ liệu mẫu và dữ liệu cũ', () => {
  assert.ok(RETIRED_WALLET_IDS.includes('w-saving'));
  assert.equal(DEFAULT_CLEAN_WALLETS.some(w => w.id === 'w-saving'), false, 'dữ liệu mẫu không còn ví quỹ');
  assert.equal(DEFAULT_CLEAN_WALLETS.some(w => w.name === 'Quỹ Tiết Kiệm Chung'), false);
  const legacy = [...prodWallets, wallet('w-saving', 'Quỹ Tiết Kiệm Chung', WalletType.SAVINGS, 0)];
  const kept = dropRetiredWallets(legacy);
  assert.equal(kept.length, prodWallets.length);
  assert.equal(kept.some(w => w.id === 'w-saving'), false);
  // Số quỹ chỉ tính từ giao dịch, không lấy từ số dư ví tiết kiệm.
  assert.equal(commonSavingsFund([]), 5000000);
  const money = householdMoney(prodWallets, 5000000);
  assert.equal(money.spendable, 28777996);
});

// 9. Đồng bộ không hợp nhất ví quỹ trở lại: kể cả khi cloud vẫn còn ví đó,
// mergeFullState vẫn loại nó và ghi tombstone để lần sau cloud cũng mất nó.
check('mergeFullState loại ví quỹ và ghi tombstone', () => {
  const legacyWallet = wallet('w-saving', 'Quỹ Tiết Kiệm Chung', WalletType.SAVINGS, 0);
  const merged = mergeFullState(
    { wallets: prodWallets, transactions: [], categories: [], members: [], deletedTxIds: {}, deletedWalletIds: {}, deletedCategoryIds: {}, deletedMemberIds: {} },
    { wallets: [...prodWallets, legacyWallet], transactions: [], categories: [], members: [], deletedTxIds: {}, deletedWalletIds: {}, deletedCategoryIds: {}, deletedMemberIds: {} },
  );
  assert.equal(merged.wallets.some(w => w.id === 'w-saving'), false, 'ví quỹ không còn sau khi hợp nhất');
  assert.ok(merged.deletedWalletIds['w-saving'], 'phải có tombstone cho ví quỹ');
});

// 10. Tiền vào/ra quỹ (fundFlow IN/OUT) được tính là tiết kiệm ròng của tháng
// trong báo cáo; chuyển tiền vào TK Siêu lãi MB (SAVINGS) không tính là tiết kiệm.
check('tiết kiệm tháng tính theo fundFlow (+IN / −OUT), không cộng chuyển sang Siêu lãi MB', () => {
  const walletById = new Map(prodWallets.map(w => [w.id, w]));
  const incomeToFund = { type: TransactionType.INCOME, fundFlow: 'IN', amount: 5000000 };
  assert.equal(savingsContribution(incomeToFund, walletById), 5000000);
  const fundDeposit = { type: TransactionType.TRANSFER, fundFlow: 'IN', amount: 2000000, fundOnly: true };
  assert.equal(savingsContribution(fundDeposit, walletById), 2000000);
  const fundWithdraw = { type: TransactionType.EXPENSE, fundFlow: 'OUT', amount: 3000000 };
  assert.equal(savingsContribution(fundWithdraw, walletById), -3000000, 'tiền rút khỏi quỹ phải trừ khỏi tiết kiệm ròng tháng');
  const toSieuLai = { type: TransactionType.TRANSFER, walletId: 'w-mb', toWalletId: 'w-sieulai', amount: 35000000 };
  assert.equal(savingsContribution(toSieuLai, walletById), 0, 'chuyển tiền bán máy vào Siêu lãi MB không tính là tiết kiệm');
});

// 11. Mọi đường chọn ví trong form giao dịch đều loại ví quỹ — kể cả khi
// dữ liệu cũ còn chứa nó: nguồn tiền Thu nhập / Chi tiêu / Chuyển-Trả và ví
// đích chuyển khoản (kể cả mục đích "gửi tiết kiệm" suy từ ghi chú, đích
// phải là Siêu lãi MB chứ không phải ví quỹ đã nghỉ hưu).
check('mọi dropdown chọn ví đều loại ví quỹ', () => {
  const legacy = [...prodWallets, wallet('w-saving', 'Quỹ Tiết Kiệm Chung', WalletType.SAVINGS, 0)];
  for (const type of [TransactionType.EXPENSE, TransactionType.INCOME, TransactionType.TRANSFER]) {
    assert.equal(sourceWallets(legacy, type).some(w => w.id === 'w-saving'), false, `sourceWallets ${type} không chứa ví quỹ`);
  }
  const savingPair = transferPair(legacy, 'saving', 'w-mb', 'gửi tiết kiệm');
  assert.notEqual(savingPair.toWalletId, 'w-saving', 'đích gửi tiết kiệm không phải ví quỹ');
  assert.equal(savingPair.toWalletId, 'w-sieulai', 'đích gửi tiết kiệm là Siêu lãi MB');
  assert.notEqual(savingPair.walletId, 'w-saving', 'nguồn chuyển không phải ví quỹ');
  const internalPair = transferPair(legacy, 'internal', 'w-mb', '');
  assert.notEqual(internalPair.walletId, 'w-saving');
  assert.notEqual(internalPair.toWalletId, 'w-saving');
});

console.log(`\n${passed} nhóm kiểm tra mô hình tiền đã PASS.`);
