'use client';

import { freeCash } from '@/lib/utils/financeFlows';
import { FlowScopeToggle } from './FlowScopeToggle';
import { dueCountdownLabel } from '@/lib/utils/calendar';

import React from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND, calculateCreditCardCycle } from '@/lib/utils/formatters';
import { TrendingUp, TrendingDown, Wallet, ArrowRight, Sparkles, CreditCard, AlertTriangle } from 'lucide-react';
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

  // Số tiền khả dụng = CHỈ TÍNH tiền ở tài khoản ngân hàng (CHECKING) + tiền mặt (CASH)
  // LOẠI TRỪ HOÀN TOÀN: Tiết kiệm (SAVINGS) và Thẻ tín dụng (CREDIT)
  const availableWallets = wallets.filter(
    (w) => !w.isArchived && (w.type === WalletType.CHECKING || w.type === WalletType.CASH)
  );
  const { cash: totalAvailableCash, cardDebt: totalCreditDebt, reserved, free } = freeCash(wallets);
  const creditCards = wallets.filter(wallet => !wallet.isArchived && wallet.type === WalletType.CREDIT);

  const creditCycles = creditCards
    .map((c) => calculateCreditCardCycle(c, undefined, wallets))
    .filter((cycle): cycle is NonNullable<typeof cycle> => cycle !== null && cycle.currentDebt > 0)
    .sort((a, b) => a.daysUntilDue - b.daysUntilDue);

  const urgentCard = creditCycles[0];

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
        <div className="relative z-10 flex items-start justify-between gap-2 sm:items-center">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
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
                Tiền mặt và tài khoản ngân hàng
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="shrink-0 whitespace-nowrap px-2.5 py-1 rounded-lg text-xs font-black bg-gradient-to-r from-amber-300 to-amber-400 text-slate-950 shadow-sm">
              {availableWallets.length} ví khả dụng
            </div>
            <div className="hidden h-7 w-7 rounded-lg bg-white/15 sm:flex text-white hover:bg-white/25 items-center justify-center shrink-0 border border-white/25">
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>

        <div className="mt-3.5 relative z-10">
          <div className="flex items-baseline justify-between flex-wrap gap-2">
            <span className="text-2xl sm:text-3xl font-black tracking-tight text-white drop-shadow-sm">
              {formatVND(totalAvailableCash)}
            </span>
          </div>
          <dl className="mt-2 border-t border-white/20 pt-2">
            <dt className="text-sm font-bold" title="Tiền ngân hàng và tiền mặt trừ dư nợ thẻ và tiền cầm hộ trả thẻ">
              Tiền Rảnh Thực Tế (Được phép tiêu)
            </dt>
            <dd className="text-xl font-black text-amber-200">{formatVND(free)}</dd>
          </dl>
          <p className="text-xs text-emerald-100">Tiền khả dụng trừ nợ thẻ và tiền cầm hộ trả thẻ{reserved > 0 ? ` (${formatVND(reserved)})` : ''}.</p>

          {/* Nhắc Nợ Thẻ Tín Dụng & Hạn Thanh Toán (Dạng text thanh lịch, không đóng khung hộp thô) */}
          {totalCreditDebt > 0 && (
            <div className="mt-2.5 pt-2.5 border-t border-emerald-400/25 flex items-center justify-between flex-wrap gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-rose-300 font-bold">
                <CreditCard className="w-4 h-4 text-rose-400 shrink-0" />
                <span>Nợ thẻ tín dụng: <strong className="text-rose-200 font-black text-sm">{formatVND(totalCreditDebt)}</strong></span>
              </div>
              {urgentCard && (
                <div className="text-[11px] text-amber-200 font-medium bg-black/25 px-2.5 py-0.5 rounded-full border border-amber-300/25 flex items-center gap-1">
                  <span>Hạn trả:</span>
                  <strong className="text-amber-300 font-bold">{urgentCard.dueDateFormatted}</strong>
                  <span className="text-rose-300 font-semibold">({dueCountdownLabel(urgentCard.daysUntilDue)})</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Mini Chart: Xu Hướng Dòng Tiền Tích Lũy */}
        <div className="mt-3 pt-3 border-t border-emerald-400/20 relative z-10">
          <CashflowTrendChart />
        </div>
      </div>

      <FlowScopeToggle />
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
