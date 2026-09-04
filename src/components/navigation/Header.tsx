'use client';

import React, { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Moon, Sun, Zap, RefreshCw, Calendar, Volume2, VolumeX } from 'lucide-react';
import { format } from 'date-fns';
import { DatePickerModal } from './DatePickerModal';
import { NaboLogo } from '@/components/ui/NaboLogo';
import { playTapSound } from '@/lib/utils/soundAndHaptics';

interface HeaderProps {
  onOpenSmartPaste: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenSmartPaste }) => {
  const {
    isDarkMode,
    toggleDarkMode,
    isVibrateOnly,
    toggleSoundMode,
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
      <header className="sticky top-0 z-30 w-full bg-white/70 dark:bg-slate-950/70 backdrop-blur-2xl border-b border-white/20 dark:border-white/5 transition-colors">
        <div className="max-w-4xl mx-auto px-4 pt-safe-top">
          <div className="flex items-center justify-between h-16 py-1">
            {/* Logo & App Brand */}
            <div className="flex items-center space-x-2.5">
              <NaboLogo size={38} className="rounded-xl shadow-xs" />
              <div className="hidden sm:block">
                <div className="flex items-center space-x-2">
                  <span className="font-extrabold text-xl text-slate-900 dark:text-white tracking-tight">
                    NaBo Final
                  </span>
                  {/* Cloud Sync Status Badge */}
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound('tick');
                      fetchFromCloud(true);
                    }}
                    className={"min-h-[28px] text-xs font-semibold px-2.5 py-0.5 rounded-lg flex items-center space-x-1.5 border transition-all cursor-pointer " + (
                      isSyncing || syncStatus === 'syncing'
                        ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-300 animate-pulse'
                        : syncStatus === 'synced'
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-300 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-600 border-slate-300'
                    )}
                    title={"Đồng bộ Cloud (Mã: " + familySyncCode + ") - Bấm để làm mới"}
                  >
                    <span className={"w-2 h-2 rounded-full " + (isSyncing ? 'bg-amber-500 animate-ping' : 'bg-emerald-500')} />
                    <span>Đồng bộ</span>
                    <RefreshCw className={"w-3 h-3 " + (isSyncing ? 'animate-spin' : '')} />
                  </button>
                </div>
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  Tài chính & Tiết kiệm thông minh
                </p>
              </div>
            </div>

            {/* Date Button & Quick Actions */}
            <div className="flex items-center space-x-2">
              {/* Nút Chọn Tháng/Lịch */}
              <button
                type="button"
                onClick={() => {
                  playTapSound('tick');
                  setIsDatePickerOpen(true);
                }}
                className="min-h-[40px] flex items-center space-x-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-semibold border border-white/40 dark:border-white/10 shadow-2xs active:scale-95 transition-all cursor-pointer"
                title="Bấm để chọn tháng / ngày xem báo cáo"
              >
                <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="whitespace-nowrap font-bold text-xs sm:text-sm">
                  {isCurrentPeriod ? ("Hôm nay " + todayDayMonth) : ("T" + selectedMonth + "/" + selectedYear)}
                </span>
                {!isCurrentPeriod && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 font-bold">
                    Lịch sử
                  </span>
                )}
              </button>

              {/* Smart Paste Quick Action (⚡ Tia sét) */}
              <button
                type="button"
                onClick={() => {
                  playTapSound('pop');
                  onOpenSmartPaste();
                }}
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 active:scale-95 transition-all shadow-2xs flex items-center justify-center cursor-pointer"
                title="Nhập nhanh (Smart Paste ⚡)"
              >
                <Zap className="w-5 h-5 fill-emerald-500/20 text-emerald-600 dark:text-emerald-400" />
              </button>

              {/* Âm thanh / Chỉ Rung Toggle */}
              <button
                type="button"
                onClick={() => {
                  playTapSound('tick');
                  toggleSoundMode();
                }}
                className={`w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl active:scale-95 transition-all border flex items-center justify-center cursor-pointer shadow-2xs ${
                  isVibrateOnly
                    ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-white/40 dark:border-white/10 hover:bg-slate-200'
                }`}
                title={isVibrateOnly ? 'Đang ở chế độ Chỉ Rung (Tắt âm thanh) - Bấm để bật Chuông' : 'Đang ở chế độ Âm thanh - Bấm để chuyển sang Chỉ Rung'}
              >
                {isVibrateOnly ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>

              {/* Dark / Light Mode Toggle */}
              <button
                type="button"
                onClick={() => {
                  playTapSound('tick');
                  toggleDarkMode();
                }}
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition-all border border-white/40 dark:border-white/10 flex items-center justify-center cursor-pointer shadow-2xs"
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
