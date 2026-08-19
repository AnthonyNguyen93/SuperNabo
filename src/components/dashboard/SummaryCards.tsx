'use client';

import React from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND } from '@/lib/utils/formatters';
import { TrendingUp, TrendingDown, PiggyBank, ArrowRight, Sparkles } from 'lucide-react';
import { NavTab } from '../navigation/BottomNav';

interface SummaryCardsProps {
  onNavigateTab?: (tab: NavTab) => void;
}

export const SummaryCards: React.FC<SummaryCardsProps> = ({ onNavigateTab }) => {
  const { getMonthlySummary, selectedMonth, selectedYear } = useFinanceStore();
  const summary = getMonthlySummary(selectedYear, selectedMonth);

  // Badge màu cho tỷ lệ tiết kiệm
  const getSavingsColor = (rate: number) => {
    if (rate >= 30) return { bg: 'bg-emerald-500/10 dark:bg-emerald-500/20', text: 'text-emerald-600 dark:text-emerald-400', border: 'border-emerald-500/30' };
    if (rate >= 15) return { bg: 'bg-indigo-500/10 dark:bg-indigo-500/20', text: 'text-indigo-600 dark:text-indigo-400', border: 'border-indigo-500/30' };
    if (rate > 0) return { bg: 'bg-amber-500/10 dark:bg-amber-500/20', text: 'text-amber-600 dark:text-amber-400', border: 'border-amber-500/30' };
    return { bg: 'bg-rose-500/10 dark:bg-rose-500/20', text: 'text-rose-600 dark:text-rose-400', border: 'border-rose-500/30' };
  };

  const savingsStyle = getSavingsColor(summary.savingsRate);

  const handleGoToReports = () => {
    if (onNavigateTab) {
      onNavigateTab('reports');
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Hero Card: Tiết Kiệm Ròng & Tỷ Lệ Tiết Kiệm (Ấn vào nhảy sang Báo cáo) */}
      <div
        role="button"
        tabIndex={0}
        onClick={handleGoToReports}
        className="relative overflow-hidden rounded-3xl p-5 bg-gradient-to-br from-indigo-900 via-slate-900 to-indigo-950 text-white shadow-xl shadow-indigo-950/30 border border-indigo-500/20 hover:border-indigo-400/60 active:scale-[0.99] transition-all cursor-pointer group"
      >
        {/* Glow effect */}
        <div className="absolute -top-12 -right-12 w-40 h-40 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none group-hover:bg-indigo-500/30 transition-all" />
        <div className="absolute -bottom-12 -left-12 w-40 h-40 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className="p-2 rounded-xl bg-white/10 backdrop-blur-md group-hover:bg-white/20 transition-all">
                <PiggyBank className="w-5 h-5 text-indigo-300" />
              </div>
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-200">
                Tiết Kiệm Ròng T{selectedMonth}/{selectedYear}
              </span>
            </div>
            <div className="flex items-center space-x-1.5">
              <div className={`px-2.5 py-1 rounded-full text-xs font-bold border ${savingsStyle.bg} ${savingsStyle.text} ${savingsStyle.border}`}>
                {summary.savingsRate >= 0 ? `+${summary.savingsRate.toFixed(1)}%` : `${summary.savingsRate.toFixed(1)}%`}
              </div>
              <div className="p-1 rounded-full bg-white/10 text-white/70 group-hover:text-white group-hover:bg-white/20 transition-all">
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>

          <div className="mt-3">
            <div className="text-3xl font-extrabold tracking-tight">
              {formatVND(summary.netSavings)}
            </div>
            <p className="text-xs text-slate-300/80 mt-1">
              Thu nhập ({formatVND(summary.totalIncome)}) - Chi tiêu ({formatVND(summary.totalExpense)})
            </p>
          </div>

          {/* Progress bar tiết kiệm */}
          <div className="mt-4 pt-3 border-t border-white/10">
            <div className="flex justify-between text-[11px] text-slate-300 mb-1.5 font-medium">
              <span className="flex items-center space-x-1">
                <span>Tiến độ tích lũy mục tiêu</span>
                <span className="text-[10px] text-indigo-300 group-hover:underline flex items-center">
                  (Xem báo cáo <ArrowRight className="w-2.5 h-2.5 ml-0.5" />)
                </span>
              </span>
              <span>{Math.min(100, Math.max(0, summary.savingsRate)).toFixed(0)}% / 100%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-emerald-400 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, summary.savingsRate))}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2. Hai Thẻ Chỉ Số: Tổng Thu Nhập & Tổng Chi Tiêu (Đều bấm để mở Báo cáo) */}
      <div className="grid grid-cols-2 gap-3">
        {/* Tổng Thu Nhập */}
        <div
          role="button"
          tabIndex={0}
          onClick={handleGoToReports}
          className="glass-card rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm relative overflow-hidden hover:border-emerald-500/50 active:scale-[0.98] transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Tổng Thu Nhập
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center group-hover:scale-110 transition-all">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-2 text-lg font-bold text-slate-900 dark:text-white tracking-tight">
            {formatVND(summary.totalIncome)}
          </div>

          {/* Phân rã Lương Chồng & Vợ */}
          <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px] space-y-0.5">
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>👨 Chồng:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{formatVND(summary.husbandIncome)}</span>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>👩 Vợ Yêu:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{formatVND(summary.wifeIncome)}</span>
            </div>
          </div>
        </div>

        {/* Tổng Chi Tiêu Thực Tế */}
        <div
          role="button"
          tabIndex={0}
          onClick={handleGoToReports}
          className="glass-card rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm relative overflow-hidden hover:border-rose-500/50 active:scale-[0.98] transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Tổng Chi Tiêu
              </span>
              <span className="block text-[9px] text-slate-400 dark:text-slate-500">(Ko tính trả nợ)</span>
            </div>
            <div className="w-7 h-7 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center group-hover:scale-110 transition-all">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white tracking-tight">
            {formatVND(summary.totalExpense)}
          </div>

          {/* Phân rã Chi Tiêu */}
          <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px] space-y-0.5">
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>👨: <span className="font-semibold text-slate-800 dark:text-slate-200">{formatVND(summary.husbandExpense)}</span></span>
              <span>👩: <span className="font-semibold text-slate-800 dark:text-slate-200">{formatVND(summary.wifeExpense)}</span></span>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>👨‍👩‍👧 Chung:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{formatVND(summary.familyExpense)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
