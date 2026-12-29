'use client';

import { categoryDisplayName, walletHolderName } from '@/lib/utils/memberPresentation';

import { dueCountdownLabel } from '@/lib/utils/calendar';

import React, { useMemo, useState } from 'react';
import { Wallet, Transaction, TransactionType, WalletType } from '@/types';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND, getMemberLabel, calculateCreditCardCycle, formatDisplayDate } from '@/lib/utils/formatters';
import { groupTransactionsByMonthAndDay } from '@/lib/utils/groupTransactionsByDate';
import { getWalletBranding } from '@/lib/constants/bankBranding';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { AppModal } from '@/components/ui/AppModal';
import { CardManagementPanel } from './CardManagementPanel';
import {
  X,
  CreditCard,
  Building2,
  Landmark,
  Banknote,
  PiggyBank,
  ShoppingBag,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRightLeft,
  Calendar,
  AlertCircle,
  Plus,
  Trash2,
  Edit2,
  Edit3,
  TrendingDown,
  TrendingUp,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { vi } from 'date-fns/locale';

interface WalletDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  wallet: Wallet | null;
  onOpenAddModalForWallet?: (walletId: string, type: TransactionType) => void;
  onPayCreditCard?: (cardId: string) => void;
  onEditTransaction?: (tx: Transaction) => void;
  onViewTransaction?: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
}

