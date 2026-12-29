'use client';

import React from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { WalletDialog } from '@/components/wallets/WalletDialog';
import { ChevronLeft, ChevronRight, Check, Sparkles } from 'lucide-react';
import { vietnamDate } from '@/lib/utils/calendar';

interface DatePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DatePickerModal: React.FC<DatePickerModalProps> = ({ isOpen, onClose }) => {
  const { selectedMonth, selectedYear, setSelectedMonth } = useFinanceStore();

  const [year, setYear] = React.useState(selectedYear);
  React.useEffect(() => {
    if (isOpen) setYear(selectedYear);
  }, [isOpen, selectedYear]);

  if (!isOpen) return null;

  const today = vietnamDate().split('-');
  const [currentYear, currentMonth] = today.map(Number);
  const todayFormatted = today.reverse().join('/');

  const months = [
    { num: 1, label: 'Tháng 1' },
    { num: 2, label: 'Tháng 2' },
    { num: 3, label: 'Tháng 3' },
    { num: 4, label: 'Tháng 4' },
    { num: 5, label: 'Tháng 5' },
    { num: 6, label: 'Tháng 6' },
    { num: 7, label: 'Tháng 7' },
    { num: 8, label: 'Tháng 8' },
    { num: 9, label: 'Tháng 9' },
    { num: 10, label: 'Tháng 10' },
    { num: 11, label: 'Tháng 11' },
    { num: 12, label: 'Tháng 12' },
  ];

  const handleSelectMonth = (month: number) => {
    setSelectedMonth(month, year);
    onClose();
  };

  const handleSelectToday = () => {
    setSelectedMonth(currentMonth, currentYear);
    onClose();
  };

  const handlePrevYear = () => {
    setYear(year - 1);
  };

  const handleNextYear = () => {
    setYear(year + 1);
  };

  return (
    <WalletDialog title="Chọn tháng báo cáo" onClose={onClose}>
      <div className="mt-4 space-y-4">
        <p className="text-xs text-slate-500 dark:text-slate-400">Hôm nay: {todayFormatted}</p>

        {/* Quick select buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleSelectToday}
            className={`min-h-[44px] p-2.5 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer active:scale-95 ${
              selectedMonth === currentMonth && selectedYear === currentYear
                ? 'bg-primary-600 text-white border-primary-600 shadow-md shadow-primary-600/20'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-primary-500'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Tháng này (T{currentMonth})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const lastMonth = currentMonth === 1 ? 12 : currentMonth - 1;
              const lastYear = currentMonth === 1 ? currentYear - 1 : currentYear;
              setSelectedMonth(lastMonth, lastYear);
              onClose();
            }}
            className="min-h-[44px] p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:border-primary-500 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer active:scale-95"
          >
            <span>Tháng trước (T{currentMonth === 1 ? 12 : currentMonth - 1})</span>
          </button>
        </div>

        {/* Year Selector */}
        <div className="flex items-center justify-between bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl">
          <button
            type="button"
            onClick={handlePrevYear}
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-all flex items-center justify-center cursor-pointer active:scale-95"
            title="Năm trước"
            aria-label="Năm trước"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <span className="font-extrabold text-base text-slate-900 dark:text-white">
            Năm {year}
          </span>

          <button
            type="button"
            onClick={handleNextYear}
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-all flex items-center justify-center cursor-pointer active:scale-95"
            title="Năm sau"
            aria-label="Năm sau"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* 12 Months Grid */}
        <div className="grid grid-cols-3 gap-2.5">
          {months.map((m) => {
            const isSelected = selectedYear === year && selectedMonth === m.num;
            const isCurrent = m.num === currentMonth && year === currentYear;

            return (
              <button
                key={m.num}
                type="button"
                onClick={() => handleSelectMonth(m.num)}
                className={`min-h-[50px] py-3 px-2 rounded-2xl text-xs sm:text-sm font-bold border transition-all flex flex-col items-center justify-center relative cursor-pointer active:scale-95 ${
                  isSelected
                    ? 'bg-gradient-to-br from-primary-600 to-primary-700 text-white border-primary-600 shadow-md shadow-primary-600/30'
                    : isCurrent
                    ? 'bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400 border-primary-300 dark:border-primary-800'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/60 text-slate-700 dark:text-slate-300 hover:border-primary-400'
                }`}
              >
                <span>{m.label}</span>
                {isCurrent && (
                  <span className={`text-[10px] mt-0.5 ${isSelected ? 'text-primary-200' : 'text-primary-600 font-bold'}`}>
                    Hiện tại
                  </span>
                )}
                {isSelected && (
                  <Check className="w-3.5 h-3.5 absolute top-1.5 right-1.5 text-primary-200" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </WalletDialog>
  );
};
