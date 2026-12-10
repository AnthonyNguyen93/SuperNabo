'use client';

import { useEffect, useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND } from '@/lib/utils/formatters';
import { gmailConnectionFeedback, manualGmailSummary, requestManualGmailSync, resolveLatestGmailScan } from '@/lib/utils/gmailClient';
import { MANUAL_SCAN_MAX_ROUNDS } from '@/lib/utils/manualGmailReconcile';
import { explainGmailLogStatus, groupGmailLogs } from '@/lib/utils/gmailLogs';

interface GmailSettingsData {
  configured: boolean;
  importFrom?: string;
  invalidImportFrom?: boolean;
  lastAttemptAt?: string;
  manualLastAt?: string;
  manualChecked?: number;
  manualAdded?: number;
  manualMatched?: number;
  manualNeedsReview?: number;
  manualPartial?: boolean;
  reconcileQueueCount?: number;
  mailboxes: { slot: number; state: 'ready' | 'empty' | 'invalid'; lastConnectedAt?: string;
    lastSyncedAt?: string; lastScanStatus?: 'complete' | 'partial' | 'error'; scanErrorStage?: keyof typeof scanStages; checked?: number; added?: number }[];
  triageThreshold: number;
  logs: { at: string; status: keyof typeof labels; bankCode?: string; reportedBalance?: number; balanceAfter?: number; reason?: string; scanErrors?: { slot: number; stage: keyof typeof scanStages }[] }[];
}

const scanStages = {connect: 'kết nối IMAP', search: 'tìm thư ngân hàng', read: 'đọc thư', save: 'lưu kết quả'};
const labels = {
  success: 'Thành công', pending: 'Chờ xác nhận', duplicate: 'Bỏ qua do trùng', parse_error: 'Lỗi đọc hoặc phân tích thư',
  scan_complete: 'Đã quét xong', unmatched: 'Không tìm thấy ví phù hợp', sync_error: 'Lỗi quét Gmail',
  matched: 'Đã khớp với giao dịch nhập tay', skipped: 'Bỏ qua thư cũ đã tính vào số dư',
};
const date = (value: string) => new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const time = (value: string) => new Date(value).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
const disabled = process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true';
const control = 'min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50 dark:border-slate-700';

