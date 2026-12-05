import { getWalletBranding } from '@/lib/constants/bankBranding';
import { normalizeVi } from '@/lib/utils/autoCategorize';
import { WalletType, type Wallet } from '@/types';

export const bankCodes = ['MB', 'BIDV', 'VPBANK', 'HSBC'] as const;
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
}

type Plugin = { identity: RegExp; amount: string; balance: string };
const plugins: Record<BankCode, Plugin> = {
  MB: { identity: /\b(?:mb\s*bank|mb)\b/i, amount: 'so tien gd|gd|phat sinh', balance: 'sd|so du hien tai' },
  BIDV: { identity: /\bbidv\b/i, amount: 'bien dong|so tien bien dong|so tien giao dich', balance: 'so du kha dung|so du sau gd' },
  VPBANK: { identity: /\b(?:vp\s*bank|vpb)\b/i, amount: 'gia tri giao dich|gia tri gd|so tien giao dich', balance: 'so du kha dung|so du sau gd' },
  HSBC: { identity: /\bhsbc\b/i, amount: 'transaction amount|purchase amount|amount charged', balance: 'available balance|new balance|balance after transaction' },
};

interface AlertInput {
  subject?: string;
  plainText?: string;
  html?: string;
  bankCode?: BankCode;
  receivedAt?: Date;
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
  const match = body.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?\b/);
  const iso = body.match(/\b(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:\d{2})?)?\b/);
  const fields = iso || (match && [match[0], match[3], match[2], match[1], match[4], match[5], match[6]]);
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

function parseBody(input: AlertInput, body: string): BankAlert | undefined {
  const text = `${input.subject || ''}\n${body}`.normalize('NFC').replace(/\r/g, '');
  const plain = normalizeVi(text);
  const matchingBanks = bankCodes.filter(code => plugins[code].identity.test(normalizeVi(input.subject || '')));
  const bodyBanks = bankCodes.filter(code => plugins[code].identity.test(plain));
  const bankCode = input.bankCode || (matchingBanks.length === 1 ? matchingBanks[0] :
    bodyBanks.length === 1 ? bodyBanks[0] : undefined);
  if (!bankCode) return;
  const plugin = plugins[bankCode];

  const account = plain.match(/\b(the(?:\s+(?:tin dung|ghi no))?|card|tk|stk|tai khoan|account)(?:(?:\s+(?:so|no\.?|number|ending(?:\s+in)?|ending\s+with|duoi|cuoi))|[:\s#-])*((?:\d{1,19}[ \t]*)?[*x•…](?:[*x•…]|[ \t](?=[*x•…]))*[ \t]*\d{4}|\d{4,19})(?![\da-z])/i);
  const last4 = account?.[2].replace(/\D/g, '').slice(-4);
  if (last4?.length !== 4 || !account) return;
  const walletType = /^(?:the|card)/.test(account[1]) ?
    (account[1] === 'the ghi no' ? WalletType.CHECKING : account[1] === 'the tin dung' ? WalletType.CREDIT : undefined) : WalletType.CHECKING;
  const amountExpression = new RegExp(`\\b(?:${plugin.amount}|so tien(?: giao dich)?|transaction amount|amount)\\b[ :\\t]*${money}`, 'i');
  const signedAmount = new RegExp(`(?:^|[\\s:])(?=[+−-])${money}`, 'i');
  const movement = plain.match(/\b(ghi co|ghi no|tang|giam|nhan tien|chuyen tien den|chuyen tien di|da chi tieu|da chi|da chuyen|da nhan|rut tien|credited|debited|debit(?!\s+card)|credit(?!\s+card)|purchase(?:d)?|refund(?:ed)?|payment received|card payment|thanh toan tai|giao dich mua sam)\b/);
  const movementAmount = new RegExp(`\\b(?:ghi co|ghi no|tang|giam|da chi tieu|da chi|da chuyen|da nhan|nhan tien|chuyen tien den|chuyen tien di|credited|debited|purchase(?:d)?|refund(?:ed)?)[ :\\t]*${money}`, 'i');
  const balanceLine = /\b(?:so du|sd|available balance|new balance|balance after transaction)\b[^\n;]*/gi;
  const amount = text.match(amountExpression) ||
    // The labels are matched on accent-normalized text, with currency recovered from the original where possible.
    plain.match(amountExpression) || plain.match(movementAmount) || plain.replace(balanceLine, '').match(signedAmount);
  if (!amount) return;
  const parsed = monetaryValue(amount, 'VND');
  if (!(parsed.value && Number.isFinite(parsed.value) && Math.abs(parsed.value) <= Number.MAX_SAFE_INTEGER)) return;
  const word = movement?.[1] || '';
  const debit = /^(ghi no|giam|da chi|da chuyen|chuyen tien di|rut tien|debit|purchase|thanh toan tai|giao dich mua sam)/.test(word);
  const credit = /^(ghi co|tang|da nhan|nhan tien|chuyen tien den|credited|credit|refund|payment received|card payment)/.test(word);
  const direction = parsed.sign === '-' ? 'DEBIT' : parsed.sign === '+' ? 'CREDIT' : debit ? 'DEBIT' : credit ? 'CREDIT' : undefined;
  if (!direction) return;
  const reported = plain.match(new RegExp(`\\b(?:${plugin.balance}|so du(?: sau giao dich)?|balance)[ :\\t]*${money}`, 'i'));
  const balance = reported && monetaryValue(reported, parsed.currency);
  const noteLabel = /(?:nội dung(?: giao dịch)?|noi dung(?: giao dich)?|đơn vị chấp nhận thẻ|don vi chap nhan the|đơn vị|merchant(?: name)?|description|details|ghi chú|memo|\bnd(?=[ \t]*:))[ \t]*[:：-]?[ \t]*([^;\n]+)/i;
  const merchantOrNote = text.match(noteLabel)?.[1].trim() ||
    text.match(/(?:\btại|\btai|\bat)\s+([^;\n]+)/i)?.[1].trim() || input.subject?.trim() || bankCode;
  return {
    bankCode, last4, walletType, direction, amount: Math.abs(parsed.value), currency: parsed.currency,
    merchantOrNote: merchantOrNote.slice(0, 240), occurredAt: alertDate(text, input.receivedAt || new Date()),
    reportedBalance: balance && balance.currency === parsed.currency && Number.isFinite(balance.value) ? balance.value : undefined,
  };
}

export function parseBankAlert(input: AlertInput) {
  const plain = input.plainText?.trim();
  const html = input.html ? htmlText(input.html) : '';
  return (plain && parseBody(input, plain)) || (html && parseBody(input, html)) ||
    parseBody(input, '');
}

export function matchAlertWallet(alert: BankAlert, wallets: Wallet[]) {
  const matches = wallets.filter(wallet => !wallet.isArchived &&
    (wallet.type === WalletType.CREDIT || wallet.type === WalletType.CHECKING) &&
    (!alert.walletType || wallet.type === alert.walletType) &&
    (wallet.currency || 'VND').toUpperCase() === alert.currency &&
    getWalletBranding(wallet)?.id === alert.bankCode &&
    wallet.accountNumber?.replace(/\D/g, '').slice(-4) === alert.last4);
  return matches.length === 1 ? matches[0] : undefined;
}
