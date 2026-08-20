'use client';

import React, { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Moon, Sun, Zap, RefreshCw, Calendar } from 'lucide-react';
import { format } from 'date-fns';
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
      <header className="sticky top-0 z-30 w-full bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 transition-colors">
        <div className="max-w-4xl mx-auto px-4 pt-safe-top">
          <div className="flex items-center justify-between h-16 py-1">
            {/* Logo & App Brand */}
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700 bg-white flex items-center justify-center shadow-xs">
                <img src="/logo.png" alt="Nabo Final Logo" className="w-full h-full object-cover" />
              </div>
              <div className="hidden sm:block">
                <div className="flex items-center space-x-2">
                  <span className="font-bold text-xl text-slate-900 dark:text-white tracking-tight">
                    Nabo Final
                  </span>
                  {/* Cloud Sync Status Badge */}
                  <button
                    type="button"
                    onClick={() => fetchFromCloud(true)}
                    className={`min-h-[28px] text-xs font-semibold px-2.5 py-0.5 rounded-lg flex items-center space-x-1.5 border transition-all cursor-pointer ${
                      isSyncing || syncStatus === 'syncing'
                        ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-300 animate-pulse'
                        : syncStatus === 'synced'
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-300 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-600 border-slate-300'
                    }`}
                    title={`Đồng bộ Cloud (Mã: ${familySyncCode}) - Bấm để làm mới`}
                  >
                    <span className={`w-2 h-2 rounded-full ${isSyncing ? 'bg-amber-500 animate-ping' : 'bg-emerald-500'}`} />
                    <span>Đồng bộ</span>
                    <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                  </button>
                </div>
                <p className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  Tài chính gia đình 🐷
                </p>
              </div>
            </div>

            {/* Date Button & Quick Actions */}
            <div className="flex items-center space-x-2">
              {/* Nút Chọn Tháng/Lịch */}
              <button
                type="button"
                onClick={() => setIsDatePickerOpen(true)}
                className="min-h-[40px] flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-semibold border border-slate-300 dark:border-slate-700 shadow-2xs active:scale-95 transition-all cursor-pointer"
                title="Bấm để chọn tháng / ngày xem báo cáo"
              >
                <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="whitespace-nowrap font-bold">
                  {isCurrentPeriod ? `Hôm nay ${todayDayMonth}` : `T${selectedMonth}/${selectedYear}`}
                </span>
                {!isCurrentPeriod && (
                  <span className="text-xs px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-bold">
                    Lịch sử
                  </span>
                )}
              </button>

              {/* Smart Paste Quick Action */}
              <button
                type="button"
                onClick={onOpenSmartPaste}
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-700 hover:bg-amber-100 active:scale-95 transition-all shadow-2xs flex items-center justify-center cursor-pointer"
                title="Dán nhanh thông báo ngân hàng (Smart Paste)"
              >
                <Zap className="w-5 h-5 fill-amber-500/20 text-amber-600 dark:text-amber-400" />
              </button>

              {/* Dark / Light Mode Toggle */}
              <button
                type="button"
                onClick={toggleDarkMode}
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition-all border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer shadow-2xs"
                title="Chuyển đổi giao diện Sáng/Tối"
              >
                {isDarkMode ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-slate-700" />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Date Picker Modal */}
      <DatePickerModal
        isOpen={isDatePickerOpen}
        onClose={() => setIsDatePickerOpen(false)}
      />
    </>
  );
};
