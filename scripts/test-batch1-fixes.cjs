// Test tự động cho đợt 1 vòng test-fix (KB3, KB4, Gmail).
// Chạy bằng `node scripts/test-batch1-fixes.cjs` (sau `npm ci` để có date-fns/typescript).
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

const { calculateCreditCardCycle } = load('src/lib/utils/formatters.ts');
const { householdMoney } = load('src/lib/utils/financeFlows.ts');
const { parseBankAlert, parseBankAlertWithReason, matchAlertWallet, describeAlertWalletMismatch } = load('src/lib/email-parsers/index.ts');
const { groupGmailLogs, explainGmailLogStatus } = load('src/lib/utils/gmailLogs.ts');
const { WalletType } = load('src/types/index.ts');

const card = (overrides) => ({
  id: 'card', name: 'Thẻ test', type: WalletType.CREDIT, owner: 'HUSBAND',
  balance: 0, currency: 'VND', statementDay: 20, dueDay: 5, isArchived: false,
  ...overrides,
});
const now = new Date('2026-12-07T01:00:00+07:00');

// --- KB3: thẻ nợ 0 không báo hạn trả dự kiến ---
{
  const vpbankZero = card({ id: 'vpbank', name: 'Thẻ Tín Dụng VPBank', statementDay: 20, dueDay: 5,
    creditDetails: { statement: { period: '2026-11', dueDate: '2027-01-05', amount: 0, paid: 0 } } });
  const cycle = calculateCreditCardCycle(vpbankZero, now, [vpbankZero]);
  assert.equal(cycle.currentDebt, 0);
  assert.equal(cycle.statementRemaining, 0);
  assert.equal(cycle.hasAmountOwed, false, 'VPBank nợ 0đ, sao kê còn 0đ thì không có khoản phải trả');

  const mbReset = card({ id: 'mb-visa', name: 'MB Visa', statementDay: 18, dueDay: 3,
    creditDetails: { statement: { period: '2026-11', dueDate: '2027-01-03', amount: 0, paid: 0 } } });
  assert.equal(calculateCreditCardCycle(mbReset, now, [mbReset]).hasAmountOwed, false,
    'MB Visa reset sao kê về 0/0 thì không có khoản phải trả');

  const owing = card({ balance: -1_000_000,
    creditDetails: { statement: { period: '2026-11', dueDate: '2026-12-03', amount: 3_000_000, paid: 1_000_000 } } });
  const owingCycle = calculateCreditCardCycle(owing, now, [owing]);
  assert.equal(owingCycle.currentDebt, 1_000_000);
  assert.equal(owingCycle.statementRemaining, 2_000_000);
  assert.equal(owingCycle.hasAmountOwed, true, 'còn dư nợ và còn phải trả sao kê thì vẫn báo hạn trả');

  const statementOnly = card({ balance: 0,
    creditDetails: { statement: { period: '2026-11', dueDate: '2026-12-03', amount: 3_000_000, paid: 1_000_000 } } });
  assert.equal(calculateCreditCardCycle(statementOnly, now, [statementOnly]).hasAmountOwed, true,
    'còn phải trả sao kê thì vẫn báo hạn trả dù dư nợ app bằng 0');
  console.log('PASS KB3: thẻ nợ 0 không có khoản phải trả; thẻ còn nợ/sao kê vẫn báo hạn trả');
}

