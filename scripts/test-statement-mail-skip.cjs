// Test tự động: thư sao kê ngân hàng phải bị bỏ qua hẳn (không ghi giao
// dịch, không vào Hộp Chờ), trong khi thư biến động thật vẫn đọc bình thường.
// Bối cảnh: sao kê BIDV/VPBank từng bị parser bóc từng dòng thành giao dịch
// rác trên ví của Hà. Chạy bằng `node scripts/test-statement-mail-skip.cjs`.
// Toàn bộ fixture là dữ liệu giả, không chạm production.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// --- Nạp module TypeScript giống test-mb-card-mail.cjs, CloudDbManager giả
// lập bằng bộ nhớ trong RAM để ingestBankAlert chạy không chạm file/Redis. ---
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

const { parseBankAlertWithReason, isStatementMail } = load('src/lib/email-parsers/index.ts');
const { ingestBankAlert, gmailReceipt, GMAIL_PARSER_VERSION } = load('src/lib/server/bankIngest.ts');
const { WalletType, TransactionType } = load('src/types/index.ts');

assert.equal(GMAIL_PARSER_VERSION, 6, 'GMAIL_PARSER_VERSION phải là 6 sau khi thêm bỏ qua thư sao kê');

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log(`ok - ${name}`);
}

const receivedAt = new Date('2026-12-12T09:00:00+07:00');

