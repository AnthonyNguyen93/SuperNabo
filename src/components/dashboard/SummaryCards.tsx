'use client';

import { commonSavingsFund, householdMoney } from '@/lib/utils/financeFlows';
import { MoneyInfoLine, MoneyInfoModal } from './MoneyInfoModal';
import { FlowScopeToggle } from './FlowScopeToggle';
import { dueCountdownLabel } from '@/lib/utils/calendar';

import React, { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatFundDeduction, formatVND, calculateCreditCardCycle } from '@/lib/utils/formatters';
import { TrendingUp, TrendingDown, Wallet, ArrowRight, CreditCard, AlertTriangle, Info } from 'lucide-react';
import { WalletType } from '@/types';
import { NavTab } from '../navigation/BottomNav';
import { CashflowTrendChart } from './CashflowTrendChart';
import { playTapSound } from '@/lib/utils/soundAndHaptics';

interface SummaryCardsProps {
  onNavigateTab?: (tab: NavTab) => void;
}

type MoneyInfoKey = 'total' | 'net' | 'spendable' | 'debt';

export const SummaryCards: React.FC<SummaryCardsProps> = ({ onNavigateTab }) => {
  const { wallets, transactions, commonFundInitial, getMonthlySummary, selectedMonth, selectedYear } = useFinanceStore();
  const summary = getMonthlySummary(selectedYear, selectedMonth);

  // Mô hình tiền đã chốt (09/12/2026): Tiền đang có gồm cả tiền bán máy chờ
  // trả thẻ; Tài sản ròng = Tiền đang có − nợ thẻ; Tiền được phép tiêu =
  // Tài sản ròng − Quỹ tiết kiệm chung. Không trừ Siêu lãi MB nữa.
  const commonFund = commonSavingsFund(transactions, commonFundInitial);
  const { total, creditBalance, cardDebt, netWorth, spendable } = householdMoney(wallets, commonFund);
  const [infoKey, setInfoKey] = useState<MoneyInfoKey | null>(null);
  const creditCards = wallets.filter(wallet => !wallet.isArchived && wallet.type === WalletType.CREDIT && (wallet.currency || 'VND') === 'VND');
  const totalCreditDebt = creditCards.reduce((sum, wallet) => sum + Math.max(0, -wallet.balance), 0);

  // Từng thành phần của Tiền đang có (tài khoản + tiền mặt + số dư có của thẻ).
  const totalParts: MoneyInfoLine[] = wallets
    .filter(wallet => !wallet.isArchived && (wallet.currency || 'VND') === 'VND')
    .map(wallet => ({
      label: wallet.name,
      value: formatVND(wallet.type === WalletType.CREDIT ? Math.max(0, wallet.balance) : wallet.balance),
    }))
    .filter(line => line.value !== formatVND(0));
  const debtParts: MoneyInfoLine[] = creditCards
    .filter(wallet => wallet.balance < 0)
    .map(wallet => ({ label: wallet.name, value: formatVND(Math.abs(wallet.balance)) }));

  const infoContent: Record<MoneyInfoKey, { title: string; formula: string; lines: MoneyInfoLine[]; note?: string }> = {
    total: {
      title: 'Tiền đang có',
      formula: 'Tổng số dư tất cả tài khoản ngân hàng + tiền mặt + số dư có của thẻ',
      lines: [...totalParts, { label: 'Tổng cộng', value: formatVND(total), strong: true }],
      note: 'Gồm cả tiền bán máy trong tài khoản. Máy chưa bán không tính vào đây.',
    },
    net: {
      title: 'Tài sản ròng',
      formula: 'Tổng tài sản − Tổng dư nợ thẻ',
      lines: [
        { label: 'Tiền đang có', value: formatVND(total) },
        { label: 'Tổng dư nợ thẻ', value: `− ${formatVND(totalCreditDebt)}` },
        { label: 'Tài sản ròng', value: formatVND(netWorth), strong: true },
      ],
      note: 'Mua bằng thẻ tín dụng là nợ, nợ thì phải trả nên trừ hết, kể cả phần chưa đến hạn.',
    },
    spendable: {
      title: 'Tiền được phép tiêu',
      formula: 'Tài sản ròng − Quỹ tiết kiệm chung',
      lines: [
        { label: 'Tài sản ròng', value: formatVND(netWorth) },
        { label: 'Quỹ tiết kiệm chung', value: formatFundDeduction(commonFund) },
        { label: 'Tiền được phép tiêu', value: formatVND(spendable), strong: true },
      ],
      note: 'Quỹ tiết kiệm chung là tiền để dành của cả nhà, nằm lẫn trong VIB / Siêu lãi MB nên không cộng riêng. Muốn tiêu quỹ thì rút từ quỹ ra (xem thẻ Quỹ tiết kiệm chung ở Ví & Thẻ).',
    },
    debt: {
      title: 'Tổng dư nợ thẻ',
      formula: 'Tổng dư nợ các thẻ tín dụng chưa trả',
      lines: [...debtParts, { label: 'Tổng cộng', value: formatVND(totalCreditDebt), strong: true }],
      note: 'Trả thẻ đúng hạn để khỏi mất lãi. Bấm vào từng thẻ ở Ví & Thẻ để xem ngày chốt sao kê và hạn trả.',
    },
  };
  const info = infoKey ? infoContent[infoKey] : null;

  const InfoButton = ({ infoKey: key, label }: { infoKey: MoneyInfoKey; label: string }) => (
    <button
      type="button"
      aria-label={`Xem cách tính ${label}`}
      title={`Xem cách tính ${label}`}
      onClick={(event) => { event.stopPropagation(); setInfoKey(key); }}
      className="inline-grid h-11 w-11 -m-3 shrink-0 place-items-center rounded-full text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
    >
      <span className="grid h-5 w-5 place-items-center rounded-full border border-white/40 bg-white/15 hover:bg-white/30 active:scale-95">
        <Info className="h-3 w-3" />
      </span>
    </button>
  );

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
      <div
        role="button"
        tabIndex={0}
        onClick={handleGoToWallets}
        onKeyDown={(event) => {
          if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            handleGoToWallets();
          }
        }}
        className="wealth-hero-card p-4 sm:p-5 text-white active:scale-[0.99] transition-all cursor-pointer"
      >
        <div className="relative z-10 flex items-start justify-between gap-2 sm:items-center">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-400/20 border border-emerald-300/40 flex items-center justify-center shrink-0 shadow-xs backdrop-blur-sm">
              <Wallet className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <span className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-100 sm:text-sm">
                Tiền đang có
                <InfoButton infoKey="total" label="Tiền đang có" />
              </span>
              <span className="text-[11px] text-emerald-200/90 font-medium">
                Số dư hiện tại của ví, tài khoản, tiết kiệm và số dư có của thẻ (VND)
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden h-7 w-7 rounded-lg bg-white/15 sm:flex text-white hover:bg-white/25 items-center justify-center shrink-0 border border-white/25">
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>

        <div className="mt-3.5 relative z-10">
          <div className="flex items-baseline justify-between flex-wrap gap-2">
            <span className="text-2xl sm:text-3xl font-black tracking-tight text-white drop-shadow-sm">
              {formatVND(total)}
            </span>
          </div>
          <dl className="mt-2 space-y-1 border-t border-white/20 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <dt className="flex items-center gap-1.5 text-sm font-bold">
                Tài sản ròng
                <InfoButton infoKey="net" label="Tài sản ròng" />
              </dt>
              <dd className="text-base font-black">{formatVND(netWorth)}</dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1">
              <dt className="flex items-center gap-1.5 text-sm font-bold">
                Tiền được phép tiêu
                <InfoButton infoKey="spendable" label="Tiền được phép tiêu" />
              </dt>
              <dd className="text-xl font-black text-amber-200">{formatVND(spendable)}</dd>
            </div>
          </dl>
          {(commonFund !== 0 || creditBalance > 0) && <dl className="mt-1 space-y-1 text-xs text-emerald-100">
            {commonFund !== 0 && <div className="flex flex-wrap justify-between gap-1"><dt>Quỹ tiết kiệm chung</dt><dd>{formatVND(commonFund)}</dd></div>}
            {creditBalance > 0 && <div className="flex flex-wrap justify-between gap-1"><dt>Số dư có của thẻ</dt><dd>{formatVND(creditBalance)}</dd></div>}
          </dl>}

          {/* Nhắc Nợ Thẻ Tín Dụng & Hạn Thanh Toán (Dạng text thanh lịch, không đóng khung hộp thô) */}
          {totalCreditDebt > 0 && (
            <div className="mt-2.5 pt-2.5 border-t border-emerald-400/25 flex items-center justify-between flex-wrap gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-rose-300 font-bold">
                <CreditCard className="w-4 h-4 text-rose-400 shrink-0" />
                <span>Tổng dư nợ thẻ <strong className="text-rose-200 font-black text-sm">{formatVND(totalCreditDebt)}</strong></span>
                <InfoButton infoKey="debt" label="Tổng dư nợ thẻ" />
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

      <div className="space-y-1.5">
        <FlowScopeToggle />
        <p className="text-xs text-slate-600 dark:text-slate-300">Phạm vi áp dụng cho thu, chi và biểu đồ theo tháng. Số dư hiện tại gồm cả tiền bán máy trong tài khoản.</p>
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

      {info && (
        <MoneyInfoModal
          title={info.title}
          formula={info.formula}
          lines={info.lines}
          note={info.note}
          onClose={() => setInfoKey(null)}
        />
      )}
    </div>
  );
};
