'use client';

import React, { useEffect } from 'react';
import { categoryDisplayName } from '@/lib/utils/memberPresentation';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Transaction, TransactionType } from '@/types';
import { formatDisplayDate, formatVND, getMemberLabel } from '@/lib/utils/formatters';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { ArrowRightLeft, Edit3, PiggyBank, Trash2, X } from 'lucide-react';

interface TransactionDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  tx: Transaction | null;
  onEditTransaction?: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
}

function sourceLabel(source: Transaction['source']): string {
  switch (source) {
    case 'PARSER_EMAIL':
      return 'Quét Gmail tự động';
    case 'PARSER_SMS':
      return 'Nhắn tin ngân hàng';
    case 'PARSER_MULTI':
      return 'Dán nhanh (Smart Paste)';
    case 'WEBHOOK':
      return 'Webhook';
    default:
      return 'Nhập tay';
  }
}

export const TransactionDetailModal: React.FC<TransactionDetailModalProps> = ({
  isOpen,
  onClose,
  tx,
  onEditTransaction,
  onDeleteTransaction,
}) => {
  const { categories, wallets, members } = useFinanceStore();

  useEffect(() => {
    if (!isOpen || !tx) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, tx, onClose]);

  if (!isOpen || !tx) return null;

  const category = categories.find((c) => c.id === tx.categoryId);
  const fromWallet = wallets.find((w) => w.id === tx.walletId);
  const toWallet = wallets.find((w) => w.id === tx.toWalletId);
  const isExpense = tx.type === TransactionType.EXPENSE;
  const isIncome = tx.type === TransactionType.INCOME;
  const isTransfer = tx.type === TransactionType.TRANSFER;
  // Giao dịch quỹ: nạp/rút Quỹ tiết kiệm chung (không chạm ví nào).
  const isFund = Boolean(tx.fundOnly);
  const fundIn = tx.fundFlow === 'IN';
  const title = isFund
    ? fundIn ? 'Nạp vào Quỹ tiết kiệm chung' : 'Rút từ Quỹ tiết kiệm chung'
    : isTransfer ? 'Chuyển tiền / Trả nợ' : categoryDisplayName(category, members) || 'Giao dịch';
  const typeLabel = isFund ? 'Quỹ tiết kiệm chung' : isExpense ? 'Chi tiêu' : isIncome ? 'Thu nhập' : 'Chuyển khoản';
  const amountText = isFund
    ? fundIn ? `+${formatVND(tx.amount)}` : `−${formatVND(tx.amount)}`
    : isTransfer
    ? formatVND(tx.amount)
    : isExpense
    ? `−${formatVND(tx.amount)}`
    : `+${formatVND(tx.amount)}`;
  const amountColor = isFund
    ? fundIn ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
    : isIncome
    ? 'text-emerald-600 dark:text-emerald-400'
    : isExpense
    ? 'text-rose-600 dark:text-rose-400'
    : 'text-indigo-600 dark:text-indigo-400';

  const rows: { label: string; value: string }[] = [
    { label: 'Loại', value: typeLabel },
    { label: 'Danh mục', value: isFund ? 'Quỹ tiết kiệm chung' : isTransfer ? 'Chuyển tiền nội bộ' : categoryDisplayName(category, members) || 'Chưa phân loại' },
    { label: 'Ví', value: isFund ? 'Quỹ tiết kiệm chung' : isTransfer ? `${fromWallet?.name || 'Ví'} ➔ ${toWallet?.name || 'Ví'}` : fromWallet?.name || 'Ví' },
    { label: 'Thành viên', value: getMemberLabel(tx.member, members).name },
    { label: 'Ngày', value: formatDisplayDate(tx.date) },
    { label: 'Ghi chú', value: tx.note || 'Không có ghi chú' },
    { label: 'Trạng thái', value: tx.triageStatus === 'PENDING_TRIAGE' ? 'Đang chờ xác nhận' : 'Đã xác nhận' },
    { label: 'Nguồn', value: sourceLabel(tx.source) },
  ];
  if (tx.fundFlow && !isFund) rows.push({ label: 'Quỹ tiết kiệm chung', value: tx.fundFlow === 'IN' ? 'Cho vào Quỹ' : 'Rút từ Quỹ' });
  if (tx.flowType === 'RESALE') rows.push({ label: 'Sổ máy', value: 'Giao dịch mua / pass máy' });
  if (tx.isAutoCategorized) rows.push({ label: 'Phân loại', value: 'Tự động' });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in" onClick={onClose}>
      <div
        className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl shadow-xl border-2 border-slate-300 dark:border-slate-700 overflow-hidden flex flex-col max-h-[calc(100svh-2rem)] animate-scale-up"
        role="dialog"
        aria-modal="true"
        aria-label="Chi tiết giao dịch"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 sm:p-6 shrink-0 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center space-x-3 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: isFund ? '#0d9488' : isTransfer ? '#4f46e5' : category?.color ? `${category.color}20` : '#4f46e520',
                  color: isFund || isTransfer ? '#ffffff' : category?.color || '#4f46e5',
                }}
              >
                {isFund ? (
                  <PiggyBank className="w-6 h-6" />
                ) : isTransfer ? (
                  <ArrowRightLeft className="w-6 h-6" />
                ) : (
                  <CategoryIcon name={category?.icon || 'MoreHorizontal'} className="w-6 h-6" />
                )}
              </div>
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white truncate">{title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {formatDisplayDate(tx.date)} • {getMemberLabel(tx.member, members).name}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng chi tiết giao dịch"
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-all flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <p className={`text-3xl font-black tracking-tight mt-4 ${amountColor}`}>{amountText}</p>
          {tx.isAutoCategorized && (
            <span className="inline-block mt-2 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              Tự động phân loại
            </span>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">
          <dl className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row) => (
              <div key={row.label} className="py-2.5 flex items-start justify-between gap-4">
                <dt className="text-sm text-slate-500 dark:text-slate-400 shrink-0">{row.label}</dt>
                <dd className="text-sm font-semibold text-slate-900 dark:text-white text-right break-words">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 shrink-0">
          {onEditTransaction && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditTransaction(tx);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-md active:scale-95 transition-all flex items-center space-x-1.5 cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
              <span>Sửa</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onClose();
              onDeleteTransaction(tx.id);
            }}
            className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-md active:scale-95 transition-all flex items-center space-x-1.5 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Xoá</span>
          </button>
        </div>
      </div>
    </div>
  );
};
