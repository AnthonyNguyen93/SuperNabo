'use client';

import React from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Moon, Sun, ChevronLeft, ChevronRight, Zap, RotateCcw, Sparkles, RefreshCw, Cloud, Wifi } from 'lucide-react';

interface HeaderProps {
  onOpenSmartPaste: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenSmartPaste }) => {
  const {
    isDarkMode,
    toggleDarkMode,
    selectedMonth,
    selectedYear,
    setSelectedMonth,
    clearAllDataToZero,
    loadSampleDemoData,
    transactions,
    syncStatus,
    isSyncing,
    fetchFromCloud,
    familySyncCode,
  } = useFinanceStore();

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedMonth(12, selectedYear - 1);
    } else {
      setSelectedMonth(selectedMonth - 1, selectedYear);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedMonth(1, selectedYear + 1);
    } else {
      setSelectedMonth(selectedMonth + 1, selectedYear);
    }
  };

  const hasData = transactions.length > 0;

  return (
    <header className="sticky top-0 z-30 w-full glass-card border-b border-slate-200/80 dark:border-slate-800/80 transition-colors duration-200">
      <div className="max-w-4xl mx-auto px-4 pt-safe-top">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Couple Tag */}
          <div className="flex items-center space-x-2.5">
            <div className="w-10 h-10 rounded-full overflow-hidden shadow-md shadow-amber-500/10 ring-2 ring-amber-400/40 shrink-0 bg-transparent flex items-center justify-center">
              <img src="/logo.png" alt="FamilyFin Logo" className="w-full h-full object-cover rounded-full" />
            </div>
            <div>
              <div className="flex items-center space-x-1.5">
                <span className="font-extrabold text-lg tracking-tight bg-gradient-to-r from-slate-900 to-slate-700 dark:from-white dark:to-slate-300 bg-clip-text text-transparent">
                  FamilyFin
                </span>
                {/* Cloud Sync Status Badge */}
                <button
                  type="button"
                  onClick={() => fetchFromCloud(true)}
                  className={`text-[9px] font-bold px-2 py-0.5 rounded-full flex items-center space-x-1 border transition-all cursor-pointer ${
                    isSyncing || syncStatus === 'syncing'
                      ? 'bg-amber-500/15 text-amber-500 border-amber-500/30 animate-pulse'
                      : syncStatus === 'synced'
                      ? 'bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                      : 'bg-slate-500/15 text-slate-400 border-slate-500/30'
                  }`}
                  title={`Đồng bộ Cloud 2 Vợ Chồng (Mã: ${familySyncCode}) - Bấm để làm mới`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${isSyncing ? 'bg-amber-400 animate-ping' : 'bg-emerald-400'}`} />
                  <span className="hidden sm:inline">Đồng bộ 2 máy</span>
                  <RefreshCw className={`w-2.5 h-2.5 ml-0.5 ${isSyncing ? 'animate-spin' : ''}`} />
                </button>
              </div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Quản lý Tài chính Gia đình
              </p>
            </div>
          </div>

          {/* Month Selector & Action Buttons */}
          <div className="flex items-center space-x-1.5 sm:space-x-2">
            {/* Clean / Demo Data Toggle Button */}
            {hasData ? (
              <button
                onClick={() => {
                  if (confirm('Xóa sạch toàn bộ giao dịch về 0đ để bắt đầu ghi chép thực tế?')) {
                    clearAllDataToZero();
                  }
                }}
                className="hidden sm:flex items-center space-x-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/10 hover:text-rose-500 text-slate-600 dark:text-slate-300 text-xs font-semibold border border-slate-200 dark:border-slate-700 transition-all cursor-pointer"
                title="Xóa dữ liệu mẫu về 0đ để bắt đầu dùng"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Xóa về 0đ</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  loadSampleDemoData();
                }}
                className="hidden sm:flex items-center space-x-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 text-xs font-semibold border border-indigo-200 dark:border-indigo-800/40 transition-all cursor-pointer"
                title="Nạp dữ liệu mẫu để thử nghiệm biểu đồ"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Nạp mẫu</span>
              </button>
            )}

            {/* Month Switcher Pill */}
            <div className="flex items-center bg-slate-100/90 dark:bg-slate-800/90 rounded-full p-1 border border-slate-200/60 dark:border-slate-700/60 shadow-inner">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1 rounded-full text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 active:scale-95 transition-all cursor-pointer"
                title="Tháng trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <span className="px-1.5 sm:px-2 text-xs font-semibold text-slate-800 dark:text-slate-100 tracking-tight whitespace-nowrap min-w-[70px] sm:min-w-[76px] text-center">
                T{selectedMonth}/{selectedYear}
              </span>

              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1 rounded-full text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 active:scale-95 transition-all cursor-pointer"
                title="Tháng sau"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Smart Paste Quick Action */}
            <button
              type="button"
              onClick={onOpenSmartPaste}
              className="p-2 rounded-xl bg-gradient-to-r from-amber-500/15 to-orange-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 hover:bg-amber-500/20 active:scale-95 transition-all shadow-sm cursor-pointer"
              title="Dán nhanh thông báo ngân hàng (Smart Paste)"
            >
              <Zap className="w-4 h-4 fill-amber-500/20" />
            </button>

            {/* Dark / Light Mode Toggle */}
            <button
              type="button"
              onClick={toggleDarkMode}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition-all border border-slate-200/60 dark:border-slate-700/60 cursor-pointer"
              title="Chuyển đổi giao diện Sáng/Tối"
            >
              {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
