import { getWalletBranding } from '@/lib/constants/bankBranding';
import { normalizeVi } from '@/lib/utils/autoCategorize';
import { WalletType, type Wallet } from '@/types';

export const bankCodes = ['MB', 'BIDV', 'VPBANK', 'HSBC', 'VIB'] as const;
export type BankCode = typeof bankCodes[number];
export interface BankAlert {
  bankCode: BankCode;
  last4: string;
  walletType?: WalletType.CREDIT | WalletType.CHECKING;
  direction: 'DEBIT' | 'CREDIT';
  amount: number;
  currency: string;
  merchantOrNote: string;
  occurredAt: string;
  reportedBalance?: number;
  // Tài khoản đích của lần chuyển tiền (vd "Đến tài khoản 0889082668" trong
  // thư VIB, "Người thụ hưởng ... - 101006XX3685" trong thư MB). Có nó thì
  // ingest mới biết ví đích để ghi chuyển tiền nội bộ thay vì 1 dòng chi.
  counterLast4?: string;
  // Thư ghi chuyển tiền sang tài khoản khác (có tài khoản đích + từ chuyển tiền).
  isTransfer?: boolean;
  // Rút tiền mặt (vd "Rút tiền mặt tại ATM") — tiền đi từ tài khoản sang tiền mặt.
  isAtmWithdrawal?: boolean;
  // Thư cần người dùng xem lại trong Hộp Chờ trước khi ghi (vd thư hoàn hạn
  // mức do thanh toán sao kê thẻ: không biết tiền trả từ tài khoản nào nên
  // không tự ghi được, ghi vào sẽ lệch nợ thẻ và có thể trùng với thư chuyển
  // tiền phía tài khoản nguồn).
  reviewReason?: string;
}

type Plugin = { identity: RegExp; amount: string; balance: string };
const plugins: Record<BankCode, Plugin> = {
  // 'bien dong' / 'thanh toan' / 'phat sinh giao dich': thư MB thật thường ghi
  // "đã phát sinh giao dịch thanh toán 1.200.000 VND" hoặc "Biến động: -500.000 VND"
  // mà không có dấu +/-; trước đây các cụm này không bắt được số tiền nên thư bị
  // ghi 'Lỗi đọc hoặc phân tích thư' dù là biến động hợp lệ.
  MB: { identity: /\b(?:mb\s*bank|mb)\b/i, amount: 'so tien gd|gd|phat sinh giao dich|phat sinh|bien dong|thanh toan', balance: 'sd|so du hien tai' },
  BIDV: { identity: /\bbidv\b/i, amount: 'bien dong|so tien bien dong|so tien giao dich|thanh toan', balance: 'so du kha dung|so du sau gd' },
  VPBANK: { identity: /\b(?:vp\s*bank|vpb)\b/i, amount: 'gia tri giao dich|gia tri gd|so tien giao dich|bien dong|thanh toan', balance: 'so du kha dung|so du sau gd' },
  HSBC: { identity: /\bhsbc\b/i, amount: 'transaction amount|purchase amount|amount charged', balance: 'available balance|new balance|balance after transaction' },
  // Thư VIB thường ghi "Từ tài khoản 0987... / Đến tài khoản ... / Số tiền 1.000.000 ₫".
  VIB: { identity: /\bvib\b/i, amount: 'so tien|so tien giao dich', balance: 'so du' },
};

interface AlertInput {
  subject?: string;
  plainText?: string;
  html?: string;
  bankCode?: BankCode;
  receivedAt?: Date;
  // Địa chỉ người gửi (đã qua kiểm tra tin cậy ở gmailImap), để nhận diện
  // thư sao kê gửi từ hộp thư riêng của ngân hàng (vd saokethebidv@...).
  sender?: string;
}

function htmlText(html: string) {
  const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', nbsp: ' ', quot: '"', apos: "'" };
  return html.replace(/<(script|style|head)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/(?:td|th)>/gi, ' ').replace(/<\/?(?:div|p|tr|li|br|table)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '').replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (original, entity: string) => {
      if (entity[0] !== '#') return entities[entity.toLowerCase()] ?? original;
      const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : original;
    });
}

const currency = 'VND|VNĐ|USD|EUR|GBP|SGD|AUD|JPY|₫|đ';
const money = `(?:(${currency})[ \\t]*)?([+−-]?[ \\t]*\\d+(?:[., \\u00a0]\\d+)*)(?:[ \\t]*(${currency})(?![a-z]))?`;

