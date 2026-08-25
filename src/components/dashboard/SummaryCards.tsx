'use client';

import React from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND } from '@/lib/utils/formatters';
import { TrendingUp, TrendingDown, PiggyBank, ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';
import { NavTab } from '../navigation/BottomNav';
import { CashflowTrendChart } from './CashflowTrendChart';
import { playTapSound } from '@/lib/utils/soundAndHaptics';

interface SummaryCardsProps {
  onNavigateTab?: (tab: NavTab) => void;
}

export const SummaryCards: React.FC<SummaryCardsProps> = ({ onNavigateTab }) => {
  const { getMonthlySummary, selectedMonth, selectedYear } = useFinanceStore();
  const summary = getMonthlySummary(selectedYear, selectedMonth);

  const handleGoToReports = () => {
    playTapSound('tick');
    if (onNavigateTab) {
      onNavigateTab('reports');
    }
  };

  return (
    <div className="space-y-3.5">
      {/* 1. 3D Hero Card: Dòng Tiền & Tích Lũy Tiết Kiệm (Emerald & Wealth Gold Centerpiece) */}
      <div
        role="button"
        tabIndex={0}
        onClick={handleGoToReports}
        className="wealth-hero-card p-4 sm:p-5 text-white active:scale-[0.99] transition-all cursor-pointer"
      >
        <div className="flex items-center justify-between relative z-10">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-400/20 border border-emerald-300/40 flex items-center justify-center shrink-0 shadow-xs backdrop-blur-sm">
              <PiggyBank className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-emerald-100 block">
                  Dòng Tiền & Tích Lũy T{selectedMonth}/{selectedYear}
                </span>
                <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
              </div>
              <span className="text-[11px] text-emerald-200/90 font-medium">
                {summary.totalIncome === 0 && (summary.creditExpense || 0) > 0
                  ? 'Dòng tiền thẻ giữ nguyên (Nợ thẻ trả lương kỳ sau)'
                  : 'Thu nhập trừ chi tiêu thực tế tích lũy'}
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <div className="px-2.5 py-1 rounded-lg text-xs font-black bg-gradient-to-r from-amber-300 to-amber-400 text-slate-950 shadow-sm">
              {summary.savingsRate >= 0 ? `+${summary.savingsRate.toFixed(1)}%` : `${summary.savingsRate.toFixed(1)}%`}
            </div>
            <div className="w-7 h-7 rounded-lg bg-white/15 text-white hover:bg-white/25 flex items-center justify-center shrink-0 border border-white/25">
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>

        <div className="mt-3.5 relative z-10">
          <div className="flex items-baseline justify-between flex-wrap gap-2">
            <span className="text-2xl sm:text-3xl font-black tracking-tight text-white drop-shadow-sm">
              {formatVND(summary.netSavings)}
            </span>
            <span className="text-xs font-bold text-amber-200 bg-black/25 px-2 py-0.5 rounded-full border border-amber-300/30">
              {summary.netSavings >= 0 ? '✨ Dư dả tích lũy' : '⚠️ Chi vượt thu'}
            </span>
          </div>
        </div>

        {/* Mini Chart */}
        <div className="mt-3 pt-3 border-t border-emerald-400/20 relative z-10">
          <CashflowTrendChart />
        </div>
      </div>

      {/* 2. Hai Thẻ Nổi Khối 3D: Thu Nhập & Chi Tiêu */}
      <div className="grid grid-cols-2 gap-3">
        {/* Thu Nhập (Income) */}
        <div className="glass-card p-3.5 sm:p-4 relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Tổng Thu Nhập
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-2xs border border-emerald-200 dark:border-emerald-800">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-lg sm:text-xl font-black text-emerald-600 dark:text-emerald-400 tracking-tight">
            {formatVND(summary.totalIncome)}
          </p>
          <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            <span>Thu nhập tháng</span>
          </div>
        </div>

        {/* Chi Tiêu (Expense) */}
        <div className="glass-card p-3.5 sm:p-4 relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Tổng Chi Tiêu
            </span>
            <div className="w-7 h-7 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shadow-2xs border border-rose-200 dark:border-rose-800">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <p className="text-lg sm:text-xl font-black text-rose-600 dark:text-rose-400 tracking-tight">
            {formatVND(summary.totalExpense)}
          </p>
          <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
            <span>Chi tiêu tháng</span>
          </div>
        </div>
      </div>
    </div>
  );
};
