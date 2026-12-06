// Test tự động cho nút "Cập nhật giao dịch" (quét Gmail tay + đối chiếu).
// Chạy bằng `node scripts/test-manual-gmail-reconcile.cjs` (sau `npm ci`).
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

const reconcile = load('src/lib/utils/manualGmailReconcile.ts');
const { parseBankAlert, parseBankAlertWithReason, matchAlertWallet, describeAlertWalletMismatch } = load('src/lib/email-parsers/index.ts');
const { recalculateWalletBalances } = load('src/lib/sync/merger.ts');
const { WalletType, TransactionType, Member } = load('src/types/index.ts');

const now = new Date('2026-12-07T01:00:00+07:00').getTime();
const day = 86_400_000;
const iso = ms => new Date(ms).toISOString();

const mbChecking = { id: 'w-mb', name: 'Tài khoản MB', type: WalletType.CHECKING, owner: 'HUSBAND', balance: 0, currency: 'VND', bankId: 'MB', accountNumber: '2668' };
const mbCard = { id: 'w-mb-card', name: 'MB Mastercard', type: WalletType.CREDIT, owner: 'HUSBAND', balance: 0, currency: 'VND', bankId: 'MB', accountNumber: '4433' };
const manualTx = (overrides) => ({
  id: 'tx-manual-1', type: TransactionType.EXPENSE, source: 'MANUAL', amount: 500_000, walletId: 'w-mb',
  date: '2026-12-06', note: 'Chuyen tien cho Ha', categoryId: 'cat-transfer', member: Member.HUSBAND,
  triageStatus: 'CONFIRMED', createdAt: '2026-12-06T10:00:00+07:00', updatedAt: '2026-12-06T10:00:00+07:00',
  ...overrides,
});
const alert = (overrides) => ({
  bankCode: 'MB', last4: '2668', walletType: WalletType.CHECKING, direction: 'DEBIT', amount: 500_000,
  currency: 'VND', merchantOrNote: 'Chuyen tien', occurredAt: '2026-12-06T10:00:00+07:00', ...overrides,
});

// --- 1. Cửa sổ quét tay: 15 ngày theo thời điểm thư đến, tuân GMAIL_IMPORT_FROM ---
{
  const window = reconcile.manualScanWindow(now, undefined);
  assert.equal(window.arrivalCutoff, now - 15 * day, 'không có GMAIL_IMPORT_FROM thì mốc sớm nhất là 15 ngày trước');
  assert.equal(window.searchSince, iso(now - 16 * day), 'IMAP SINCE lùi thêm 1 ngày');

  const withImport = reconcile.manualScanWindow(now, Date.parse('2026-12-01T00:00:00+07:00'));
  assert.equal(withImport.arrivalCutoff, Date.parse('2026-12-01T00:00:00+07:00'), 'GMAIL_IMPORT_FROM muộn hơn 15 ngày thì lấy mốc import');
  assert.equal(withImport.searchSince, iso(Date.parse('2026-12-01T00:00:00+07:00') - day));

  const oldImport = reconcile.manualScanWindow(now, Date.parse('2026-11-01T00:00:00+07:00'));
  assert.equal(oldImport.arrivalCutoff, now - 15 * day, 'GMAIL_IMPORT_FROM sớm hơn 15 ngày thì vẫn lấy 15 ngày');

  // Thư đến muộn: giao dịch ngày 25/11 nhưng thư đến 06/12 vẫn trong cửa sổ.
  assert.equal(reconcile.arrivalInWindow(Date.parse('2026-12-06T20:00:00+07:00'), window), true, 'thư đến muộn vẫn tính theo thời điểm đến');
  // Thư đến ngoài 15 ngày thì loại dù ngày giao dịch mới.
  assert.equal(reconcile.arrivalInWindow(Date.parse('2026-11-20T10:00:00+07:00'), window), false, 'thư đến quá 15 ngày thì ngoài cửa sổ');
  // Thư đến trong 15 ngày nhưng trước mốc GMAIL_IMPORT_FROM thì loại.
  assert.equal(reconcile.arrivalInWindow(Date.parse('2026-11-25T10:00:00+07:00'), window, Date.parse('2026-12-01T00:00:00+07:00')), false, 'thư trước mốc GMAIL_IMPORT_FROM thì loại');
  console.log('PASS cửa sổ quét tay: 15 ngày theo thời điểm thư đến, tuân GMAIL_IMPORT_FROM');
}

