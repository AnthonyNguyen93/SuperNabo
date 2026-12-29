// Logic thuần cho nút "Cập nhật giao dịch" (quét Gmail tay + đối chiếu).
// Không import gì phía server để test .cjs có thể nạp trực tiếp bằng vm.
// Mọi tính toán tiền (số dư ví/thẻ, trả nợ thẻ) vẫn đi qua mergeFullState như
// luồng cron; module này chỉ quyết định: quét khoảng nào, thư nào khớp với
// giao dịch nhập tay, thư nào đưa vào Hộp Chờ, và tóm tắt kết quả.
import type { BankAlert, BankCode } from '@/lib/email-parsers';
import { vietnamDate } from '@/lib/utils/calendar';
import { TransactionType, type Transaction, type Wallet } from '@/types';

export const MANUAL_SCAN_DAYS = 15;
export const MANUAL_SCAN_MAX_ROUNDS = 10;
const dayMs = 86_400_000;
// Hai giao dịch nhập tay lệch nhau trong khoảng này vẫn coi là "gần khớp"
// (ví dụ phí ngân hàng) để đưa vào Hộp Chờ thay vì tự ghi thêm một dòng.
const NEAR_AMOUNT_RATIO = 0.2;

export interface ManualScanWindow {
  // Mốc sớm nhất tính theo thời điểm thư đến hộp thư (arrival/internalDate).
  arrivalCutoff: number;
  // Ngày bắt đầu cho IMAP SINCE (lùi 1 ngày vì SINCE so sánh theo ngày).
  searchSince: string;
}

export function manualScanWindow(now: number, importFrom?: number): ManualScanWindow {
  const arrivalCutoff = Math.max(now - MANUAL_SCAN_DAYS * dayMs, importFrom ?? 0);
  return { arrivalCutoff, searchSince: new Date(arrivalCutoff - dayMs).toISOString() };
}

export function arrivalInWindow(receivedAt: number, window: ManualScanWindow, importFrom?: number): boolean {
  if (!Number.isFinite(receivedAt)) return false;
  if (receivedAt < window.arrivalCutoff) return false;
  if (importFrom !== undefined && receivedAt < importFrom) return false;
  return true;
}

// Mốc bắt đầu quét của lịch tự động: giữ nguyên công thức cũ trong scanMailbox
// (mốc thành công riêng từng Gmail trừ 1 ngày; chưa có mốc thì theo
// GMAIL_IMPORT_FROM, nếu không có thì 3 ngày trước). Quét tay không được chạm
// vào mốc này, để cron còn quét bù được sau khi gián đoạn dài ngày.
export function cronScanStart(args: { cursorSince?: string; completedAt?: string; importFrom?: number; started: number }): string {
  const cutoffSearchStart = args.importFrom === undefined ? undefined : args.importFrom - dayMs;
  const scanFrom = args.cursorSince ? Date.parse(args.cursorSince) :
    args.completedAt ? Date.parse(args.completedAt) - dayMs :
    cutoffSearchStart ?? args.started - 3 * dayMs;
  return new Date(Math.max(scanFrom, cutoffSearchStart ?? scanFrom)).toISOString();
}

// Khóa quét dùng chung giữa quét tay và lịch tự động: đang giữ khóa hoặc đang
// trong thời gian chờ sau một lượt quét thì lượt mới phải đợi, tránh hai lượt
// chạy chồng nhau tạo giao dịch trùng.
export function canAcquireLock(automation: { lock?: { until: number }; cooldownUntil?: number }, now = Date.now()): boolean {
  return (automation.lock?.until ?? 0) <= now && (automation.cooldownUntil ?? 0) <= now;
}

// Thư từng lỗi: lịch tự động bỏ qua để không ghi log trùng mỗi lần quét (chỉ
// thử lại khi tăng GMAIL_PARSER_VERSION). Quét tay là ý định rõ ràng của người
// dùng nên thử lại cả hai dạng lỗi: thư chưa khớp ví có thể khớp được sau khi
// thêm ví/thẻ mới; thư lỗi đọc cũng được đưa vào Hộp Chờ kèm lý do.
export function shouldRetryFailed(status: 'parse_error' | 'unmatched', mode: 'cron' | 'manual'): boolean {
  return mode === 'manual' && (status === 'unmatched' || status === 'parse_error');
}

export type ManualMatchKind = 'unique' | 'multiple' | 'near' | 'missing_info' | 'none';
export interface ManualMatch {
  kind: ManualMatchKind;
  tx?: Transaction;
  candidates: Transaction[];
}

function isManualTx(tx: Transaction): boolean {
  return tx.source === 'MANUAL' && !tx.externalId && tx.type !== TransactionType.TRANSFER && !tx.phoneTradeRole;
}

function txDay(tx: Transaction): string {
  return (tx.date || '').slice(0, 10);
}

