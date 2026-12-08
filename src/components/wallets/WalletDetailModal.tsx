'use client';

import { categoryDisplayName, walletHolderName } from '@/lib/utils/memberPresentation';

import { dueCountdownLabel } from '@/lib/utils/calendar';

import React, { useState } from 'react';
import { Wallet, Transaction, TransactionType, WalletType } from '@/types';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND, getMemberLabel, calculateCreditCardCycle, formatDisplayDate } from '@/lib/utils/formatters';
import { getWalletBranding } from '@/lib/constants/bankBranding';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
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

  if (!isOpen || !wallet) return null;

  const activeWallet = wallets.find((w) => w.id === wallet.id) || wallet;
  const isCredit = activeWallet.type === WalletType.CREDIT;
  const cycle = isCredit ? calculateCreditCardCycle(activeWallet, undefined, wallets) : null;
  const branding = getWalletBranding(activeWallet);
  const bankBrand = branding && branding.id !== 'OTHER' ? branding : null;

  // Lọc các giao dịch liên quan đến ví này
  const walletTransactions = transactions
    .filter((tx) => {
      const isRelated = tx.walletId === activeWallet.id || tx.toWalletId === activeWallet.id;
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
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-xs animate-fade-in">
      <div className="min-h-full flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-2xl shadow-xl border-2 border-slate-300 dark:border-slate-700 overflow-hidden flex flex-col max-h-[calc(100svh-3.5rem)] my-auto animate-scale-up">
        {/* Header Ví (Solid Flat) */}
        <div
          className="p-5 sm:p-6 text-white relative overflow-hidden shrink-0"
          style={{
            backgroundColor: activeWallet.color || (isCredit ? '#1e3a8a' : '#2563eb'),
          }}
        >
          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết ví"
            className="absolute top-4 right-4 w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-black/25 hover:bg-black/45 text-white transition-all flex items-center justify-center cursor-pointer active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center space-x-3.5 pr-10">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white shadow-inner shrink-0 overflow-hidden">
              {bankBrand?.logoUrl ? (
                <span className="flex h-12 w-12 items-center justify-center bg-white p-1.5">
                  <img src={bankBrand.logoUrl} alt={`Logo ${bankBrand.name}`} className="max-h-full max-w-full object-contain" />
                </span>
              ) : getWalletIcon()}
            </div>
            <div>
              <div className="flex items-center space-x-2 flex-wrap">
                <h3 className="text-lg font-semibold tracking-tight">{activeWallet.name}</h3>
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
                  : 'Quỹ tiết kiệm gia đình'}
              </p>
            </div>
          </div>

          {/* Dư nợ / Số dư */}
          <div className="mt-4 pt-3.5 border-t border-white/15 flex items-baseline justify-between">
            <div>
              <span className="text-xs text-white/80 font-medium block">
                {isCredit
                  ? 'Tổng dư nợ theo app:'
                  : activeWallet.type === WalletType.CASH
                  ? 'Tiền mặt hiện có:'
                  : activeWallet.type === WalletType.SAVINGS
                  ? 'Tổng tiền tích lũy:'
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
              <div className="flex justify-between">
                <span>Chốt sao kê: Ngày {cycle.statementDay}</span>
                <span className="font-bold text-amber-300">Còn {cycle.daysUntilStatement} ngày</span>
              </div>
              <div className="flex justify-between">
                {cycle.hasAmountOwed ? <><span>Hạn thanh toán: Ngày {cycle.dueDay} ({cycle.dueDateFormatted})</span>
                <span className={`font-bold ${cycle.isUrgent ? 'text-rose-300 animate-pulse' : 'text-emerald-300'}`}>
                  {dueCountdownLabel(cycle.daysUntilDue)}
                </span></> : <span>Không có khoản phải trả</span>}
              </div>
            </div>
          )}
        </div>

        {isCredit && <div className="overflow-y-auto shrink-0 max-h-[32vh] sm:max-h-[40vh]"><CardManagementPanel key={activeWallet.id} wallet={activeWallet} /></div>}

        {/* Quick Actions & Summary */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="grid grid-cols-2 gap-2.5 flex-1 text-xs sm:text-sm">
            <div className="p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
              <span className="text-[11px] text-slate-400 block flex items-center space-x-1 font-medium">
                <TrendingDown className="w-3.5 h-3.5 text-rose-500" />
                <span>Tổng chi ({filterPeriod === 'MONTH' ? `T${selectedMonth}` : 'Tất cả'})</span>
              </span>
              <span className="font-extrabold text-rose-600 dark:text-rose-400 text-sm mt-0.5 block">
                {formatVND(totalSpent)}
              </span>
            </div>

            <div className="p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
              <span className="text-[11px] text-slate-400 block flex items-center space-x-1 font-medium">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                <span>Tổng nạp ({filterPeriod === 'MONTH' ? `T${selectedMonth}` : 'Tất cả'})</span>
              </span>
              <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm mt-0.5 block">
                {formatVND(totalReceived)}
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {isCredit && cycle && cycle.currentDebt > 0 && onPayCreditCard && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPayCreditCard(wallet.id);
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-md active:scale-95 transition-all whitespace-nowrap"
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
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-indigo-600 hover:text-white transition-all flex items-center justify-center cursor-pointer active:scale-95"
                title="Ghi chép giao dịch mới cho ví này"
              >
                <Plus className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Filter Toggle */}
        <div className="px-5 pt-3 pb-2 flex items-center justify-between text-xs sm:text-sm shrink-0">
          <h4 className="font-bold text-slate-800 dark:text-slate-200 flex items-center space-x-1.5">
            <Calendar className="w-4 h-4 text-indigo-500" />
            <span>Lịch sử giao dịch ({walletTransactions.length})</span>
          </h4>

          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold space-x-1">
            <button
              type="button"
              onClick={() => setFilterPeriod('MONTH')}
              className={`min-h-[32px] px-3 py-1 rounded-lg transition-all ${
                filterPeriod === 'MONTH'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Tháng {selectedMonth}
            </button>
            <button
              type="button"
              onClick={() => setFilterPeriod('ALL')}
              className={`min-h-[32px] px-3 py-1 rounded-lg transition-all ${
                filterPeriod === 'ALL'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Tất cả
            </button>
          </div>
        </div>

        {/* Transaction History List */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-5 divide-y divide-slate-100 dark:divide-slate-800 space-y-1">
          {walletTransactions.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <CreditCard className="w-10 h-10 mx-auto mb-2 opacity-40 text-indigo-400" />
              <p className="text-sm font-bold">Chưa có giao dịch nào qua {wallet.name}</p>
              <p className="text-xs mt-1">Các giao dịch quẹt thẻ hoặc nạp/rút tiền sẽ xuất hiện tại đây.</p>
            </div>
          ) : (
            walletTransactions.map((tx) => {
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
                  className="py-3 flex items-center justify-between group cursor-pointer"
                  role="button"
                  tabIndex={0}
                  onClick={() => onViewTransaction?.(tx)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onViewTransaction?.(tx); }
                  }}
                >
                  <div className="flex items-center space-x-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-2xs"
                      style={{
                        backgroundColor: category?.color ? `${category.color}20` : '#3b82f620',
                        color: category?.color || '#3b82f6',
                      }}
                    >
                      {isTransfer ? (
                        <ArrowRightLeft className="w-5 h-5 text-indigo-500" />
                      ) : (
                        <CategoryIcon name={category?.icon || 'MoreHorizontal'} className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center space-x-1.5">
                        <span className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate">
                          {isTransfer ? 'Chuyển khoản / Trả thẻ' : categoryDisplayName(category, members) || 'Giao dịch'}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-md font-bold bg-slate-100 dark:bg-slate-800 text-slate-500">
                          {getMemberLabel(tx.member, members).name}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 truncate mt-0.5 font-medium">
                        {tx.note || 'Không có ghi chú'} • {formattedDate}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0 ml-3">
                    <div className="text-right">
                      <span
                        className={`text-sm font-black block ${
                          isIncome || isIncomingTransfer
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isExpense
                            ? 'text-slate-900 dark:text-white'
                            : 'text-indigo-600 dark:text-indigo-400'
                        }`}
                      >
                        {isIncome || isIncomingTransfer ? `+${formatVND(tx.amount)}` : `-${formatVND(tx.amount)}`}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClose();
                        if (onEditTransaction) onEditTransaction(tx);
                      }}
                      className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:text-indigo-500 hover:bg-indigo-500/10 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
                      title="Chỉnh sửa giao dịch"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteTransaction(tx.id);
                      }}
                      className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
                      title="Xoá giao dịch"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
      </div>
    </div>
  );
};
