interface GmailResult {
  success: boolean;
  status: 'unconfigured' | 'cooldown' | 'complete' | 'partial' | 'error';
  error?: string;
  failedMailboxes?: number[];
}
export type GmailSyncResult = GmailResult & { added: number; checked?: number };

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