function sameDay(a: string, b: string): boolean {
  return a.length === 10 && a === b;
}

// Tìm giao dịch nhập tay khớp với một thư ngân hàng. Chỉ khớp khi đủ cả bốn:
// ví/thẻ + chiều tiền + số tiền + thời gian. Riêng số tiền giống nhau không
// đủ để kết luận hai giao dịch là một.
export function findManualMatch(alert: BankAlert, wallet: Wallet, transactions: Transaction[]): ManualMatch {
  const type = alert.direction === 'DEBIT' ? TransactionType.EXPENSE : TransactionType.INCOME;
  const occurred = new Date(alert.occurredAt).getTime();
  const manual = transactions.filter(tx => isManualTx(tx) && tx.walletId === wallet.id && tx.type === type);
  if (!Number.isFinite(occurred)) {
    const candidates = manual.filter(tx => tx.amount === alert.amount)
      .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
    return candidates.length ? { kind: 'missing_info', candidates } : { kind: 'none', candidates: [] };
  }
  const day = vietnamDate(new Date(occurred));
  const exact = manual.filter(tx => tx.amount === alert.amount && sameDay(txDay(tx), day));
  if (exact.length === 1) return { kind: 'unique', tx: exact[0], candidates: exact };
  if (exact.length > 1) return { kind: 'multiple', candidates: exact };
  const near = manual.filter(tx => sameDay(txDay(tx), day) && tx.amount !== alert.amount &&
    Math.abs(tx.amount - alert.amount) / Math.max(tx.amount, alert.amount) <= NEAR_AMOUNT_RATIO);
  if (near.length) return { kind: 'near', candidates: near };
  return { kind: 'none', candidates: [] };
}

// Gắn thư ngân hàng vào giao dịch nhập tay đã khớp duy nhất: giữ nguyên ghi
// chú và danh mục người dùng đã chỉnh, chỉ xác nhận dòng cũ và ghi lại liên
// kết để lần quét sau không tạo trùng.
export function linkManualTx(tx: Transaction, externalId: string, now: string): Transaction {
  return { ...tx, externalId, triageStatus: 'CONFIRMED', updatedAt: now };
}

export type ReconcileReason = 'multiple' | 'amount_mismatch' | 'missing_info' | 'unmatched' | 'parse_error' | 'card_payment';

export interface ReconcileItem {
  externalId: string;
  receiptKeys: string[];
  bankCode?: BankCode;
  last4?: string;
  walletType?: BankAlert['walletType'];
  walletId?: string;
  amount?: number;
  currency?: string;
  direction?: 'DEBIT' | 'CREDIT';
  counterLast4?: string;
  isTransfer?: boolean;
  isAtmWithdrawal?: boolean;
  occurredAt: string;
  note: string;
  candidateTxIds: string[];
  reason: ReconcileReason;
  reasonDetail?: string;
  at: string;
}

export function buildReconcileItem(args: {
  externalId: string;
  receiptKeys: string[];
  alert?: BankAlert;
  walletId?: string;
  occurredAt: string;
  note: string;
  candidateTxIds: string[];
  reason: ReconcileReason;
  reasonDetail?: string;
  bankCode?: BankCode;
  at: string;
}): ReconcileItem {
  return {
    externalId: args.externalId,
    receiptKeys: args.receiptKeys,
    bankCode: args.alert?.bankCode ?? args.bankCode,
    last4: args.alert?.last4,
    walletType: args.alert?.walletType,
    walletId: args.walletId,
    amount: args.alert?.amount,
    currency: args.alert?.currency,
    direction: args.alert?.direction,
    counterLast4: args.alert?.counterLast4,
    isTransfer: args.alert?.isTransfer,
    isAtmWithdrawal: args.alert?.isAtmWithdrawal,
    occurredAt: args.occurredAt,
    note: args.note,
    candidateTxIds: args.candidateTxIds,
    reason: args.reason,
    reasonDetail: args.reasonDetail,
    at: args.at,
  };
}

export function reconcileReasonText(item: Pick<ReconcileItem, 'reason' | 'reasonDetail' | 'last4' | 'bankCode'>): string {
  switch (item.reason) {
    case 'multiple':
      return 'Có nhiều giao dịch nhập tay cùng ví, cùng số tiền và cùng ngày nên chưa xác định được dòng nào.';
    case 'amount_mismatch':
      return 'Số tiền trong thư lệch với giao dịch nhập tay cùng ví và cùng ngày nên cần xem lại.';
    case 'missing_info':
      return 'Thư thiếu thông tin ngày giao dịch nên chưa khớp chắc chắn với dòng nhập tay nào.';
    case 'unmatched':
      return item.reasonDetail || (item.last4
        ? `Không tìm thấy ví/thẻ nào có 4 số cuối ${item.last4}. Thêm ví/thẻ rồi quét lại để khớp thư này.`
        : 'Không tìm thấy ví/thẻ phù hợp cho thư này.');
    case 'parse_error':
      return item.reasonDetail || 'Không đọc được số tiền hoặc tài khoản trong thư.';
    case 'card_payment':
      return item.reasonDetail || 'Thư hoàn hạn mức do thanh toán sao kê thẻ: chưa biết tiền trả từ tài khoản nào nên cần xem lại trước khi ghi.';
  }
}

