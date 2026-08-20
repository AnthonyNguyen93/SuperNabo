'use client';

import React, { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND } from '@/lib/utils/formatters';
import { TrendingUp, TrendingDown, PiggyBank, ArrowRight, Banknote, ChevronDown, ChevronUp, WalletCards } from 'lucide-react';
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
    <div className="space-y-3.5">
      {/* 1. Hero Card: Dòng Tiền & Tiến Độ Tích Lũy */}
      <div
        role="button"
        tabIndex={0}
        onClick={handleGoToReports}
        className="relative overflow-hidden rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-indigo-900 via-slate-900 to-indigo-950 text-white shadow-xl shadow-indigo-950/30 border border-indigo-500/20 hover:border-indigo-400/60 active:scale-[0.99] transition-all cursor-pointer group min-h-[140px]"
      >
        {/* Glow effect */}
        <div className="absolute -top-12 -right-12 w-48 h-48 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none group-hover:bg-indigo-500/30 transition-all" />
        <div className="absolute -bottom-12 -left-12 w-48 h-48 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="w-10 h-10 rounded-2xl bg-white/10 backdrop-blur-md group-hover:bg-white/20 transition-all flex items-center justify-center">
                <PiggyBank className="w-5 h-5 text-indigo-300" />
              </div>
              <div>
                <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-indigo-200 block">
                  Dòng Tiền & Tích Lũy T{selectedMonth}/{selectedYear}
                </span>
                <span className="text-[10px] text-indigo-300/80 font-medium">
                  {summary.totalIncome === 0 && (summary.creditExpense || 0) > 0
                    ? 'Dòng tiền túi giữ nguyên (Nợ thẻ trả lương kỳ sau)'
                    : '(Thu nhập trừ chi tiêu ròng)'}
                </span>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <div className={`px-3 py-1 rounded-full text-xs sm:text-sm font-black border ${savingsStyle.bg} ${savingsStyle.text} ${savingsStyle.border}`}>
                {summary.savingsRate >= 0 ? `+${summary.savingsRate.toFixed(1)}%` : `${summary.savingsRate.toFixed(1)}%`}
              </div>
              <div className="w-8 h-8 rounded-full bg-white/10 text-white/80 group-hover:text-white group-hover:bg-white/20 transition-all flex items-center justify-center">
                <ArrowRight className="w-4 h-4" />
              </div>
            </div>
          </div>

          <div className="mt-3.5">
            <div className="text-3xl sm:text-4xl font-black tracking-tight drop-shadow-sm text-emerald-300">
              {summary.totalIncome === 0
                ? formatVND(summary.cashFlowNet ?? 0)
                : formatVND(summary.netSavings)}
            </div>
            <div className="text-xs sm:text-sm text-slate-300/90 mt-1 font-medium flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>Thu: {formatVND(summary.totalIncome)}</span>
              <span>•</span>
              <span>Tiền túi chi: {formatVND(summary.cashExpense ?? 0)}</span>
              {(summary.creditExpense || 0) > 0 && (
                <>
                  <span>•</span>
                  <span className="text-amber-300 font-bold">
                    💳 Nợ thẻ (Trả kỳ sau): {formatVND(summary.creditExpense || 0)}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Progress bar tiết kiệm */}
          <div className="mt-3.5 pt-3 border-t border-white/10">
            <div className="flex justify-between text-xs text-slate-200 mb-1.5 font-medium">
              <span className="flex items-center space-x-1.5">
                <span>Tỷ lệ giữ lại / tích lũy</span>
                <span className="text-xs text-indigo-300 group-hover:underline flex items-center font-bold">
                  (Xem báo cáo <ArrowRight className="w-3 h-3 ml-0.5" />)
                </span>
              </span>
              <span className="font-bold">{Math.min(100, Math.max(0, summary.savingsRate)).toFixed(0)}% / 100%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-emerald-400 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, summary.savingsRate))}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2. Hai Thẻ Chỉ Số: Tổng Thu Nhập & Tổng Chi Tiêu */}
      <div className="grid grid-cols-2 gap-3">
        {/* Tổng Thu Nhập */}
        <div
          role="button"
          tabIndex={0}
          onClick={handleGoToReports}
          className="glass-card rounded-3xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm relative overflow-hidden hover:border-emerald-500/50 active:scale-[0.98] transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300">
              Tổng Thu Nhập
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center group-hover:scale-110 transition-all">
              <TrendingUp className="w-4.5 h-4.5" />
            </div>
          </div>

          <div className="mt-2 text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 tracking-tight">
            {formatVND(summary.totalIncome)}
          </div>

          <div className="mt-2 text-[10px] text-slate-500 font-medium">
            Lương & thu nhập gia đình
          </div>
        </div>

        {/* Tổng Chi Tiêu Thực Tế */}
        <div
          role="button"
          tabIndex={0}
          onClick={handleGoToReports}
          className="glass-card rounded-3xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm relative overflow-hidden hover:border-rose-500/50 active:scale-[0.98] transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 block">
                Tổng Chi Tiêu
              </span>
              <span className="block text-[10px] text-slate-400 dark:text-slate-500 font-medium">(Gồm cả thẻ)</span>
            </div>
            <div className="w-8 h-8 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center group-hover:scale-110 transition-all">
              <TrendingDown className="w-4.5 h-4.5" />
            </div>
          </div>

          <div className="mt-2 text-xl sm:text-2xl font-black text-rose-600 dark:text-rose-400 tracking-tight">
            {formatVND(summary.totalExpense)}
          </div>

          <div className="mt-2 text-[10px] text-slate-500 font-medium truncate">
            {summary.creditExpense && summary.creditExpense > 0
              ? `Tiền túi: ${formatVND(summary.cashExpense ?? 0)} • Nợ thẻ: ${formatVND(summary.creditExpense)}`
              : 'Chi tiêu sinh hoạt & thẻ'}
          </div>
        </div>
      </div>

      {/* 3. Action Bar: Rút Tiền Mặt Nhanh & Dropdown Chi Tiết Thành Viên */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        {/* Nút Rút Tiền Mặt 1 Chạm */}
        {onOpenWithdrawModal && (
          <button
            type="button"
            onClick={onOpenWithdrawModal}
            className="flex-1 min-h-[44px] flex items-center justify-center space-x-2 px-4 py-2.5 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs sm:text-sm font-extrabold transition-all active:scale-98 cursor-pointer shadow-2xs group"
          >
            <Banknote className="w-4 h-4 text-amber-600 dark:text-amber-400 group-hover:scale-110 transition-transform" />
            <span>💵 Rút Tiền Mặt (ATM / Thẻ)</span>
          </button>
        )}

        {/* Nút Toggle Chi Tiết Vợ / Chồng */}
        <button
          type="button"
          onClick={() => setIsBreakdownExpanded(!isBreakdownExpanded)}
          className="min-h-[44px] flex items-center justify-center space-x-1.5 px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-bold transition-all active:scale-98 cursor-pointer shrink-0"
        >
          <span>Chi tiết Vợ / Chồng</span>
          {isBreakdownExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {/* 4. Dropdown Chi Tiết Thu Chi Từng Thành Viên */}
      {isBreakdownExpanded && (
        <div className="glass-card rounded-3xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm animate-fade-in space-y-3">
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Phân Bổ Thu & Chi Từng Người (T{selectedMonth})
            </span>
            <span className="text-[11px] font-bold text-indigo-500">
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
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/50 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <span className="text-base">{member.avatar || '👤'}</span>
                      <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                        {member.name}
                      </span>
                    </div>
                    <span
                      className={`text-xs font-black px-2 py-0.5 rounded-lg ${
                        net >= 0
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {net >= 0 ? `+${formatVND(net)}` : formatVND(net)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-1.5 border-t border-slate-200/40 dark:border-slate-700/40">
                    <div>
                      <span className="text-slate-400 block font-medium">Đã thu về:</span>
                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                        {formatVND(inc)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-medium">Đã chi tiêu:</span>
                      <span className="font-extrabold text-rose-600 dark:text-rose-400">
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
