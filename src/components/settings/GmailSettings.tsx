'use client';

import { useEffect, useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND } from '@/lib/utils/formatters';
import { gmailConnectionFeedback, gmailFeedback, requestGmailSync } from '@/lib/utils/gmailClient';

interface GmailSettingsData {
  configured: boolean;
  importFrom?: string;
  invalidImportFrom?: boolean;
  lastAttemptAt?: string;
  mailboxes: { slot: number; state: 'ready' | 'empty' | 'invalid'; lastConnectedAt?: string;
    lastSyncedAt?: string; lastScanStatus?: 'complete' | 'partial' | 'error'; scanErrorStage?: keyof typeof scanStages; checked?: number; added?: number }[];
  triageThreshold: number;
  logs: { at: string; status: keyof typeof labels; bankCode?: string; reportedBalance?: number; balanceAfter?: number; scanErrors?: { slot: number; stage: keyof typeof scanStages }[] }[];
}

const scanStages = {connect: 'kết nối IMAP', search: 'tìm thư ngân hàng', read: 'đọc thư', save: 'lưu kết quả'};
const labels = {
  success: 'Thành công', pending: 'Chờ xác nhận', duplicate: 'Bỏ qua do trùng', parse_error: 'Lỗi đọc hoặc phân tích thư',
  scan_complete: 'Đã quét xong', unmatched: 'Không tìm thấy ví phù hợp', sync_error: 'Lỗi quét Gmail',
};
const date = (value: string) => new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const disabled = process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true';
const control = 'min-h-10 rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50 dark:border-slate-700';