function monetaryValue(match: RegExpMatchArray, fallbackCurrency: string) {
  const unit = (match[1] || match[3] || fallbackCurrency).toUpperCase();
  const canonical = ['VNĐ', 'Đ', '₫'].includes(unit) ? 'VND' : unit;
  const raw = match[2].replace(/[ \t\u00a0]/g, '').replace('−', '-');
  const decimal = canonical === 'VND' ? /[.,]00$/.test(raw) : /[.,]\d{1,2}$/.test(raw);
  const last = Math.max(raw.lastIndexOf('.'), raw.lastIndexOf(','));
  const parsed = decimal ? raw.slice(0, last).replace(/[.,]/g, '') + '.' + raw.slice(last + 1)
    : raw.replace(/[.,]/g, '');
  return { value: Number(parsed), currency: canonical, sign: raw[0] };
}

function alertDate(body: string, fallback: Date) {
  // (?<![\d]) thay cho \b ở đầu: ngày/giờ có thể dính vào chữ đứng trước khi
  // mail dạng bảng bị rút text ("Winmart05/12/2026"). [\sT]+ giữa ngày và giờ
  // để bắt được giờ nằm ở dòng sau ngày.
  const match = body.match(/(?<![\d])(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?\b/);
  const iso = body.match(/(?<![\d])(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:\d{2})?)?\b/);
  // Thư VIB ghi giờ trước ngày ("20:54 07/12/2026").
  const timeFirst = body.match(/(?<![\d])(\d{1,2}):(\d{2})(?::(\d{2}))?[ T]+(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/);
  const fields = iso || (timeFirst && [timeFirst[0], timeFirst[6], timeFirst[5], timeFirst[4], timeFirst[1], timeFirst[2], timeFirst[3]]) || (match && [match[0], match[3], match[2], match[1], match[4], match[5], match[6]]);
  if (fields) {
    const [, year, month, day, hour = '00', minute = '00', second = '00', zone = '+07:00'] = fields;
    const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    const check = new Date(date + 'T00:00:00Z');
    const instant = Date.parse(`${date}T${hour.padStart(2, '0')}:${minute}:${second}${zone}`);
    if (Number.isFinite(instant) && Number.isFinite(check.getTime()) && check.toISOString().startsWith(date)) {
      return new Date(instant).toISOString();
    }
  }
  return (Number.isFinite(fallback.getTime()) ? fallback : new Date()).toISOString();
}

export type BankAlertParseResult = { alert: BankAlert; reason?: undefined; skip?: undefined; skipKind?: undefined } |
  { alert?: undefined; reason: string; skip?: boolean; skipKind?: 'statement' | 'mb-card-mail-cutoff' };

// Thư sao kê (sao kê thẻ/tài khoản hàng tháng) chỉ để đối chiếu: nội dung
// liệt kê nhiều giao dịch cũ + số dư kỳ, parser thường bóc nhầm từng dòng
// thành giao dịch mới (đã xảy ra với sao kê BIDV/VPBank: ghi chi/thu rác
// lên ví của Hà). Nhận diện chặt theo người gửi + tiêu đề, không theo nội
// dung (thư biến động thật có thể nhắc "sao kê" ở chân thư): khi còn phân
// vân thì cứ đọc như cũ để không sót giao dịch thật. Thư hoàn hạn mức do
// thanh toán sao kê của MB có tiêu đề thư giao dịch thẻ nên không bị chặn.
export function isStatementMail(subject?: string, sender?: string): boolean {
  const localPart = sender?.trim().toLowerCase().split('@')[0] || '';
  if (localPart.includes('saoke')) return true;
  const normalizedSubject = normalizeVi(subject || '');
  if (/\bsao ke\b/.test(normalizedSubject)) {
    if (/\b(thanh toan|da thanh toan|hoan han muc|tra no|payment received|payment confirmation|card payment|trich no)\b/.test(normalizedSubject)) {
      return false;
    }
    return true;
  }
  return /\b(monthly statement|e-statement|statement of account|credit card statement|bank statement)\b/.test(normalizedSubject);
}

// Thư giao dịch thẻ MB nhận trước mốc này đã nằm trong số dư thẻ chỉnh tay
// (ngày 2026-12-09) nên phải bỏ qua hẳn, không ghi lại và không đưa vào
// Hộp Chờ, để khỏi tính trùng.
export const MB_CARD_MAIL_CUTOFF_MS = Date.parse('2026-12-10T00:00:00+07:00');

// Thư giao dịch thẻ MB (mbcard@mbbank.com.vn, tiêu đề "Thông báo thông tin
// giao dịch thẻ"): dạng bảng HTML với các nhãn "Thông tin thẻ", "Giao dịch
// gần nhất", "Ngày, giờ giao dịch", "Nội dung". Parser thường không hiểu mẫu
// này: tiêu đề không có chữ MB, nhãn số tiền không nằm trong các nhãn của MB,
// số thẻ che bằng dấu chấm "472615....1374" không khớp mẫu số che bằng * nên
// lấy nhầm 4 số cuối 2615. Đọc riêng theo mẫu thư thẻ, lấy ngân hàng từ
// người gửi tin cậy (input.bankCode) chứ không từ tiêu đề. Trả undefined nếu
// không phải thư thẻ để parser thường xử lý tiếp.
function parseMbCardMail(input: AlertInput, text: string, flat: string): BankAlertParseResult | undefined {
  if (input.bankCode !== 'MB') return undefined;
  if (!/thong bao thong tin giao dich the/i.test(normalizeVi(input.subject || ''))) return undefined;
  if (!/giao dich gan nhat/i.test(flat)) return undefined;
  // Số thẻ che bằng dấu chấm: "472615....1374" -> 4 số cuối 1374 (không
  // phải 2615 như mẫu số che bằng * của parser thường).
  const cardAt = flat.search(/thong tin (?:tk )?the\b/i);
  if (cardAt < 0) return { reason: 'không tìm thấy số thẻ trong thư giao dịch thẻ MB' };
  const cardWindow = flat.slice(cardAt, cardAt + 80);
  const masked = cardWindow.match(/(?:\d{1,19}[ \t]*)?[.\s*x•…]*(\d{4})(?![\d])/);
  const last4 = masked?.[1];
  if (!last4) return { reason: 'không tìm thấy 4 số cuối thẻ trong thư giao dịch thẻ MB' };
  // Số tiền ở nhãn "Giao dịch gần nhất", dấu = chiều (âm: chi tiêu, dương:
  // hoàn hạn mức do thanh toán sao kê). Cho phép dấu | của bảng markdown.
  const amountMatch = flat.match(new RegExp(`giao dich gan nhat[ :\\t|]*${money}`, 'i'));
  if (!amountMatch) return { reason: 'không đọc được số tiền trong thư giao dịch thẻ MB' };
  const parsed = monetaryValue(amountMatch, 'VND');
  if (!(parsed.value && Number.isFinite(parsed.value) && Math.abs(parsed.value) <= Number.MAX_SAFE_INTEGER)) {
    return { reason: 'không đọc được số tiền trong thư giao dịch thẻ MB' };
  }
  const direction = parsed.sign === '-' ? 'DEBIT' : parsed.sign === '+' ? 'CREDIT' : undefined;
  if (!direction) return { reason: 'không xác định được chiều giao dịch thẻ MB' };
  // Ngày giao dịch trong thư, không dùng thời điểm thư đến (thư MB hay về
  // chậm nên ngày giao dịch mới là ngày đúng của khoản chi).
  const occurredAt = alertDate(text, input.receivedAt || new Date());
  // Mốc cắt chống trùng: thư thẻ nhận trước 2026-12-10 đã nằm trong số dư
  // thẻ chỉnh tay nên bỏ qua hẳn (không ghi, không đưa vào Hộp Chờ).
  const arrivalMs = input.receivedAt ? new Date(input.receivedAt).getTime() : NaN;
  const refMs = Number.isFinite(arrivalMs) ? arrivalMs : Date.parse(occurredAt);
  if (Number.isFinite(refMs) && refMs < MB_CARD_MAIL_CUTOFF_MS) {
    return { reason: 'thư giao dịch thẻ MB trước 2026-12-10 đã nằm trong số dư thẻ chỉnh tay', skip: true, skipKind: 'mb-card-mail-cutoff' };
  }
  // Nội dung ở nhãn "Nội dung"; bỏ dấu | của bảng markdown ở hai đầu.
  // Không nuốt "Giao dịch" đầu giá trị (nhãn thư thẻ chỉ là "Nội dung",
  // còn "Giao dịch chi tiêu tại ..." là một phần của nội dung).
  const noteLabel = /(?:nội dung|noi dung)[ \t]*[:：|]?[ \t]*([^;\n]+)/i;
  const rawNote = text.match(noteLabel)?.[1].trim() || input.subject?.trim() || 'MB';
  const merchantOrNote = rawNote.replace(/^[|\s]+|[|\s]+$/g, '')
    .replace(/\s*\d{1,2}[/-]\d{1,2}[/-]\d{2,4}(?:[ T]+\d{1,2}:\d{2}(?::\d{2})?)?\s*$/, '').trim() || rawNote;
  // Thư hoàn hạn mức do thanh toán sao kê: tiền trả từ tài khoản nào không
  // ghi trong thư nên không tự ghi được (ghi vào sẽ lệch nợ thẻ và có thể
  // trùng với thư chuyển tiền phía tài khoản nguồn). Đánh dấu để ingest đưa
  // vào Hộp Chờ xem lại thay vì tự ghi.
  const isStatementPayment = direction === 'CREDIT' &&
    /hoan han muc do thanh toan sao ke/i.test(normalizeVi(merchantOrNote));
  return { alert: {
    bankCode: 'MB', last4, walletType: WalletType.CREDIT, direction,
    amount: Math.abs(parsed.value), currency: parsed.currency,
    merchantOrNote: merchantOrNote.slice(0, 240), occurredAt,
    ...(isStatementPayment ? { reviewReason: 'Thư hoàn hạn mức do thanh toán sao kê thẻ: chưa biết tiền trả từ tài khoản nào nên cần xem lại trước khi ghi.' } : {}),
  } };
}

// Thư tạo mã rút tiền ATM của MB (mbebanking@mbbank.com.vn, tiêu đề "Giao
// dich tao ma rut tien tai ATM MB thanh cong"): dạng bảng với các nhãn "Loại
// giao dịch" (Tạo mã rút tiền), "Tài khoản trích nợ", "Số tiền giao dịch",
// "Ngày, giờ giao dịch". Tạo mã xong thường là sẽ rút tiền (không ai tạo mã
// cho vui) nên ghi thành giao dịch rút tiền: TRANSFER từ tài khoản sang Ví
// Tiền Mặt (ingest xử lý qua isAtmWithdrawal). Đọc riêng vì parser thường
// lấy ghi chú xấu ("ATM MB thanh cong") và có thể lấy nhầm số (mã rút tiền,
// số điện thoại người nhận) làm số tài khoản. Trả undefined nếu không phải
// thư tạo mã để parser thường xử lý tiếp.
function parseMbAtmCodeMail(input: AlertInput, text: string, flat: string): BankAlertParseResult | undefined {
  if (input.bankCode !== 'MB') return undefined;
  const subjectNorm = normalizeVi(input.subject || '');
  if (!/tao ma rut tien/i.test(subjectNorm) && !/loai giao dich\s*:?\s*tao ma rut tien/i.test(flat)) return undefined;
  // Tài khoản trích nợ: "NGUYEN THANH NAM -0889082668 (VND)" — tên chủ chen
  // giữa nhãn và số nên tìm dãy số dài đầu tiên sau nhãn, nhưng chỉ trong
  // đoạn trước nhãn "Số tiền giao dịch" để không lấy nhầm số tiền làm số
  // tài khoản khi thư thiếu số tài khoản.
  const labelAt = flat.search(/tai khoan trich no\b/i);
  if (labelAt < 0) return { reason: 'không tìm thấy tài khoản trích nợ trong thư tạo mã rút tiền MB' };
  const window = flat.slice(labelAt, labelAt + 120)
    .replace(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ');
  const amountLabelAt = window.search(/so tien giao dich/i);
  const accountWindow = amountLabelAt >= 0 ? window.slice(0, amountLabelAt) : window;
  const digits = accountWindow.match(/\d(?:[ \t]?\d){5,18}(?!\d)/);
  const cleaned = digits?.[0].replace(/\D/g, '');
  const last4 = cleaned && cleaned.length >= 6 ? cleaned.slice(-4) : undefined;
  if (!last4) return { reason: 'không tìm thấy 4 số cuối tài khoản trong thư tạo mã rút tiền MB' };
  const amountMatch = flat.match(new RegExp(`so tien giao dich[ :\\t]*(?:\\([^)]*\\)[ :\\t]*)?${money}`, 'i'));
  if (!amountMatch) return { reason: 'không đọc được số tiền trong thư tạo mã rút tiền MB' };
  const parsed = monetaryValue(amountMatch, 'VND');
  if (!(parsed.value && Number.isFinite(parsed.value) && Math.abs(parsed.value) <= Number.MAX_SAFE_INTEGER)) {
    return { reason: 'không đọc được số tiền trong thư tạo mã rút tiền MB' };
  }
  // Ngày giao dịch trong thư, không dùng thời điểm thư đến.
  const occurredAt = alertDate(text, input.receivedAt || new Date());
  return { alert: {
    bankCode: 'MB', last4, walletType: WalletType.CHECKING, direction: 'DEBIT',
    amount: Math.abs(parsed.value), currency: parsed.currency,
    merchantOrNote: 'Tạo mã rút tiền ATM MB', occurredAt, isAtmWithdrawal: true,
  } };
}

function parseBody(input: AlertInput, body: string): BankAlertParseResult {
  const text = `${input.subject || ''}\n${body}`.normalize('NFC').replace(/\r/g, '');
  const plain = normalizeVi(text);
  const matchingBanks = bankCodes.filter(code => plugins[code].identity.test(normalizeVi(input.subject || '')));
  const bodyBanks = bankCodes.filter(code => plugins[code].identity.test(plain));
  const bankCode = input.bankCode || (matchingBanks.length === 1 ? matchingBanks[0] :
    bodyBanks.length === 1 ? bodyBanks[0] : undefined);
  if (!bankCode) return { reason: 'không xác định được ngân hàng gửi thư' };
  const plugin = plugins[bankCode];

  // Thư HTML của ngân hàng thường ngắt nhãn ra nhiều dòng ("Tài\nkhoản trích nợ",
  // "Số\ntiền giao dịch") nên các mẫu chữ có khoảng trắng đơn không khớp. Gộp mọi
  // khoảng trắng thành một dấu cách trước khi khớp các mẫu.
  const flat = plain.replace(/\s+/g, ' ');

  // Thư giao dịch thẻ MB đọc riêng theo mẫu thư thẻ (xem parseMbCardMail).
  const cardMail = parseMbCardMail(input, text, flat);
  if (cardMail) return cardMail;

  // Thư tạo mã rút tiền ATM MB đọc riêng (xem parseMbAtmCodeMail).
  const atmCodeMail = parseMbAtmCodeMail(input, text, flat);
  if (atmCodeMail) return atmCodeMail;

  // Số tài khoản/thẻ có thể in thành nhóm 4 số ("0123 4567 2668"); nhánh đầu
  // chỉ khớp số liền nhau và không được theo sau bởi nhóm số khác, để tránh
  // lấy nhầm 4 số đầu của số tài khoản dài hoặc của số tiền ngay sau đó.
  // Tên ngân hàng có thể nằm giữa nhãn và số ("Thẻ tín dụng MB *4433",
  // "Thẻ MB *4433") nên phải cho phép một từ tên ngân hàng ở giữa.
  const account = flat.match(/\b(the(?:\s+(?:tin dung|ghi no))?|card|tk|stk|tai khoan|account)(?:(?:\s+(?:so|no\.?|number|ending(?:\s+in)?|ending\s+with|duoi|cuoi))|[:\s#-]|(?:\s+(?:mb|mbbank|bidv|vpbank|vpb|hsbc|vietinbank|vietcombank|vcb|techcombank|tcb|tpbank|vib|acb|sacombank|hdbank|msb|ocb|shb|seabank)))*((?:\d{1,19}[ \t]*)?[*x•…](?:[*x•…]|[ \t](?=[*x•…]))*[ \t]*\d{4}|\d{4,19}(?![ \t]*\d)|\d{4}(?:[ \t]+\d{4}){1,3}(?![\da-z]))(?![\da-z])/i);
  let last4 = account?.[2].replace(/\D/g, '').slice(-4);
  // Nhãn tài khoản có thể chen tên chủ tài khoản và dấu gạch ngang trước số
  // ("Tài khoản trích nợ NGUYEN THANH NAM - 0889082668"): mẫu chặt ở trên
  // không khớp. Dự phòng: lấy dãy số dài đầu tiên sau nhãn (ít nhất 6 chữ số,
  // để không lấy nhầm năm "2026" hay từng nhóm số của số tiền có dấu phẩy).
  let fallbackLabel: string | undefined;
  let fallbackLabelAt: number | undefined;
  if (last4?.length !== 4 || !account) {
    const label = flat.match(/\b((?:the(?:\s+(?:tin\s+dung|ghi\s+no))?|card|tk|stk|tai\s+khoan|account))\b/i);
    if (label?.index !== undefined) {
      fallbackLabel = label[1];
      fallbackLabelAt = label.index;
      // Bỏ ngày/giờ khỏi cửa sổ trước khi tìm số: mail dạng bảng khi mailparser
      // rút text thường dính các ô lại ("...2450gia tri... 05/12/2026 08:09:10")
      // nên "2026 08" của ngày giờ có thể bị lấy nhầm làm số tài khoản.
      const window = flat.slice(label.index, label.index + 160)
        .replace(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g, ' ')
        .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ');
      const digits = window.match(/\d(?:[ \t]?\d){5,18}(?!\d)/);
      const cleaned = digits?.[0].replace(/\D/g, '');
      if (cleaned && cleaned.length >= 6) last4 = cleaned.slice(-4);
    }
  }
  if (last4?.length !== 4) return { reason: 'không tìm thấy 4 số cuối tài khoản/thẻ trong thư' };
  const accountLabel = account?.[1] ?? fallbackLabel ?? '';
  const walletType = /^(?:the|card)/.test(accountLabel) ?
    (accountLabel === 'the ghi no' ? WalletType.CHECKING : accountLabel === 'the tin dung' ? WalletType.CREDIT : undefined) : WalletType.CHECKING;
  // Giữa nhãn số tiền và con số có thể có mã tiền trong ngoặc ("(VND) 1.253.648,00").
  // Nhãn có thể dính vào con số đứng trước khi mailparser rút text từ bảng HTML
  // ("0123452668so tien 1,000,000") nên không dùng \b ở đầu mà chỉ chặn chữ
  // cái đứng trước (để "xso tien" không khớp, còn "0123452668so tien" thì có).
  const amountExpression = new RegExp(`(?<![A-Za-zÀ-ỹ])(?:${plugin.amount}|so tien(?: giao dich)?|transaction amount|amount)\\b[ :\\t]*(?:\\([^)]*\\)[ :\\t]*)?${money}`, 'i');
  const signedAmount = new RegExp(`(?:^|[\\s:])(?=[+−-])${money}`, 'i');
  // 'phat sinh giao dich' / 'bien dong' là từ trung tính, không cho biết chiều;
  // lấy từ có chiều đầu tiên trong thư thay vì chỉ lấy từ đầu tiên tìm được.
  const movementWords: string[] = [];
  const movementMatcher = /\b(ghi co|ghi no|trich no|tang|giam|nhan tien|chuyen tien den|chuyen tien di|da chi tieu|da chi|da chuyen|da nhan|rut tien|thanh toan|bien dong|phat sinh giao dich|credited|debited|debit(?!\s+card)|credit(?!\s+card)|purchase(?:d)?|refund(?:ed)?|payment received|card payment|thanh toan tai|giao dich mua sam)\b/g;
  let movementMatch: RegExpExecArray | null;
  while ((movementMatch = movementMatcher.exec(flat))) movementWords.push(movementMatch[1]);
  const movementAmount = new RegExp(`\\b(?:ghi co|ghi no|tang|giam|da chi tieu|da chi|da chuyen|da nhan|nhan tien|chuyen tien den|chuyen tien di|thanh toan|da thanh toan|bien dong|credited|debited|purchase(?:d)?|refund(?:ed)?)[ :\\t]*${money}`, 'i');
  const balanceLine = /\b(?:so du|sd|available balance|new balance|balance after transaction)\b[^\n;]*/gi;
  const amount = flat.match(amountExpression) ||
    // The labels are matched on accent-normalized text, with currency recovered from the original where possible.
    flat.match(movementAmount) || plain.replace(balanceLine, '').match(signedAmount);
  if (!amount) return { reason: 'không đọc được số tiền giao dịch' };
  const parsed = monetaryValue(amount, 'VND');
  if (!(parsed.value && Number.isFinite(parsed.value) && Math.abs(parsed.value) <= Number.MAX_SAFE_INTEGER)) return { reason: 'không đọc được số tiền giao dịch' };
  const debitPattern = /^(trich no|ghi no|giam|da chi|da chuyen|chuyen tien di|rut tien|debit|purchase|thanh toan|thanh toan tai|giao dich mua sam)/;
  const creditPattern = /^(ghi co|tang|da nhan|nhan tien|chuyen tien den|credited|credit|refund|payment received|card payment)/;
  const word = movementWords.find(candidate => debitPattern.test(candidate) || creditPattern.test(candidate)) || '';
  const debit = debitPattern.test(word);
  const credit = creditPattern.test(word);
  // "Từ tài khoản" (tiền đi) / "Đến tài khoản" (tiền đến) đứng ngay trước nhãn tài
  // khoản là tín hiệu chiều mạnh hơn từ ngữ trong nội dung thư (ví dụ thư VIB ghi
  // "chuyen tien den" trong diễn giải nhưng tiền thực ra đi khỏi tài khoản nguồn).
  const accountLabelAt = account?.index ?? fallbackLabelAt;
  const beforeLabel = accountLabelAt !== undefined ? flat.slice(0, accountLabelAt).match(/(?:^|\s)(tu|den)\s*$/)?.[1] : undefined;
  const direction = beforeLabel === 'tu' ? 'DEBIT' : beforeLabel === 'den' ? 'CREDIT' :
    parsed.sign === '-' ? 'DEBIT' : parsed.sign === '+' ? 'CREDIT' : debit ? 'DEBIT' : credit ? 'CREDIT' : undefined;
  if (!direction) return { reason: 'không xác định được chiều giao dịch (ghi nợ/ghi có)' };
  const reported = flat.match(new RegExp(`\\b(?:${plugin.balance}|so du(?: sau giao dich)?|balance)[ :\\t]*${money}`, 'i'));
  const balance = reported && monetaryValue(reported, parsed.currency);
  const noteLabel = /(?:nội dung(?: giao dịch)?|noi dung(?: giao dich)?|đơn vị chấp nhận thẻ|don vi chap nhan the|đơn vị|merchant(?: name)?|description|details|ghi chú|memo|\bnd(?=[ \t]*:))[ \t]*[:：-]?[ \t]*([^;\n]+)/i;
  const rawNote = text.match(noteLabel)?.[1].trim() ||
    text.match(/(?:\btại|\btai|\bat)\s+([^;\n]+)/i)?.[1].trim() || input.subject?.trim() || bankCode;
  // Mail dạng bảng khi mailparser rút text thường dính ngày vào cuối nội dung
  // ("Winmart05/12/2026") nên cắt phần ngày dính ở cuối ghi chú, để còn khớp
  // danh mục tự động ("Winmart" → "Đi chợ & Siêu thị").
  const merchantOrNote = rawNote.replace(/\s*\d{1,2}[/-]\d{1,2}[/-]\d{2,4}(?:[ T]+\d{1,2}:\d{2}(?::\d{2})?)?\s*$/, '').trim() || rawNote;
  // Tài khoản đích của lần chuyển tiền, để ingest ghi chuyển tiền nội bộ khi
  // ví đích có trong app (thay vì 1 dòng chi + 1 dòng thu rời nhau).
  const destMatch = flat.match(/(?<![A-Za-zÀ-ỹ])den\s+(?:tai\s+khoan|tk|stk)\b[^0-9*×x•…]{0,40}?([*×x•…]?\d[\d \t]{3,18}\d|\d{4,19})/i);
  // "Người thụ hưởng NGUYEN THANH NAM - 101006XX3685": tên người nhận chen giữa
  // nhãn và số, nên phải tìm token đầu tiên có chứa chữ số (không lấy nhầm tên).
  // "Người chuyển NGUYEN THANH NAM - 098795861": thư tiền đến thì người chuyển
  // chính là tài khoản đối ứng.
  // Nhãn có thể dính vào con số đứng trước khi mailparser rút text từ bảng HTML
  // ("0123452668nguoi thu huong") nên dùng chặn chữ cái thay cho \b ở đầu.
  const beneMatch = !destMatch ? flat.match(/(?<![A-Za-zÀ-ỹ])(?:nguoi\s+thu\s+huong|nguoi\s+chuyen(?:\s+tien)?)\b[\s\S]{0,80}?([0-9A-Za-z*×x•…]*\d[0-9A-Za-z*×x•…]*)/i) : undefined;
  const counterDigits = (destMatch?.[1] || beneMatch?.[1] || '').replace(/\D/g, '');
  const counterLast4 = counterDigits.length >= 4 ? counterDigits.slice(-4) : undefined;
  const isTransfer = Boolean(counterLast4) && /chuyen tien|chuyen khoan|transfer/i.test(flat);
  const isAtmWithdrawal = /\brut tien mat\b|\brut atm\b/i.test(flat) ||
    (/\brut tien\b/i.test(flat) && /\batm\b/i.test(flat));
  const isCardPayment = walletType === WalletType.CREDIT && direction === 'CREDIT' &&
    /\b(hoan han muc|thanh toan sao ke|thanh toan du no|thanh toan the|tra no the|payment received|card payment|credit card payment|trich no tu dong|auto[- ]?debit)\b/i.test(flat);
  return { alert: {
    bankCode, last4, walletType, direction, amount: Math.abs(parsed.value), currency: parsed.currency,
    merchantOrNote: merchantOrNote.slice(0, 240), occurredAt: alertDate(text, input.receivedAt || new Date()),
    reportedBalance: balance && balance.currency === parsed.currency && Number.isFinite(balance.value) ? balance.value : undefined,
    counterLast4, isTransfer, isAtmWithdrawal,
    ...(isCardPayment ? { reviewReason: 'Thư thanh toán sao kê / hoàn hạn mức thẻ tín dụng: cần khớp với giao dịch chuyển tiền từ tài khoản nguồn.' } : {}),
  } };
}

export function parseBankAlert(input: AlertInput) {
  return parseBankAlertWithReason(input).alert;
}

export const VPBANK_ONLINE_SENDER = 'vpbankonline@vpb.com.vn';

// This receipt contains both debit and credit columns. They describe ONE
// transfer. Only the debit account belongs to the sender of the money.
function parseVpBankOnlineTransfer(input: AlertInput): BankAlertParseResult {
  const invalid = { reason: 'Cần đối chiếu thư VPBank Online. Chưa xác định được giao dịch chuyển tiền hợp lệ.' };
  if (normalizeVi(input.subject || '').trim() !== 'transfer successful') return invalid;
  const body = input.html ? htmlText(input.html) : input.plainText || '';
  const flat = normalizeVi(body).replace(/\s+/g, ' ');
  const debit = /\btai khoan trich no\s*:?\s*(\d{6,19})\s+so tien trich no\s*:?\s*(\d{1,3}(?:,\d{3})+|\d+)\s*vnd\b/g;
  const credit = /\btai khoan ghi co\s*:?\s*(\d{6,19})\s+so tien ghi co\s*:?\s*(\d{1,3}(?:,\d{3})+|\d+)\s*vnd\b/g;
  const from = debit.exec(flat);
  const to = credit.exec(flat);
  if (!from || !to || from.index >= to.index || debit.test(flat) || credit.test(flat) || from[1] === to[1]) return invalid;
  const amount = Number(from[2].replace(/,/g, ''));
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount !== Number(to[2].replace(/,/g, ''))) return invalid;
  if (flat.includes('so tien phi') && !/\bso tien phi\s*:?\s*0\s*vnd\b/.test(flat)) return invalid;
  return { alert: {
    bankCode: 'VPBANK', walletType: WalletType.CHECKING, direction: 'DEBIT',
    last4: from[1].slice(-4), counterLast4: to[1].slice(-4), isTransfer: true,
    amount, currency: 'VND', merchantOrNote: 'Chuyển tiền VPBank Online',
    occurredAt: alertDate(flat.slice(0, from.index), input.receivedAt || new Date()),
  } };
}

export function parseBankAlertWithReason(input: AlertInput): BankAlertParseResult {
  // Thư sao kê bỏ qua hẳn trước khi đọc nội dung: không ghi giao dịch,
  // không đưa vào Hộp Chờ (ingest đánh dấu đã xử lý theo skip).
  if (isStatementMail(input.subject, input.sender)) {
    return { reason: 'thư sao kê ngân hàng, chỉ để đối chiếu nên bỏ qua không ghi giao dịch', skip: true, skipKind: 'statement' };
  }
  if (input.bankCode === 'VPBANK' && input.sender?.trim().toLowerCase() === VPBANK_ONLINE_SENDER) {
    return parseVpBankOnlineTransfer(input);
  }
  const plain = input.plainText?.trim();
  const html = input.html ? htmlText(input.html) : '';
  const fromPlain = plain ? parseBody(input, plain) : undefined;
  if (fromPlain?.alert) return fromPlain;
  // Thư cũ bỏ qua (skip) thì giữ nguyên quyết định, không để bản HTML đọc
  // lại thành giao dịch.
  if (fromPlain?.skip) return fromPlain;
  const fromHtml = html ? parseBody(input, html) : undefined;
  if (fromHtml?.alert) return fromHtml;
  if (fromHtml?.skip) return fromHtml;
  // Giữ lý do của bản đã đọc được (ưu tiên bản text), để log ghi rõ vì sao thư lỗi.
  return fromPlain || fromHtml || parseBody(input, '');
}

function walletBankMatches(wallet: Wallet, bankCode: BankCode): boolean {
  if (getWalletBranding(wallet)?.id === bankCode) return true;
  // Ví tạo tay có thể lưu bankId thẳng (kể cả 'VPB') trong khi tên ví không chứa
  // tên ngân hàng; branding suy ra từ tên sẽ ra OTHER nên phải đối chiếu bankId nữa.
  const bankId = wallet.bankId?.trim().toUpperCase();
  if (bankId === bankCode) return true;
  if (bankId === 'VPB' && bankCode === 'VPBANK') return true;
  return false;
}

export function matchAlertWallet(alert: BankAlert, wallets: Wallet[]) {
  const matches = wallets.filter(wallet => !wallet.isArchived &&
    (wallet.type === WalletType.CREDIT || wallet.type === WalletType.CHECKING) &&
    (!alert.walletType || wallet.type === alert.walletType) &&
    (wallet.currency || 'VND').toUpperCase() === alert.currency &&
    walletBankMatches(wallet, alert.bankCode) &&
    wallet.accountNumber?.replace(/\D/g, '').slice(-4) === alert.last4);
  return matches.length === 1 ? matches[0] : undefined;
}

// Lý do ghép ví thất bại, hiển thị trong log đồng bộ để người dùng biết phải sửa gì
// (thêm ví, sửa 4 số cuối hay sửa ngân hàng của ví) thay vì chỉ thấy 'Không tìm thấy ví phù hợp'.
export function describeAlertWalletMismatch(alert: BankAlert, wallets: Wallet[]): string {
  const usable = wallets.filter(wallet => !wallet.isArchived &&
    (wallet.type === WalletType.CREDIT || wallet.type === WalletType.CHECKING) &&
    (wallet.currency || 'VND').toUpperCase() === alert.currency);
  const byBank = usable.filter(wallet => walletBankMatches(wallet, alert.bankCode));
  if (!byBank.length) return `không có ví ${alert.bankCode} nào trong sổ`;
  const byLast4 = byBank.filter(wallet => wallet.accountNumber?.replace(/\D/g, '').slice(-4) === alert.last4);
  if (!byLast4.length) {
    const typeNote = alert.walletType === WalletType.CREDIT ? ' thẻ tín dụng' : alert.walletType === WalletType.CHECKING ? ' tài khoản' : '';
    return `có ${byBank.length} ví ${alert.bankCode} nhưng không ví${typeNote} nào có 4 số cuối ${alert.last4}`;
  }
  const byType = alert.walletType ? byLast4.filter(wallet => wallet.type === alert.walletType) : byLast4;
  if (!byType.length) return `ví có 4 số cuối ${alert.last4} là loại khác với loại trong thư (${alert.walletType === WalletType.CREDIT ? 'thẻ tín dụng' : 'tài khoản'})`;
  if (byType.length > 1) return `có ${byType.length} ví cùng khớp ${alert.bankCode} và 4 số cuối ${alert.last4}, không xác định được ví duy nhất`;
  return 'không xác định được ví phù hợp';
}