// --- KB4: số dư có của thẻ cộng vào Tiền đang có ---
{
  const bidv = { id: 'bidv', name: 'Tài khoản BIDV', type: WalletType.CHECKING, owner: 'HUSBAND', balance: -500_000, currency: 'VND' };
  const vpbank = { id: 'vpbank', name: 'Thẻ Tín Dụng VPBank', type: WalletType.CREDIT, owner: 'WIFE', balance: 500_000, currency: 'VND' };
  // Tái hiện KB4: trả thừa VPBank 500.000đ từ BIDV khi dư nợ 0đ.
  const afterOverpay = householdMoney([bidv, vpbank]);
  assert.equal(afterOverpay.total, 0, 'chuyển nội bộ trả thừa thẻ không làm Tiền đang có đổi');
  assert.equal(afterOverpay.spendable, 0);
  assert.equal(afterOverpay.creditBalance, 500_000);

  const withCash = householdMoney([
    { id: 'mb', name: 'Tài khoản MB', type: WalletType.CHECKING, owner: 'HUSBAND', balance: 1_000_000, currency: 'VND' },
    vpbank,
  ]);
  assert.equal(withCash.total, 1_500_000, 'Tiền đang có = tiền mặt/tài khoản + số dư có của thẻ');
  assert.equal(withCash.creditBalance, 500_000);

  const debtOnly = householdMoney([
    { id: 'mb-card', name: 'MB Visa', type: WalletType.CREDIT, owner: 'HUSBAND', balance: -2_000_000, currency: 'VND' },
  ]);
  assert.equal(debtOnly.total, 0, 'dư nợ thẻ không trừ vào Tiền đang có (theo dõi riêng ở Tổng dư nợ thẻ)');
  assert.equal(debtOnly.creditBalance, 0);

  const archived = householdMoney([
    { id: 'old', name: 'Thẻ cũ', type: WalletType.CREDIT, owner: 'HUSBAND', balance: 500_000, currency: 'VND', isArchived: true },
  ]);
  assert.equal(archived.total, 0, 'thẻ đã lưu trữ không tính vào Tiền đang có');
  console.log('PASS KB4: số dư có của thẻ cộng vào Tiền đang có; dư nợ không trừ vào tổng');
}

// --- Gmail: thư MB thật không dấu số tiền, số tài khoản in theo nhóm, ghép ví theo bankId ---
{
  const wallets = [
    { id: 'w-mb', name: 'Tài khoản MB', type: WalletType.CHECKING, owner: 'HUSBAND', balance: 0, currency: 'VND', accountNumber: '2668' },
    { id: 'w-mb-card', name: 'MB Mastercard', type: WalletType.CREDIT, owner: 'HUSBAND', balance: 0, currency: 'VND', bankId: 'MB', accountNumber: '4433' },
  ];

  // Thư thẻ MB: "đã phát sinh giao dịch thanh toán 1.200.000 VND" — không có dấu +/-.
  const cardMail = parseBankAlert({ subject: 'MBBank: Thong bao giao dich the',
    plainText: 'Thẻ tín dụng MB *4433 đã phát sinh giao dịch thanh toán 1.200.000 VND tại SHOPEE ngày 07/12/2026 08:00. Số dư khả dụng: 45.000.000 VND.' });
  assert.ok(cardMail, 'thư thẻ MB không dấu phải đọc được');
  assert.equal(cardMail.bankCode, 'MB');
  assert.equal(cardMail.last4, '4433');
  assert.equal(cardMail.amount, 1_200_000);
  assert.equal(cardMail.direction, 'DEBIT');
  assert.equal(cardMail.walletType, WalletType.CREDIT);
  assert.equal(matchAlertWallet(cardMail, wallets)?.id, 'w-mb-card');

  // Thư tài khoản MB: "Biến động: -500.000 VND".
  const checkingMail = parseBankAlert({ subject: 'MBBank: Bien dong so du',
    plainText: 'MBBank: TK 0123452668 Biến động: -500.000 VND ngày 07/12/2026. ND: Chuyen tien. Số dư: 9.500.000 VND.' });
  assert.ok(checkingMail, 'thư tài khoản MB dạng Biến động phải đọc được');
  assert.equal(checkingMail.last4, '2668');
  assert.equal(checkingMail.amount, 500_000);
  assert.equal(checkingMail.direction, 'DEBIT');
  assert.equal(matchAlertWallet(checkingMail, wallets)?.id, 'w-mb');

  // Số tài khoản in theo nhóm 4 số.
  const spaced = parseBankAlert({ subject: 'MBBank',
    plainText: 'Tài khoản: 0123 4567 2668 Số tiền: -100.000 VND. Nội dung: Cafe.' });
  assert.equal(spaced?.last4, '2668', 'số tài khoản in theo nhóm 4 số phải lấy đúng 4 số cuối');

  // Ghép ví khi bankId lưu thẳng nhưng tên ví không chứa tên ngân hàng.
  const plainNameWallet = { id: 'w-mb2', name: 'Tài khoản chính', type: WalletType.CHECKING, owner: 'HUSBAND', balance: 0, currency: 'VND', bankId: 'MB', accountNumber: '2668' };
  assert.equal(matchAlertWallet(checkingMail, [plainNameWallet])?.id, 'w-mb2', 'ghép ví theo bankId khi tên ví không có tên ngân hàng');

  // Thư lỗi phải có lý do rõ ràng, không chỉ undefined.
  const noAmount = parseBankAlertWithReason({ subject: 'MBBank',
    plainText: 'MBBank: TK 2668 Số dư hiện tại: 9.500.000 VND.' });
  assert.equal(noAmount.alert, undefined);
  assert.match(noAmount.reason, /số tiền/, 'thư không có số tiền giao dịch phải ghi rõ lý do');

  const noAccount = parseBankAlertWithReason({ subject: 'MBBank',
    plainText: 'MBBank: GD: -100.000 VND. Nội dung: Cafe.' });
  assert.equal(noAccount.alert, undefined);
  assert.match(noAccount.reason, /4 số cuối/, 'thư không có số tài khoản phải ghi rõ lý do');

  // Lý do ghép ví thất bại phải nói rõ 4 số cuối và ngân hàng.
  const unmatched = { ...checkingMail, last4: '9999' };
  assert.equal(matchAlertWallet(unmatched, wallets), undefined);
  assert.match(describeAlertWalletMismatch(unmatched, wallets), /9999/, 'lý do không ghép được ví phải nêu 4 số cuối');
  assert.match(describeAlertWalletMismatch(unmatched, wallets), /MB/);
  console.log('PASS Gmail: thư MB không dấu đọc được, số tài khoản theo nhóm đúng, ghép ví theo bankId, thư lỗi có lý do');
}

