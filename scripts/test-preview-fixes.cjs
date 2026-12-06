// Test tự động cho 4 lỗi còn lại sau khi kiểm chứng preview PR #11 (07/12/2026).
// 1. Banner "Hôm nay nên quẹt" vẫn hiện hạn trả cho thẻ nợ 0 (KB3, mặt hiển thị khác).
// 2. Trang Tổng quan hiện Hộp Chờ 2 lần.
// 3. Biểu đồ xu hướng hiện khung trống khi không có giao dịch 6 tháng.
// 4. Ô Số tiền lặng lẽ lược dấu phẩy: gõ "1,5" thành "15" không cảnh báo.
// Chạy bằng `node scripts/test-preview-fixes.cjs` (sau `npm ci`).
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

const { getBestCreditCardForToday } = load('src/lib/utils/formatters.ts');
const { validVndExpression } = load('src/lib/utils/vndInput.ts');
const { WalletType } = load('src/types/index.ts');

const card = (overrides) => ({
  id: 'card', name: 'Thẻ test', type: WalletType.CREDIT, owner: 'HUSBAND',
  balance: 0, currency: 'VND', creditLimit: 100_000_000, statementDay: 20, dueDay: 5, isArchived: false,
  ...overrides,
});
// 07/12/2026: chưa qua ngày chốt 20/12 nên lý do gợi ý đi nhánh "Hạn trả dự kiến".
const now = new Date('2026-12-07T01:00:00+07:00');

// --- 1. Banner gợi ý: thẻ nợ 0 không được hiện hạn trả ---
{
  const vpbankZero = card({ id: 'vpbank', name: 'Thẻ Tín Dụng VPBank',
    creditDetails: { statement: { period: '2026-11', dueDate: '2027-01-05', amount: 0, paid: 0 } } });
  const recZero = getBestCreditCardForToday([vpbankZero], now, []);
  assert.ok(recZero, 'vẫn gợi ý thẻ nợ 0 để quẹt (chỉ ẩn hạn trả, không bỏ gợi ý)');
  assert.equal(recZero.hasAmountOwed, false, 'VPBank nợ 0đ thì hasAmountOwed = false');
  assert.ok(!recZero.reason.includes('Hạn trả'), `lý do gợi ý không được nhắc hạn trả, nhận được: ${recZero.reason}`);
  assert.ok(recZero.reason.startsWith('Không có khoản phải trả'), `lý do gợi ý phải là "Không có khoản phải trả", nhận được: ${recZero.reason}`);

  const owing = card({ id: 'vpbank', name: 'Thẻ Tín Dụng VPBank', balance: -1_000_000,
    creditDetails: { statement: { period: '2026-11', dueDate: '2026-12-03', amount: 3_000_000, paid: 1_000_000 } } });
  const recOwing = getBestCreditCardForToday([owing], now, []);
  assert.equal(recOwing.hasAmountOwed, true, 'thẻ còn nợ/sao kê thì hasAmountOwed = true');
  assert.ok(recOwing.reason.includes('Hạn trả dự kiến 05/01/2027'),
    `thẻ còn nợ vẫn hiện hạn trả dự kiến, nhận được: ${recOwing.reason}`);

  const widget = fs.readFileSync('src/components/dashboard/CreditCardWidget.tsx', 'utf8');
  assert.ok(widget.includes('hasAmountOwed'), 'banner Tổng quan phải phân biệt thẻ nợ 0 (hasAmountOwed)');
  assert.ok(!widget.includes('(hạn trả: {bestCardRec.dueDateFormatted})'),
    'banner không được hiện hạn trả vô điều kiện nữa');
  console.log('PASS 1: banner "Hôm nay nên quẹt" ẩn hạn trả với thẻ nợ 0, vẫn hiện khi còn nợ');
}

// --- 2. Trang Tổng quan chỉ còn 1 Hộp Chờ (khối BankTriageInbox) ---
{
  const page = fs.readFileSync('src/app/page.tsx', 'utf8');
  assert.ok(!page.includes('href="#hop-cho"'), 'bỏ link "Hộp Chờ Xác Nhận" ở đầu trang Tổng quan');
  assert.ok(!page.includes('Hộp Chờ Xác Nhận'), 'page.tsx không còn nhắc Hộp Chờ lần thứ hai');
  assert.ok(page.includes('BankTriageInbox'), 'khối Hộp Chờ đầy đủ (BankTriageInbox) vẫn còn');
  console.log('PASS 2: Tổng quan chỉ còn 1 Hộp Chờ duy nhất');
}

// --- 3. Biểu đồ xu hướng: không dữ liệu thì ẩn hẳn, không để khung trống ---
{
  const chart = fs.readFileSync('src/components/dashboard/CashflowTrendChart.tsx', 'utf8');
  assert.ok(chart.includes('if (isEmpty) return null;'), 'không có giao dịch 6 tháng thì component trả về null');
  assert.ok(!chart.includes('Chưa có giao dịch trong 6 tháng'), 'không còn khung trống + dòng chú thích');
  console.log('PASS 3: biểu đồ xu hướng ẩn hẳn khi không có dữ liệu');
}

// --- 4. Ô Số tiền: "1,5" / "1.5" không hợp lệ, không được lặng lẽ thành 15 ---
{
  assert.equal(validVndExpression('1,5'), false, '"1,5" không phải số nguyên VND hợp lệ');
  assert.equal(validVndExpression('1.5'), false, '"1.5" không phải số nguyên VND hợp lệ');
  assert.equal(validVndExpression('1.500.000'), true, '"1.500.000" vẫn hợp lệ (dấu chấm phân cách hàng nghìn)');
  assert.equal(validVndExpression('1,500,000'), true, '"1,500,000" vẫn hợp lệ (dấu phẩy phân cách hàng nghìn)');
  const form = fs.readFileSync('src/components/transactions/TransactionFormModal.tsx', 'utf8');
  assert.ok(!form.includes("replace(/,/g, '')"), 'form không được tự lược dấu phẩy trong ô Số tiền');
  assert.ok(!form.includes("event.key === ','"), 'không chặn phím phẩy rồi nuốt mất cảnh báo');
  assert.ok(form.includes('Nhập số nguyên VND'), 'form vẫn hiện lỗi "Nhập số nguyên VND" dưới ô Số tiền khi nhập sai');
  console.log('PASS 4: "1,5" giữ nguyên và báo lỗi ngay, không tự biến thành 15');
}

console.log('ALL PASS: test-preview-fixes');