// --- 2. Lịch tự động giữ mốc riêng, quét tay không đẩy mốc lên (quét bù sau gián đoạn >15 ngày) ---
{
  const completedAt = iso(now - 20 * day);
  const start = reconcile.cronScanStart({ completedAt, started: now });
  assert.equal(start, iso(Date.parse(completedAt) - day), 'cron quét bù từ mốc thành công 20 ngày trước trừ 1 ngày, không bị giới hạn 15 ngày');

  const automation = {
    gmailMailboxes: { abc: { completedAt, cursor: { mailbox: 'abc:1', since: iso(Date.parse(completedAt) - day), uid: 42, startedAt: completedAt } } },
    scanCursor: { mailbox: 'abc:1', since: iso(Date.parse(completedAt) - day), uid: 42, startedAt: completedAt },
    lastSyncedAt: completedAt,
  };
  const before = JSON.stringify(automation);
  const after = reconcile.withManualProgress(automation, { abc: { lastManualAt: iso(now), lastScanStatus: 'complete', checked: 5, added: 2, matched: 1, needsReview: 0 } });
  assert.equal(JSON.stringify(after.gmailMailboxes), JSON.stringify(automation.gmailMailboxes), 'quét tay không chạm gmailMailboxes của cron');
  assert.equal(JSON.stringify(after.scanCursor), JSON.stringify(automation.scanCursor), 'quét tay không chạm scanCursor của cron');
  assert.equal(after.lastSyncedAt, automation.lastSyncedAt, 'quét tay không chạm lastSyncedAt của cron');
  assert.equal(after.manualGmailMailboxes.abc.lastManualAt, iso(now), 'tiến độ quét tay lưu riêng');
  assert.equal(JSON.stringify(automation), before, 'không sửa object gốc');
  const startAfterManual = reconcile.cronScanStart({ completedAt: after.gmailMailboxes.abc.completedAt, started: now });
  assert.equal(startAfterManual, start, 'sau quét tay, cron vẫn quét bù từ mốc cũ');
  console.log('PASS cron giữ mốc riêng, quét bù được sau gián đoạn hơn 15 ngày');
}

// --- 3. Khóa quét dùng chung: quét tay trùng lúc cron chạy thì phải đợi ---
{
  assert.equal(reconcile.canAcquireLock({ lock: { token: 'x', until: now + 1000 } }, now), false, 'đang giữ khóa thì lượt mới không chạy');
  assert.equal(reconcile.canAcquireLock({ cooldownUntil: now + 1000 }, now), false, 'đang trong thời gian chờ thì lượt mới không chạy');
  assert.equal(reconcile.canAcquireLock({ lock: { token: 'x', until: now - 1 }, cooldownUntil: now - 1 }, now), true, 'khóa và chờ đều hết hạn thì chạy được');
  assert.equal(reconcile.canAcquireLock({}, now), true, 'chưa có khóa thì chạy được');
  console.log('PASS khóa quét chung giữa quét tay và lịch tự động');
}

