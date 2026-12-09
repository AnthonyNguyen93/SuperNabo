// Test tự động cho parser thư tạo mã rút tiền ATM của MB (mbebanking@mbbank.com.vn).
// Chạy bằng `node scripts/test-mb-atm-code-mail.cjs` (sau `npm ci`).
// Chỉ dùng dữ liệu giả + 1 thư tạo mã thật đã nhận (08/12/2026), không chạm production.
// Fixture lấy từ thư thật (tiêu đề, nhãn, số tài khoản, số tiền, ngày giờ đều
// đúng như thư MB gửi); mã rút tiền thật đã đổi thành "000000" vì parser không
// dùng mã đó, và không lưu mã thật trong repo.
//
// Vì sao cần parser riêng: tạo mã xong thường là sẽ rút tiền (không ai tạo mã
// cho vui) nên thư này phải ghi thành giao dịch rút tiền (TRANSFER MB → Ví
// Tiền Mặt). Parser thường tuy cũng đọc được thư này nhưng lấy ghi chú xấu
// ("ATM MB thanh cong") và có thể lấy nhầm số (mã rút tiền, số điện thoại
// người nhận) làm số tài khoản. Parser riêng cho ghi chú sạch và khớp đúng
// tài khoản trích nợ.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// --- Nạp module TypeScript (giống test-mb-card-mail.cjs), với CloudDbManager
// + PushNotificationManager giả lập bằng bộ nhớ trong RAM để ingestBankAlert
// chạy được mà không chạm file/Redis thật. ---
const db = { data: null };
const cloudDbMock = {
  CloudDbManager: {
    getFamilyData: async () => db.data,
    updateFamilyData: async (familyCode, update) => {
      const { data, result } = update(db.data);
      if (data) db.data = data;
      return result;
    },
  },
};
const pushMock = { PushNotificationManager: { sendFamilyPush: async () => {} } };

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
    if (resolved.endsWith(`${path.sep}cloudDb.ts`)) return cloudDbMock;
    if (resolved.endsWith(`${path.sep}pushManager.ts`)) return pushMock;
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

const { parseBankAlertWithReason } = load('src/lib/email-parsers/index.ts');
const { ingestBankAlert, GMAIL_PARSER_VERSION } = load('src/lib/server/bankIngest.ts');
const { WalletType, TransactionType } = load('src/types/index.ts');

assert.equal(GMAIL_PARSER_VERSION, 5, 'GMAIL_PARSER_VERSION phải là 5 sau khi sửa parser thư tạo mã rút tiền ATM');

// --- Fixture: thư tạo mã rút tiền thật 08/12/2026 (mã rút tiền đã đổi thành 000000) ---
const CODE_MAIL_SUBJECT = 'Giao dich tao ma rut tien tai ATM MB thanh cong';
const CODE_MAIL_BODY = [
  'Cảm ơn Quý khách đã sử dụng dịch vụ MB eBanking.',
  'MB xin thông báo giao dịch của Quý khách đã được thực hiện như sau:',
  'Ngày, giờ giao dịch',
  '08-12-2026 15:38:04',
  'Loại giao dịch',
  'Tạo mã rút tiền',
  'Mã rút tiền',
  '000000',
  'Số điện thoại người nhận',
  '0889082668',
  'Số tham chiếu',
  'CB0003a32a6a',
  'Tài khoản trích nợ',
  'NGUYEN THANH NAM -0889082668 (VND)',
  'Số tiền giao dịch',
  '(VND) 3,000,000',
  'Tình trạng',
  'Giao dịch thành công',
  'Mã rút tiền được sử dụng để rút tiền tại các ATM của MB.',
].join('\n');

