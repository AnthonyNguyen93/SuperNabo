'use client';

import React, { useState } from 'react';
import { Wallet, Transaction, TransactionType, WalletType } from '@/types';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND, getMemberLabel, calculateCreditCardCycle } from '@/lib/utils/formatters';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import {
  X,
  CreditCard,
  Building2,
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
}

export const WalletDetailModal: React.FC<WalletDetailModalProps> = ({
  isOpen,
  onClose,
  wallet,
  onOpenAddModalForWallet,
  onPayCreditCard,
}) => {
  const { transactions, categories, deleteTransaction, selectedMonth, selectedYear } = useFinanceStore();
  const [filterPeriod, setFilterPeriod] = useState<'MONTH' | 'ALL'>('MONTH');

  if (!isOpen || !wallet) return null;

  const isCredit = wallet.type === WalletType.CREDIT;
  const cycle = isCredit ? calculateCreditCardCycle(wallet) : null;

  // Lọc các giao dịch liên quan đến ví này
  const walletTransactions = transactions.filter((tx) => {
    const isRelated = tx.walletId === wallet.id || tx.toWalletId === wallet.id;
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
  });

  // Tính tổng chi / tổng thu qua ví này trong kỳ được chọn
  let totalSpent = 0;
  let totalReceived = 0;

  walletTransactions.forEach((tx) => {
    if (tx.walletId === wallet.id) {
      if (tx.type === TransactionType.EXPENSE || tx.type === TransactionType.TRANSFER) {
        totalSpent += tx.amount;
      } else if (tx.type === TransactionType.INCOME) {
        totalReceived += tx.amount;
      }
    } else if (tx.toWalletId === wallet.id && tx.type === TransactionType.TRANSFER) {
      totalReceived += tx.amount;
    }
  });

  const getWalletIcon = () => {
    switch (wallet.type) {
      case WalletType.CREDIT:
        return <CreditCard className="w-5 h-5" />;
      case WalletType.SAVINGS:
        return <PiggyBank className="w-5 h-5" />;
      case WalletType.CASH:
        return <Banknote className="w-5 h-5" />;
      default:
        return <Building2 className="w-5 h-5" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh] animate-scale-up">
        {/* Header Ví */}
        <div
          className="p-5 text-white relative overflow-hidden shrink-0"
          style={{
            background: `linear-gradient(135deg, ${wallet.color || '#3b82f6'}, #0f172a)`,
          }}
        >
          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-black/20 hover:bg-black/40 text-white transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center space-x-3 pr-8">
            <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white shadow-inner shrink-0">
              {getWalletIcon()}
            </div>
            <div>
              <div className="flex items-center space-x-2 flex-wrap">
                <h3 className="text-base font-extrabold tracking-tight">{wallet.name}</h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20 text-white backdrop-blur-sm">
                  {getMemberLabel(wallet.owner).name}
                </span>
              </div>
              <p className="text-xs text-white/80 font-mono mt-0.5">
                {wallet.accountNumber ? `STK: ${wallet.accountNumber}` : isCredit ? 'Thẻ Tín Dụng' : 'Ví thanh toán'}
              </p>
            </div>
          </div>

          {/* Dư nợ / Số dư */}
          <div className="mt-4 pt-3 border-t border-white/15 flex items-baseline justify-between">
            <div>
              <span className="text-xs text-white/70 block">
                {isCredit ? 'Dư nợ hiện tại cần trả:' : 'Số dư khả dụng:'}
              </span>
              <span className="text-2xl font-black tracking-tight">
                {isCredit && cycle ? formatVND(cycle.currentDebt) : formatVND(wallet.balance)}
              </span>
            </div>

            {isCredit && cycle && (
              <div className="text-right">
                <span className="text-[11px] text-white/70 block">Hạn mức thẻ:</span>
                <span className="text-xs font-bold text-white/90">{formatVND(cycle.creditLimit)}</span>
              </div>
            )}
          </div>

          {/* Sao kê & Chu kỳ thẻ tín dụng */}
          {isCredit && cycle && (
            <div className="mt-3 p-2.5 rounded-2xl bg-black/25 backdrop-blur-md text-[11px] space-y-1">
              <div className="flex justify-between">
                <span>Chốt sao kê: Ngày {cycle.statementDay}</span>
                <span className="font-semibold text-amber-300">Còn {cycle.daysUntilStatement} ngày</span>
              </div>
              <div className="flex justify-between">
                <span>Hạn thanh toán: Ngày {cycle.dueDay} ({cycle.dueDateFormatted})</span>
                <span className={`font-bold ${cycle.isUrgent ? 'text-rose-300 animate-pulse' : 'text-emerald-300'}`}>
                  Hạn trả: {cycle.daysUntilDue} ngày
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Quick Actions & Summary */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="grid grid-cols-2 gap-2 flex-1 text-xs">
            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <span className="text-[10px] text-slate-400 block flex items-center space-x-1">
                <TrendingDown className="w-3 h-3 text-rose-500" />
                <span>Tổng chi ({filterPeriod === 'MONTH' ? `T${selectedMonth}` : 'Tất cả'})</span>
              </span>
              <span className="font-bold text-rose-600 dark:text-rose-400 text-xs mt-0.5 block">
                {formatVND(totalSpent)}
              </span>
            </div>

            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <span className="text-[10px] text-slate-400 block flex items-center space-x-1">
                <TrendingUp className="w-3 h-3 text-emerald-500" />
                <span>Tổng nạp/thu ({filterPeriod === 'MONTH' ? `T${selectedMonth}` : 'Tất cả'})</span>
              </span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400 text-xs mt-0.5 block">
                {formatVND(totalReceived)}
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-1">
            {isCredit && cycle && cycle.currentDebt > 0 && onPayCreditCard && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPayCreditCard(wallet.id);
                }}
                className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm active:scale-95 transition-all whitespace-nowrap"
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
                className="p-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-indigo-600 hover:text-white transition-all cursor-pointer"
                title="Ghi chép giao dịch mới cho ví này"
              >
                <Plus className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Filter Toggle */}
        <div className="px-5 pt-3 pb-2 flex items-center justify-between text-xs shrink-0">
          <h4 className="font-bold text-slate-800 dark:text-slate-200 flex items-center space-x-1.5">
            <Calendar className="w-3.5 h-3.5 text-indigo-500" />
            <span>Lịch sử giao dịch ({walletTransactions.length})</span>
          </h4>

          <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setFilterPeriod('MONTH')}
              className={`px-2 py-0.5 rounded-md transition-all ${
                filterPeriod === 'MONTH'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-slate-500'
              }`}
            >
              Tháng {selectedMonth}
            </button>
            <button
              type="button"
              onClick={() => setFilterPeriod('ALL')}
              className={`px-2 py-0.5 rounded-md transition-all ${
                filterPeriod === 'ALL'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-slate-500'
              }`}
            >
              Tất cả
            </button>
          </div>
        </div>

        {/* Transaction History List */}
        <div className="flex-1 overflow-y-auto px-5 pb-5 divide-y divide-slate-100 dark:divide-slate-800 space-y-1">
          {walletTransactions.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <CreditCard className="w-8 h-8 mx-auto mb-2 opacity-40 text-indigo-400" />
              <p className="text-xs font-semibold">Chưa có giao dịch nào qua {wallet.name}</p>
              <p className="text-[11px] mt-1">Các giao dịch quẹt thẻ hoặc nạp/rút tiền sẽ xuất hiện tại đây.</p>
            </div>
          ) : (
            walletTransactions.map((tx) => {
              const category = categories.find((c) => c.id === tx.categoryId);
              const isExpense = tx.type === TransactionType.EXPENSE;
              const isIncome = tx.type === TransactionType.INCOME;
              const isTransfer = tx.type === TransactionType.TRANSFER;

              let formattedDate = tx.date;
              try {
                formattedDate = format(parseISO(tx.date), 'dd/MM/yyyy HH:mm', { locale: vi });
              } catch (e) {}

              return (
                <div key={tx.id} className="py-2.5 flex items-center justify-between group">
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-2xs"
                      style={{
                        backgroundColor: category?.color ? `${category.color}20` : '#3b82f620',
                        color: category?.color || '#3b82f6',
                      }}
                    >
                      {isTransfer ? (
                        <ArrowRightLeft className="w-4 h-4 text-indigo-500" />
                      ) : (
                        <CategoryIcon name={category?.icon || 'MoreHorizontal'} className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center space-x-1.5">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                          {isTransfer ? 'Chuyển khoản / Trả thẻ' : category?.name || 'Giao dịch'}
                        </span>
                        <span className="text-[9px] px-1.5 py-0.2 rounded font-medium bg-slate-100 dark:bg-slate-800 text-slate-500">
                          {getMemberLabel(tx.member).name}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 truncate">
                        {tx.note || formattedDate} • {formattedDate}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0 ml-3">
                    <div className="text-right">
                      <span
                        className={`text-xs font-bold block ${
                          isIncome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isExpense
                            ? 'text-slate-900 dark:text-white'
                            : 'text-indigo-600 dark:text-indigo-400'
                        }`}
                      >
                        {isIncome ? `+${formatVND(tx.amount)}` : `-${formatVND(tx.amount)}`}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (confirm('Bạn có chắc muốn xoá giao dịch này?')) {
                          deleteTransaction(tx.id);
                        }
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-500 transition-all cursor-pointer"
                      title="Xoá giao dịch"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