// --- 4. Case thực tế prod 01:46-01:50: thư MB 4 số cuối 2615 không khớp ví nào ---
{
  const mail2615 = parseBankAlert({ subject: 'MBBank: Thong bao giao dich the',
    plainText: 'Thẻ tín dụng MB *2615 đã phát sinh giao dịch thanh toán 850.000 VND tại SHOPEE ngày 06/12/2026 20:15. Số dư khả dụng: 12.000.000 VND.' });
  assert.ok(mail2615, 'thư thẻ MB *2615 phải đọc được');
  assert.equal(mail2615.last4, '2615');
  assert.equal(mail2615.amount, 850_000);
  assert.equal(mail2615.direction, 'DEBIT');

  const fourMbWallets = [
    { id: 'w1', name: 'Tài khoản MB', type: WalletType.CHECKING, owner: 'HUSBAND', balance: 0, currency: 'VND', bankId: 'MB', accountNumber: '2668' },
    mbCard,
    { id: 'w3', name: 'Tài khoản MB 2', type: WalletType.CHECKING, owner: 'HUSBAND', balance: 0, currency: 'VND', bankId: 'MB', accountNumber: '1234' },
    { id: 'w4', name: 'MB Visa', type: WalletType.CREDIT, owner: 'HUSBAND', balance: 0, currency: 'VND', bankId: 'MB', accountNumber: '5678' },
  ];
  assert.equal(matchAlertWallet(mail2615, fourMbWallets), undefined, '4 ví MB đều không có 4 số cuối 2615 nên chưa khớp được');
  const reason = describeAlertWalletMismatch(mail2615, fourMbWallets);
  assert.match(reason, /có 4 ví MB nhưng không ví.*nào có 4 số cuối 2615/, `lý do phải nêu rõ 4 ví MB và 4 số cuối 2615, nhận được: ${reason}`);

  // Quét tay đưa thư này vào Hộp Chờ kèm lý do rõ ràng (không chỉ nằm ở log).
  const queued = reconcile.buildReconcileItem({ externalId: 'gmail:2615', receiptKeys: ['uid:x:1:9', 'gmail:2615'],
    alert: mail2615, occurredAt: mail2615.occurredAt, note: mail2615.merchantOrNote, candidateTxIds: [],
    reason: 'unmatched', reasonDetail: reason, at: iso(now) });
  assert.equal(queued.last4, '2615');
  assert.match(reconcile.reconcileReasonText(queued), /2615/, 'lý do trong Hộp Chờ phải nêu 4 số cuối 2615');

  // Thử lại sau khi thêm thẻ: quét tay thử lại thư chưa khớp, lịch tự động thì không.
  assert.equal(reconcile.shouldRetryFailed('unmatched', 'manual'), true, 'quét tay thử lại thư chưa khớp ví');
  assert.equal(reconcile.shouldRetryFailed('unmatched', 'cron'), false, 'lịch tự động vẫn bỏ qua thư chưa khớp như cũ');
  const withNewCard = [...fourMbWallets,
    { id: 'w5', name: 'MB •2615', type: WalletType.CREDIT, owner: 'HUSBAND', balance: 0, currency: 'VND', bankId: 'MB', accountNumber: '2615' }];
  assert.equal(matchAlertWallet(mail2615, withNewCard)?.id, 'w5', 'thêm thẻ MB có 4 số cuối 2615 rồi quét lại thì khớp được');
  console.log('PASS case prod 2615: thư chưa khớp ví vào Hộp Chờ kèm lý do, thêm thẻ rồi quét lại thì khớp');
}

// --- 5. Case thực tế prod: thư không tìm thấy 4 số cuối tài khoản/thẻ ---
{
  const noLast4 = parseBankAlertWithReason({ subject: 'MBBank',
    plainText: 'MBBank: GD: -100.000 VND. Nội dung: Cafe.' });
  assert.equal(noLast4.alert, undefined, 'thư không có 4 số cuối thì không ra alert');
  assert.match(noLast4.reason, /4 số cuối/, `lý do phải nêu 4 số cuối, nhận được: ${noLast4.reason}`);
  assert.equal(reconcile.shouldRetryFailed('parse_error', 'manual'), true, 'quét tay thử lại thư lỗi đọc để đưa vào Hộp Chờ');
  assert.equal(reconcile.shouldRetryFailed('parse_error', 'cron'), false, 'lịch tự động vẫn bỏ qua thư lỗi đọc như cũ');
  const queued = reconcile.buildReconcileItem({ externalId: 'gmail:nolast4', receiptKeys: ['uid:x:1:10'],
    bankCode: 'MB', occurredAt: iso(now), note: noLast4.reason, candidateTxIds: [], reason: 'parse_error',
    reasonDetail: noLast4.reason, at: iso(now) });
  assert.match(reconcile.reconcileReasonText(queued), /4 số cuối/, 'lý do trong Hộp Chờ phải nêu rõ không tìm thấy 4 số cuối');
  console.log('PASS case thư thiếu 4 số cuối: vào Hộp Chờ kèm lý do rõ ràng');
}

