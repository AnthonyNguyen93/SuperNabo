import { formatManualSummary, type ManualMailboxResult } from '@/lib/utils/manualGmailReconcile';

interface GmailResult {
  success: boolean;
  status: 'unconfigured' | 'cooldown' | 'complete' | 'partial' | 'error';
  error?: string;
  failedMailboxes?: number[];
}
export type GmailSyncResult = GmailResult & { added: number; checked?: number };

export interface ManualGmailSyncResult {
  success: boolean;
  status: 'unconfigured' | 'cooldown' | 'complete' | 'partial' | 'error';
  error?: string;
  added: number;
  addedConfirmed: number;
  matched: number;
  needsReview: number;
  checked: number;
  partial: boolean;
  mailboxes: ManualMailboxResult[];
  failedMailboxes?: number[];
}

function mailboxErrors(result: GmailResult) {
  return result.failedMailboxes?.map(slot => `Gmail ${slot}`).join(', ');
}

export function gmailConnectionFeedback(result: GmailResult) {
  const failed = mailboxErrors(result);
  if (result.success) return 'Đã kết nối IMAP với các hộp thư đã cấu hình.';
  return failed ? `Chưa kết nối được ${failed}. Kiểm tra biến môi trường và App Password.` :
    'Chưa kết nối được IMAP. Kiểm tra thông tin Gmail và thử lại.';
}

export async function requestGmailSync(): Promise<GmailSyncResult> {
  const response = await fetch('/api/sync/gmail', { method: 'POST', signal: AbortSignal.timeout(55_000) });
  return response.json();
}

// Một lượt quét tay ("Cập nhật giao dịch"). Server trả về sau mỗi lượt; nếu
// còn thư chưa quét hết (partial) thì giao diện gọi tiếp để xử lý lượt sau.
export async function requestManualGmailSync(continuation = false): Promise<ManualGmailSyncResult & { httpStatus: number }> {
  const response = await fetch(continuation ? '/api/sync/gmail/manual?continue=1' : '/api/sync/gmail/manual', { method: 'POST', signal: AbortSignal.timeout(55_000) });
  const body = await response.json().catch(() => ({}));
  return { ...body, httpStatus: response.status };
}

export function manualGmailSummary(result: ManualGmailSyncResult): string {
  return formatManualSummary({ added: result.addedConfirmed, matched: result.matched,
    needsReview: result.needsReview, checked: result.checked });
}

export function gmailFeedback(result: GmailSyncResult) {
  if (result.error === 'invalid_import_from') return 'Mốc GMAIL_IMPORT_FROM chưa hợp lệ. Hãy kiểm tra cấu hình Vercel.';
  if (result.status === 'cooldown') return 'Lượt này chưa chạy do Gmail đang quét hoặc vừa quét xong. Xem giờ hoàn tất của từng hộp thư.';
  if (!result.success) {
    const failed = mailboxErrors(result);
    const error = failed ? `Chưa quét được ${failed}.` : 'Chưa quét được Gmail.';
    return result.added ? `${error} Đã lưu ${result.added} giao dịch trong lượt này.` : error;
  }
  if (result.status === 'unconfigured' && result.failedMailboxes?.length) return `Kiểm tra cấu hình ${mailboxErrors(result)}.`;
  const count = result.added ? `+${result.added} giao dịch mới từ Gmail` : '';
  return result.status === 'partial' ? [count, 'Gmail còn thư cần quét'].filter(Boolean).join(' · ') : count;
}

// Xác định lần quét gần nhất giữa quét tay và lịch tự động: so manualLastAt với
// lastSyncedAt (lần quét tự động hoàn tất), không dùng lastConnectedAt của nút
// "Kiểm tra kết nối IMAP".
export function resolveLatestGmailScan(data: {
  lastAttemptAt?: string;
  lastSyncedAt?: string;
  manualLastAt?: string;
  manualChecked?: number;
  manualAdded?: number;
  mailboxes?: { lastSyncedAt?: string; checked?: number; added?: number }[];
}) {
  const mailboxes = data.mailboxes || [];
  const cronLastAt = mailboxes.flatMap(mailbox => mailbox.lastSyncedAt || []).sort().at(-1) || data.lastSyncedAt;
  const manualIsLatest = Boolean(data.manualLastAt) && (!cronLastAt || (data.manualLastAt ?? '') >= cronLastAt);
  const scannedMailboxes = mailboxes.filter(mailbox => mailbox.checked !== undefined);
  const totalChecked = manualIsLatest
    ? (data.manualChecked ?? 0)
    : scannedMailboxes.reduce((sum, mailbox) => sum + (mailbox.checked ?? 0), 0);
  const totalAdded = manualIsLatest
    ? (data.manualAdded ?? 0)
    : scannedMailboxes.reduce((sum, mailbox) => sum + (mailbox.added ?? 0), 0);
  const latestScanAt = [data.lastAttemptAt, data.manualLastAt, cronLastAt]
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1);
  return { cronLastAt, manualIsLatest, scannedMailboxes, totalChecked, totalAdded, latestScanAt };
}
