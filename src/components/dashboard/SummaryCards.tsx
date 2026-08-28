'use client';

import React from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND } from '@/lib/utils/formatters';
import { TrendingUp, TrendingDown, Wallet, ArrowRight, Sparkles, Building2, Banknote, CreditCard } from 'lucide-react';
import { WalletType } from '@/types';
import { NavTab } from '../navigation/BottomNav';
import { CashflowTrendChart } from './CashflowTrendChart';
import { playTapSound } from '@/lib/utils/soundAndHaptics';

interface SummaryCardsProps {
  onNavigateTab?: (tab: NavTab) => void;
}

export const SummaryCards: React.FC<SummaryCardsProps> = ({ onNavigateTab }) => {
  const { wallets, getMonthlySummary, selectedMonth, selectedYear } = useFinanceStore();
  const summary = getMonthlySummary(selectedYear, selectedMonth);

  // Số tiền khả dụng = Tổng số dư ví ngân hàng (CHECKING) + Tiền mặt (CASH) + Tiết kiệm (SAVINGS) của 2 vợ chồng (KHÔNG tính thẻ tín dụng)
  const availableWallets = wallets.filter(
    (w) => !w.isArchived && w.type !== WalletType.CREDIT
  );
  const totalAvailableCash = availableWallets.reduce((sum, w) => sum + (w.balance || 0), 0);

  // Thống kê phân loại
  const bankBalance = availableWallets
    .filter((w) => w.type === WalletType.CHECKING)
    .reduce((sum, w) => sum + (w.balance || 0), 0);

  const cashBalance = availableWallets
    .filter((w) => w.type === WalletType.CASH)
    .reduce((sum, w) => sum + (w.balance || 0), 0);

  const savingsBalance = availableWallets
    .filter((w) => w.type === WalletType.SAVINGS)
    .reduce((sum, w) => sum + (w.balance || 0), 0);

  const handleGoToWallets = () => {
    playTapSound('tick');
    if (onNavigateTab) {
      onNavigateTab('wallets');
    }
  };

  return (
    <div className="space-y-3.5">
      {/* 1. 3D Hero Card: Số Tiền Khả Dụng (Ngân Hàng + Tiền Mặt 2 Vợ Chồng) */}
      <div
        role="button"
        tabIndex={0}
        onClick={handleGoToWallets}
        className="wealth-hero-card p-4 sm:p-5 text-white active:scale-[0.99] transition-all cursor-pointer"
      >
        <div className="flex items-center justify-between relative z-10">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-400/20 border border-emerald-300/40 flex items-center justify-center shrink-0 shadow-xs backdrop-blur-sm">
              <Wallet className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-emerald-100 block">
                  Số Tiền Khả Dụng
                </span>
                <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
              </div>
              <span className="text-[11px] text-emerald-200/90 font-medium">
                Tổng tiền mặt & ngân hàng 2 vợ chồng (không tính thẻ tín dụng)
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <div className="px-2.5 py-1 rounded-lg text-xs font-black bg-gradient-to-r from-amber-300 to-amber-400 text-slate-950 shadow-sm">
              {availableWallets.length} ví khả dụng
            </div>
            <div className="w-7 h-7 rounded-lg bg-white/15 text-white hover:bg-white/25 flex items-center justify-center shrink-0 border border-white/25">
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>

        <div className="mt-3.5 relative z-10">
          <div className="flex items-baseline justify-between flex-wrap gap-2">
            <span className="text-2xl sm:text-3xl font-black tracking-tight text-white drop-shadow-sm">
              {formatVND(totalAvailableCash)}
            </span>
            <span className="text-xs font-bold text-amber-200 bg-black/25 px-2 py-0.5 rounded-full border border-amber-300/30">
              ✨ Tiền sẵn sàng chi tiêu
            </span>
          </div>

          {/* Phân bổ chi tiết ngân hàng, tiền mặt & nợ thẻ */}
          <div className="mt-2.5 flex items-center gap-2 flex-wrap text-[11px] font-semibold text-emerald-100">
            <span className="bg-black/20 px-2 py-0.5 rounded-md flex items-center gap-1 border border-emerald-400/25">
              <Building2 className="w-3 h-3 text-cyan-300" />
              Ngân hàng: {formatVND(bankBalance)}
            </span>
            <span className="bg-black/20 px-2 py-0.5 rounded-md flex items-center gap-1 border border-emerald-400/25">
              <Banknote className="w-3 h-3 text-amber-300" />
              Tiền mặt: {formatVND(cashBalance)}
            </span>
            {savingsBalance > 0 && (
              <span className="bg-black/20 px-2 py-0.5 rounded-md flex items-center gap-1 border border-emerald-400/25">
                🐷 Tiết kiệm: {formatVND(savingsBalance)}
              </span>
            )}
            {summary.creditCardDebt > 0 && (
              <span className="bg-rose-950/40 text-rose-200 px-2 py-0.5 rounded-md flex items-center gap-1 border border-rose-400/30">
                <CreditCard className="w-3 h-3 text-rose-300" />
                Nợ thẻ: {formatVND(summary.creditCardDebt)}
              </span>
            )}
          </div>
        </div>

        {/* Mini Chart: Xu Hướng Dòng Tiền Tích Lũy */}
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