// --- 6. Đối chiếu với giao dịch nhập tay: đủ 4 yếu tố mới khớp ---
{
  const wallets = [mbChecking, mbCard];
  const unique = reconcile.findManualMatch(alert(), mbChecking, [manualTx()]);
  assert.equal(unique.kind, 'unique', 'một dòng nhập tay khớp đủ ví + chiều + số tiền + ngày thì xác nhận dòng cũ');
  assert.equal(unique.tx.id, 'tx-manual-1');

  // Gắn thư vào dòng cũ: giữ nguyên ghi chú và danh mục người dùng đã chỉnh.
  const linked = reconcile.linkManualTx(manualTx(), 'gmail:abc', iso(now));
  assert.equal(linked.note, 'Chuyen tien cho Ha', 'giữ nguyên ghi chú');
  assert.equal(linked.categoryId, 'cat-transfer', 'giữ nguyên danh mục');
  assert.equal(linked.externalId, 'gmail:abc');
  assert.equal(linked.triageStatus, 'CONFIRMED');
  assert.equal(linked.amount, 500_000);

  // Hai dòng nhập tay cùng khớp thì không tự xác nhận.
  const multiple = reconcile.findManualMatch(alert(), mbChecking,
    [manualTx(), manualTx({ id: 'tx-manual-2', note: 'Chuyen tien 2' })]);
  assert.equal(multiple.kind, 'multiple', 'hai dòng cùng khớp thì đưa vào Hộp Chờ');
  assert.equal(multiple.candidates.length, 2);

  // Số tiền lệch nhẹ cùng ví cùng ngày thì đưa vào Hộp Chờ, không tự ghi.
  const near = reconcile.findManualMatch(alert(), mbChecking, [manualTx({ amount: 490_000 })]);
  assert.equal(near.kind, 'near', 'số tiền lệch 2% cùng ví cùng ngày thì cần xem lại');

  // Cùng số tiền nhưng khác ví hoặc khác ngày thì không khớp.
  assert.equal(reconcile.findManualMatch(alert(), mbCard, [manualTx()]).kind, 'none', 'cùng số tiền khác ví thì không khớp');
  assert.equal(reconcile.findManualMatch(alert(), mbChecking, [manualTx({ date: '2026-12-05' })]).kind, 'none', 'cùng số tiền khác ngày thì không khớp');

  // Giao dịch do Gmail tạo trước đó hoặc chuyển khoản thì không tính là nhập tay.
  const autoTx = manualTx({ source: 'PARSER_EMAIL', externalId: 'gmail:old' });
  assert.equal(reconcile.findManualMatch(alert(), mbChecking, [autoTx]).kind, 'none', 'giao dịch do Gmail tạo thì không đối chiếu lại');
  const transferTx = manualTx({ type: TransactionType.TRANSFER, toWalletId: 'w-mb-card' });
  assert.equal(reconcile.findManualMatch(alert(), mbChecking, [transferTx]).kind, 'none', 'giao dịch chuyển khoản thì không đối chiếu');

  // Thiếu ngày giao dịch thì liệt kê ứng viên để xem lại thay vì tự khớp.
  const missing = reconcile.findManualMatch(alert({ occurredAt: 'khong-phai-ngay' }), mbChecking, [manualTx()]);
  assert.equal(missing.kind, 'missing_info', 'thiếu ngày giao dịch thì đưa vào Hộp Chờ');
  assert.equal(reconcile.reconcileReasonText({ reason: 'missing_info' }), 'Thư thiếu thông tin ngày giao dịch nên chưa khớp chắc chắn với dòng nhập tay nào.');
  console.log('PASS đối chiếu nhập tay: khớp duy nhất thì xác nhận dòng cũ, mơ hồ/lệch/thiếu thì vào Hộp Chờ');
}

// --- 7. Chống trùng: cùng số tiền không đủ để kết luận hai giao dịch là một ---
{
  const processed = { 'uid:mailbox:1:10': 'tx-1', 'gmail:aaa': 'tx-1' };
  assert.equal(reconcile.findProcessedTxId(processed, { externalId: 'gmail:aaa', keys: ['uid:mailbox:1:10', 'gmail:aaa'] }), 'tx-1', 'cùng mã thư thì trùng');
  assert.equal(reconcile.findProcessedTxId(processed, { externalId: 'gmail:bbb', keys: ['uid:mailbox:1:11', 'gmail:bbb'] }), undefined, 'thư khác nhau dù cùng số tiền vẫn là hai giao dịch khác nhau');
  assert.equal(reconcile.findProcessedTxId({}, { externalId: 'gmail:ccc', keys: ['uid:mailbox:1:12'] }), undefined, 'chưa xử lý thì không trùng');
  console.log('PASS chống trùng theo mã thư, cùng số tiền không tính là trùng');
}

// --- 8. Hai Gmail khác nhau: một lỗi vẫn giữ kết quả Gmail còn lại ---
{
  const summary = reconcile.summarizeManualMailboxes([
    { slot: 1, status: 'complete', checked: 5, added: 2, matched: 1, needsReview: 0 },
    { slot: 2, status: 'error', checked: 0, added: 0, matched: 0, needsReview: 0, errorStage: 'connect' },
  ]);
  assert.equal(summary.status, 'error', 'một Gmail lỗi thì trạng thái chung là lỗi');
  assert.deepEqual(summary.failedSlots, [2], 'báo rõ Gmail 2 lỗi');
  assert.equal(summary.added, 2, 'giữ kết quả Gmail 1');
  assert.equal(summary.matched, 1);

  const partial = reconcile.summarizeManualMailboxes([
    { slot: 1, status: 'partial', checked: 30, added: 1, matched: 0, needsReview: 1 },
    { slot: 2, status: 'complete', checked: 2, added: 0, matched: 0, needsReview: 0 },
  ]);
  assert.equal(partial.status, 'partial', 'còn thư chưa quét hết thì báo đang xử lý tiếp');
  assert.deepEqual(partial.failedSlots, []);
  console.log('PASS hai Gmail khác nhau: lỗi một bên vẫn giữ kết quả bên còn lại');
}

