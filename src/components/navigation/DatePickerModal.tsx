'use client';

import React from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { X, Calendar, ChevronLeft, ChevronRight, Check, Sparkles } from 'lucide-react';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';

interface DatePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DatePickerModal: React.FC<DatePickerModalProps> = ({ isOpen, onClose }) => {
  const { selectedMonth, selectedYear, setSelectedMonth } = useFinanceStore();

  if (!isOpen) return null;

  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;
  const todayFormatted = format(new Date(), 'dd/MM/yyyy');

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
    setSelectedMonth(month, selectedYear);
    onClose();
  };

  const handleSelectToday = () => {
    setSelectedMonth(currentMonth, currentYear);
    onClose();
  };

  const handlePrevYear = () => {
    setSelectedMonth(selectedMonth, selectedYear - 1);
  };

  const handleNextYear = () => {
    setSelectedMonth(selectedMonth, selectedYear + 1);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-scale-up p-5 sm:p-6 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Chọn Thời Gian
              </h3>
              <p className="text-xs text-slate-400">Hôm nay: {todayFormatted}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick select buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleSelectToday}
            className={`min-h-[44px] p-2.5 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer active:scale-95 ${
              selectedMonth === currentMonth && selectedYear === currentYear
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-600/20'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-500'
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
            className="min-h-[44px] p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:border-indigo-500 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer active:scale-95"
          >
            <span>Tháng trước (T{currentMonth === 1 ? 12 : currentMonth - 1})</span>
          </button>
        </div>

        {/* Year Selector */}
        <div className="flex items-center justify-between bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl">
          <button
            type="button"
            onClick={handlePrevYear}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-all flex items-center justify-center cursor-pointer active:scale-95"
            title="Năm trước"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <span className="font-extrabold text-base text-slate-900 dark:text-white">
            Năm {selectedYear}
          </span>

          <button
            type="button"
            onClick={handleNextYear}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-all flex items-center justify-center cursor-pointer active:scale-95"
            title="Năm sau"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* 12 Months Grid */}
        <div className="grid grid-cols-3 gap-2.5">
          {months.map((m) => {
            const isSelected = selectedMonth === m.num;
            const isCurrent = m.num === currentMonth && selectedYear === currentYear;

            return (
              <button
                key={m.num}
                type="button"
                onClick={() => handleSelectMonth(m.num)}
                className={`min-h-[50px] py-3 px-2 rounded-2xl text-xs sm:text-sm font-bold border transition-all flex flex-col items-center justify-center relative cursor-pointer active:scale-95 ${
                  isSelected
                    ? 'bg-gradient-to-br from-indigo-600 to-indigo-700 text-white border-indigo-600 shadow-md shadow-indigo-600/30'
                    : isCurrent
                    ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border-indigo-300 dark:border-indigo-800'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/60 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                }`}
              >
                <span>{m.label}</span>
                {isCurrent && (
                  <span className={`text-[10px] mt-0.5 ${isSelected ? 'text-indigo-200' : 'text-indigo-500 font-bold'}`}>
                    Hiện tại
                  </span>
                )}
                {isSelected && (
                  <Check className="w-3.5 h-3.5 absolute top-1.5 right-1.5 text-indigo-200" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
