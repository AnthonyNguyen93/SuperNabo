// Test tự động cho lỗi tìm được ở đợt 8 (KB36: xóa giao dịch bán máy không
// gỡ lãi đã chốt).
// Chạy bằng `node scripts/test-batch8-fixes.cjs` (sau `npm ci` để có typescript).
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

const { WalletType, TransactionType, Member } = load('src/types/index.ts');
const { planPhoneDeletion } = load('src/lib/utils/phoneLedger.ts');
const { phoneNetProfit, summarizeTrades, validTrade } = load('src/lib/utils/phoneNotebook.ts');

let failed = 0;
function check(name, fn) {
  try { fn(); console.log('PASS ' + name); }
  catch (error) { failed++; console.log('FAIL ' + name + '\n  ' + error.message); }
}

// Máy đã bán: mua 10tr, bán 12tr, lãi 2tr đã chốt (có giao dịch bán + lãi).
function soldPhone() {
  return { id: 'ph1', brand: '', model: 'KB36 Test', version: '', condition: '', card: 'Tài khoản MB',
    notes: '', sold: '2026-12-07', activated: '', purchased: '2026-12-07', cost: 10000000, fees: 0, sale: 12000000,
    cashback: 0, purchaseWalletId: 'w-mb', saleWalletId: 'w-mb', linkedTransactionId: 'phone:ph1:purchase',
    saleTransactionId: 'phone:ph1:sale', profitTransactionId: 'phone:ph1:profit', status: 'sold' };
}
function saleTx() {
  return { id: 'phone:ph1:sale', type: TransactionType.INCOME, amount: 12000000, date: '2026-12-07',
    walletId: 'w-mb', flowType: 'RESALE', phoneTradeId: 'ph1', phoneTradeRole: 'sale',
    member: Member.FAMILY, source: 'MANUAL', note: 'Bán máy · KB36 Test', createdAt: '', updatedAt: '' };
}
function profitTx() {
  return { id: 'phone:ph1:profit', type: TransactionType.INCOME, amount: 2000000, date: '2026-12-07',
    walletId: 'w-mb', flowType: 'FAMILY', phoneTradeId: 'ph1', phoneTradeRole: 'profit',
    member: Member.FAMILY, source: 'MANUAL', note: 'Lãi Sổ máy · KB36 Test', createdAt: '', updatedAt: '' };
}

// KB36: xóa giao dịch bán phải gỡ lãi đã chốt — máy về trạng thái chưa bán,
// lãi ròng tháng về 0, giao dịch bán + giao dịch lãi đều bị xóa theo.
check('KB36: xóa giao dịch bán gỡ lãi đã chốt và trạng thái đã bán', () => {
  const phone = soldPhone();
  assert.equal(phoneNetProfit(phone), 2000000, 'máy chưa xóa phải lãi 2tr');
  const { ids, phone: next } = planPhoneDeletion(phone, [saleTx(), profitTx()], saleTx());
  assert.ok(next, 'phải trả về bản ghi máy đã cập nhật');
  assert.equal(next.status, 'holding', 'máy phải về trạng thái chưa bán');
  assert.equal(next.sale, 0, 'giá bán phải về 0');
  assert.equal(next.sold, '', 'ngày bán phải trống');
  assert.equal(next.saleWalletId, undefined, 'phải gỡ ví nhận tiền bán');
  assert.equal(next.saleTransactionId, undefined, 'phải gỡ liên kết giao dịch bán');
  assert.equal(next.profitTransactionId, undefined, 'phải gỡ liên kết lãi đã chốt');
  assert.equal(phoneNetProfit(next), 0, 'lãi máy phải về 0');
  assert.ok(validTrade(next), 'bản ghi máy sau khi gỡ bán phải hợp lệ');
  const summary = summarizeTrades([next], '2026-12');
  assert.equal(summary.soldCount, 0, 'tháng không còn máy đã bán');
  assert.equal(summary.profit, 0, 'lãi ròng tháng phải về 0');
  assert.ok(ids.has('phone:ph1:sale'), 'phải xóa giao dịch bán');
  assert.ok(ids.has('phone:ph1:profit'), 'phải xóa giao dịch lãi đã chốt');
});

// Hồi quy: xóa giao dịch mua không động vào trạng thái đã bán.
check('KB36: xóa giao dịch mua không gỡ trạng thái đã bán', () => {
  const phone = soldPhone();
  const buyTx = { id: 'phone:ph1:purchase', type: TransactionType.EXPENSE, amount: 10000000,
    date: '2026-12-07', walletId: 'w-mb', flowType: 'RESALE', phoneTradeId: 'ph1',
    phoneTradeRole: 'purchase', member: Member.FAMILY, source: 'MANUAL', note: 'Mua máy · KB36 Test',
    createdAt: '', updatedAt: '' };
  const { phone: next } = planPhoneDeletion(phone, [buyTx, saleTx()], buyTx);
  assert.equal(next.status, 'sold', 'xóa giao dịch mua không được đổi trạng thái bán');
  assert.equal(phoneNetProfit(next), 2000000, 'lãi vẫn giữ 2tr khi chỉ xóa giao dịch mua');
});

if (failed) { console.log(`\n${failed} nhóm FAIL`); process.exit(1); }
console.log('\n2 nhóm PASS');
