// Test tự động cho parser thư giao dịch thẻ MB (mbcard@mbbank.com.vn).
// Chạy bằng `node scripts/test-mb-card-mail.cjs` (sau `npm ci`).
// Chỉ dùng dữ liệu giả + 10 thư thẻ thật đã nhận (29/11-06/12/2026), không chạm production.
// Fixtures lấy từ thư thật (số thẻ, số tiền, ngày giờ, nội dung, hạn mức còn lại
// đều đúng như thư MB gửi); chỉ đổi receivedAt khi cần thử trường hợp thư mới.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// --- Nạp module TypeScript (giống test-manual-gmail-reconcile.cjs), với
// CloudDbManager + PushNotificationManager giả lập bằng bộ nhớ trong RAM ---
// để ingestBankAlert chạy được mà không chạm file/Redis thật.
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

const { parseBankAlertWithReason, MB_CARD_MAIL_CUTOFF_MS } = load('src/lib/email-parsers/index.ts');
const { ingestBankAlert, GMAIL_PARSER_VERSION } = load('src/lib/server/bankIngest.ts');
const { WalletType, TransactionType, Member } = load('src/types/index.ts');

assert.equal(GMAIL_PARSER_VERSION, 5, 'GMAIL_PARSER_VERSION phải là 5 sau khi sửa parser thư tạo mã rút tiền ATM');
assert.equal(new Date(MB_CARD_MAIL_CUTOFF_MS).toISOString(), '2026-12-09T17:00:00.000Z',
  'mốc cắt chống trùng là 2026-12-10T00:00:00+07:00');

// --- Fixtures: 10 thư thẻ MB thật (24/11-09/12/2026), tất cả Visa •1374 ---
// Dạng text như mailparser rút ra từ HTML (nhãn + số, không có dấu |).
function cardBody({ cardLabel, card, limit, amount, date, note }) {
  return `Kính gửi: Quý khách NGUYEN THANH NAM,\n\n Ngân hàng TMCP Quân đội (MB) xin thông báo thông tin giao dịch thẻ của Quý khách như sau:\n\n${cardLabel} ${card}\nHạn mức tín dụng còn lại ${limit} VND\nGiao dịch gần nhất ${amount} VND\nNgày, giờ giao dịch ${date}\nNội dung ${note}\n\n Nếu không thực hiện giao dịch, Quý khách có thể khóa thẻ khẩn cấp/mở khóa thẻ bằng cách đăng nhập App MB, chọn “Mở/khóa/kích hoạt thẻ” (áp dụng cho KH đăng ký sử dụng App MB) hoặc liên hệ với Trung tâm dịch vụ khách hàng MB247 để được hỗ trợ khóa thẻ.\n\n Trân trọng cảm ơn Quý khách đã sử dụng dịch vụ thẻ của MB!`;
}
// Dạng markdown có dấu | (bản lưu của Gmail CLI) để kiểm tra độ bền của parser.
function cardBodyPipe({ cardLabel, card, limit, amount, date, note }) {
  return `Kính gửi: Quý khách NGUYEN THANH NAM,\n\n Ngân hàng TMCP Quân đội (MB) xin thông báo thông tin giao dịch thẻ của Quý khách như sau:\n\n| ${cardLabel} | ${card} |\n| Hạn mức tín dụng còn lại | ${limit} VND |\n| Giao dịch gần nhất | ${amount} VND |\n| Ngày, giờ giao dịch | ${date} |\n| Nội dung | ${note} |`;
}
// Dạng HTML thật (bảng) để kiểm tra đường đọc HTML.
function cardHtml({ cardLabel, card, limit, amount, date, note }) {
  return `<html><body><p>Kính gửi: Quý khách NGUYEN THANH NAM,</p><p>Ngân hàng TMCP Quân đội (MB) xin thông báo thông tin giao dịch thẻ của Quý khách như sau:</p><table><tr><td>${cardLabel}</td><td>${card}</td></tr><tr><td>Hạn mức tín dụng còn lại</td><td>${limit} VND</td></tr><tr><td>Giao dịch gần nhất</td><td>${amount} VND</td></tr><tr><td>Ngày, giờ giao dịch</td><td>${date}</td></tr><tr><td>Nội dung</td><td>${note}</td></tr></table></body></html>`;
}

