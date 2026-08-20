'use client';

import React from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND } from '@/lib/utils/formatters';
import { TrendingUp, TrendingDown, PiggyBank, ArrowRight } from 'lucide-react';
import { NavTab } from '../navigation/BottomNav';
import { CashflowTrendChart } from './CashflowTrendChart';

interface SummaryCardsProps {
  onNavigateTab?: (tab: NavTab) => void;
}

export const SummaryCards: React.FC<SummaryCardsProps> = ({ onNavigateTab }) => {
  const { getMonthlySummary, selectedMonth, selectedYear } = useFinanceStore();
  const summary = getMonthlySummary(selectedYear, selectedMonth);

  const handleGoToReports = () => {
    if (onNavigateTab) {
      onNavigateTab('reports');
    }
  };

  return (
    <div className="space-y-3">
      {/* 1. Hero Card: Dòng Tiền & Tiến Độ Tích Lũy (Vibrant Royal Indigo Centerpiece) */}
      <div
        role="button"
        tabIndex={0}
        onClick={handleGoToReports}
        className="rounded-2xl p-4 sm:p-5 bg-indigo-600 hover:bg-indigo-700 text-white border-2 border-indigo-700 active:scale-[0.99] transition-all cursor-pointer shadow-md"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
              <PiggyBank className="w-4.5 h-4.5 text-white" />
            </div>
            <div>
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wide text-indigo-100 block">
                Dòng Tiền & Tích Lũy T{selectedMonth}/{selectedYear}
              </span>
              <span className="text-xs text-indigo-200 font-medium">
                {summary.totalIncome === 0 && (summary.creditExpense || 0) > 0
                  ? 'Dòng tiền túi giữ nguyên (Nợ thẻ trả lương kỳ sau)'
                  : 'Thu nhập trừ chi tiêu thực tế'}
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <div className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-amber-400 text-slate-950 shadow-xs">
              {summary.savingsRate >= 0 ? `+${summary.savingsRate.toFixed(1)}%` : `${summary.savingsRate.toFixed(1)}%`}
            </div>
            <div className="w-7 h-7 rounded-lg bg-white/15 text-white hover:bg-white/25 flex items-center justify-center shrink-0 border border-white/20">
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>

        <div className="mt-3">
          <div className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {formatVND(summary.cashFlowNet ?? (summary.totalIncome - (summary.cashExpense ?? 0)))}
          </div>
          <div className="text-xs text-indigo-100 mt-1 font-medium flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Thu: <strong className="text-white font-semibold">{formatVND(summary.totalIncome)}</strong></span>
            <span>•</span>
            <span>Tiền túi chi: <strong className="text-white font-semibold">{formatVND(summary.cashExpense ?? 0)}</strong></span>
            {(summary.creditExpense || 0) > 0 && (
              <>
                <span>•</span>
                <span className="text-amber-200 bg-black/25 px-2 py-0.5 rounded-md font-semibold">
                  💳 Quẹt thẻ (Trả kỳ sau): {formatVND(summary.creditExpense || 0)}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Progress bar tiết kiệm */}
        <div className="mt-3 pt-2.5 border-t border-white/20">
          <div className="flex justify-between text-xs text-indigo-100 mb-1 font-medium">
            <span className="flex items-center space-x-1.5">
              <span>Tỷ lệ tích lũy tiền túi</span>
              <span className="text-amber-300 font-semibold flex items-center">
                (Xem báo cáo <ArrowRight className="w-3 h-3 ml-0.5" />)
              </span>
            </span>
            <span className="font-bold text-white">
              {summary.totalIncome > 0
                ? Math.min(100, Math.max(0, ((summary.cashFlowNet ?? 0) / summary.totalIncome) * 100)).toFixed(0)
                : 0}
              % / 100%
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-black/25 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all duration-300"
              style={{
                width: `${
                  summary.totalIncome > 0
                    ? Math.min(100, Math.max(0, ((summary.cashFlowNet ?? 0) / summary.totalIncome) * 100))
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* 2. Hai Thẻ Thu Nhập & Chi Tiêu (Thu Nhỏ Tinh Gọn) */}
      <div className="grid grid-cols-2 gap-2.5">
        {/* Tổng Thu Nhập */}
        <div
          role="button"
          tabIndex={0}
          onClick={handleGoToReports}
          className="flat-card rounded-xl p-3 sm:p-3.5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-500 active:scale-[0.98] transition-all cursor-pointer shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Tổng Thu Nhập
            </span>
            <div className="w-6 h-6 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-200 dark:border-emerald-800">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>

          <div className="mt-1 text-lg sm:text-xl font-bold text-emerald-600 dark:text-emerald-400 tracking-tight">
            {formatVND(summary.totalIncome)}
          </div>

          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
            Lương & thu nhập
          </div>
        </div>

        {/* Tổng Chi Tiêu */}
        <div
          role="button"
          tabIndex={0}
          onClick={handleGoToReports}
          className="flat-card rounded-xl p-3 sm:p-3.5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-rose-500 active:scale-[0.98] transition-all cursor-pointer shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Tổng Chi Tiêu
            </span>
            <div className="w-6 h-6 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-200 dark:border-rose-800">
              <TrendingDown className="w-3.5 h-3.5" />
            </div>
          </div>

          <div className="mt-1 text-lg sm:text-xl font-bold text-rose-600 dark:text-rose-400 tracking-tight">
            {formatVND(summary.totalExpense)}
          </div>

          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
            {summary.creditExpense && summary.creditExpense > 0
              ? `Túi: ${formatVND(summary.cashExpense ?? 0)} • Nợ: ${formatVND(summary.creditExpense)}`
              : 'Chi tiêu sinh hoạt & thẻ'}
          </div>
        </div>
      </div>

      {/* 3. Biểu Đồ Sóng Xu Hướng Dòng Tiền Tích Lũy 6 Tháng (Bấm vào để sang Báo cáo) */}
      <CashflowTrendChart onNavigateToReports={handleGoToReports} isClickable={true} />
    </div>
  );
};