// --- 9. Tóm tắt kết quả dễ đọc + bỏ qua thì không đưa lại vào Hộp Chờ ---
{
  assert.equal(reconcile.formatManualSummary({ added: 2, matched: 1, needsReview: 1, checked: 8 }),
    'Thêm 2 khoản · Khớp 1 khoản đã nhập · 1 khoản cần xem');
  assert.equal(reconcile.formatManualSummary({ added: 0, matched: 0, needsReview: 0, checked: 3 }),
    'Không có giao dịch mới trong 15 ngày qua.');
  assert.equal(reconcile.formatManualSummary({ added: 0, matched: 3, needsReview: 0, checked: 3 }),
    'Khớp 3 khoản đã nhập');
  assert.equal(reconcile.shouldQueueItem('gmail:x', { 'gmail:x': iso(now) }), false, 'đã bấm Bỏ qua thì không đưa lại vào Hộp Chờ');
  assert.equal(reconcile.shouldQueueItem('gmail:y', { 'gmail:x': iso(now) }), true, 'thư khác vẫn đưa vào Hộp Chờ bình thường');
  assert.equal(reconcile.shouldQueueItem('gmail:z', undefined), true);
  console.log('PASS tóm tắt kết quả dễ đọc + Bỏ qua thì không đưa lại');
}

// --- 10. Tiền: chi tài khoản giảm số dư, quẹt thẻ tăng dư nợ, trả nợ thẻ tính một lần ---
{
  const checking = [{ id: 'w-mb', name: 'Tài khoản MB', type: WalletType.CHECKING, owner: 'HUSBAND', balance: 0, currency: 'VND' }];
  const card = [{ id: 'w-card', name: 'Thẻ MB', type: WalletType.CREDIT, owner: 'HUSBAND', balance: 0, currency: 'VND' }];
  const spendChecking = recalculateWalletBalances(checking, [
    { id: 't1', type: TransactionType.EXPENSE, amount: 500_000, walletId: 'w-mb', date: '2026-12-06' }]);
  assert.equal(spendChecking[0].balance, -500_000, 'chi từ tài khoản làm giảm số dư');

  const spendCard = recalculateWalletBalances(card, [
    { id: 't2', type: TransactionType.EXPENSE, amount: 1_200_000, walletId: 'w-card', date: '2026-12-06' }]);
  assert.equal(spendCard[0].balance, -1_200_000, 'mua bằng thẻ tín dụng làm tăng dư nợ thẻ');

  const repay = recalculateWalletBalances([...checking, ...card], [
    { id: 't3', type: TransactionType.TRANSFER, amount: 1_000_000, walletId: 'w-mb', toWalletId: 'w-card', date: '2026-12-06' }]);
  assert.equal(repay.find(w => w.id === 'w-mb').balance, -1_000_000, 'trả nợ thẻ trừ tài khoản');
  assert.equal(repay.find(w => w.id === 'w-card').balance, 1_000_000, 'trả nợ thẻ giảm dư nợ (số dư có), chi tiêu chỉ tính một lần');

  // Gắn thư vào giao dịch nhập tay không làm đổi số dư (dòng cũ đã tính rồi).
  const before = recalculateWalletBalances(checking, [manualTx()]);
  const after = recalculateWalletBalances(checking, [reconcile.linkManualTx(manualTx(), 'gmail:abc', iso(now))]);
  assert.equal(after[0].balance, before[0].balance, 'xác nhận dòng nhập tay không tính tiền lần hai');
  assert.equal(before[0].balance, -500_000);
  console.log('PASS tiền: chi tài khoản giảm số dư, quẹt thẻ tăng dư nợ, trả nợ thẻ tính một lần');
}

console.log('PASS: test-manual-gmail-reconcile (cửa sổ 15 ngày, mốc cron, khóa, đối chiếu, chống trùng, Hộp Chờ, tiền)');