// --- Gmail: thư MB/VIB thật ngày 07/12/2026 — nhãn ngắt dòng, tên chủ tài khoản chen giữa, VIB ---
// (Số tài khoản trong test là số giả nhưng giữ đúng định dạng thư thật, để không lộ số thật.)
{
  const wallets = [
    { id: 'w-mb', name: 'Tài khoản MB', type: WalletType.CHECKING, owner: 'HUSBAND', balance: 0, currency: 'VND', accountNumber: '0889012345' },
    { id: 'w-vib', name: 'Tài khoản VIB', type: WalletType.CHECKING, owner: 'HUSBAND', balance: 0, currency: 'VND', bankId: 'VIB', accountNumber: '0987000001' },
  ];

  // Thư MB eBanking: nhãn HTML ngắt dòng ("Tài\nkhoản trích nợ"), tên chủ tài khoản
  // chen giữa nhãn và số, số tiền có "(VND)" đứng trước. Trước fix, thư này rớt với
  // lý do "không tìm thấy 4 số cuối tài khoản/thẻ trong thư" và nằm trong Hộp Chờ.
  const mbMail = parseBankAlert({ subject: 'Thong bao giao dich thanh cong',
    plainText: 'Cảm ơn Quý khách đã sử dụng dịch vụ MB eBanking.\nMB xin thông báo giao dịch của Quý khách đã được thực hiện như sau:\nNgày,\n giờ giao dịch\n07-12-2026 14:03:22\nLoại\n giao dịch\nChuyển tiền nhanh ngoài MB\nSố\n tham chiếu\n26120714034195340\nTài\n khoản trích nợ\nNGUYEN THANH NAM - 0889012345 (VND)\nNgười\n thụ hưởng\nNGUYEN THANH NAM - 101006XX3685\nSố\n tiền giao dịch\n(VND) 1,253,648.00\nNội\n dung chuyển tiền\nNGUYEN THANH NAM chuyen tien\nTình\n trạng\nGiao dịch thành công' });
  assert.ok(mbMail, 'thư MB nhãn ngắt dòng phải đọc được');
  assert.equal(mbMail.bankCode, 'MB');
  assert.equal(mbMail.last4, '2345');
  assert.equal(mbMail.amount, 1_253_648);
  assert.equal(mbMail.direction, 'DEBIT');
  assert.equal(mbMail.walletType, WalletType.CHECKING);
  assert.equal(matchAlertWallet(mbMail, wallets)?.id, 'w-mb');
  // Tài khoản đích "Người thụ hưởng ... - 101006XX3685" không có trong app nên
  // lần chuyển này tính là chi tiêu, không phải chuyển tiền nội bộ.
  assert.equal(mbMail.counterLast4, '3685', 'thư MB phải đọc được tài khoản đích (người thụ hưởng)');
  assert.equal(mbMail.isTransfer, true, 'thư MB chuyển tiền phải đánh dấu isTransfer');

  // Thư VIB: "Từ tài khoản ... / Đến tài khoản ... / Số tiền ..." và giờ ghi trước ngày
  // ("20:54 07/12/2026"). Tiền đi khỏi tài khoản nguồn nên chiều là DEBIT dù diễn giải
  // ghi "chuyen tien den". Trước fix, VIB chưa có trong danh sách ngân hàng nên thư rớt
  // với lý do "không xác định được ngân hàng gửi thư".
  const vibMail = parseBankAlert({ subject: 'Chuyển tiền nhanh đến tài khoản ngân hàng nội địa thành công',
    plainText: 'Chuyển tiền nhanh đến tài khoản ngân hàng nội địa thành công\nKính gửi NGUYỄN THÀNH NAM\nGiao dịch của bạn đã được thực hiện thành công với chi tiết như sau:\nSố hoá đơn 6341VNIB02S9L9FA\nTrạng thái giao dịch Thành công\nNgày giao dịch 20:54 07/12/2026\nTừ tài khoản 0987000001\nĐến tài khoản 0889012345 - NGUYEN THANH NAM\nTại ngân hàng Quân đội\nSố tiền 1,000,000 ₫\nPhí (bao gồm VAT) 0 ₫\nDiễn giải NGUYỄN THÀNH NAM chuyen tien den NGUYEN THANH NAM - 0889012345\nCảm ơn Quý khách đã sử dụng dịch vụ Ngân hàng điện tử VIB.' });
  assert.ok(vibMail, 'thư VIB phải đọc được');
  assert.equal(vibMail.bankCode, 'VIB');
  assert.equal(vibMail.last4, '0001');
  assert.equal(vibMail.amount, 1_000_000);
  assert.equal(vibMail.direction, 'DEBIT');
  assert.equal(vibMail.walletType, WalletType.CHECKING);
  assert.equal(matchAlertWallet(vibMail, wallets)?.id, 'w-vib');
  // Tài khoản đích 0889012345 là ví MB trong app → lần chuyển này phải ghi
  // thành 1 lần chuyển tiền nội bộ VIB → MB, không tách chi/thu rời nhau.
  assert.equal(vibMail.counterLast4, '2345', 'thư VIB phải đọc được tài khoản đích (đến tài khoản)');
  assert.equal(vibMail.isTransfer, true, 'thư VIB chuyển tiền phải đánh dấu isTransfer');

  // Thư MB tiền đến của cùng lần chuyển: "Tài khoản ghi có" + người chuyển là
  // tài khoản đối ứng (0987000001) → chiều CREDIT, isTransfer đúng.
  const mbIncoming = parseBankAlert({ subject: 'Thong bao giao dich thanh cong',
    plainText: 'Cảm ơn Quý khách đã sử dụng dịch vụ MB eBanking.\nMB xin thông báo giao dịch của Quý khách đã được thực hiện như sau:\nNgày,\n giờ giao dịch\n07-12-2026 20:54:31\nTài\n khoản ghi có\nNGUYEN THANH NAM - 0889012345 (VND)\nNgười\n chuyển\nNGUYEN THANH NAM - 0987000001\nSố\n tiền giao dịch\n(VND) 1,000,000.00\nNội\n dung chuyển tiền\nNGUYEN THANH NAM chuyen tien\nTình\n trạng\nGiao dịch thành công' });
  assert.ok(mbIncoming, 'thư MB tiền đến phải đọc được');
  assert.equal(mbIncoming.direction, 'CREDIT');
  assert.equal(mbIncoming.last4, '2345');
  assert.equal(mbIncoming.amount, 1_000_000);
  assert.equal(mbIncoming.counterLast4, '0001', 'thư tiền đến phải đọc được người chuyển làm tài khoản đối ứng');
  assert.equal(mbIncoming.isTransfer, true);

  // Rút tiền mặt tại ATM: tiền đi từ tài khoản sang Ví Tiền Mặt.
  const atmMail = parseBankAlert({ subject: 'Thong bao giao dich thanh cong',
    plainText: 'Cảm ơn Quý khách đã sử dụng dịch vụ MB eBanking.\nTK 0889012345\nGD: -2.000.000 VND\nNội dung: Rut tien mat tai ATM MB\nSố dư: 7.880.000 VND' });
  assert.ok(atmMail, 'thư rút tiền ATM phải đọc được');
  assert.equal(atmMail.direction, 'DEBIT');
  assert.equal(atmMail.last4, '2345');
  assert.equal(atmMail.amount, 2_000_000);
  assert.equal(atmMail.isAtmWithdrawal, true, 'thư rút tiền mặt tại ATM phải đánh dấu isAtmWithdrawal');
  assert.equal(atmMail.isTransfer, false, 'rút tiền ATM không phải chuyển khoản');
  console.log('PASS Gmail MB/VIB 07/12: thư MB nhãn ngắt dòng + thư VIB "Từ/Đến tài khoản" đều đọc được, đúng chiều và ghép đúng ví');
}

