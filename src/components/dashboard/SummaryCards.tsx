'use client';

import React, { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND } from '@/lib/utils/formatters';
import { TrendingUp, TrendingDown, PiggyBank, ArrowRight, Banknote, ChevronDown, ChevronUp } from 'lucide-react';
import { NavTab } from '../navigation/BottomNav';

interface SummaryCardsProps {
  onNavigateTab?: (tab: NavTab) => void;
  onOpenWithdrawModal?: () => void;
}

export const SummaryCards: React.FC<SummaryCardsProps> = ({ onNavigateTab, onOpenWithdrawModal }) => {
  const { getMonthlySummary, selectedMonth, selectedYear, members } = useFinanceStore();
  const summary = getMonthlySummary(selectedYear, selectedMonth);
  const [isBreakdownExpanded, setIsBreakdownExpanded] = useState(false);

  // Badge màu cho tỷ lệ tích lũy
  const getSavingsBadge = (rate: number) => {
    if (rate >= 30) return { bg: 'bg-emerald-100 dark:bg-emerald-950/60', text: 'text-emerald-800 dark:text-emerald-300', border: 'border-emerald-300 dark:border-emerald-800' };
    if (rate >= 15) return { bg: 'bg-indigo-100 dark:bg-indigo-950/60', text: 'text-indigo-800 dark:text-indigo-300', border: 'border-indigo-300 dark:border-indigo-800' };
    if (rate > 0) return { bg: 'bg-amber-100 dark:bg-amber-950/60', text: 'text-amber-800 dark:text-amber-300', border: 'border-amber-300 dark:border-amber-800' };
    return { bg: 'bg-rose-100 dark:bg-rose-950/60', text: 'text-rose-800 dark:text-rose-300', border: 'border-rose-300 dark:border-rose-800' };
  };

  const savingsStyle = getSavingsBadge(summary.savingsRate);

  const handleGoToReports = () => {
    if (onNavigateTab) {
      onNavigateTab('reports');
    }
  };

  return (
    <div className="space-y-3.5">
      {/* 1. Hero Card: Dòng Tiền & Tiến Độ Tích Lũy (Bright High-Contrast Flat White) */}
      <div
        role="button"
        tabIndex={0}
        onClick={handleGoToReports}
        className="flat-card rounded-2xl p-5 sm:p-6 bg-white dark:bg-slate-900 border-2 border-indigo-300 dark:border-indigo-800 hover:border-indigo-500 active:scale-[0.99] transition-all cursor-pointer shadow-xs"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shrink-0">
              <PiggyBank className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <span className="text-sm font-black uppercase tracking-wide text-slate-900 dark:text-white block">
                Dòng Tiền & Tích Lũy T{selectedMonth}/{selectedYear}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                {summary.totalIncome === 0 && (summary.creditExpense || 0) > 0
                  ? 'Dòng tiền túi giữ nguyên (Nợ thẻ trả lương kỳ sau)'
                  : 'Thu nhập trừ chi tiêu thực tế'}
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <div className={`px-2.5 py-1 rounded-lg text-xs font-black border ${savingsStyle.bg} ${savingsStyle.text} ${savingsStyle.border}`}>
              {summary.savingsRate >= 0 ? `+${summary.savingsRate.toFixed(1)}%` : `${summary.savingsRate.toFixed(1)}%`}
            </div>
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 flex items-center justify-center shrink-0 border border-slate-200 dark:border-slate-700">
              <ArrowRight className="w-4 h-4" />
            </div>
          </div>
        </div>

        <div className="mt-3.5">
          <div className="text-3xl sm:text-4xl font-black tracking-tight text-emerald-600 dark:text-emerald-400">
            {summary.totalIncome === 0
              ? formatVND(summary.cashFlowNet ?? 0)
              : formatVND(summary.netSavings)}
          </div>
          <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 mt-1.5 font-semibold flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Thu: <strong>{formatVND(summary.totalIncome)}</strong></span>
            <span>•</span>
            <span>Tiền túi chi: <strong>{formatVND(summary.cashExpense ?? 0)}</strong></span>
            {(summary.creditExpense || 0) > 0 && (
              <>
                <span>•</span>
                <span className="text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-md border border-amber-300 dark:border-amber-800 font-bold">
                  💳 Nợ thẻ: {formatVND(summary.creditExpense || 0)}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Progress bar tiết kiệm */}
        <div className="mt-3.5 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 mb-1.5 font-medium">
            <span className="flex items-center space-x-1.5">
              <span className="font-semibold">Tỷ lệ tích lũy</span>
              <span className="text-indigo-600 dark:text-indigo-400 font-bold flex items-center">
                (Xem báo cáo <ArrowRight className="w-3 h-3 ml-0.5" />)
              </span>
            </span>
            <span className="font-extrabold text-slate-900 dark:text-white">{Math.min(100, Math.max(0, summary.savingsRate)).toFixed(0)}% / 100%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, summary.savingsRate))}%` }}
            />
          </div>
        </div>
      </div>

      {/* 2. Hai Thẻ Chỉ Số: Tổng Thu Nhập & Tổng Chi Tiêu (Solid Flat Cards) */}
      <div className="grid grid-cols-2 gap-3">
        {/* Tổng Thu Nhập */}
        <div
          role="button"
          tabIndex={0}
          onClick={handleGoToReports}
          className="flat-card rounded-2xl p-4 sm:p-5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-500 active:scale-[0.98] transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
              Tổng Thu Nhập
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-2 text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 tracking-tight">
            {formatVND(summary.totalIncome)}
          </div>

          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-semibold truncate">
            Lương & thu nhập gia đình
          </div>
        </div>

        {/* Tổng Chi Tiêu */}
        <div
          role="button"
          tabIndex={0}
          onClick={handleGoToReports}
          className="flat-card rounded-2xl p-4 sm:p-5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-rose-500 active:scale-[0.98] transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
              Tổng Chi Tiêu
            </span>
            <div className="w-7 h-7 rounded-lg bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-2 text-2xl sm:text-3xl font-black text-rose-600 dark:text-rose-400 tracking-tight">
            {formatVND(summary.totalExpense)}
          </div>

          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-semibold truncate">
            {summary.creditExpense && summary.creditExpense > 0
              ? `Tiền túi: ${formatVND(summary.cashExpense ?? 0)} • Nợ thẻ: ${formatVND(summary.creditExpense)}`
              : 'Chi tiêu sinh hoạt & thẻ'}
          </div>
        </div>
      </div>

      {/* 3. Action Bar: Rút Tiền Mặt & Toggle Chi Tiết */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        {onOpenWithdrawModal && (
          <button
            type="button"
            onClick={onOpenWithdrawModal}
            className="flex-1 min-h-[46px] flex items-center justify-center space-x-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-sm transition-all active:scale-98 cursor-pointer shadow-xs"
          >
            <Banknote className="w-5 h-5 shrink-0" />
            <span>💵 Rút Tiền Mặt (ATM / Thẻ)</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setIsBreakdownExpanded(!isBreakdownExpanded)}
          className="min-h-[46px] flex items-center justify-center space-x-2 px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-sm transition-all active:scale-98 cursor-pointer shrink-0"
        >
          <span>Chi tiết Vợ / Chồng</span>
          {isBreakdownExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {/* 4. Dropdown Phân Bổ Chi Tiết */}
      {isBreakdownExpanded && (
        <div className="flat-card rounded-2xl p-4 sm:p-5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 animate-fade-in space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
              Phân Bổ Thu & Chi Từng Người (T{selectedMonth})
            </span>
            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
              {members.length} thành viên
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {members.map((member) => {
              const exp = summary.memberExpenses[member.id] || 0;
              const inc = summary.memberIncomes[member.id] || 0;
              const net = inc - exp;

              return (
                <div
                  key={member.id}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-700 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <span className="text-lg">{member.avatar || '👤'}</span>
                      <span className="text-sm font-black text-slate-900 dark:text-slate-100">
                        {member.name}
                      </span>
                    </div>
                    <span
                      className={`text-xs font-black px-2.5 py-1 rounded-lg ${
                        net >= 0
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                          : 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                      }`}
                    >
                      {net >= 0 ? `+${formatVND(net)}` : formatVND(net)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-200 dark:border-slate-700">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block font-medium">Thu về:</span>
                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm">
                        {formatVND(inc)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block font-medium">Chi tiêu:</span>
                      <span className="font-extrabold text-rose-600 dark:text-rose-400 text-sm">
                        {formatVND(exp)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