async function loadSettings(): Promise<GmailSettingsData> {
  const response = await fetch('/api/sync/gmail', { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw Error('Chưa tải được cài đặt Gmail.');
  return response.json();
}

export function GmailSettings({ onOpenTriage }: { onOpenTriage?: () => void }) {
  const [data, setData] = useState<GmailSettingsData>();
  const [expanded, setExpanded] = useState(false);
  const contentId = useId();
  const [threshold, setThreshold] = useState('');
  const [busy, setBusy] = useState<'manual' | 'check' | 'threshold'>();
  const [message, setMessage] = useState('');
  const [manualProgress, setManualProgress] = useState('');
  const [manualResult, setManualResult] = useState<{ summary: string; errors: string[]; needsReview: number } | null>(null);
  const fetchFromCloud = useFinanceStore(state => state.fetchFromCloud);
  const pendingTriageCount = useFinanceStore(state => state.transactions.filter(tx => tx.triageStatus === 'PENDING_TRIAGE').length);
  const liveNeedsReview = pendingTriageCount + (data?.reconcileQueueCount ?? 0);

  useEffect(() => {
    if (disabled) return;
    let active = true;
    void loadSettings().then(result => {
      if (active) { setData(result); setThreshold(String(result.triageThreshold)); }
    }).catch(() => { if (active) setMessage('Chưa tải được cài đặt Gmail.'); });
    return () => { active = false; };
  }, []);

  // Quét tay ("Cập nhật giao dịch"): quét cả hai Gmail trong 15 ngày gần nhất
  // theo thời điểm thư đến. Server trả về theo từng lượt; còn thư chưa quét
  // hết thì gọi tiếp lượt sau (dùng chỗ dừng đã lưu trên server). Một Gmail
  // lỗi vẫn giữ kết quả của Gmail còn lại.
  async function runManual() {
    setBusy('manual');
    setMessage('');
    setManualResult(null);
    setManualProgress('Đang quét Gmail 1 và Gmail 2 trong 15 ngày qua…');
    let added = 0;
    let addedConfirmed = 0;
    let matched = 0;
    let needsReview = 0;
    let checked = 0;
    const errors: string[] = [];
    let blocked = false;
    try {
      for (let round = 1; round <= MANUAL_SCAN_MAX_ROUNDS; round++) {
        if (round > 1) setManualProgress(`Đã xử lý lượt ${round - 1}, còn thư cần quét — đang xử lý tiếp (lượt ${round})…`);
        const result = await requestManualGmailSync();
        if (result.httpStatus === 403) {
          setMessage(disabled ? 'Gmail đang tắt trong bản xem thử nên chưa quét được. Trên bản chính, nút này sẽ quét 2 Gmail trong 15 ngày qua.' : 'Chưa có quyền quét Gmail. Thử tải lại trang rồi bấm lại.');
          blocked = true;
          break;
        }
        if (result.status === 'error') {
          setMessage('Chưa quét được Gmail. Có thể xem lại thời gian quét hoặc thử lại.');
          blocked = true;
          break;
        }
        if (result.status === 'cooldown') {
          setMessage('Gmail đang quét hoặc vừa quét xong. Đợi ít phút rồi bấm lại.');
          blocked = true;
          break;
        }
        if (result.status === 'unconfigured') {
          setMessage('Chưa cấu hình tài khoản Gmail nào.');
          blocked = true;
          break;
        }
        if (result.error === 'invalid_import_from') {
          setMessage('Mốc GMAIL_IMPORT_FROM chưa hợp lệ. Hãy kiểm tra cấu hình Vercel.');
          blocked = true;
          break;
        }
        added += result.added;
        addedConfirmed += result.addedConfirmed;
        matched += result.matched;
        needsReview += result.needsReview;
        checked += result.checked;
        for (const mailbox of (result.mailboxes ?? []).filter(mailbox => mailbox.status === 'error')) {
          errors.push(`Gmail ${mailbox.slot} chưa quét được${mailbox.errorStage ? ` (lỗi khi ${scanStages[mailbox.errorStage]})` : ''}. Kết quả của Gmail còn lại vẫn giữ nguyên.`);
        }
        if (!result.partial) break;
        if (round === MANUAL_SCAN_MAX_ROUNDS) {
          errors.push('Vẫn còn thư chưa quét hết sau nhiều lượt, bấm lại để quét tiếp.');
        }
      }
      if (!blocked) setManualResult({ summary: manualGmailSummary({ success: true, status: 'complete', added,
        addedConfirmed, matched, needsReview, checked, partial: false, mailboxes: [] }),
        errors, needsReview });
      if (added || matched) await fetchFromCloud(true);
      if (!disabled) setData(await loadSettings());
    } catch {
      setMessage('Chưa nhận được kết quả quét tay. Có thể xem lại thời gian quét hoặc thử lại.');
    } finally {
      setManualProgress('');
      setBusy(undefined);
    }
  }

  async function run(action: 'check' | 'threshold') {
    setBusy(action);
    setMessage('');
    try {
      if (action === 'check') {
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

  // Tóm tắt 1 dòng để vẫn thấy trạng thái khi mục đang thu gọn:
  // "2 tài khoản đã kết nối · Quét gần nhất 00:58 · 0 thư lưu".
  const connectedCount = data?.mailboxes.filter(mailbox => mailbox.state === 'ready' && mailbox.lastConnectedAt).length ?? 0;
  const { manualIsLatest, scannedMailboxes, totalChecked, totalAdded, latestScanAt } = data
    ? resolveLatestGmailScan(data)
    : { manualIsLatest: false, scannedMailboxes: [], totalChecked: 0, totalAdded: 0, latestScanAt: undefined };
  const hasScanError = data?.mailboxes.some(mailbox => mailbox.lastScanStatus === 'error');
  const collapsedSummary = !data ? 'Quét Gmail tự động từ hộp thư ngân hàng'
    : connectedCount === 0 ? 'Chưa kết nối tài khoản Gmail nào'
    : `${connectedCount} tài khoản đã kết nối · ` +
      (latestScanAt ? `Quét gần nhất ${time(latestScanAt)}` : 'Chưa quét lần nào') +
      ((manualIsLatest || scannedMailboxes.length) ? ` · ${totalAdded} thư lưu` : '') +
      (liveNeedsReview > 0 ? ` · ${liveNeedsReview} khoản cần xem` : '');
  const errorMailboxes = data?.mailboxes.filter(mailbox => mailbox.lastScanStatus === 'error') ?? [];
  const partialMailboxes = data?.mailboxes.filter(mailbox => mailbox.lastScanStatus === 'partial') ?? [];

  return (
    <section className="flat-card space-y-3 p-4 sm:p-5" aria-label="Tự động từ Gmail">
      <h2><button type="button" aria-expanded={expanded} aria-controls={contentId} onClick={() => setExpanded(value => !value)} className="w-full flex items-center justify-between gap-3 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
        <span className="min-w-0"><span className="block font-bold">Tự Động Từ Gmail (IMAP) &amp; Thông Báo</span><span className="block text-xs text-slate-500 font-medium mt-1">{collapsedSummary}{hasScanError ? ' · Lần quét gần nhất gặp lỗi' : ''} • Chạm để {expanded ? 'thu gọn' : 'mở rộng'}</span></span>
        <span className="w-8 h-8 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">{expanded ? <ChevronUp aria-hidden="true" className="w-4 h-4" /> : <ChevronDown aria-hidden="true" className="w-4 h-4" />}</span>
      </button></h2>
      <div id={contentId} hidden={!expanded} className="space-y-3">
      {disabled ? <>
        <p className="text-sm">Gmail đang tắt trong bản xem thử.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={control} disabled={Boolean(busy)} onClick={() => void runManual()}>{busy === 'manual' ? 'Đang cập nhật…' : 'Cập nhật giao dịch'}</button>
        </div>
        <p className="text-sm text-slate-500">Đối chiếu chi tiêu 15 ngày gần nhất của cả nhà (chuyển khoản, quẹt thẻ, mua online) từ email ngân hàng, gồm cả Gmail 1 và Gmail 2. Trong bản xem thử Gmail đang tắt nên bấm nút sẽ báo rõ lý do thay vì quét thật.</p>
        {liveNeedsReview > 0 && <div role="status" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/40">
          <p className="font-bold text-amber-900 dark:text-amber-200">Hiện còn {liveNeedsReview} khoản cần xem ở Hộp Chờ / Cần đối chiếu.</p>
          <button type="button" className={control} onClick={() => onOpenTriage?.()}>Mở Hộp Chờ Xác Nhận</button>
        </div>}
        {manualProgress && <p role="status" className="text-sm">{manualProgress}</p>}
        {manualResult && <div role="status" className="space-y-2 rounded-xl bg-emerald-50 p-3 text-sm dark:bg-emerald-950/40">
          <p className="font-bold">{manualResult.summary}</p>
          {manualResult.errors.map((error, index) => <p key={index} role="alert" className="text-rose-700 dark:text-rose-300">{error}</p>)}
        </div>}
        {message && <p role="status" className="text-sm">{message}</p>}
      </> : <>
        {data ? <div className="space-y-1 text-sm">
          <p>{data.mailboxes.map(mailbox => `Gmail ${mailbox.slot} · ${mailbox.state === 'empty' ? 'Chưa cấu hình' :
            mailbox.state === 'invalid' ? 'Cần kiểm tra lại địa chỉ Gmail và App Password' :
            mailbox.lastConnectedAt ? 'Đã kết nối IMAP' : 'Chưa kiểm tra kết nối'}`).join(' · ')}</p>
          {errorMailboxes.length > 0 && <p role="alert" className="text-rose-700 dark:text-rose-300">
            {errorMailboxes.map(mailbox => `Gmail ${mailbox.slot}: lần quét gần nhất gặp lỗi${mailbox.scanErrorStage ? ` khi ${scanStages[mailbox.scanErrorStage]}` : ''}.`).join(' ')}
          </p>}
          {partialMailboxes.length > 0 && <p>Còn thư cần quét ở lượt sau ({partialMailboxes.map(mailbox => `Gmail ${mailbox.slot}`).join(', ')}).</p>}
        </div> : <p className="text-sm">{message ? 'Trạng thái kết nối chưa có' : 'Đang tải trạng thái Gmail…'}</p>}
        {data?.importFrom && <p className="text-sm">Nhận thư từ {date(data.importFrom)} (giờ Việt Nam)</p>}
        {data?.invalidImportFrom && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">Mốc GMAIL_IMPORT_FROM chưa hợp lệ. Hãy sửa trong Vercel để quét Gmail.</p>}
        {data && <p className="text-sm">{latestScanAt ? `Quét gần nhất ${date(latestScanAt)}` : 'Chưa quét lần nào'}{(manualIsLatest || scannedMailboxes.length) ? ` · Đã đọc ${totalChecked} thư, lưu ${totalAdded} giao dịch mới` : ''}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={control} disabled={Boolean(busy) || !data?.configured || data.invalidImportFrom} onClick={() => void runManual()}>{busy === 'manual' ? 'Đang cập nhật…' : 'Cập nhật giao dịch'}</button>
          <button type="button" className={control} disabled={Boolean(busy) || !data?.configured} onClick={() => void run('check')}>Kiểm tra kết nối IMAP</button>
        </div>
        <p className="text-sm text-slate-500">Đối chiếu chi tiêu 15 ngày gần nhất của cả nhà (chuyển khoản, quẹt thẻ, mua online) từ email ngân hàng, gồm cả Gmail 1 và Gmail 2.</p>
        {data?.manualLastAt && <p className="text-sm">Cập nhật tay gần nhất {date(data.manualLastAt)}{data.manualPartial ? ' · Còn thư chưa quét hết, bấm lại để quét tiếp' : ''}</p>}
        {liveNeedsReview > 0 && <div role="status" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/40">
          <p className="font-bold text-amber-900 dark:text-amber-200">Hiện còn {liveNeedsReview} khoản cần xem ở Hộp Chờ / Cần đối chiếu.</p>
          <button type="button" className={control} onClick={() => onOpenTriage?.()}>Mở Hộp Chờ Xác Nhận</button>
        </div>}
        {manualProgress && <p role="status" className="text-sm">{manualProgress}</p>}
        {manualResult && <div role="status" className="space-y-2 rounded-xl bg-emerald-50 p-3 text-sm dark:bg-emerald-950/40">
          <p className="font-bold">{manualResult.summary}</p>
          {manualResult.errors.map((error, index) => <p key={index} role="alert" className="text-rose-700 dark:text-rose-300">{error}</p>)}
        </div>}
        <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void run('threshold'); }}>
          <label className="min-w-0 text-sm">Ngưỡng đưa vào Hộp Chờ Xác Nhận (₫)
            <input className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-950"
              value={threshold} onChange={event => setThreshold(event.target.value)} type="number" min="1" step="1" required disabled={!data || Boolean(busy)}/>
          </label>
          <button className={control} disabled={!data || Boolean(busy)}>Lưu ngưỡng</button>
        </form>
        {message && <p role="status" className="text-sm">{message}</p>}
        <h3 className="text-sm font-bold">10 log đồng bộ gần nhất</h3>
        {data?.logs.length ? <ul className="divide-y text-sm dark:divide-slate-700">
          {groupGmailLogs(data.logs).map((group, index) => <li key={`${group.log.at}-${index}`} className="break-words py-2">
            {group.count > 1 ? `${time(group.firstAt)}–${time(group.lastAt)} · ×${group.count} lần` : date(group.log.at)}{group.bankCode && ` · ${group.bankCode}`}
            <span className="block">{explainGmailLogStatus(group.status)}</span>
            {group.reason && <span className="block text-slate-500">Lý do: {group.reason}</span>}
            {group.log.scanErrors?.map(error => <span key={error.slot} className="block">Gmail {error.slot} · {scanStages[error.stage]}</span>)}
            {group.log.reportedBalance !== undefined && group.log.balanceAfter !== undefined && <>
              <br />Số dư báo về {formatVND(group.log.reportedBalance)} · Số dư app {formatVND(group.log.balanceAfter)}
              {group.log.reportedBalance !== group.log.balanceAfter && ' · Có chênh lệch'}
            </>}
          </li>)}
        </ul> : <p className="text-sm text-slate-500">Chưa có log đồng bộ.</p>}
      </>}
      </div>
    </section>
  );
}