// --- Gmail: gộp log lỗi lặp + giải thích tiếng Việt dễ hiểu (audit đợt 2) ---
{
  // 10 log như production 07/12: 5 cặp "MB · Không tìm thấy ví phù hợp" + "Lỗi đọc hoặc phân tích thư".
  const logs = [];
  for (let i = 0; i < 5; i++) {
    logs.push({ at: `2026-12-07T00:5${3 + i}:00+07:00`, status: 'unmatched', bankCode: 'MB' });
    logs.push({ at: `2026-12-07T00:5${3 + i}:30+07:00`, status: 'parse_error' });
  }
  const grouped = groupGmailLogs(logs);
  assert.equal(grouped.length, 2, '10 dòng lỗi lặp phải gộp thành 2 dòng');
  assert.equal(grouped[0].count, 5);
  assert.equal(grouped[0].status, 'unmatched');
  assert.equal(grouped[1].count, 5);
  assert.equal(grouped[1].status, 'parse_error');
  assert.ok(grouped[0].firstAt < grouped[0].lastAt, 'dòng gộp phải giữ khoảng thời gian đầu–cuối');

  // Thư lỗi có lý do khác nhau thì không gộp chung.
  const mixed = groupGmailLogs([
    { at: '2026-12-07T01:00:00+07:00', status: 'unmatched', bankCode: 'MB', reason: 'không khớp 4 số cuối 4433' },
    { at: '2026-12-07T01:01:00+07:00', status: 'unmatched', bankCode: 'MB', reason: 'không khớp 4 số cuối 9999' },
  ]);
  assert.equal(mixed.length, 2, 'lý do khác nhau thì giữ 2 dòng riêng');

  // Log thành công giữ nguyên từng dòng, không làm mất chi tiết số dư.
  const ok = groupGmailLogs([
    { at: '2026-12-07T01:00:00+07:00', status: 'success', bankCode: 'MB', reportedBalance: 1000000, balanceAfter: 1000000 },
    { at: '2026-12-07T01:01:00+07:00', status: 'success', bankCode: 'MB', reportedBalance: 900000, balanceAfter: 900000 },
  ]);
  assert.equal(ok.length, 2);
  assert.equal(ok[0].count, 1);
  assert.equal(ok[1].log.reportedBalance, 900000);

  // Giải thích lỗi bằng tiếng Việt dễ hiểu, không dùng nhãn kỹ thuật cũ.
  assert.match(explainGmailLogStatus('parse_error'), /Không đọc được số tiền/);
  assert.doesNotMatch(explainGmailLogStatus('parse_error'), /Lỗi đọc hoặc phân tích thư/);
  assert.match(explainGmailLogStatus('unmatched'), /không khớp ví/);
  assert.match(explainGmailLogStatus('sync_error'), /quét lại sau/);
  console.log('PASS Gmail logs: 10 dòng lỗi lặp gộp thành 2 dòng + số lần, giải thích tiếng Việt dễ hiểu');
}