const CARD = '472615....1374';
// amount: số có dấu (âm = chi tiêu, dương = hoàn hạn mức do thanh toán sao kê).
const REAL_MAILS = [
  { id: '1a24c131c90c29f1', receivedAt: '2026-12-06T22:57:26+07:00', txDate: '2026-12-06 22:57:21', amount: -94530, note: 'Giao dịch chi tiêu tại 9PAY*TikTok Shop Seller', limit: '85,059,637', payment: false },
  { id: '1a24485f3306201f', receivedAt: '2026-12-05T11:45:52+07:00', txDate: '2026-12-05 11:45:48', amount: -20600, note: 'Giao dịch chi tiêu tại WCM_WINMART 6807 DOI CAN', limit: '85,154,167', payment: false },
  { id: '1a24483b7a95d5af', receivedAt: '2026-12-05T11:43:23+07:00', txDate: '2026-12-05 11:43:18', amount: -127700, note: 'Giao dịch chi tiêu tại WCM_WINMART 6807 DOI CAN', limit: '85,174,767', payment: false },
  { id: '1a240823854e9872', receivedAt: '2026-12-04T17:03:18+07:00', txDate: '2026-12-04 17:03:15', amount: -98000, note: 'Giao dịch chi tiêu tại Shopee', limit: '85,302,467', payment: false },
  { id: '1a23486fc6e8dda3', receivedAt: '2026-12-02T09:13:01+07:00', txDate: '2026-12-02 09:12:56', amount: 11282308, note: 'Giao dịch hoàn hạn mức do thanh toán sao kê thẻ tín dụng.', limit: '85,400,467', payment: true },
  { id: '1a23114802f2eb02', receivedAt: '2026-12-01T17:08:55+07:00', txDate: '2026-12-01 17:08:52', amount: 381311, note: 'Giao dịch hoàn hạn mức do thanh toán sao kê thẻ tín dụng.', limit: '74,118,159', payment: true, cardLabel: 'Thông tin TK thẻ' },
  { id: '1a22f523a333f6c7', receivedAt: '2026-12-01T08:56:56+07:00', txDate: '2026-12-01 08:56:52', amount: -94000, note: 'Giao dịch chi tiêu tại PAYOO-HIGHLANDS 30485', limit: '73,736,848', payment: false },
  { id: '1a2277cc9c4bbf50', receivedAt: '2026-11-29T20:26:56+07:00', txDate: '2026-11-29 20:26:51', amount: -49000, note: 'Giao dịch chi tiêu tại .OP*Green SM', limit: '73,830,848', payment: false },
  { id: '1a226e9db2c3bcf2', receivedAt: '2026-11-29T17:46:15+07:00', txDate: '2026-11-29 17:46:10', amount: -43000, note: 'Giao dịch chi tiêu tại .OP*Green SM', limit: '73,879,848', payment: false },
  { id: '1a225fb8dc038212', receivedAt: '2026-11-29T13:26:05+07:00', txDate: '2026-11-29 13:26:01', amount: -5145820, note: 'Giao dịch chi tiêu tại BHN04', limit: '73,922,848', payment: false },
];
const SPENDING = REAL_MAILS.filter(mail => !mail.payment);
const PAYMENTS = REAL_MAILS.filter(mail => mail.payment);
const NEW_ARRIVAL = new Date('2026-12-10T09:00:00+07:00');

function fmtAmount(value) {
  return (value < 0 ? '-' : '+') + Math.abs(value).toLocaleString('en-US');
}
function mailInput(mail, { receivedAt = mail.receivedAt, body = undefined } = {}) {
  const label = mail.cardLabel || 'Thông tin thẻ';
  return {
    bankCode: 'MB', subject: 'Thông báo thông tin giao dịch thẻ',
    plainText: body ?? cardBody({ cardLabel: label, card: CARD, limit: mail.limit, amount: fmtAmount(mail.amount), date: mail.txDate, note: mail.note }),
    receivedAt: new Date(receivedAt),
  };
}
function expectedOccurredAt(mail) {
  const [date, time] = mail.txDate.split(' ');
  return new Date(`${date}T${time}+07:00`).toISOString();
}

