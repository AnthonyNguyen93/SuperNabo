'use client';

import React, { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Moon, Sun, Zap, RefreshCw, Calendar, Sparkles } from 'lucide-react';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';
import { DatePickerModal } from './DatePickerModal';

interface HeaderProps {
  onOpenSmartPaste: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenSmartPaste }) => {
  const {
    isDarkMode,
    toggleDarkMode,
    selectedMonth,
    selectedYear,
    syncStatus,
    isSyncing,
    fetchFromCloud,
    familySyncCode,
  } = useFinanceStore();

  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();
  const todayDayMonth = format(now, 'dd/MM');

  const isCurrentPeriod = selectedMonth === currentMonth && selectedYear === currentYear;

  return (
    <>
      <header className="sticky top-0 z-30 w-full glass-card border-b border-slate-200/80 dark:border-slate-800/80 transition-colors duration-200">
        <div className="max-w-4xl mx-auto px-4 pt-safe-top">
          <div className="flex items-center justify-between h-16 py-1">
            {/* Logo & Couple Tag */}
            <div className="flex items-center space-x-3">
              <div className="w-11 h-11 rounded-2xl overflow-hidden shadow-md shadow-amber-500/20 ring-2 ring-amber-400/50 shrink-0 bg-amber-100 dark:bg-amber-950/40 flex items-center justify-center">
                <img src="/logo.png" alt="Nabo Final Logo" className="w-full h-full object-cover" />
              </div>
              <div className="hidden sm:block">
                <div className="flex items-center space-x-2">
                  <span className="font-extrabold text-xl tracking-tight bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-500 bg-clip-text text-transparent drop-shadow-sm">
                    Nabo Final
                  </span>
                  {/* Cloud Sync Status Badge */}
                  <button
                    type="button"
                    onClick={() => fetchFromCloud(true)}
                    className={`min-h-[30px] text-[11px] font-bold px-2.5 py-1 rounded-full flex items-center space-x-1.5 border transition-all cursor-pointer ${
                      isSyncing || syncStatus === 'syncing'
                        ? 'bg-amber-500/15 text-amber-500 border-amber-500/30 animate-pulse'
                        : syncStatus === 'synced'
                        ? 'bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                        : 'bg-slate-500/15 text-slate-400 border-slate-500/30'
                    }`}
                    title={`Đồng bộ Cloud 2 Vợ Chồng (Mã: ${familySyncCode}) - Bấm để làm mới`}
                  >
                    <span className={`w-2 h-2 rounded-full ${isSyncing ? 'bg-amber-400 animate-ping' : 'bg-emerald-400'}`} />
                    <span>Đồng bộ</span>
                    <RefreshCw className={`w-3 h-3 ml-0.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  </button>
                </div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Tài chính gia đình 🐷
                </p>
              </div>
            </div>

            {/* Date Button & Actions */}
            <div className="flex items-center space-x-2">
              {/* Nút Chọn Ngày/Tháng dạng "Hôm nay 19/08" kèm Popup Lịch */}
              <button
                type="button"
                onClick={() => setIsDatePickerOpen(true)}
                className="min-h-[40px] flex items-center space-x-1.5 px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-bold border border-slate-200/80 dark:border-slate-700 shadow-2xs active:scale-95 transition-all cursor-pointer"
                title="Bấm để chọn tháng / ngày xem báo cáo"
              >
                <Calendar className="w-4 h-4 text-indigo-500 shrink-0" />
                <span className="whitespace-nowrap">
                  {isCurrentPeriod ? `Hôm nay ${todayDayMonth}` : `T${selectedMonth}/${selectedYear}`}
                </span>
                {!isCurrentPeriod && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-400 font-bold">
                    Lịch sử
                  </span>
                )}
              </button>

              {/* Smart Paste Quick Action */}
              <button
                type="button"
                onClick={onOpenSmartPaste}
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-2xl bg-gradient-to-r from-amber-500/15 to-orange-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 hover:bg-amber-500/20 active:scale-95 transition-all shadow-sm flex items-center justify-center cursor-pointer"
                title="Dán nhanh thông báo ngân hàng (Smart Paste)"
              >
                <Zap className="w-4.5 h-4.5 fill-amber-500/20" />
              </button>

              {/* Dark / Light Mode Toggle */}
              <button
                type="button"
                onClick={toggleDarkMode}
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition-all border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-center cursor-pointer"
                title="Chuyển đổi giao diện Sáng/Tối"
              >
                {isDarkMode ? <Sun className="w-4.5 h-4.5 text-amber-400" /> : <Moon className="w-4.5 h-4.5 text-slate-700" />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Date Picker Calendar Popup Modal */}
      <DatePickerModal
        isOpen={isDatePickerOpen}
        onClose={() => setIsDatePickerOpen(false)}
      />
    </>
  );
};