async function loadSettings(): Promise<GmailSettingsData> {
  const response = await fetch('/api/sync/gmail', { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw Error('Chưa tải được cài đặt Gmail.');
  return response.json();
}

export function GmailSettings() {
  const [data, setData] = useState<GmailSettingsData>();
  const [threshold, setThreshold] = useState('');
  const [busy, setBusy] = useState<'sync' | 'check' | 'threshold'>();
  const [message, setMessage] = useState('');
  const fetchFromCloud = useFinanceStore(state => state.fetchFromCloud);

  useEffect(() => {
    if (disabled) return;
    let active = true;
    void loadSettings().then(result => {
      if (active) { setData(result); setThreshold(String(result.triageThreshold)); }
    }).catch(() => { if (active) setMessage('Chưa tải được cài đặt Gmail.'); });
    return () => { active = false; };
  }, []);

  async function run(action: 'sync' | 'check' | 'threshold') {
    setBusy(action);
    setMessage('');
    try {
      if (action === 'sync') {
        const result = await requestGmailSync();
        if (result.added) await fetchFromCloud(true);
        const summary = result.checked === undefined ? '' : `Đã đọc ${result.checked} thư, lưu ${result.added} giao dịch mới.`;
        const notice = result.status === 'complete' && summary ? '' : gmailFeedback(result);
        setMessage([notice, summary].filter(Boolean).join(' · ') || 'Đã quét Gmail. Không có giao dịch mới.');
      } else if (action === 'check') {
        const response = await fetch('/api/sync/gmail/check', { method: 'POST', signal: AbortSignal.timeout(22_000) });
        setMessage(gmailConnectionFeedback(await response.json()));
      } else {
        const response = await fetch('/api/sync/gmail', {
          method: 'PATCH', signal: AbortSignal.timeout(10_000), headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ triageThreshold: Number(threshold) }),
        });
        setMessage(response.ok ? 'Đã lưu ngưỡng xác nhận.' : 'Nhập ngưỡng là số nguyên dương.');
      }
      setData(await loadSettings());
    } catch {
      setMessage('Chưa nhận được kết quả Gmail. Có thể xem lại thời gian quét hoặc thử lại.');
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <section className="flat-card space-y-3 p-4 sm:p-5">
      <h2 className="font-bold">Tự Động Từ Gmail (IMAP) &amp; Thông Báo</h2>
      {disabled ? <p className="text-sm">Gmail đang tắt trong bản xem thử.</p> : <>
        {data ? <ul className="space-y-2 text-sm">
          {data.mailboxes.map(mailbox => <li key={mailbox.slot}>
            <span className="font-semibold">Gmail {mailbox.slot}</span> · {mailbox.state === 'empty' ? 'Chưa cấu hình' :
              mailbox.state === 'invalid' ? 'Kiểm tra địa chỉ Gmail và App Password trong biến môi trường' :
              mailbox.lastConnectedAt ? 'Đã kết nối IMAP' : 'Chưa kiểm tra kết nối'}
            {mailbox.lastScanStatus === 'error' && <span className="ml-2 text-rose-700 dark:text-rose-300">Lần quét gần nhất gặp lỗi{mailbox.scanErrorStage ? ` khi ${scanStages[mailbox.scanErrorStage]}` : ''}</span>}
            {mailbox.lastScanStatus === 'partial' && <span className="block">Còn thư cần quét ở lượt sau.</span>}
            {mailbox.checked !== undefined && <span className="block">Lượt gần nhất đọc {mailbox.checked} thư, lưu {mailbox.added ?? 0} giao dịch.</span>}
            {mailbox.lastSyncedAt && <span className="block">Quét xong {date(mailbox.lastSyncedAt)}</span>}
          </li>)}
        </ul> : <p className="text-sm">{message ? 'Trạng thái kết nối chưa có' : 'Đang tải trạng thái Gmail…'}</p>}
        {data?.importFrom && <p className="text-sm">Nhận thư từ {date(data.importFrom)} (giờ Việt Nam)</p>}
        {data?.invalidImportFrom && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">Mốc GMAIL_IMPORT_FROM chưa hợp lệ. Hãy sửa trong Vercel để quét Gmail.</p>}
        <p className="text-sm">Quét gần nhất {data?.lastAttemptAt ? date(data.lastAttemptAt) : '· Chưa quét'}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={control} disabled={Boolean(busy) || !data?.configured || data.invalidImportFrom} onClick={() => void run('sync')}>{busy === 'sync' ? 'Đang quét Gmail…' : 'Quét Gmail ngay'}</button>
          <button type="button" className={control} disabled={Boolean(busy) || !data?.configured} onClick={() => void run('check')}>Kiểm tra kết nối IMAP</button>
        </div>
        <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void run('threshold'); }}>
          <label className="min-w-0 text-sm">Ngưỡng đưa vào Hộp Chờ Xác Nhận (₫)
            <input className="mt-1 block w-full rounded-lg border bg-white p-2 dark:border-slate-700 dark:bg-slate-950"
              value={threshold} onChange={event => setThreshold(event.target.value)} type="number" min="1" step="1" required disabled={!data || Boolean(busy)}/>
          </label>
          <button className={control} disabled={!data || Boolean(busy)}>Lưu ngưỡng</button>
        </form>
        {message && <p role="status" className="text-sm">{message}</p>}
        <h3 className="text-sm font-bold">10 log đồng bộ gần nhất</h3>
        {data?.logs.length ? <ul className="divide-y text-sm dark:divide-slate-700">
          {data.logs.map((log, index) => <li key={`${log.at}-${index}`} className="break-words py-2">
            {date(log.at)} · {log.bankCode && `${log.bankCode} · `}{labels[log.status]}
            {log.scanErrors?.map(error => <span key={error.slot} className="block">Gmail {error.slot} · {scanStages[error.stage]}</span>)}
            {log.reportedBalance !== undefined && log.balanceAfter !== undefined && <>
              <br />Số dư báo về {formatVND(log.reportedBalance)} · Số dư app {formatVND(log.balanceAfter)}
              {log.reportedBalance !== log.balanceAfter && ' · Có chênh lệch'}
            </>}
          </li>)}
        </ul> : <p className="text-sm text-slate-500">Chưa có log đồng bộ.</p>}
      </>}
    </section>
  );
}