// Chống trùng dùng chung giữa quét tay và lịch tự động: một thư đã xử lý thì
// nhận diện bằng mã thư (Message-ID / UID / X-GM-MSGID), không bằng số tiền.
// Hai thư khác nhau có cùng số tiền vẫn là hai giao dịch khác nhau.
export function findProcessedTxId(processed: Record<string, string> | undefined,
  receipt: { externalId: string; keys: string[] }): string | undefined {
  return receipt.keys.map(key => processed?.[key]).find(Boolean);
}

// Thư đã được người dùng bấm "Bỏ qua" trong Hộp Chờ thì lần quét sau không
// đưa lại vào Hộp Chờ nữa (nhưng nếu sau đó thêm ví/thẻ mà thư khớp được thì
// vẫn ghi giao dịch bình thường, vì quyết định khớp không phụ thuộc vào đây).
export function shouldQueueItem(externalId: string, dismissed?: Record<string, string>): boolean {
  return !dismissed || !Object.hasOwn(dismissed, externalId);
}

export interface ManualScanCounts {
  added: number;
  matched: number;
  needsReview: number;
  checked: number;
}

// Các nhóm rời nhau: "Thêm" chỉ tính giao dịch mới tự xác nhận; giao dịch chờ
// xác nhận và thư cần đối chiếu đều nằm trong "cần xem".
export function formatManualSummary(counts: ManualScanCounts): string {
  const parts: string[] = [];
  if (counts.added > 0) parts.push(`Thêm ${counts.added} khoản`);
  if (counts.matched > 0) parts.push(`Khớp ${counts.matched} khoản đã nhập`);
  if (counts.needsReview > 0) parts.push(`${counts.needsReview} khoản cần xem`);
  if (!parts.length) return 'Không có giao dịch mới trong 15 ngày qua.';
  return parts.join(' · ');
}

export interface ManualMailboxResult {
  alreadyProcessed?: number;
  slot: number;
  status: 'complete' | 'partial' | 'error' | 'unconfigured';
  checked: number;
  added: number;
  matched: number;
  needsReview: number;
  errorStage?: 'connect' | 'search' | 'read' | 'save';
}

// Gộp kết quả hai Gmail: một Gmail lỗi vẫn giữ kết quả của Gmail còn lại,
// trạng thái chung là lỗi để giao diện báo rõ Gmail nào lỗi.
export function summarizeManualMailboxes(results: ManualMailboxResult[]): ManualScanCounts & { status: 'complete' | 'partial' | 'error'; failedSlots: number[] } {
  const counts = results.reduce((sum, result) => ({
    added: sum.added + result.added,
    matched: sum.matched + result.matched,
    needsReview: sum.needsReview + result.needsReview,
    checked: sum.checked + result.checked,
  }), { added: 0, matched: 0, needsReview: 0, checked: 0 });
  const failedSlots = results.filter(result => result.status === 'error').map(result => result.slot);
  const status = failedSlots.length ? 'error' : results.some(result => result.status === 'partial') ? 'partial' : 'complete';
  return { ...counts, status, failedSlots };
}

export interface ManualMailboxProgress {
  scanStartedAt?: string;
  attemptedAt?: string;
  alreadyProcessed?: number;
  cursor?: { mailbox: string; since: string; uid: number; startedAt: string };
  // Không dùng làm mốc quét (quét tay luôn dùng cửa sổ 15 ngày); chỉ giữ để
  // tương thích kiểu với GmailMailboxProgress.
  completedAt?: string;
  lastManualAt?: string;
  lastConnectedAt?: string;
  lastScanStatus?: 'complete' | 'partial' | 'error';
  scanErrorStage?: 'connect' | 'search' | 'read' | 'save';
  checked?: number;
  added?: number;
  matched?: number;
  needsReview?: number;
}

// Tiến độ quét tay lưu riêng từng Gmail, không chạm tới mốc completedAt/cursor
// của lịch tự động. Trả về object mới, giữ nguyên mọi trường khác.
export function withManualProgress<T extends { manualGmailMailboxes?: Record<string, ManualMailboxProgress> }>(
  automation: T, mailboxes: Record<string, ManualMailboxProgress>): T {
  return { ...automation, manualGmailMailboxes: { ...automation.manualGmailMailboxes, ...mailboxes } };
}
