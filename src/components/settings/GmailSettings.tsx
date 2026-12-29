'use client';

import { GmailScanDetails } from '@/components/settings/GmailScanDetails';

import { useEffect, useId, useState } from 'react';
import { ChevronDown, ChevronUp, Mail } from 'lucide-react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND } from '@/lib/utils/formatters';
import { gmailConnectionFeedback, resolveLatestGmailScan } from '@/lib/utils/gmailClient';
import { GMAIL_SANDBOX_DISABLED, loadGmailSettings, useManualGmailScan, type GmailSettingsData } from './useManualGmailScan';
import { explainGmailLogStatus, groupGmailLogs } from '@/lib/utils/gmailLogs';

const scanStages = {connect: 'kết nối IMAP', search: 'tìm thư ngân hàng', read: 'đọc thư', save: 'lưu kết quả'};
const date = (value: string) => new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const time = (value: string) => new Date(value).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
const disabled = GMAIL_SANDBOX_DISABLED;
const control = 'min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50 dark:border-slate-700';

export function GmailSettings({ onOpenTriage }: { onOpenTriage?: () => void }) {
  const [data, setData] = useState<GmailSettingsData>();
  const [expanded, setExpanded] = useState(false);
  const contentId = useId();
  const [threshold, setThreshold] = useState('');
  const [busy, setBusy] = useState<'check' | 'threshold'>();
  const [message, setMessage] = useState('');
  const { scanning, message: scanMessage, progress: manualProgress, result: manualResult, runManual, clearMessage: clearScanMessage } =
    useManualGmailScan({
      onStart: () => setMessage(''),
      onFinished: async () => { if (!disabled) setData(await loadGmailSettings()); },
    });
  const pendingTriageCount = useFinanceStore(state => state.transactions.filter(tx => tx.triageStatus === 'PENDING_TRIAGE').length);
  const liveNeedsReview = pendingTriageCount + (data?.reconcileQueueCount ?? 0);

  useEffect(() => {
    if (disabled) return;
    let active = true;
    void loadGmailSettings().then(result => {
      if (active) { setData(result); setThreshold(String(result.triageThreshold)); }
    }).catch(() => { if (active) setMessage('Chưa tải được cài đặt Gmail.'); });
    return () => { active = false; };
  }, []);

  async function run(action: 'check' | 'threshold') {
    setBusy(action);
    setMessage('');
    clearScanMessage();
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
      setData(await loadGmailSettings());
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
  const hasScanError = data?.mailboxes.some(mailbox => mailbox.state === 'invalid' ||
    mailbox.manual?.status === 'error' || (!manualIsLatest && mailbox.lastScanStatus === 'error'));
  const collapsedSummary = disabled ? 'Gmail đang tắt trong bản thử' : !data ? 'Quét Gmail tự động từ hộp thư ngân hàng'
    : connectedCount === 0 ? 'Chưa kết nối tài khoản Gmail nào'
    : `${connectedCount} tài khoản đã kết nối · ` +
      (latestScanAt ? `Quét gần nhất ${time(latestScanAt)}` : 'Chưa quét lần nào') +
      ((manualIsLatest || scannedMailboxes.length) ? ` · ${totalAdded} thư lưu` : '') +
      (liveNeedsReview > 0 ? ` · ${liveNeedsReview} khoản cần xem` : '');
  const errorMailboxes = data?.mailboxes.filter(mailbox => !manualIsLatest && mailbox.lastScanStatus === 'error') ?? [];
  const partialMailboxes = data?.mailboxes.filter(mailbox => !manualIsLatest && mailbox.lastScanStatus === 'partial') ?? [];

  return (
    <section className="flat-card space-y-3 p-4 sm:p-5" aria-label="Tự động từ Gmail">
      <h2><button type="button" aria-expanded={expanded} aria-controls={contentId} onClick={() => setExpanded(value => !value)} className="w-full flex items-center justify-between gap-3 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500">
        <Mail size={20} className="shrink-0 text-primary-700 dark:text-primary-300" /><span className="min-w-0 flex-1"><span className="block font-bold">Giao dịch từ Gmail</span><span className="block text-xs text-slate-600 dark:text-slate-400 font-medium mt-1">{collapsedSummary}{hasScanError ? ' · Có hộp thư cần kiểm tra' : ''}</span></span>
        <span className="w-8 h-8 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">{expanded ? <ChevronUp aria-hidden="true" className="w-4 h-4" /> : <ChevronDown aria-hidden="true" className="w-4 h-4" />}</span>
      </button></h2>
      <div id={contentId} hidden={!expanded} className="space-y-3">
      {disabled ? <>
        <p className="text-sm">Gmail đang tắt trong bản xem thử.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={control} disabled={Boolean(busy) || scanning} onClick={() => void runManual()}>{scanning ? 'Đang cập nhật…' : 'Cập nhật giao dịch'}</button>
        </div>
        <p className="text-sm text-slate-500">Đối chiếu chi tiêu 15 ngày gần nhất của cả nhà (chuyển khoản, quẹt thẻ, mua online) từ email ngân hàng, gồm cả Gmail 1 và Gmail 2. Trong bản xem thử Gmail đang tắt nên bấm nút sẽ báo rõ lý do thay vì quét thật.</p>
        {liveNeedsReview > 0 && <div role="status" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/40">
          <p className="font-bold text-amber-900 dark:text-amber-200">Hiện còn {liveNeedsReview} khoản cần xem ở Hộp Chờ / Cần đối chiếu.</p>
          <button type="button" className={control} onClick={() => onOpenTriage?.()}>Mở Hộp Chờ Xác Nhận</button>
        </div>}
        {manualProgress && <p role="status" className="text-sm">{manualProgress}</p>}
        {manualResult && <div role="status" className="space-y-2 rounded-xl bg-emerald-50 p-3 text-sm dark:bg-emerald-950/40">
          <p className="font-bold">{manualResult.summary}</p>
          <GmailScanDetails mailboxes={manualResult.mailboxes} />
          {manualResult.errors.map((error, index) => <p key={index} role="alert" className="text-rose-700 dark:text-rose-300">{error}</p>)}
        </div>}
        {(scanMessage || message) && <p role="status" className="text-sm">{scanMessage || message}</p>}
      </> : <>
        {data ? <div className="space-y-1 text-sm">
          <p>{data.mailboxes.map(mailbox => `Gmail ${mailbox.slot} · ${mailbox.state === 'empty' ? 'Chưa cấu hình' :
            mailbox.state === 'invalid' ? 'Cần kiểm tra lại địa chỉ Gmail và App Password' :
            mailbox.lastConnectedAt ? 'Đã từng kết nối IMAP' : 'Chưa kiểm tra kết nối'}`).join(' · ')}</p>
          {data.mailboxes.map(({ slot, manual }) => manual && (
            <div key={slot} className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800">
              <p className="font-semibold">Gmail {slot} · Quét tay {manual.attemptedAt && date(manual.attemptedAt)}</p>
              {manual.status === 'error' ? <p role="alert" className="text-rose-700 dark:text-rose-300">
                Lỗi khi {manual.errorStage ? scanStages[manual.errorStage] : 'quét thư'}. Hãy thử lại.
              </p> : <p>{manual.status === 'partial' ? 'Chưa quét hết' : 'Đã quét'} · Đọc {manual.checked ?? 0} thư · Lưu {manual.added ?? 0} · Khớp {manual.matched ?? 0} · Cần xem {manual.needsReview ?? 0}</p>}
              {Boolean(manual.alreadyProcessed) && <p>{manual.alreadyProcessed} thư đã xử lý trước đó.</p>}
            </div>
          ))}
          {errorMailboxes.length > 0 && <p role="alert" className="text-rose-700 dark:text-rose-300">
            {errorMailboxes.map(mailbox => `Gmail ${mailbox.slot}: lần quét gần nhất gặp lỗi${mailbox.scanErrorStage ? ` khi ${scanStages[mailbox.scanErrorStage]}` : ''}.`).join(' ')}
          </p>}
          {partialMailboxes.length > 0 && <p>Còn thư cần quét ở lượt sau ({partialMailboxes.map(mailbox => `Gmail ${mailbox.slot}`).join(', ')}).</p>}
        </div> : <p className="text-sm">{message ? 'Trạng thái kết nối chưa có' : 'Đang tải trạng thái Gmail…'}</p>}
        {data?.importFrom && <p className="text-sm">Nhận thư từ {date(data.importFrom)} (giờ Việt Nam)</p>}
        {data?.invalidImportFrom && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">Mốc GMAIL_IMPORT_FROM chưa hợp lệ. Hãy sửa trong Vercel để quét Gmail.</p>}
        {data && <p className="text-sm">{latestScanAt ? `Quét gần nhất ${date(latestScanAt)}` : 'Chưa quét lần nào'}{(manualIsLatest || scannedMailboxes.length) ? ` · Đã đọc ${totalChecked} thư, lưu ${totalAdded} giao dịch mới` : ''}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={control} disabled={Boolean(busy) || scanning || !data?.configured || data.invalidImportFrom} onClick={() => void runManual()}>{scanning ? 'Đang cập nhật…' : 'Cập nhật giao dịch'}</button>
          <button type="button" className={control} disabled={Boolean(busy) || scanning || !data?.configured} onClick={() => void run('check')}>Kiểm tra kết nối IMAP</button>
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
          <GmailScanDetails mailboxes={manualResult.mailboxes} />
          {manualResult.errors.map((error, index) => <p key={index} role="alert" className="text-rose-700 dark:text-rose-300">{error}</p>)}
        </div>}
        <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void run('threshold'); }}>
          <label className="min-w-0 text-sm">Ngưỡng đưa vào Hộp Chờ Xác Nhận (₫)
            <input className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-950"
              value={threshold} onChange={event => setThreshold(event.target.value)} type="number" min="1" step="1" required disabled={!data || Boolean(busy) || scanning}/>
          </label>
          <button className={control} disabled={!data || Boolean(busy) || scanning}>Lưu ngưỡng</button>
        </form>
        {(scanMessage || message) && <p role="status" className="text-sm">{scanMessage || message}</p>}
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