function seedFamily() {
  db.data = {
    wallets: [
      { id: 'w-mb', name: 'Tài khoản MB', type: WalletType.CHECKING, balance: 6616682, initialBalance: 6616682, currency: 'VND', bankId: 'MB', accountNumber: '0889082668', color: '#fff', icon: 'x', isArchived: false, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
      { id: 'w-cash', name: 'Ví Tiền Mặt', type: WalletType.CASH, balance: 0, initialBalance: 0, currency: 'VND', color: '#fff', icon: 'x', isArchived: false, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
    ],
    transactions: [],
    categories: [{ id: 'cat-other-exp', name: 'Chi tiêu khác', type: TransactionType.EXPENSE, color: '#888', icon: 'x', isDefault: true }],
    bankAutomation: {},
  };
}

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log(`ok - ${name}`);
}

(async () => {
  // 1. Parser đọc đúng thư tạo mã: tài khoản 2668, ghi nợ 3.000.000đ, rút tiền mặt.
  await check('đọc đúng thư tạo mã rút tiền ATM MB thật', () => {
    const result = parseBankAlertWithReason({
      subject: CODE_MAIL_SUBJECT,
      plainText: CODE_MAIL_BODY,
      bankCode: 'MB',
      receivedAt: new Date('2026-12-08T15:56:03+07:00'),
    });
    assert.ok(result.alert, `phải đọc được thư, nhận được: ${JSON.stringify(result)}`);
    assert.equal(result.alert.bankCode, 'MB');
    assert.equal(result.alert.last4, '2668', 'phải lấy 4 số cuối tài khoản trích nợ, không lấy mã rút tiền hay số điện thoại');
    assert.equal(result.alert.walletType, WalletType.CHECKING);
    assert.equal(result.alert.direction, 'DEBIT');
    assert.equal(result.alert.amount, 3000000);
    assert.equal(result.alert.currency, 'VND');
    assert.equal(result.alert.isAtmWithdrawal, true);
    assert.equal(result.alert.merchantOrNote, 'Tạo mã rút tiền ATM MB');
    assert.equal(result.alert.occurredAt, '2026-12-08T08:38:04.000Z', 'ngày giao dịch trong thư, không dùng giờ thư đến');
  });

  // 2. Ingest ghi thành TRANSFER MB → Ví Tiền Mặt, số dư đổi đúng.
  await check('ingest ghi TRANSFER MB → Ví Tiền Mặt 3.000.000đ', async () => {
    seedFamily();
    const parsed = parseBankAlertWithReason({
      subject: CODE_MAIL_SUBJECT, plainText: CODE_MAIL_BODY, bankCode: 'MB',
      receivedAt: new Date('2026-12-08T15:56:03+07:00'),
    });
    const res = await ingestBankAlert('FAMILY', {
      receipt: { externalId: 'gmail:atm-code-1', keys: ['gmail:atm-code-1'] },
      alert: parsed.alert, source: 'PARSER_EMAIL', mode: 'manual',
    });
    assert.equal(res.status, 'success');
    assert.equal(res.tx.type, TransactionType.TRANSFER);
    assert.equal(res.tx.walletId, 'w-mb');
    assert.equal(res.tx.toWalletId, 'w-cash');
    assert.equal(res.tx.amount, 3000000);
    assert.equal(res.tx.date, '2026-12-08');
    assert.equal(db.data.wallets.find(w => w.id === 'w-mb').balance, 3616682);
    assert.equal(db.data.wallets.find(w => w.id === 'w-cash').balance, 3000000);
    assert.equal(db.data.transactions.length, 1);
  });

  // 3. Tạo mã 2 lần cùng ngày cùng số tiền (hệ thống chậm): thư thứ hai bị
  // trùng, không ghi giao dịch thứ hai để khỏi tính trùng tiền.
  await check('tạo mã 2 lần cùng ngày cùng số tiền thì thư sau bị trùng', async () => {
    seedFamily();
    const parsed = parseBankAlertWithReason({
      subject: CODE_MAIL_SUBJECT, plainText: CODE_MAIL_BODY, bankCode: 'MB',
      receivedAt: new Date('2026-12-08T15:56:03+07:00'),
    });
    const first = await ingestBankAlert('FAMILY', {
      receipt: { externalId: 'gmail:atm-code-1', keys: ['gmail:atm-code-1'] },
      alert: parsed.alert, source: 'PARSER_EMAIL', mode: 'manual',
    });
    assert.equal(first.status, 'success');
    const second = await ingestBankAlert('FAMILY', {
      receipt: { externalId: 'gmail:atm-code-2', keys: ['gmail:atm-code-2'] },
      alert: parsed.alert, source: 'PARSER_EMAIL', mode: 'manual',
    });
    assert.equal(second.status, 'duplicate', 'thư tạo mã thứ hai cùng ngày cùng số tiền phải bị trùng');
    assert.equal(db.data.transactions.length, 1, 'chỉ có 1 giao dịch rút tiền');
    assert.equal(db.data.wallets.find(w => w.id === 'w-cash').balance, 3000000);
  });

  // 4. Thư rút tiền ATM thường (không phải thư tạo mã) không đi qua parser
  // tạo mã — parser thường vẫn đọc được thành rút tiền mặt như trước.
  await check('thư rút tiền ATM thường vẫn đọc bằng parser thường', () => {
    const body = [
      'MB xin thông báo giao dịch của Quý khách đã được thực hiện như sau:',
      'Ngày, giờ giao dịch',
      '09-12-2026 09:00:00',
      'Loại giao dịch',
      'Rút tiền mặt tại ATM',
      'Tài khoản trích nợ',
      'NGUYEN THANH NAM -0889082668 (VND)',
      'Số tiền giao dịch',
      '(VND) 2,000,000',
      'Tình trạng',
      'Giao dịch thành công',
    ].join('\n');
    const result = parseBankAlertWithReason({
      subject: 'Giao dich rut tien tai ATM MB thanh cong',
      plainText: body, bankCode: 'MB',
      receivedAt: new Date('2026-12-09T09:05:00+07:00'),
    });
    assert.ok(result.alert, `parser thường phải đọc được thư rút tiền ATM, nhận được: ${JSON.stringify(result)}`);
    assert.equal(result.alert.last4, '2668');
    assert.equal(result.alert.direction, 'DEBIT');
    assert.equal(result.alert.amount, 2000000);
    assert.equal(result.alert.isAtmWithdrawal, true);
    assert.notEqual(result.alert.merchantOrNote, 'Tạo mã rút tiền ATM MB', 'không phải thư tạo mã thì ghi chú không được là tạo mã');
  });

  // 5. Thư tạo mã của ngân hàng khác (không phải MB) không được xử lý bằng
  // parser tạo mã MB.
  await check('thư tạo mã không phải MB thì không dùng parser MB', () => {
    const result = parseBankAlertWithReason({
      subject: CODE_MAIL_SUBJECT, plainText: CODE_MAIL_BODY, bankCode: 'VIB',
      receivedAt: new Date('2026-12-08T15:56:03+07:00'),
    });
    if (result.alert) {
      assert.notEqual(result.alert.bankCode, 'MB');
      assert.notEqual(result.alert.merchantOrNote, 'Tạo mã rút tiền ATM MB');
    }
  });

  console.log(`\n${passed} nhóm kiểm tra parser thư tạo mã rút tiền ATM đã PASS.`);
})().catch(error => { console.error(error); process.exit(1); });
