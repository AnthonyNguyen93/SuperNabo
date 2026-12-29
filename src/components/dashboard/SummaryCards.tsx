'use client';

import { commonSavingsFund, householdMoney } from '@/lib/utils/financeFlows';
import { MoneyInfoLine, MoneyInfoModal } from './MoneyInfoModal';
import { FlowScopeToggle } from './FlowScopeToggle';
import { dueCountdownLabel } from '@/lib/utils/calendar';

import React, { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatFundDeduction, formatVND, calculateCreditCardCycle } from '@/lib/utils/formatters';
import { ArrowDownLeft, ArrowUpRight, ArrowRightLeft, ChevronRight, CalendarClock, Info, Zap, MailSearch, History } from 'lucide-react';
import { WalletType } from '@/types';
import { NavTab } from '../navigation/BottomNav';
import { CashflowTrendChart } from './CashflowTrendChart';
import { playTapSound } from '@/lib/utils/soundAndHaptics';

interface SummaryCardsProps {
  onNavigateTab: (tab: NavTab) => void;
  onPaste: () => void;
  onTransfer: () => void;
}

type MoneyInfoKey = 'total' | 'net' | 'spendable' | 'debt';

export const SummaryCards: React.FC<SummaryCardsProps> = ({ onNavigateTab, onPaste, onTransfer }) => {
  const { wallets, transactions, commonFundInitial, getMonthlySummary, selectedMonth, selectedYear } = useFinanceStore();
  const summary = getMonthlySummary(selectedYear, selectedMonth);

  // Số dư hiện tại dùng cùng mô hình với Ví & Thẻ, độc lập với tháng báo cáo.
  const commonFund = commonSavingsFund(transactions, commonFundInitial);
  const { total, creditBalance, cardDebt: totalCreditDebt, netWorth, spendable } = householdMoney(wallets, commonFund);
  const [infoKey, setInfoKey] = useState<MoneyInfoKey | null>(null);
  const creditCards = wallets.filter(wallet => !wallet.isArchived && wallet.type === WalletType.CREDIT && (wallet.currency || 'VND') === 'VND');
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
      note: 'Số dư hiện tại gồm tiền mặt, các tài khoản và phần đã trả thừa trên thẻ. Không cộng quỹ chung lần thứ hai.',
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

  const creditCycles = creditCards
    .map((c) => calculateCreditCardCycle(c, undefined, wallets))
    .filter((cycle): cycle is NonNullable<typeof cycle> => cycle !== null && cycle.hasAmountOwed)
    .sort((a, b) => a.daysUntilDue - b.daysUntilDue);

  const urgentCard = creditCycles[0];

  const actions = [
    { label: 'Nhập nhanh', Icon: Zap, onClick: onPaste, color: 'bg-primary-100 text-primary-800 dark:bg-primary-950 dark:text-primary-300' },
    { label: 'Chuyển tiền', Icon: ArrowRightLeft, onClick: onTransfer, color: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300' },
    { label: 'Gmail', Icon: MailSearch, onClick: () => document.getElementById('gmail-scan')?.scrollIntoView(), color: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300' },
    { label: 'Lịch sử', Icon: History, onClick: () => document.getElementById('history')?.scrollIntoView(), color: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300' },
  ];

  const metric = (key: MoneyInfoKey, amount: number) => (
    <div>
      <dt className="flex items-center gap-1.5 text-[13px] font-medium text-teal-50/90 sm:text-sm">
        {infoContent[key].title}
        <button type="button" aria-label={`Xem cách tính ${infoContent[key].title}`}
          onClick={event => { event.stopPropagation(); setInfoKey(key); }}
          className="-m-3.5 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:text-white">
          <Info size={15} />
        </button>
      </dt>
      <dd className={key === 'spendable'
        ? `mt-1 text-[clamp(1.65rem,8.2vw,2.6rem)] font-bold leading-tight tracking-tight ${amount < 0 ? 'text-rose-200' : 'text-white'}`
        : 'mt-0.5 text-base font-semibold tracking-tight sm:text-xl'}>{formatVND(amount)}</dd>
    </div>
  );

  return (
    <div className="space-y-4">
      <section aria-label="Số dư hiện tại" className="wealth-hero-card p-5 text-white sm:px-7 sm:py-6">
        <svg aria-hidden="true" viewBox="0 0 340 180" className="pointer-events-none absolute -right-8 -top-6 -z-10 w-[65%] max-w-md" fill="none">
          {Array.from({ length: 30 }, (_, n) =>
            <path key={n} d={`M -30 ${-120+n*3} C 155 ${-18+n*1.5}, 129 ${230-n*5}, 360 ${67-n*5}`} stroke="#86ffdc" strokeWidth=".85" opacity=".24" />
          )}
        </svg>
        <button type="button" onClick={() => onNavigateTab('wallets')} className="absolute right-4 top-3 flex min-h-11 items-center gap-1 rounded-full px-2 text-xs font-semibold hover:bg-white/10 sm:right-6 sm:top-4">
          Ví &amp; Thẻ <ChevronRight size={15} />
        </button>
        <dl>{metric('spendable', spendable)}</dl>
        <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-white/20 pt-3.5">
            {metric('total', total)}
            {metric('debt', totalCreditDebt)}
            {metric('net', netWorth)}
            <div>
              <dt className="text-[13px] font-medium text-teal-50/90 sm:text-sm">Quỹ tiết kiệm chung</dt>
              <dd className="mt-0.5 text-base font-semibold tracking-tight sm:text-xl">{formatVND(commonFund)}</dd>
            </div>
        </dl>
        {creditBalance > 0 && <p className="mt-3 text-xs text-teal-100">Số dư có của thẻ {formatVND(creditBalance)}</p>}
        {urgentCard && <button type="button" className="-mb-2 mt-3 flex min-h-11 w-full flex-wrap items-center gap-x-1.5 border-t border-white/20 pt-1 text-left text-xs sm:text-sm"
          onClick={() => {
            const panel = document.getElementById('card-reminders');
            if (panel instanceof HTMLDetailsElement) { panel.open = true; panel.scrollIntoView(); }
          }}>
          <CalendarClock size={16} className="mr-1 text-teal-200" />
          <span className="max-w-[36%] truncate">{urgentCard.walletName}</span> · {urgentCard.dueDateFormatted}
          <strong className={urgentCard.isUrgent ? 'text-amber-200' : 'text-teal-200'}>· {dueCountdownLabel(urgentCard.daysUntilDue)}</strong>
          <ChevronRight className="ml-auto" size={15} />
        </button>}
      </section>
      <div className="grid grid-cols-4 sm:gap-2" role="group" aria-label="Thao tác nhanh">
        {actions.map(({ label, Icon, color, onClick }) => (
          <button type="button" key={label} onClick={() => { playTapSound('tick'); onClick(); }}
            className="flex min-h-16 flex-col items-center gap-2 rounded-2xl py-1 text-xs font-semibold transition-transform active:scale-95 sm:flex-row sm:justify-center sm:hover:bg-white sm:dark:hover:bg-slate-800">
            <span className={`grid h-12 w-12 place-items-center rounded-2xl sm:h-10 sm:w-10 ${color}`}><Icon size={22} /></span>
            {label}
          </button>
        ))}
      </div>
      <section className="flat-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold tracking-tight">Dòng tiền tháng {selectedMonth}</h2>
          <FlowScopeToggle />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300">
              <ArrowDownLeft size={18} className="text-emerald-600 dark:text-emerald-400" />Thu nhập
            </p>
            <p className="mt-1 text-lg font-bold tracking-tight text-emerald-700 dark:text-emerald-400 sm:text-2xl">{formatVND(summary.totalIncome)}</p>
          </div>
          <div className="border-l border-slate-200 pl-4 dark:border-slate-700">
            <p className="flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300">
              <ArrowUpRight size={18} className="text-rose-600 dark:text-rose-400" />Chi tiêu
            </p>
            <p className="mt-1 text-lg font-bold tracking-tight text-rose-700 dark:text-rose-400 sm:text-2xl">{formatVND(summary.totalExpense)}</p>
          </div>
        </div>
        <CashflowTrendChart onNavigateToReports={() => onNavigateTab('reports')} />
      </section>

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