(async () => {
  // 1. Sao kê thẻ BIDV (người gửi saokethebidv, tiêu đề có "Sao kê"): bỏ qua.
  await check('sao kê BIDV bị bỏ qua theo người gửi + tiêu đề', () => {
    const result = parseBankAlertWithReason({
      bankCode: 'BIDV',
      sender: 'saokethebidv@bidv.com.vn',
      subject: 'Sao kê thẻ tín dụng BIDV tháng 12/2026',
      plainText: 'Kính gửi Quý khách,\nBIDV xin gửi sao kê thẻ tín dụng kỳ này as below:\n'
        + 'Tài khoản 0123456789\nSố tiền giao dịch 550,000 VND\nNội dung Mua sam\n'
        + 'Tổng dư nợ cuối kỳ 2,000,000 VND',
      receivedAt,
    });
    assert.equal(result.alert, undefined);
    assert.equal(result.skip, true);
    assert.equal(result.skipKind, 'statement');
  });

  // 2. Sao kê VPBank (tiêu đề "Sao kê thẻ tín dụng...", thân thư có /Download).
  await check('sao kê VPBank bị bỏ qua theo tiêu đề', () => {
    const result = parseBankAlertWithReason({
      bankCode: 'VPBANK',
      sender: 'customercare@care.vpb.com.vn',
      subject: 'Sao kê thẻ tín dụng - MC S REWARDS CREDIT',
      plainText: 'Sao kê hàng tháng / Monthly Statement.\nKính chào Quý Khách hàng,\n'
        + 'Thẻ tín dụng *2450\nGiá trị giao dịch 980,000 VND\n/Download',
      receivedAt,
    });
    assert.equal(result.alert, undefined);
    assert.equal(result.skip, true);
    assert.equal(result.skipKind, 'statement');
  });

  // 3. Tiêu đề không dấu / tiếng Anh vẫn nhận diện được sao kê.
  await check('tiêu đề sao kê không dấu và tiếng Anh bị bỏ qua', () => {
    assert.equal(isStatementMail('Sao ke the tin dung thang 12', 'x@bidv.com.vn'), true);
    assert.equal(isStatementMail('Your Monthly Statement is ready', 'x@hsbc.com.vn'), true);
    assert.equal(isStatementMail('E-Statement - December 2026', 'x@vib.com.vn'), true);
    assert.equal(isStatementMail('Thong bao giao dich thanh cong', 'mbebanking@mbbank.com.vn'), false);
    assert.equal(isStatementMail('Thông báo thông tin giao dịch thẻ', 'mbcard@mbbank.com.vn'), false);
  });

  // 4. Thư chuyển tiền MB thật vẫn đọc bình thường.
  await check('thư chuyển tiền MB thật vẫn đọc được', () => {
    const result = parseBankAlertWithReason({
      bankCode: 'MB',
      sender: 'mbebanking@mbbank.com.vn',
      subject: 'Thong bao giao dich thanh cong',
      plainText: 'MB xin thông báo giao dịch thành công.\n'
        + 'Tài khoản trích nợ 0889082668\nSố tiền giao dịch (VND) 50,000\n'
        + 'Ngày, giờ giao dịch 12-12-2026 08:30:00\nNội dung Chuyen tien an sang',
      receivedAt,
    });
    assert.ok(result.alert, `phải đọc được thư, nhận được: ${JSON.stringify(result)}`);
    assert.equal(result.alert.amount, 50000);
    assert.equal(result.alert.direction, 'DEBIT');
    assert.equal(result.alert.last4, '2668');
  });

  // 5. Thư thẻ MB hoàn hạn mức do thanh toán sao kê: KHÔNG bị chặn oan,
  // vẫn đọc và đánh dấu chờ xem lại như trước.
  await check('thư thẻ MB thanh toán sao kê không bị bỏ qua oan', () => {
    const result = parseBankAlertWithReason({
      bankCode: 'MB',
      sender: 'mbcard@mbbank.com.vn',
      subject: 'Thông báo thông tin giao dịch thẻ',
      plainText: 'Kính gửi: Quý khách,\nMB xin thông báo thông tin giao dịch thẻ như sau:\n'
        + 'Thông tin thẻ 472615....1374\nHạn mức tín dụng còn lại 90,000,000 VND\n'
        + 'Giao dịch gần nhất +1,000,000 VND\nNgày, giờ giao dịch 12/12/2026 10:00:00\n'
        + 'Nội dung Hoàn hạn mức do thanh toán sao kê',
      receivedAt,
    });
    assert.ok(result.alert, `phải đọc được thư, nhận được: ${JSON.stringify(result)}`);
    assert.equal(result.alert.direction, 'CREDIT');
    assert.equal(result.alert.amount, 1000000);
    assert.ok(result.alert.reviewReason, 'vẫn phải đánh dấu chờ xem lại');
  });

  // 6. Thư biến động số dư VPBank có nhắc "sao kê" ở chân thư vẫn đọc được
  // (chỉ chặn theo người gửi/tiêu đề, không chặn theo nội dung).
  await check('thư biến động VPBank nhắc sao kê ở chân thư vẫn đọc được', () => {
    const result = parseBankAlertWithReason({
      bankCode: 'VPBANK',
      sender: 'customercare@care.vpb.com.vn',
      subject: 'VPBank xin thong bao bien dong so du The tin dung cua Quy khach',
      plainText: 'BIẾN ĐỘNG SỐ DƯ\nThẻ tín dụng VPBank *2450\n'
        + 'Giá trị giao dịch -120,000 VND\nSố dư khả dụng 5,000,000 VND\n'
        + 'Nội dung Thanh toan tai cua hang\nChi tiết giao dịch xem trên sao kê hàng tháng.',
      receivedAt,
    });
    assert.ok(result.alert, `phải đọc được thư, nhận được: ${JSON.stringify(result)}`);
    assert.equal(result.alert.amount, 120000);
    assert.equal(result.alert.direction, 'DEBIT');
    assert.equal(result.alert.last4, '2450');
  });

  // 7. Ingest thư sao kê: không tạo giao dịch, không vào hàng chờ, đánh dấu
  // đã xử lý 'skipped:statement' và ghi log 'skipped'.
  await check('ingest thư sao kê không tạo giao dịch/hàng chờ', async () => {
    db.data = {
      wallets: [
        { id: 'w-bidv', name: 'Tài khoản BIDV', type: WalletType.CHECKING, balance: 0, initialBalance: 0, currency: 'VND', bankId: 'BIDV', accountNumber: '01234567213', color: '#fff', icon: 'x', isArchived: false, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
      ],
      transactions: [],
      categories: [{ id: 'cat-other-exp', name: 'Chi tiêu khác', type: TransactionType.EXPENSE, color: '#888', icon: 'x', isDefault: true }],
      bankAutomation: {},
    };
    const parsed = parseBankAlertWithReason({
      bankCode: 'BIDV',
      sender: 'saokethebidv@bidv.com.vn',
      subject: 'Sao kê thẻ tín dụng BIDV tháng 12/2026',
      plainText: 'Sao kê kỳ này as below:\nTài khoản 01234567213\nSố tiền giao dịch 550,000 VND',
      receivedAt,
    });
    const receipt = gmailReceipt('wife@example.com', 12345n, 678, '<statement-1@example.com>', 'email-id-1');
    const result = await ingestBankAlert('TEST-FAMILY', {
      receipt, alert: parsed.alert, parseReason: parsed.reason, skip: parsed.skip, skipKind: parsed.skipKind,
      source: 'PARSER_EMAIL', mode: 'manual', bankCode: 'BIDV', receivedAt: receivedAt.toISOString(),
    });
    assert.equal(result.status, 'skipped');
    assert.equal(db.data.transactions.length, 0, 'không được tạo giao dịch từ thư sao kê');
    assert.equal(db.data.wallets[0].balance, 0, 'số dư ví không được thay đổi');
    const automation = db.data.bankAutomation;
    assert.equal(automation.processedMessageIds[receipt.externalId], 'skipped:statement');
    assert.equal(Object.keys(automation.reconcileQueue || {}).length, 0, 'không được đưa vào Hộp Chờ đối chiếu');
    assert.equal(automation.logs[0].status, 'skipped');
    assert.match(automation.logs[0].reason, /sao kê/);
  });

  console.log(`\n${passed} checks passed`);
})().catch(error => {
  console.error(error);
  process.exit(1);
});
