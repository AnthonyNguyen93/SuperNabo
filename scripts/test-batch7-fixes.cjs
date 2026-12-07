// Test tự động cho 2 điểm nhỏ tìm được ở đợt 7 (KB33 nguồn tiền mua thiếu
// Ví Tiền Mặt, KB35 hộp xóa ví không ghi số giao dịch).
// Chạy bằng `node scripts/test-batch7-fixes.cjs` (sau `npm ci` để có typescript).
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

const { WalletType, TransactionType } = load('src/types/index.ts');
const { planPhoneLedger } = load('src/lib/utils/phoneLedger.ts');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

// KB33: nguồn tiền mua máy phải có Ví Tiền Mặt như bên bán (bán đã có CASH).
// Trước đây purchaseWallets chỉ có CHECKING + CREDIT nên mua bằng tiền mặt
// không ghi đúng nguồn được.
check('KB33: nguồn tiền mua máy gồm cả Ví Tiền Mặt', () => {
  const src = fs.readFileSync(path.resolve('src/components/settings/PhoneTradeForm.tsx'), 'utf8');
  const line = src.split('\n').find(l => l.includes('purchaseWallets = wallets.filter'));
  assert.ok(line, 'không tìm thấy purchaseWallets');
  assert.ok(line.includes('WalletType.CASH'), 'purchaseWallets thiếu WalletType.CASH');
  assert.ok(line.includes('WalletType.CHECKING') && line.includes('WalletType.CREDIT'), 'purchaseWallets mất CHECKING/CREDIT');
});
// KB33 vòng 2: chỉ thêm CASH vào ô chọn chưa đủ — đường lưu máy
// (planPhoneLedger) cũng chặn ví tiền mặt ("Mua máy: chọn ví đang sử dụng.").
// Mua bằng tiền mặt phải lưu được và ghi giao dịch mua trừ đúng ví tiền mặt.
check('KB33: lưu máy mua bằng Ví Tiền Mặt không bị chặn', () => {
  const cash = { id: 'w-cash', name: 'Ví Tiền Mặt', type: WalletType.CASH, balance: 0 };
  const phone = { id: 'ph1', brand: '', model: 'KB33 Test', version: '', condition: '', card: 'Ví Tiền Mặt',
    notes: '', sold: '', activated: '', purchased: '2026-12-07', cost: 8000000, fees: 0, sale: 0,
    cashback: 0, purchaseWalletId: 'w-cash', status: 'arriving' };
  const { phone: plan, writes } = planPhoneLedger(phone, [cash], [], '2026-12-07T04:00:00.000Z');
  assert.ok(plan.linkedTransactionId, 'máy mua bằng tiền mặt không liên kết giao dịch mua');
  assert.equal(writes.length, 1);
  assert.equal(writes[0].type, TransactionType.EXPENSE);
  assert.equal(writes[0].walletId, 'w-cash');
  assert.equal(writes[0].amount, 8000000);
  assert.equal(writes[0].date, '2026-12-07');
});

// KB35: hộp xóa ví phải ghi số giao dịch sẽ bị xóa cùng ví (như hộp xóa
// danh mục/thành viên đã ghi), đếm cả giao dịch đi và đến (store xóa cả 2 chiều).
check('KB35: hộp xóa ví ghi số giao dịch sẽ bị xóa cùng ví', () => {
  const src = fs.readFileSync(path.resolve('src/components/wallets/WalletList.tsx'), 'utf8');
  assert.ok(src.includes('Ví đang có ${usedBy} giao dịch'), 'hộp xóa ví chưa ghi số giao dịch');
  assert.ok(src.includes('tx.walletId === deletingWallet.id || tx.toWalletId === deletingWallet.id'),
    'số giao dịch chưa đếm cả 2 chiều (đi và đến)');
  assert.ok(src.includes('Ví chưa có giao dịch nào.'), 'thiếu nhánh ví không có giao dịch');
});

console.log(`\n${passed} nhóm PASS`);