// --- 1. Thư chi tiêu thật, đọc với thời điểm nhận MỚI (để kiểm tra nội dung
// parse): DEBIT, 4 số cuối 1374, loại CREDIT, đúng số tiền và ngày giao dịch ---
for (const mail of SPENDING) {
  const res = parseBankAlertWithReason(mailInput(mail, { receivedAt: NEW_ARRIVAL }));
  assert.ok(res.alert, `thư chi tiêu ${mail.id} phải parse được: ${res.reason || ''}`);
  assert.equal(res.alert.bankCode, 'MB');
  assert.equal(res.alert.last4, '1374', `thư ${mail.id} phải lấy đúng 4 số cuối 1374, không phải 2615`);
  assert.equal(res.alert.walletType, WalletType.CREDIT, `thư ${mail.id} phải là thẻ tín dụng`);
  assert.equal(res.alert.direction, 'DEBIT');
  assert.equal(res.alert.amount, Math.abs(mail.amount), `thư ${mail.id} sai số tiền`);
  assert.equal(res.alert.currency, 'VND');
  assert.equal(res.alert.occurredAt, expectedOccurredAt(mail), `thư ${mail.id} phải lấy ngày giao dịch trong thư, không phải ngày thư đến`);
  assert.equal(res.alert.merchantOrNote, mail.note, `thư ${mail.id} sai nội dung: ${res.alert.merchantOrNote}`);
  assert.equal(res.alert.reviewReason, undefined, `thư chi tiêu ${mail.id} không được đánh dấu xem lại`);
}
console.log('PASS 1: 8 thư chi tiêu thật parse đúng (DEBIT, 1374, CREDIT, số tiền, ngày giao dịch)');

// --- 2. Thư hoàn hạn mức (trả sao kê) thật, đọc với thời điểm nhận MỚI:
// CREDIT, có reviewReason, không tự ghi ---
for (const mail of PAYMENTS) {
  const res = parseBankAlertWithReason(mailInput(mail, { receivedAt: NEW_ARRIVAL }));
  assert.ok(res.alert, `thư trả sao kê ${mail.id} phải parse được: ${res.reason || ''}`);
  assert.equal(res.alert.last4, '1374');
  assert.equal(res.alert.walletType, WalletType.CREDIT);
  assert.equal(res.alert.direction, 'CREDIT');
  assert.equal(res.alert.amount, mail.amount);
  assert.equal(res.alert.occurredAt, expectedOccurredAt(mail));
  assert.ok(res.alert.reviewReason && res.alert.reviewReason.length > 0,
    `thư trả sao kê ${mail.id} phải có reviewReason để đưa vào Hộp Chờ`);
}
console.log('PASS 2: 2 thư trả sao kê thật parse đúng (CREDIT, có reviewReason)');

// --- 3. Cả 10 thư cũ (nhận trước 2026-12-10) đều bị BỎ QUA (skip), không
// tạo alert, không đưa vào Hộp Chờ ---
for (const mail of REAL_MAILS) {
  const res = parseBankAlertWithReason(mailInput(mail));
  assert.equal(res.alert, undefined, `thư cũ ${mail.id} không được tạo alert`);
  assert.equal(res.skip, true, `thư cũ ${mail.id} phải được đánh dấu skip`);
  assert.ok(res.reason && res.reason.length > 0, `thư cũ ${mail.id} phải có lý do bỏ qua`);
}
console.log('PASS 3: cả 10 thư cũ đều bị bỏ qua (skip) theo mốc 2026-12-10');

