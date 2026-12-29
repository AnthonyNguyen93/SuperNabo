'use client';

import { GmailScanDetails } from '@/components/settings/GmailScanDetails';

import { useEffect, useState } from 'react';
import { MailSearch, RefreshCw } from 'lucide-react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { resolveLatestGmailScan } from '@/lib/utils/gmailClient';
import {
  GMAIL_SANDBOX_DISABLED,
  loadGmailSettings,
  useManualGmailScan,
  type GmailSettingsData,
} from '@/components/settings/useManualGmailScan';

const dateTime = (value: string) =>
  new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

// Thẻ nút quét Gmail nổi bật ở đầu Tổng quan: quét tay là luồng chính
// (cron đã tắt) nên nút "Cập nhật giao dịch" cần dễ thấy, dễ bấm.
// Dùng chung hook quét với mục Cài đặt — hành vi quét không đổi.
export function DashboardScanCard() {
  const [data, setData] = useState<GmailSettingsData>();
  const [loadFailed, setLoadFailed] = useState(false);
  const pendingTriageCount = useFinanceStore(
    state => state.transactions.filter(tx => tx.triageStatus === 'PENDING_TRIAGE').length,
  );
  const { scanning, message, progress, result, runManual } = useManualGmailScan();

  useEffect(() => {
    if (GMAIL_SANDBOX_DISABLED) return;
    let active = true;
    const refresh = () => {
      void loadGmailSettings()
        .then(settings => { if (active) { setData(settings); setLoadFailed(false); } })
        .catch(() => { if (active) setLoadFailed(true); });
    };
    refresh();
    window.addEventListener('supernabo:gmail-reconcile-updated', refresh);
    return () => {
      active = false;
      window.removeEventListener('supernabo:gmail-reconcile-updated', refresh);
    };
  }, []);

  const needsReview = pendingTriageCount + (data?.reconcileQueueCount ?? 0);
  const { latestScanAt } = data
    ? resolveLatestGmailScan(data)
    : { latestScanAt: undefined };
  const subtitle = GMAIL_SANDBOX_DISABLED
    ? 'Bản thử không đọc thư thật.'
    : loadFailed
      ? 'Chưa tải được trạng thái Gmail. Vẫn bấm quét được, hoặc thử tải lại trang.'
      : !data
        ? 'Đang tải trạng thái Gmail…'
        : !data.configured
          ? 'Chưa cấu hình tài khoản Gmail nào.'
          : latestScanAt
            ? `Quét gần nhất ${dateTime(latestScanAt)} · Đối chiếu 15 ngày qua`
            : 'Chưa quét lần nào · Đối chiếu 15 ngày qua';
  const buttonDisabled = scanning
    || (!GMAIL_SANDBOX_DISABLED && Boolean(data) && (!data?.configured || data?.invalidImportFrom));

  return (
    <section id="gmail-scan"
      aria-label="Cập nhật giao dịch từ Gmail"
      className="flat-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
          <MailSearch aria-hidden="true" className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">Thư ngân hàng · Gmail</h2>
          <p className="mt-0.5 break-words text-xs text-slate-600 dark:text-slate-300">{subtitle}</p>
          {needsReview > 0 && (
            <button
              type="button"
              className="mt-1 min-h-11 text-left text-sm font-semibold text-amber-800 underline dark:text-amber-200"
              onClick={() => document.getElementById('hop-cho')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            >
              {needsReview} khoản cần kiểm tra
            </button>
          )}
        </div>
        <button
          type="button"
          disabled={buttonDisabled}
          onClick={() => void runManual()}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-50"
        >
          <RefreshCw aria-hidden="true" className={`h-5 w-5 ${scanning ? 'animate-spin' : ''}`} />
          {scanning ? 'Đang cập nhật…' : 'Cập nhật giao dịch'}
        </button>
      </div>
      {progress && <p role="status" className="mt-3 text-sm">{progress}</p>}
      {result && (
        <div role="status" className="mt-3 space-y-2 rounded-xl bg-white/70 p-3 text-sm dark:bg-slate-900/60">
          <p className="font-bold">{result.summary}</p>
          <GmailScanDetails mailboxes={result.mailboxes} />
          {result.errors.map((error, index) => (
            <p key={index} role="alert" className="text-rose-700 dark:text-rose-300">{error}</p>
          ))}
        </div>
      )}
      {message && <p role="status" className="mt-3 text-sm">{message}</p>}
    </section>
  );
}