// --- Đợt 2: thẻ chưa cấu hình ngày chốt/trả vẫn có hạn mức qua creditCapacity ---
{
  const { creditCapacity, totalCreditCapacity } = load('src/lib/utils/creditInsights.ts');
  const vib = { id: 'vib', name: 'VIB Visa •0982', type: WalletType.CREDIT, owner: 'HUSBAND', balance: 0, currency: 'VND' };
  const vpbankMC = { id: 'vp-mc', name: 'VPBank Mastercard •4992', type: WalletType.CREDIT, owner: 'HUSBAND', balance: 0, currency: 'VND', creditLimit: 100_000_000 };
  const mbMC = { id: 'mb-mc', name: 'MB Mastercard •4433', type: WalletType.CREDIT, owner: 'HUSBAND', balance: 0, currency: 'VND',
    creditDetails: { sharedLimitGroupId: 'MB-CHUNG', sharedLimitAmount: 100_000_000 } };
  const mbVisa = { id: 'mb-visa', name: 'MB Visa •1374', type: WalletType.CREDIT, owner: 'HUSBAND', balance: 0, currency: 'VND', creditLimit: 100_000_000,
    creditDetails: { sharedLimitGroupId: 'MB-CHUNG', sharedLimitAmount: 100_000_000 } };
  const vpbankOld = { id: 'vp-old', name: 'Thẻ Tín Dụng VPBank', type: WalletType.CREDIT, owner: 'HUSBAND', balance: 0, currency: 'VND', creditLimit: 30_000_000 };
  const cards = [vib, vpbankMC, mbMC, mbVisa, vpbankOld];
  assert.equal(creditCapacity(vpbankMC, cards).limit, 100_000_000, 'VPBank MC có hạn mức 100tr trong dữ liệu');
  assert.equal(creditCapacity(mbMC, cards).limit, 100_000_000, 'MB MC dùng hạn mức chung MB-CHUNG 100tr');
  assert.equal(creditCapacity(vib, cards).limit, 0, 'VIB chưa nhập hạn mức thì limit = 0 (hiện "Chưa nhập hạn mức", không hiện 0đ)');
  assert.equal(totalCreditCapacity(cards).limit, 230_000_000, 'tổng hạn mức đối chiếu được: 30 + 100 + 100 (nhóm MB chung tính 1 lần) + 0 VIB');
  console.log('PASS Đợt 2: VPBank MC 100tr, MB MC hạn mức chung 100tr, VIB chưa nhập, tổng 230tr đối chiếu được');
}

console.log('PASS: test-batch1-fixes (KB3, KB4, Gmail)');