// --- 4. Độ bền: bản markdown có dấu | và bản HTML bảng đều parse đúng ---
{
  const mail = REAL_MAILS[0];
  const pipe = parseBankAlertWithReason(mailInput(mail, { receivedAt: NEW_ARRIVAL,
    body: cardBodyPipe({ cardLabel: 'Thông tin thẻ', card: CARD, limit: mail.limit, amount: fmtAmount(mail.amount), date: mail.txDate, note: mail.note }) }));
  assert.ok(pipe.alert, `bản markdown có dấu | phải parse được: ${pipe.reason || ''}`);
  assert.equal(pipe.alert.last4, '1374');
  assert.equal(pipe.alert.amount, 94530);
  assert.equal(pipe.alert.merchantOrNote, 'Giao dịch chi tiêu tại 9PAY*TikTok Shop Seller', 'nội dung không được dính dấu |');

  const html = parseBankAlertWithReason({
    bankCode: 'MB', subject: 'Thông báo thông tin giao dịch thẻ',
    html: cardHtml({ cardLabel: 'Thông tin thẻ', card: CARD, limit: '84,909,637', amount: '-150,000', date: '2026-12-10 09:15:00', note: 'Giao dịch chi tiêu tại WCM_WINMART 6807 DOI CAN' }),
    receivedAt: new Date('2026-12-10T09:15:30+07:00'),
  });
  assert.ok(html.alert, `bản HTML bảng phải parse được: ${html.reason || ''}`);
  assert.equal(html.alert.last4, '1374');
  assert.equal(html.alert.direction, 'DEBIT');
  assert.equal(html.alert.amount, 150000);
  assert.equal(html.alert.occurredAt, '2026-12-10T02:15:00.000Z');
}
console.log('PASS 4: bản markdown (|) và bản HTML bảng đều parse đúng');

// --- 5. Hồi quy: thư tài khoản MB thường (mbebanking) vẫn parse như cũ ---
{
  const res = parseBankAlertWithReason({
    bankCode: 'MB', subject: 'Thong bao giao dich thanh cong',
    plainText: 'Tai khoan 0889082668\nSo tien GD: -50,000 VND\nSo du hien tai: 3,616,682 VND\nNoi dung: Chuyen tien cho Ha\nNgay giao dich: 08/12/2026 09:16:08',
    receivedAt: new Date('2026-12-08T09:16:08+07:00'),
  });
  assert.ok(res.alert, `thư tài khoản MB phải parse được: ${res.reason || ''}`);
  assert.equal(res.alert.last4, '2668');
  assert.equal(res.alert.walletType, WalletType.CHECKING);
  assert.equal(res.alert.direction, 'DEBIT');
  assert.equal(res.alert.amount, 50000);
}
console.log('PASS 5: thư tài khoản MB thường vẫn parse đúng (hồi quy)');

// --- Ingest: dữ liệu giả trong RAM ---
const visa = { id: 'w-mb-visa', name: 'Thẻ MB Visa', type: WalletType.CREDIT, owner: Member.HUSBAND, balance: -5672650, initialBalance: -5672650, currency: 'VND', bankId: 'MB', accountNumber: '472615....1374' };
const mbChecking = { id: 'w-mb', name: 'Tài khoản MB', type: WalletType.CHECKING, owner: Member.HUSBAND, balance: 3616682, initialBalance: 3616682, currency: 'VND', bankId: 'MB', accountNumber: '0889082668' };
const cash = { id: 'w-cash', name: 'Ví Tiền Mặt', type: WalletType.CASH, owner: Member.FAMILY, balance: 3000000, initialBalance: 3000000, currency: 'VND', accountNumber: '' };
const categories = [
  { id: 'cat-other-exp', name: 'Chi tiêu khác', type: TransactionType.EXPENSE, keywords: [] },
  { id: 'cat-market', name: 'Đi chợ & Siêu thị', type: TransactionType.EXPENSE, keywords: ['winmart'] },
];
function freshData(overrides = {}) {
  return {
    wallets: [visa, mbChecking, cash].map(w => ({ ...w })),
    transactions: [],
    categories: categories.map(c => ({ ...c, keywords: [...c.keywords] })),
    members: [{ id: 'm-husband', name: 'Nam', type: Member.HUSBAND }, { id: 'm-wife', name: 'Hà', type: Member.WIFE }, { id: 'm-family', name: 'Cả nhà', type: Member.FAMILY }],
    deletedTxIds: {}, deletedWalletIds: {}, deletedMemberIds: {}, deletedCategoryIds: {},
    lastUpdated: '2026-12-09T00:00:00.000Z', updatedBy: 'TEST',
    bankAutomation: {},
    ...overrides,
  };
}
const receipt = (id) => ({ externalId: `gmail:${id}`, keys: [`gmail:${id}`, `uid:test:${id}`] });

