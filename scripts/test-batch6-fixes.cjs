// Test tự động cho đợt 6 vòng test-fix (KB27 banner cảnh báo nợ thẻ khác,
// KB30 xóa thành viên dùng hộp xác nhận trong app).
// Chạy bằng `node scripts/test-batch6-fixes.cjs` (sau `npm ci` để có typescript).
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

const { WalletType } = load('src/types/index.ts');
const { getBestCreditCardForToday } = load('src/lib/utils/formatters.ts');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

// Ngày test: 07/12/2026 (giống đợt 6 trên production).
const now = new Date('2026-12-07T03:00:00+07:00');
const vib = { id: 'w-vib', name: 'VIB MAX', type: WalletType.CREDIT, balance: 0, creditLimit: 165000000, statementDay: 1, dueDay: 25 };
const vpbank = { id: 'w-vp4992', name: 'VPBank Mastercard •4992', type: WalletType.CREDIT, balance: -200000, creditLimit: 100000000, statementDay: 26, dueDay: 21 };

// KB27: thẻ gợi ý (VIB, miễn lãi dài nhất) không nợ nhưng thẻ khác đang nợ
// thì banner phải cảnh báo thẻ nợ đó, không được ghi "Không có khoản phải trả".
check('KB27: thẻ gợi ý không nợ nhưng thẻ khác nợ thì debtAlert chỉ đúng thẻ nợ', () => {
  const rec = getBestCreditCardForToday([vib, vpbank], now, []);
  assert.equal(rec.bestCard.id, 'w-vib');
  assert.equal(rec.hasAmountOwed, false);
  assert.equal(rec.debtAlert.cardName, 'VPBank Mastercard •4992');
  assert.equal(rec.debtAlert.amount, 200000);
  assert.equal(rec.debtAlert.dueDateFormatted, '21/12/2026');
});
check('KB27: không thẻ nào nợ thì không có debtAlert', () => {
  const rec = getBestCreditCardForToday([{ ...vib }, { ...vpbank, balance: 0 }], now, []);
  assert.equal(rec.hasAmountOwed, false);
  assert.equal(rec.debtAlert, null);
});
check('KB27: chính thẻ gợi ý đang nợ thì không cần debtAlert (banner đã hiện hạn trả của nó)', () => {
  const rec = getBestCreditCardForToday([{ ...vib, balance: -500000 }, { ...vpbank, balance: 0 }], now, []);
  assert.equal(rec.bestCard.id, 'w-vib');
  assert.equal(rec.hasAmountOwed, true);
  assert.equal(rec.debtAlert, null);
});
check('KB27: nhiều thẻ nợ thì debtAlert lấy thẻ gần hạn trả nhất', () => {
  const mb = { id: 'w-mb4433', name: 'MB Mastercard •4433', type: WalletType.CREDIT, balance: -100000, creditLimit: 100000000, statementDay: 10, dueDay: 25 };
  // VIB gợi ý (49 ngày miễn lãi), •4992 nợ hạn 21/12, •4433 nợ hạn 25/12.
  const rec = getBestCreditCardForToday([vib, vpbank, mb], now, []);
  assert.equal(rec.debtAlert.cardName, 'VPBank Mastercard •4992');
  assert.equal(rec.debtAlert.amount, 200000);
});

// KB30: nút xóa thành viên không còn dùng window.confirm (trình duyệt nhúng
// tự đóng nên bấm xóa không có tác dụng). Kiểm tra mã nguồn SettingsView.
check('KB30: SettingsView không còn window.confirm ở nút xóa thành viên', () => {
  const src = fs.readFileSync(path.resolve('src/components/settings/SettingsView.tsx'), 'utf8');
  assert.ok(!src.includes('confirm(`Bạn có chắc muốn xóa thành viên'), 'vẫn còn window.confirm xóa thành viên');
  assert.ok(src.includes('setMemberToDelete(mem)'), 'nút xóa thành viên chưa mở hộp xác nhận trong app');
  assert.ok(src.includes('memberToDelete') && src.includes('Xóa thành viên'), 'chưa có hộp ConfirmDialog xóa thành viên');
  // Chỉ còn nhắc tới window.confirm trong comment giải thích ConfirmDialog.
  const calls = src.split('\n').filter(line => !line.trim().startsWith('//') && line.includes('window.confirm'));
  assert.equal(calls.length, 0, 'SettingsView vẫn còn lời gọi window.confirm');
});

console.log(`\n${passed} nhóm PASS`);
