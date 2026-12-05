'use client';

import { useEffect, useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND } from '@/lib/utils/formatters';
import { gmailFeedback, requestGmailSync } from '@/lib/utils/gmailClient';

interface GmailSettingsData {
  configured: boolean;
  lastSyncedAt?: string;
  lastAttemptAt?: string;
  lastConnectedAt?: string;
  triageThreshold: number;
  logs: { at: string; status: keyof typeof labels; bankCode?: string; reportedBalance?: number; balanceAfter?: number }[];
}

const labels = {
  success: 'Thành công', pending: 'Chờ xác nhận', duplicate: 'Bỏ qua do trùng', parse_error: 'Lỗi đọc hoặc phân tích thư',
  unmatched: 'Không tìm thấy ví phù hợp', sync_error: 'Lỗi quét Gmail',
};
const date = (value: string) => new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const disabled = process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true';
const control = 'min-h-10 rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50 dark:border-slate-700';

async function loadSettings(): Promise<GmailSettingsData> {
  const response = await fetch('/api/sync/gmail', { cache: 'no-store' });
  if (!response.ok) throw Error('Chưa tải được cài đặt Gmail.');
  return response.json();
}

export function GmailSettings() {
  const [data, setData] = useState<GmailSettingsData>();
  const [threshold, setThreshold] = useState('');
  const [busy, setBusy] = useState(false);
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
    setBusy(true);
    setMessage('');
    try {
      if (action === 'sync') {
        const result = await requestGmailSync();
        if (result.added) await fetchFromCloud(true);
        setMessage(gmailFeedback(result) || 'Đã quét Gmail. Không có giao dịch mới.');
      } else if (action === 'check') {
        const response = await fetch('/api/sync/gmail/check', { method: 'POST' });
        setMessage(response.ok ? 'Đã kết nối IMAP.' : 'Chưa kết nối được IMAP. Kiểm tra thông tin Gmail và thử lại.');
      } else {
        const response = await fetch('/api/sync/gmail', {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ triageThreshold: Number(threshold) }),
        });
        setMessage(response.ok ? 'Đã lưu ngưỡng xác nhận.' : 'Nhập ngưỡng là số nguyên dương.');
      }
      setData(await loadSettings());
    } catch {
      setMessage('Không tải được kết quả Gmail. Hãy thử lại.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flat-card space-y-3 p-4 sm:p-5">
      <h2 className="font-bold">Tự Động Từ Gmail (IMAP) &amp; Thông Báo</h2>
      {disabled ? <p className="text-sm">Gmail đang tắt trong bản xem thử.</p> : <>
        <p className="text-sm font-semibold">{data ? data.configured ?
          (data.lastConnectedAt ? 'Đã kết nối IMAP' : 'Đã cấu hình biến môi trường · Chưa kiểm tra kết nối') :
          'Chưa cấu hình biến môi trường' : message ? 'Trạng thái kết nối chưa có' : 'Đang tải trạng thái Gmail…'}</p>
        <p className="text-sm">Quét gần nhất {data?.lastAttemptAt ? date(data.lastAttemptAt) : '· Chưa quét'}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={control} disabled={busy || !data?.configured} onClick={() => void run('sync')}>Quét Gmail ngay</button>
          <button type="button" className={control} disabled={busy || !data?.configured} onClick={() => void run('check')}>Kiểm tra kết nối IMAP</button>
        </div>
        <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void run('threshold'); }}>
          <label className="min-w-0 text-sm">Ngưỡng đưa vào Hộp Chờ Xác Nhận (₫)
            <input className="mt-1 block w-full rounded-lg border bg-white p-2 dark:border-slate-700 dark:bg-slate-950"
              value={threshold} onChange={event => setThreshold(event.target.value)} type="number" min="1" step="1" required disabled={!data || busy}/>
          </label>
          <button className={control} disabled={!data || busy}>Lưu ngưỡng</button>
        </form>
        {message && <p role="status" className="text-sm">{message}</p>}
        <h3 className="text-sm font-bold">10 log đồng bộ gần nhất</h3>
        {data?.logs.length ? <ul className="divide-y text-sm dark:divide-slate-700">
          {data.logs.map((log, index) => <li key={`${log.at}-${index}`} className="break-words py-2">
            {date(log.at)} · {log.bankCode && `${log.bankCode} · `}{labels[log.status]}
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