(async () => {
  // --- 6. Ingest thư cũ (skip): không giao dịch, không Hộp Chờ, đánh dấu đã
  // xử lý; lần quét sau trả duplicate, không thử lại ---
  {
    const mail = REAL_MAILS[0];
    db.data = freshData({ bankAutomation: { failedMessageIds: { [`gmail:${mail.id}`]: { status: 'unmatched', reason: 'không tìm thấy 4 số cuối tài khoản/thẻ trong thư', at: '2026-12-07T00:00:00.000Z', parser: 3 } } } });
    const parsed = parseBankAlertWithReason(mailInput(mail));
    assert.equal(parsed.skip, true);
    const first = await ingestBankAlert('TEST', { receipt: receipt(mail.id), parseReason: parsed.reason, skip: parsed.skip, source: 'PARSER_EMAIL', mode: 'manual', bankCode: 'MB', receivedAt: mail.receivedAt });
    assert.equal(first.status, 'skipped', `thư cũ phải trả skipped, nhận ${first.status}`);
    assert.equal(first.tx, undefined, 'thư cũ không được tạo giao dịch');
    assert.equal(first.queued, undefined, 'thư cũ không được đưa vào Hộp Chờ');
    assert.equal(db.data.transactions.length, 0, 'thư cũ không được thêm giao dịch nào');
    assert.equal(Object.keys(db.data.bankAutomation.reconcileQueue || {}).length, 0, 'thư cũ không được thêm vào Hộp Chờ');
    assert.equal(db.data.bankAutomation.processedMessageIds[`gmail:${mail.id}`], 'skipped:mb-card-mail-cutoff', 'thư cũ phải được đánh dấu đã xử lý');
    assert.equal(db.data.bankAutomation.failedMessageIds?.[`gmail:${mail.id}`], undefined, 'thư cũ phải được gỡ khỏi danh sách lỗi');
    const second = await ingestBankAlert('TEST', { receipt: receipt(mail.id), parseReason: parsed.reason, skip: parsed.skip, source: 'PARSER_EMAIL', mode: 'manual', bankCode: 'MB', receivedAt: mail.receivedAt });
    assert.equal(second.status, 'duplicate', 'lần quét sau thư cũ phải trả duplicate');
    assert.equal(db.data.transactions.length, 0, 'lần quét sau vẫn không thêm giao dịch');
    // Quét tự động (cron) cũng bỏ qua như nhau.
    db.data = freshData();
    const cron = await ingestBankAlert('TEST', { receipt: receipt(mail.id), parseReason: parsed.reason, skip: parsed.skip, source: 'PARSER_EMAIL', mode: 'cron', bankCode: 'MB', receivedAt: mail.receivedAt });
    assert.equal(cron.status, 'skipped', 'quét tự động cũng phải bỏ qua thư cũ');
    assert.equal(db.data.transactions.length, 0);
  }
  console.log('PASS 6: ingest thư cũ -> skipped, không giao dịch, không Hộp Chờ, không thử lại (cả quét tay và cron)');

  // --- 7. Ingest thư chi tiêu MỚI: tự ghi giao dịch chi thẻ, tăng dư nợ ---
  {
    db.data = freshData();
    const parsed = parseBankAlertWithReason(mailInput(REAL_MAILS[0], { receivedAt: NEW_ARRIVAL }));
    assert.ok(parsed.alert);
    const res = await ingestBankAlert('TEST', { receipt: receipt('new-spend-1'), alert: parsed.alert, source: 'PARSER_EMAIL', mode: 'manual', bankCode: 'MB', receivedAt: '2026-12-10T09:00:00+07:00' });
    assert.equal(res.status, 'success', `thư chi tiêu mới phải tự ghi, nhận ${res.status}`);
    assert.ok(res.tx, 'thư chi tiêu mới phải tạo giao dịch');
    assert.equal(res.tx.type, TransactionType.EXPENSE);
    assert.equal(res.tx.walletId, 'w-mb-visa');
    assert.equal(res.tx.amount, 94530);
    assert.equal(res.tx.categoryId, 'cat-other-exp', 'chi tiêu nhỏ không rõ danh mục phải tự thành "Chi tiêu khác"');
    assert.equal(res.tx.triageStatus, 'CONFIRMED');
    assert.equal(res.tx.date.slice(0, 10), '2026-12-06', 'ngày giao dịch phải là ngày trong thư (thư về chậm vẫn giữ ngày chi thật)');
    const after = db.data.wallets.find(w => w.id === 'w-mb-visa');
    assert.equal(after.balance, -5672650 - 94530, 'quẹt thẻ phải tăng dư nợ thẻ');
    assert.equal(db.data.transactions.length, 1);
  }
  console.log('PASS 7: ingest thư chi tiêu mới -> tự ghi chi thẻ "Chi tiêu khác", tăng dư nợ, giữ ngày giao dịch trong thư');

  // --- 8. Ingest thư trả sao kê MỚI: quét tay đưa vào Hộp Chờ (pending,
  // reason card_payment), không tự ghi; quét tự động chỉ ghi lỗi ---
  {
    db.data = freshData();
    const parsed = parseBankAlertWithReason(mailInput(PAYMENTS[0], { receivedAt: NEW_ARRIVAL }));
    assert.ok(parsed.alert && parsed.alert.reviewReason);
    const manual = await ingestBankAlert('TEST', { receipt: receipt('new-pay-1'), alert: parsed.alert, source: 'PARSER_EMAIL', mode: 'manual', bankCode: 'MB', receivedAt: '2026-12-10T09:00:00+07:00' });
    assert.equal(manual.status, 'pending', `thư trả sao kê quét tay phải pending, nhận ${manual.status}`);
    assert.equal(manual.queued, true, 'thư trả sao kê phải vào Hộp Chờ');
    assert.equal(manual.tx, undefined, 'thư trả sao kê không được tự ghi giao dịch');
    assert.equal(db.data.transactions.length, 0);
    const items = Object.values(db.data.bankAutomation.reconcileQueue || {});
    assert.equal(items.length, 1, 'Hộp Chờ phải có đúng 1 mục');
    assert.equal(items[0].reason, 'card_payment', 'mục Hộp Chờ phải có reason card_payment');
    assert.equal(items[0].walletId, 'w-mb-visa');
    assert.equal(items[0].amount, 11282308);
    assert.equal(items[0].direction, 'CREDIT');
    assert.ok(items[0].reasonDetail && items[0].reasonDetail.length > 0, 'mục Hộp Chờ phải có lý do rõ ràng');

    db.data = freshData();
    const cron = await ingestBankAlert('TEST', { receipt: receipt('new-pay-1'), alert: parsed.alert, source: 'PARSER_EMAIL', mode: 'cron', bankCode: 'MB', receivedAt: '2026-12-10T09:00:00+07:00' });
    assert.equal(cron.status, 'unmatched', `thư trả sao kê quét tự động phải ghi lỗi unmatched, nhận ${cron.status}`);
    assert.equal(cron.tx, undefined, 'quét tự động không được tự ghi thư trả sao kê');
    assert.equal(Object.keys(db.data.bankAutomation.reconcileQueue || {}).length, 0, 'quét tự động không đưa vào Hộp Chờ');
    assert.equal(db.data.transactions.length, 0);
  }
  console.log('PASS 8: ingest thư trả sao kê mới -> quét tay vào Hộp Chờ (card_payment), quét tự động chỉ ghi lỗi, không tự ghi');

  // --- 9. An toàn khi tăng GMAIL_PARSER_VERSION: thư đã ghi rồi thì trả
  // duplicate (không tạo trùng); thư khớp giao dịch nhập tay thì link, không
  // tạo dòng mới ---
  {
    // (a) Thư đã có giao dịch (đã ghi từ trước) thì không ghi lại.
    db.data = freshData();
    const parsed = parseBankAlertWithReason(mailInput(REAL_MAILS[0], { receivedAt: NEW_ARRIVAL }));
    const first = await ingestBankAlert('TEST', { receipt: receipt('dup-1'), alert: parsed.alert, source: 'PARSER_EMAIL', mode: 'manual', bankCode: 'MB', receivedAt: '2026-12-10T09:00:00+07:00' });
    assert.equal(first.status, 'success');
    assert.equal(db.data.transactions.length, 1);
    const again = await ingestBankAlert('TEST', { receipt: receipt('dup-1'), alert: parsed.alert, source: 'PARSER_EMAIL', mode: 'manual', bankCode: 'MB', receivedAt: '2026-12-10T09:00:00+07:00' });
    assert.equal(again.status, 'duplicate', 'quét lại thư đã ghi phải trả duplicate');
    assert.equal(db.data.transactions.length, 1, 'quét lại không được tạo giao dịch trùng');

    // (b) Giao dịch nhập tay khớp thư thì link, không tạo dòng mới.
    db.data = freshData({ transactions: [{
      id: 'tx-manual-card', type: TransactionType.EXPENSE, source: 'MANUAL', amount: 94530, walletId: 'w-mb-visa',
      date: '2026-12-06', note: 'TikTok Shop', member: Member.HUSBAND, triageStatus: 'CONFIRMED',
      createdAt: '2026-12-06T23:00:00+07:00', updatedAt: '2026-12-06T23:00:00+07:00',
    }] });
    const linked = await ingestBankAlert('TEST', { receipt: receipt('link-1'), alert: parsed.alert, source: 'PARSER_EMAIL', mode: 'manual', bankCode: 'MB', receivedAt: '2026-12-10T09:00:00+07:00' });
    assert.equal(linked.status, 'matched', `thư khớp giao dịch nhập tay phải link, nhận ${linked.status}`);
    assert.equal(db.data.transactions.length, 1, 'link không được tạo giao dịch mới');
    assert.equal(db.data.transactions[0].externalId, 'gmail:link-1', 'giao dịch nhập tay phải được gắn mã thư');
    assert.equal(db.data.transactions[0].note, 'TikTok Shop', 'link phải giữ nguyên ghi chú nhập tay');
  }
  console.log('PASS 9: tăng parser version không gây trùng (duplicate + link giao dịch nhập tay)');

  // --- 10. Thư thẻ của thẻ chưa có trong app thì unmatched (quét tay vào
  // Hộp Chờ), không tự ghi sai ví ---
  {
    db.data = freshData({ wallets: [mbChecking, cash].map(w => ({ ...w })) });
    const parsed = parseBankAlertWithReason(mailInput(REAL_MAILS[0], { receivedAt: NEW_ARRIVAL }));
    const res = await ingestBankAlert('TEST', { receipt: receipt('no-wallet-1'), alert: parsed.alert, source: 'PARSER_EMAIL', mode: 'manual', bankCode: 'MB', receivedAt: '2026-12-10T09:00:00+07:00' });
    assert.equal(res.status, 'unmatched', `thẻ chưa có trong app phải unmatched, nhận ${res.status}`);
    assert.equal(res.tx, undefined);
    assert.equal(db.data.transactions.length, 0);
    assert.equal(Object.keys(db.data.bankAutomation.reconcileQueue || {}).length, 1, 'phải vào Hộp Chờ để người dùng thêm thẻ');
  }
  console.log('PASS 10: thư thẻ chưa có ví trong app -> unmatched, vào Hộp Chờ, không ghi sai');

  console.log('PASS: test-mb-card-mail (parser thư thẻ MB + mốc cắt chống trùng + Hộp Chờ trả sao kê + chống trùng)');
})().catch(error => {
  console.error('[FAIL] test-mb-card-mail');
  console.error(error);
  process.exit(1);
});
