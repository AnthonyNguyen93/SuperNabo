export type GmailSyncResult = { success: boolean; status: 'unconfigured' | 'cooldown' | 'complete' | 'partial' | 'error'; added: number };

export async function requestGmailSync(): Promise<GmailSyncResult> {
  const response = await fetch('/api/sync/gmail', { method: 'POST' });
  return response.json();
}

export function gmailFeedback(result: GmailSyncResult) {
  if (result.status === 'cooldown') return 'Gmail vừa quét hoặc đang quét.';
  if (!result.success) return result.added ? `Gmail đã lưu ${result.added} giao dịch trước khi gặp lỗi.` : 'Chưa quét được Gmail.';
  const count = result.added ? `+${result.added} giao dịch mới từ Gmail` : '';
  return result.status === 'partial' ? [count, 'Gmail còn thư cần quét'].filter(Boolean).join(' · ') : count;
}