export const WalletDetailModal: React.FC<WalletDetailModalProps> = ({
  isOpen,
  onClose,
  wallet,
  onOpenAddModalForWallet,
  onPayCreditCard,
  onEditTransaction,
  onViewTransaction,
  onDeleteTransaction,
}) => {
  const { wallets, transactions, categories, members, selectedMonth, selectedYear } = useFinanceStore();
  const [filterPeriod, setFilterPeriod] = useState<'MONTH' | 'ALL'>('MONTH');
  const [collapsedMonths, setCollapsedMonths] = useState<Record<string, boolean>>({});
  const [dayExpandedOverrides, setDayExpandedOverrides] = useState<Record<string, boolean>>({});

  // Lọc các giao dịch liên quan đến ví này
  const activeWalletId = wallet ? (wallets.find((w) => w.id === wallet.id) || wallet).id : '';
  const walletTransactions = useMemo(() => {
    if (!isOpen || !wallet) return [];
    return transactions
      .filter((tx) => {
        const isRelated = tx.walletId === activeWalletId || tx.toWalletId === activeWalletId;
        if (!isRelated) return false;

        if (filterPeriod === 'MONTH') {
          try {
            const d = parseISO(tx.date);
            return d.getMonth() + 1 === selectedMonth && d.getFullYear() === selectedYear;
          } catch (e) {
            return true;
          }
        }
        return true;
      })
      .sort((a, b) => {
        // 1. So sánh ngày giao dịch (chỉ lấy YYYY-MM-DD, bỏ hẳn giờ phút)
        const dayA = a.date ? a.date.slice(0, 10) : '';
        const dayB = b.date ? b.date.slice(0, 10) : '';
        if (dayB !== dayA) return dayB.localeCompare(dayA);
        // 2. Nếu cùng ngày: Tạo sau / gần nhất lên đầu
        const createdA = new Date(a.createdAt || a.date).getTime();
        const createdB = new Date(b.createdAt || b.date).getTime();
        return createdB - createdA;
      });
  }, [isOpen, wallet, activeWalletId, transactions, filterPeriod, selectedMonth, selectedYear]);

  const monthGroups = useMemo(
    () => groupTransactionsByMonthAndDay(walletTransactions, true),
    [walletTransactions],
  );

  if (!isOpen || !wallet) return null;

  const activeWallet = wallets.find((w) => w.id === wallet.id) || wallet;
  const isCredit = activeWallet.type === WalletType.CREDIT;
  const cycle = isCredit ? calculateCreditCardCycle(activeWallet, undefined, wallets) : null;
  const branding = getWalletBranding(activeWallet);
  const bankBrand = branding && branding.id !== 'OTHER' ? branding : null;

  const isMonthExpanded = (monthKey: string) => !collapsedMonths[monthKey];
  const isDayExpanded = (dayKey: string, dayIndex: number) =>
    dayKey in dayExpandedOverrides ? dayExpandedOverrides[dayKey] : dayIndex < 2;
  const allDayKeys = monthGroups.flatMap((m) => m.days.map((d) => d.dayKey));
  const anyDayExpanded = monthGroups.some(
    (m) => isMonthExpanded(m.monthKey) && m.days.some((d, idx) => isDayExpanded(d.dayKey, idx)),
  );
  const toggleAllGroups = () => {
    if (anyDayExpanded) {
      const next: Record<string, boolean> = {};
      for (const k of allDayKeys) next[k] = false;
      setDayExpandedOverrides(next);
    } else {
      setCollapsedMonths({});
      const next: Record<string, boolean> = {};
      for (const k of allDayKeys) next[k] = true;
      setDayExpandedOverrides(next);
    }
  };

  // Tính tổng chi / tổng thu qua ví này trong kỳ được chọn
  let totalSpent = 0;
  let totalReceived = 0;

  walletTransactions.forEach((tx) => {
    if (tx.phoneTradeRole === 'profit') return;
    if (tx.walletId === activeWallet.id) {
      if (tx.type === TransactionType.EXPENSE || tx.type === TransactionType.TRANSFER) {
        totalSpent += tx.amount;
      } else if (tx.type === TransactionType.INCOME) {
        totalReceived += tx.amount;
      }
    } else if (tx.toWalletId === activeWallet.id && tx.type === TransactionType.TRANSFER) {
      totalReceived += tx.amount;
    }
  });

  const getWalletIcon = () => {
    switch (activeWallet.type) {
      case WalletType.CREDIT:
        return <CreditCard className="w-5 h-5" />;
      case WalletType.CHECKING:
        return <Landmark className="w-5 h-5" />;
      case WalletType.SAVINGS:
        return <PiggyBank className="w-5 h-5" />;
      case WalletType.CASH:
        return <Banknote className="w-5 h-5" />;
      default:
        return <Landmark className="w-5 h-5" />;
    }
  };

  return (
    <AppModal
      onClose={onClose}
      placement="bottom"
      maxWidthClass="max-w-lg"
      hideHandle
      ariaLabel={`Chi tiết ${activeWallet.name}`}
      panelClassName="border-2 border-slate-300 dark:border-slate-700"
    >
        {/* Header Ví (Solid Flat) */}
        <div
          className="p-4 sm:p-6 text-white shrink-0 relative overflow-hidden"
          style={{
            backgroundColor: activeWallet.color || (isCredit ? '#1e3a8a' : '#2563eb'),
          }}
        >
          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết ví"
            className="absolute top-3.5 right-3.5 w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-black/25 hover:bg-black/45 text-white transition-all flex items-center justify-center cursor-pointer active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center space-x-3.5 pr-12">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white shadow-inner shrink-0 overflow-hidden">
              {bankBrand?.logoUrl ? (
                <span className="flex h-12 w-12 items-center justify-center bg-white p-1.5">
                  <img src={bankBrand.logoUrl} alt={`Logo ${bankBrand.name}`} className="max-h-full max-w-full object-contain" />
                </span>
              ) : getWalletIcon()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-lg font-semibold tracking-tight break-words">{activeWallet.name}</h3>
                {bankBrand && (
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-white/20 text-white backdrop-blur-sm">
                    {bankBrand.name}
                  </span>
                )}
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-white/20 text-white backdrop-blur-sm">
                  {walletHolderName(activeWallet.cardHolder, activeWallet.owner, members)}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-white/80 font-mono mt-0.5">
                {isCredit
                  ? activeWallet.accountNumber
                    ? `Thẻ: •••• •••• •••• ${activeWallet.accountNumber}`
                    : 'Thẻ Tín Dụng'
                  : activeWallet.type === WalletType.CHECKING
                  ? activeWallet.accountNumber
                    ? `STK: •••• ${activeWallet.accountNumber}`
                    : 'Tài khoản ngân hàng'
                  : activeWallet.type === WalletType.CASH
                  ? 'Ví tiền mặt chi tiêu'
                  : 'Tài khoản tiết kiệm / lãi ngày'}
              </p>
            </div>
          </div>

          {/* Dư nợ / Số dư */}
          <div className="mt-4 pt-3.5 border-t border-white/15 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <span className="text-xs text-white/80 font-medium block">
                {isCredit
                  ? 'Tổng dư nợ theo app:'
                  : activeWallet.type === WalletType.CASH
                  ? 'Tiền mặt hiện có:'
                  : activeWallet.type === WalletType.SAVINGS
                  ? 'Số dư tài khoản:'
                  : 'Số dư khả dụng:'}
              </span>
              <span className="text-2xl sm:text-3xl font-semibold tracking-tight mt-0.5 block">
                {formatVND(isCredit ? Math.max(0, -activeWallet.balance) : activeWallet.balance)}
              </span>
              {isCredit && activeWallet.balance > 0 && <p className="text-sm font-semibold">Số dư có {formatVND(activeWallet.balance)}</p>}
            </div>

            {isCredit && cycle && (
              <div className="text-right">
                <span className="text-xs text-white/80 block font-medium">Hạn mức khả dụng:</span>
                <span className="text-sm font-bold text-emerald-300">
                  {formatVND(cycle.availableLimit)} / {formatVND(cycle.creditLimit)}
                </span>
              </div>
            )}
          </div>

          {/* Sao kê & Chu kỳ thẻ tín dụng */}
          {isCredit && cycle && (
            <div className="mt-3 p-3 rounded-2xl bg-black/30 backdrop-blur-md text-xs space-y-1 font-medium">
              <div className="flex justify-between gap-2">
                <span>Chốt sao kê: Ngày {cycle.statementDay}</span>
                <span className="font-bold text-amber-300">Còn {cycle.daysUntilStatement} ngày</span>
              </div>
              <div className="flex justify-between gap-2">
                {cycle.hasAmountOwed ? <><span>Hạn thanh toán: Ngày {cycle.dueDay} ({cycle.dueDateFormatted})</span>
                <span className={`font-bold ${cycle.isUrgent ? 'text-rose-300 animate-pulse' : 'text-emerald-300'}`}>
                  {dueCountdownLabel(cycle.daysUntilDue)}
                </span></> : <span>Không có khoản phải trả</span>}
              </div>
            </div>
          )}
        </div>

        {/* Single Scrollable Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {isCredit && <CardManagementPanel key={activeWallet.id} wallet={activeWallet} />}

          {/* Quick Actions & Summary */}
          <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="grid grid-cols-2 gap-2.5 flex-1 text-xs sm:text-sm">
              <div className="p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center space-x-1 font-medium">
                  <TrendingDown className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span className="truncate">Tổng chi ({filterPeriod === 'MONTH' ? `T${selectedMonth}` : 'Tất cả'})</span>
                </span>
                <span className="font-extrabold text-rose-600 dark:text-rose-400 text-sm mt-0.5 block whitespace-nowrap">
                  {formatVND(totalSpent)}
                </span>
              </div>

              <div className="p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center space-x-1 font-medium">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span className="truncate">Tổng nạp ({filterPeriod === 'MONTH' ? `T${selectedMonth}` : 'Tất cả'})</span>
                </span>
                <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm mt-0.5 block whitespace-nowrap">
                  {formatVND(totalReceived)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              {isCredit && cycle && cycle.currentDebt > 0 && onPayCreditCard && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPayCreditCard(wallet.id);
                  }}
                  className="min-h-11 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs sm:text-sm font-bold shadow-md active:scale-95 transition-all whitespace-nowrap"
                >
                  Trả nợ thẻ
                </button>
              )}

              {onOpenAddModalForWallet && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAddModalForWallet(wallet.id, TransactionType.EXPENSE);
                  }}
                  className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-primary-600 hover:text-white transition-all flex items-center justify-center cursor-pointer active:scale-95"
                  title="Ghi chép giao dịch mới cho ví này"
                  aria-label="Ghi chép giao dịch mới cho ví này"
                >
                  <Plus className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          {/* Filter Toggle */}
          <div className="px-4 sm:px-5 pt-3 pb-2 flex items-center justify-between gap-2 text-xs sm:text-sm">
            <h4 className="font-bold text-slate-800 dark:text-slate-200 flex items-center space-x-1.5">
              <Calendar className="w-4 h-4 text-primary-500 shrink-0" />
              <span>Lịch sử giao dịch ({walletTransactions.length})</span>
            </h4>

            <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold space-x-1 shrink-0">
              <button
                type="button"
                onClick={() => setFilterPeriod('MONTH')}
                className={`min-h-[36px] px-3 py-1 rounded-lg transition-all ${
                  filterPeriod === 'MONTH'
                    ? 'bg-white dark:bg-slate-700 text-primary-600 dark:text-primary-400 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Tháng {selectedMonth}
              </button>
              <button
                type="button"
                onClick={() => setFilterPeriod('ALL')}
                className={`min-h-[36px] px-3 py-1 rounded-lg transition-all ${
                  filterPeriod === 'ALL'
                    ? 'bg-white dark:bg-slate-700 text-primary-600 dark:text-primary-400 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Tất cả
              </button>
            </div>
          </div>

          {/* Transaction History List (Grouped by Month & Day) */}
          <div className="px-4 sm:px-5 pb-5 space-y-2.5">
            {walletTransactions.length === 0 ? (
              <div className="py-12 text-center text-slate-400">
                <CreditCard className="w-10 h-10 mx-auto mb-2 opacity-40 text-primary-400" />
                <p className="text-sm font-bold">Chưa có giao dịch nào qua {wallet.name}</p>
                <p className="text-xs mt-1">Các giao dịch quẹt thẻ hoặc nạp/rút tiền sẽ xuất hiện tại đây.</p>
              </div>
            ) : (
              <>
                {allDayKeys.length > 1 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {monthGroups.length} tháng · {allDayKeys.length} ngày
                    </span>
                    <button
                      type="button"
                      onClick={toggleAllGroups}
                      className="min-h-9 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer active:scale-95 transition-all"
                    >
                      <ChevronsUpDown className="w-3.5 h-3.5" />
                      <span>{anyDayExpanded ? 'Thu gọn tất cả' : 'Mở rộng tất cả'}</span>
                    </button>
                  </div>
                )}

                {monthGroups.map((monthGroup) => {
                  const monthOpen = isMonthExpanded(monthGroup.monthKey);
                  return (
                    <div
                      key={monthGroup.monthKey}
                      className="rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/40 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setCollapsedMonths((prev) => ({ ...prev, [monthGroup.monthKey]: !prev[monthGroup.monthKey] }))}
                        aria-expanded={monthOpen}
                        className="w-full min-h-[44px] px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-slate-100/90 dark:bg-slate-800/80 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {monthOpen ? (
                            <ChevronDown className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
                          )}
                          <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                            {monthGroup.label}
                          </span>
                          <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {monthGroup.count} GD
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-bold">
                          {monthGroup.income > 0 && (
                            <span className="text-emerald-600 dark:text-emerald-400">+{formatVND(monthGroup.income)}</span>
                          )}
                          {monthGroup.expense > 0 && (
                            <span className="text-rose-600 dark:text-rose-400">−{formatVND(monthGroup.expense)}</span>
                          )}
                        </div>
                      </button>

                      {monthOpen && (
                        <div className="p-2 space-y-2">
                          {monthGroup.days.map((dayGroup, dayIndex) => {
                            const dayOpen = isDayExpanded(dayGroup.dayKey, dayIndex);
                            return (
                              <div
                                key={dayGroup.dayKey}
                                className="rounded-xl border border-slate-200/80 dark:border-slate-700/70 bg-white dark:bg-slate-900/70 overflow-hidden"
                              >
                                <button
                                  type="button"
                                  onClick={() => setDayExpandedOverrides((prev) => ({ ...prev, [dayGroup.dayKey]: !dayOpen }))}
                                  aria-expanded={dayOpen}
                                  className="w-full min-h-[42px] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer text-left"
                                >
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {dayOpen ? (
                                      <ChevronDown className="w-3.5 h-3.5 text-primary-600 dark:text-primary-400 shrink-0" />
                                    ) : (
                                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    )}
                                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                      {dayGroup.label}
                                    </span>
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                      {dayGroup.transactions.length} GD
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 text-[11px] font-bold">
                                    {dayGroup.income > 0 && (
                                      <span className="text-emerald-600 dark:text-emerald-400">+{formatVND(dayGroup.income)}</span>
                                    )}
                                    {dayGroup.expense > 0 && (
                                      <span className="text-rose-600 dark:text-rose-400">−{formatVND(dayGroup.expense)}</span>
                                    )}
                                  </div>
                                </button>

                                {dayOpen && (
                                  <div className="px-2.5 divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                                    {dayGroup.transactions.map((tx) => {
                                      const category = categories.find((c) => c.id === tx.categoryId);
                                      const isExpense = tx.type === TransactionType.EXPENSE;
                                      const isIncome = tx.type === TransactionType.INCOME;
                                      const isTransfer = tx.type === TransactionType.TRANSFER;

                                      const formattedDate = formatDisplayDate(tx.date);
                                      // Chuyển tiền vào ví này là tiền vào (hiện +), chuyển ra mới là tiền ra (hiện −).
                                      const isIncomingTransfer = isTransfer && tx.toWalletId === activeWallet.id;

                                      return (
                                        <div
                                          key={tx.id}
                                          className="py-3 flex items-center justify-between gap-2 group cursor-pointer"
                                          role="button"
                                          tabIndex={0}
                                          onClick={() => onViewTransaction?.(tx)}
                                          onKeyDown={(e) => {
                                            if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onViewTransaction?.(tx); }
                                          }}
                                        >
                                          <div className="flex items-center space-x-3 flex-1 min-w-0">
                                            <div
                                              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-2xs"
                                              style={{
                                                backgroundColor: category?.color ? `${category.color}20` : '#3b82f620',
                                                color: category?.color || '#3b82f6',
                                              }}
                                            >
                                              {isTransfer ? (
                                                <ArrowRightLeft className="w-5 h-5 text-primary-500" />
                                              ) : (
                                                <CategoryIcon name={category?.icon || 'MoreHorizontal'} className="w-5 h-5" />
                                              )}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                              <div className="flex items-center justify-between gap-2">
                                                <span className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate">
                                                  {isTransfer ? 'Chuyển khoản / Trả thẻ' : categoryDisplayName(category, members) || 'Giao dịch'}
                                                </span>
                                                <span
                                                  className={`text-sm font-black shrink-0 whitespace-nowrap sm:hidden ${
                                                    isIncome || isIncomingTransfer
                                                      ? 'text-emerald-600 dark:text-emerald-400'
                                                      : isExpense
                                                      ? 'text-slate-900 dark:text-white'
                                                      : 'text-rose-600 dark:text-rose-400'
                                                  }`}
                                                >
                                                  {isIncome || isIncomingTransfer ? `+${formatVND(tx.amount)}` : `-${formatVND(tx.amount)}`}
                                                </span>
                                              </div>
                                              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                                <span className="text-[10px] px-2 py-0.5 rounded-md font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 whitespace-nowrap">
                                                  {getMemberLabel(tx.member, members).name}
                                                </span>
                                                <span className="text-xs text-slate-400 truncate font-medium">
                                                  {tx.note || 'Không có ghi chú'} • {formattedDate}
                                                </span>
                                              </div>
                                            </div>
                                          </div>

                                          <div className="hidden sm:flex items-center space-x-2 shrink-0 ml-3">
                                            <div className="text-right">
                                              <span
                                                className={`text-sm font-black block whitespace-nowrap ${
                                                  isIncome || isIncomingTransfer
                                                    ? 'text-emerald-600 dark:text-emerald-400'
                                                    : isExpense
                                                    ? 'text-slate-900 dark:text-white'
                                                    : 'text-rose-600 dark:text-rose-400'
                                                }`}
                                              >
                                                {isIncome || isIncomingTransfer ? `+${formatVND(tx.amount)}` : `-${formatVND(tx.amount)}`}
                                              </span>
                                            </div>

                                            {!tx.phoneTradeId && !tx.phoneTradeRole && <><button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                onClose();
                                                if (onEditTransaction) onEditTransaction(tx);
                                              }}
                                              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl text-slate-400 hover:text-primary-500 hover:bg-primary-500/10 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
                                              title="Chỉnh sửa giao dịch"
                                              aria-label="Chỉnh sửa giao dịch"
                                            >
                                              <Edit3 className="w-4 h-4" />
                                            </button>

                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                onDeleteTransaction(tx.id);
                                              }}
                                              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
                                              title="Xoá giao dịch"
                                              aria-label="Xoá giao dịch"
                                            >
                                              <Trash2 className="w-4 h-4" />
                                            </button></>}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </div>
          <div className="app-modal-safe-footer" aria-hidden="true" />
        </div>
    </AppModal>
  );
};
