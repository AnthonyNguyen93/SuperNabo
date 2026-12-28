'use client';

import { useEffect, useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Moon, Sun, Zap, RefreshCw, Calendar } from 'lucide-react';
import { vietnamDate } from '@/lib/utils/calendar';
import { DatePickerModal } from './DatePickerModal';
import { NaboLogo } from '@/components/ui/NaboLogo';
import { gmailFeedback, requestGmailSync } from '@/lib/utils/gmailClient';
import { playTapSound } from '@/lib/utils/soundAndHaptics';

export function Header({ onOpenSmartPaste }: { onOpenSmartPaste: () => void }) {
  const { isDarkMode, toggleDarkMode, selectedMonth, selectedYear, syncStatus, isSyncing, fetchFromCloud } = useFinanceStore();
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [manualSync, setManualSync] = useState(false);
  const [feedback, setFeedback] = useState('');

  const [year, month, day] = vietnamDate().split('-');
  const isCurrentPeriod = Number(month) === selectedMonth && Number(year) === selectedYear;
  const period = isCurrentPeriod ? `${day}/${month}` : `T${selectedMonth}/${selectedYear}`;
  const pending = manualSync || isSyncing || syncStatus === 'syncing';
  const dot = pending ? 'animate-pulse bg-amber-500' : syncStatus === 'synced' ? 'bg-emerald-600' : 'bg-slate-400';

  useEffect(() => {
    if (!feedback || manualSync) return;
    const timer = window.setTimeout(() => setFeedback(''), 4500);
    return () => window.clearTimeout(timer);
  }, [feedback, manualSync]);

  async function syncNow() {
    if (manualSync) return;
    playTapSound('tick');
    setManualSync(true);
    setFeedback('Đang đồng bộ…');
    try {
      const success = await fetchFromCloud(true);
      if (process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true') {
        setFeedback('Đồng bộ cloud đang tắt trong bản xem thử.');
      } else if (!success) {
        setFeedback('Chưa đồng bộ được. Hãy kiểm tra kết nối rồi thử lại.');
      } else {
        const result = await requestGmailSync().catch(() => null);
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('supernabo:gmail-reconcile-updated'));
        const refreshed = !result?.added || await fetchFromCloud(true);
        const message = result ? gmailFeedback(result) : 'Chưa quét được Gmail.';
        setFeedback([refreshed ? (message ? 'Đã đồng bộ' : 'Đã đồng bộ mới nhất') : 'Chưa tải được giao dịch vừa lưu', message].filter(Boolean).join(' · '));
      }
    } catch {
      setFeedback('Chưa đồng bộ được. Hãy thử lại.');
    } finally {
      setManualSync(false);
    }
  }

  const iconButton = 'grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';

  return (
    <>
      <header className="sticky top-0 z-30 w-full border-b border-white/20 bg-white/90 backdrop-blur-2xl dark:border-white/5 dark:bg-slate-950/90">
        <div className="mx-auto max-w-4xl px-3 pt-safe-top sm:px-4">
          <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-2 gap-y-1 py-1.5">
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
              <NaboLogo size={32} className="shrink-0 rounded-lg shadow-xs" />
              <div>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="whitespace-nowrap text-sm font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-xl">
                    SuperNaBo
                  </span>
                  <button type="button" onClick={syncNow} disabled={manualSync} aria-busy={pending}
                    className="flex min-h-11 items-center gap-1 whitespace-nowrap rounded-lg border border-primary-200 bg-primary-50 px-2 text-xs font-semibold text-primary-800 disabled:opacity-75 dark:border-primary-800 dark:bg-primary-950 dark:text-primary-100 sm:px-2.5"
                    title="Làm mới dữ liệu đồng bộ">
                    <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
                    Đồng bộ
                    <RefreshCw aria-hidden="true" className={`hidden h-3 w-3 sm:block ${pending ? 'animate-spin' : ''}`} />
                  </button>
                </div>
                <p className="hidden text-xs font-medium text-primary-600 dark:text-primary-400 md:block">Tài chính gia đình &amp; tối ưu thẻ</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button type="button" onClick={() => { playTapSound('tick'); setIsDatePickerOpen(true); }}
                className="flex min-h-11 items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 px-2.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800 sm:px-3"
                aria-label={`Chọn tháng báo cáo, đang xem tháng ${selectedMonth}/${selectedYear}`}
                title="Bấm để chọn tháng / ngày xem báo cáo">
                <Calendar aria-hidden="true" className="h-4 w-4 shrink-0 text-primary-600" />
                <span className="whitespace-nowrap">{!isCurrentPeriod ? `T${selectedMonth}` : period}<span className="hidden sm:inline">{!isCurrentPeriod ? `/${selectedYear}` : ''}</span></span>
              </button>
              <button type="button" onClick={() => { playTapSound('pop'); onOpenSmartPaste(); }}
                className={iconButton} title="Nhập nhanh (Smart Paste ⚡)" aria-label="Nhập nhanh (Smart Paste ⚡)">
                <Zap aria-hidden="true" className="h-5 w-5 fill-primary-500/20 text-primary-600 dark:text-primary-400" />
              </button>
              <button type="button" onClick={() => { playTapSound('tick'); toggleDarkMode(); }}
                className={iconButton} aria-label="Chuyển đổi giao diện Sáng/Tối" title="Chuyển đổi giao diện Sáng/Tối">
                {isDarkMode ? <Sun aria-hidden="true" className="h-5 w-5 text-amber-400" /> : <Moon aria-hidden="true" className="h-5 w-5" />}
              </button>
            </div>
          </div>
        </div>
        <div role="status" className={feedback ? 'pointer-events-none absolute left-3 right-3 top-full mx-auto mt-1 w-fit max-w-[calc(100%-1.5rem)] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium shadow-md dark:border-slate-700 dark:bg-slate-900' : 'sr-only'}>
          {feedback}
        </div>
      </header>
      <DatePickerModal isOpen={isDatePickerOpen} onClose={() => setIsDatePickerOpen(false)} />
    </>
  );
}
