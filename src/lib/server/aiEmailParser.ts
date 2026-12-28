import { WalletType } from '@/types';
import type { BankAlert, BankCode } from '@/lib/email-parsers';
import { generateGeminiJson, isGeminiConfigured } from './geminiClient';

interface RawGeminiEmailAlert {
  isTransactionAlert?: boolean;
  last4?: string;
  walletType?: 'CREDIT' | 'CHECKING';
  direction?: 'DEBIT' | 'CREDIT';
  amount?: number;
  currency?: string;
  merchantOrNote?: string;
  occurredAt?: string;
  reportedBalance?: number;
  counterLast4?: string;
  isTransfer?: boolean;
  isAtmWithdrawal?: boolean;
  isCardPayment?: boolean;
}

const EMAIL_ALERT_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  required: ['isTransactionAlert'],
  properties: {
    isTransactionAlert: { type: 'BOOLEAN' },
    last4: { type: 'STRING' },
    walletType: { type: 'STRING', enum: ['CREDIT', 'CHECKING'] },
    direction: { type: 'STRING', enum: ['DEBIT', 'CREDIT'] },
    amount: { type: 'NUMBER' },
    currency: { type: 'STRING' },
    merchantOrNote: { type: 'STRING' },
    occurredAt: { type: 'STRING' },
    reportedBalance: { type: 'NUMBER' },
    counterLast4: { type: 'STRING' },
    isTransfer: { type: 'BOOLEAN' },
    isAtmWithdrawal: { type: 'BOOLEAN' },
    isCardPayment: { type: 'BOOLEAN' },
  },
};

function stripHtmlForAi(html?: string): string {
  if (!html) return '';
  return html
    .replace(/<(script|style|head)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/?(?:div|p|tr|li|br|table|td|th)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeGeminiEmailAlert(
  raw: RawGeminiEmailAlert,
  bankCode: BankCode,
  fallbackDate: Date,
): BankAlert | undefined {
  if (!raw.isTransactionAlert) return undefined;

  const amount = typeof raw.amount === 'number' ? Math.abs(Math.round(raw.amount)) : 0;
  if (!Number.isSafeInteger(amount) || amount <= 0) return undefined;

  const direction = raw.direction === 'CREDIT' ? 'CREDIT' : raw.direction === 'DEBIT' ? 'DEBIT' : undefined;
  if (!direction) return undefined;

  const digits = (raw.last4 || '').replace(/\D/g, '');
  if (digits.length < 4) return undefined;
  const last4 = digits.slice(-4);

  const counterDigits = (raw.counterLast4 || '').replace(/\D/g, '');
  const counterLast4 = counterDigits.length >= 4 ? counterDigits.slice(-4) : undefined;

  let occurredAt = (Number.isFinite(fallbackDate.getTime()) ? fallbackDate : new Date()).toISOString();
  if (raw.occurredAt) {
    const parsedTime = Date.parse(raw.occurredAt);
    if (Number.isFinite(parsedTime)) {
      occurredAt = new Date(parsedTime).toISOString();
    }
  }

  const currency = (raw.currency || 'VND').trim().toUpperCase().slice(0, 6) || 'VND';
  const walletType =
    raw.walletType === 'CREDIT'
      ? WalletType.CREDIT
      : raw.walletType === 'CHECKING'
        ? WalletType.CHECKING
        : undefined;

  const reportedBalance =
    typeof raw.reportedBalance === 'number' && Number.isFinite(raw.reportedBalance)
      ? Math.round(raw.reportedBalance)
      : undefined;

  const reviewReason =
    raw.isCardPayment && walletType === WalletType.CREDIT && direction === 'CREDIT'
      ? 'Thư thanh toán sao kê / hoàn hạn mức thẻ tín dụng: cần khớp với giao dịch chuyển tiền từ tài khoản nguồn.'
      : undefined;

  return {
    bankCode,
    last4,
    walletType,
    direction,
    amount,
    currency,
    merchantOrNote: (raw.merchantOrNote || `Giao dịch ${bankCode}`).trim().slice(0, 200),
    occurredAt,
    reportedBalance,
    counterLast4,
    isTransfer: Boolean(raw.isTransfer),
    isAtmWithdrawal: Boolean(raw.isAtmWithdrawal),
    ...(reviewReason ? { reviewReason } : {}),
  };
}

/**
 * Gemini AI fallback for trusted bank emails whose format was not recognized by
 * the deterministic regex parser. Only invoked on DMARC-verified bank emails
 * that are NOT monthly statements.
 */
export async function parseBankAlertWithGemini(input: {
  bankCode: BankCode;
  subject?: string;
  plainText?: string;
  html?: string;
  receivedAt?: Date;
}): Promise<BankAlert | undefined> {
  if (!isGeminiConfigured()) return undefined;

  const body = (input.plainText?.trim() || stripHtmlForAi(input.html)).slice(0, 4000);
  if (!body) return undefined;

  const fallbackDate = input.receivedAt && Number.isFinite(input.receivedAt.getTime())
    ? input.receivedAt
    : new Date();

  const systemInstruction = `Bạn là bộ trích xuất giao dịch ngân hàng Việt Nam (ngân hàng: ${input.bankCode}).
Chỉ trích xuất thông tin khi email là THÔNG BÁO BIẾN ĐỘNG SỐ DƯ hoặc GIAO DỊCH THẺ/TÀI KHOẢN THỰC TẾ.
Nếu email là quảng cáo, khuyến mãi, OTP, thông báo bảo mật, sao kê tháng, hoặc không phải 1 giao dịch cụ thể: trả về {"isTransactionAlert": false}.
Quy tắc:
- last4: đúng 4 chữ số cuối của số tài khoản hoặc số thẻ phát sinh giao dịch.
- direction: "DEBIT" nếu trừ tiền / chi tiêu / thanh toán / rút tiền; "CREDIT" nếu cộng tiền / nhận tiền / hoàn tiền.
- walletType: "CREDIT" nếu là giao dịch thẻ tín dụng, "CHECKING" nếu là tài khoản thanh toán.
- amount: số nguyên dương (VND).
- occurredAt: thời gian giao dịch theo chuẩn ISO 8601 (múi giờ +07:00), nếu email không ghi rõ giờ thì dùng thời điểm nhận thư: ${fallbackDate.toISOString()}.
- merchantOrNote: tên đơn vị chấp nhận thẻ hoặc nội dung giao dịch ngắn gọn, sạch sẽ.
- counterLast4: 4 số cuối tài khoản đích nếu là chuyển khoản.
- isTransfer: true nếu là chuyển khoản sang tài khoản khác.
- isAtmWithdrawal: true nếu là rút tiền mặt ATM.
- isCardPayment: true nếu là thư báo thanh toán dư nợ / hoàn hạn mức thẻ tín dụng.`;

  try {
    const raw = await generateGeminiJson<RawGeminiEmailAlert>({
      systemInstruction,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Tiêu đề: ${input.subject || '(không tiêu đề)'}\nNội dung:\n${body}`,
            },
          ],
        },
      ],
      responseSchema: EMAIL_ALERT_SCHEMA,
      temperature: 0,
      maxOutputTokens: 512,
      timeoutMs: 10_000,
    });
    return sanitizeGeminiEmailAlert(raw, input.bankCode, fallbackDate);
  } catch {
    return undefined;
  }
}
