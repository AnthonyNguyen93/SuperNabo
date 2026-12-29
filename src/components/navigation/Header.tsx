'use client';

import { useEffect, useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Moon, Sun, Zap, RefreshCw, CalendarDays, CloudOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { DatePickerModal } from './DatePickerModal';
import { NaboLogo } from '@/components/ui/NaboLogo';
import { gmailFeedback, requestGmailSync } from '@/lib/utils/gmailClient';
import { playTapSound } from '@/lib/utils/soundAndHaptics';

export function Header({ onOpenSmartPaste, children }: { onOpenSmartPaste: () => void; children?: ReactNode }) {
  const { isDarkMode, toggleDarkMode, selectedMonth, selectedYear, syncStatus, isSyncing, pendingCloudWrite, fetchFromCloud } = useFinanceStore();
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [manualSync, setManualSync] = useState(false);
  const [feedback, setFeedback] = useState('');

  const period = `${String(selectedMonth).padStart(2, '0')}/${selectedYear}`;
  const preview = process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true';
  const pending = manualSync || isSyncing || syncStatus === 'syncing';
  const offline = syncStatus === 'offline' || syncStatus === 'error';
  const syncLabel = pending ? 'Đang đồng bộ' : pendingCloudWrite ? 'Chờ gửi' : offline ? 'Mất kết nối' : 'Đồng bộ';

  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDarkMode ? '#020617' : '#ffffff');
  }, [isDarkMode]);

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
        // Even zero additions can include matched payments or reprocessed inbox entries.
        const refreshed = !result || ['unconfigured', 'cooldown'].includes(result.status) || await fetchFromCloud(true);
        const message = result ? gmailFeedback(result) : 'Chưa quét được Gmail.';
        setFeedback([refreshed ? (message ? 'Đã đồng bộ' : 'Đã đồng bộ mới nhất') : 'Chưa tải được giao dịch vừa lưu', message].filter(Boolean).join(' · '));
      }
    } catch {
      setFeedback('Chưa đồng bộ được. Hãy thử lại.');
    } finally {
      setManualSync(false);
    }
  }

  const iconButton = 'grid h-11 w-11 place-items-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800';
  const SyncIcon = offline && !pending ? CloudOff : RefreshCw;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between px-3 pt-[env(safe-area-inset-top)] sm:px-6 lg:min-h-[76px]">
          <div className="flex items-center gap-2">
            <NaboLogo size={33} showGlow={false} />
            <div>
              <span className="whitespace-nowrap text-base font-extrabold tracking-tight sm:text-lg">SuperNaBo</span>
              {preview && <p role="status" className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">Bản thử · Dữ liệu mẫu</p>}
            </div>
          </div>
          {children}
          <div className="flex items-center sm:gap-1">
            <button type="button" onClick={syncNow} disabled={manualSync} aria-busy={pending}
              className={`flex h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-2 text-xs font-semibold ${offline || pendingCloudWrite ? 'text-amber-700 dark:text-amber-300' : 'text-primary-700 dark:text-primary-300'}`}
              title="Làm mới dữ liệu đồng bộ" aria-label={syncLabel}>
              <SyncIcon aria-hidden size={18} className={pending ? 'animate-spin' : ''} />
              <span className="hidden min-[1150px]:inline">{syncLabel}</span>
            </button>
            <button type="button" onClick={() => { playTapSound('tick'); setIsDatePickerOpen(true); }}
              className="flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-[13px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label={`Chọn tháng báo cáo, đang xem tháng ${selectedMonth}/${selectedYear}`}>
              <CalendarDays aria-hidden size={17} className="hidden min-[375px]:block" />{period}
            </button>
            <button type="button" onClick={() => { playTapSound('pop'); onOpenSmartPaste(); }}
              className={`${iconButton} hidden sm:grid`} title="Nhập nhanh (Smart Paste ⚡)" aria-label="Nhập nhanh (Smart Paste ⚡)">
              <Zap aria-hidden size={19} />
            </button>
            <button type="button" onClick={() => { playTapSound('pop'); toggleDarkMode(); }}
              className={iconButton} aria-label="Chuyển đổi giao diện Sáng/Tối" aria-pressed={isDarkMode} title="Chuyển đổi giao diện Sáng/Tối">
              {isDarkMode ? <Sun aria-hidden className="h-5 w-5 text-amber-400" /> : <Moon aria-hidden className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {(!pending && (offline || pendingCloudWrite)) && <button onClick={syncNow} type="button" className="w-full bg-amber-100 p-2 text-xs font-semibold text-amber-950">
          {pendingCloudWrite ? 'Có thay đổi chưa gửi lên cloud' : 'Chưa tải được dữ liệu mới'} · Thử lại
        </button>}
        <div role="status" className={feedback ? 'pointer-events-none absolute left-3 right-3 top-full mx-auto mt-1 w-fit max-w-[calc(100%-1.5rem)] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium shadow-md dark:border-slate-700 dark:bg-slate-900' : 'sr-only'}>
          {feedback}
        </div>
      </header>
      <DatePickerModal isOpen={isDatePickerOpen} onClose={() => setIsDatePickerOpen(false)} />
    </>
  );
}
