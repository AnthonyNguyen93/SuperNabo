'use client';

import React, { useState, useEffect } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Member, TransactionType, WalletType } from '@/types';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { formatVND, getBestCreditCardForToday } from '@/lib/utils/formatters';
import { X, ArrowRightLeft, TrendingDown, TrendingUp, Sparkles, Check, Lightbulb } from 'lucide-react';
import confetti from 'canvas-confetti';

interface TransactionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialType?: TransactionType;
  initialSourceWalletId?: string;
  initialTargetWalletId?: string;
}

export const TransactionFormModal: React.FC<TransactionFormModalProps> = ({
  isOpen,
  onClose,
  initialType = TransactionType.EXPENSE,
  initialSourceWalletId,
  initialTargetWalletId,
}) => {
  const { wallets, categories, addTransaction } = useFinanceStore();

  const [type, setType] = useState<TransactionType>(initialType);
  const [amountStr, setAmountStr] = useState<string>('');
  const [walletId, setWalletId] = useState<string>('');
  const [toWalletId, setToWalletId] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [member, setMember] = useState<Member>(Member.HUSBAND);
  const [note, setNote] = useState<string>('');
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 16));

  const prevIsOpenRef = React.useRef(false);

  useEffect(() => {
    // Chỉ khởi tạo lại form khi modal chuyển từ đóng sang mở
    if (isOpen && !prevIsOpenRef.current) {
      setType(initialType);
      if (initialSourceWalletId) {
        setWalletId(initialSourceWalletId);
      } else if (wallets.length > 0) {
        setWalletId(wallets[0].id);
      }

      if (initialTargetWalletId) {
        setToWalletId(initialTargetWalletId);
      } else if (wallets.length > 1) {
        setToWalletId(wallets[1].id);
      }

      // Default category according to type
      const availableCats = categories.filter((c) => c.type === (initialType === TransactionType.INCOME ? 'INCOME' : 'EXPENSE'));
      if (availableCats.length > 0) {
        setCategoryId(availableCats[0].id);
      }

      setDate(new Date().toISOString().slice(0, 16));
      setAmountStr('');
      setNote('');
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, initialType, initialSourceWalletId, initialTargetWalletId]);

  if (!isOpen) return null;

  const currentCategories = categories.filter((c) => c.type === (type === TransactionType.INCOME ? 'INCOME' : 'EXPENSE'));

  const handleQuickAmount = (val: number) => {
    setAmountStr(val.toString());
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(amountStr);
    if (isNaN(amount) || amount <= 0) {
      alert('Vui lòng nhập số tiền hợp lệ lớn hơn 0');
      return;
    }

    if (!walletId) {
      alert('Vui lòng chọn ví phát sinh');
      return;
    }

    if (type === TransactionType.TRANSFER && (!toWalletId || toWalletId === walletId)) {
      alert('Vui lòng chọn ví đích khác ví nguồn để chuyển khoản');
      return;
    }

    // Auto set member based on selected wallet if not manually changed
    let selectedMember = member;
    const selectedWallet = wallets.find((w) => w.id === walletId);
    if (selectedWallet && member === Member.FAMILY && selectedWallet.owner !== Member.FAMILY) {
      selectedMember = selectedWallet.owner;
    }

    addTransaction({
      type,
      amount,
      walletId,
      toWalletId: type === TransactionType.TRANSFER ? toWalletId : undefined,
      categoryId: type !== TransactionType.TRANSFER ? categoryId : undefined,
      member: selectedMember,
      date: new Date(date).toISOString(),
      note: note.trim() || undefined,
      source: 'MANUAL',
    });

    // Bắn pháo hoa ăn mừng giao dịch được ghi nhận
    try {
      confetti({
        particleCount: 40,
        spread: 60,
        origin: { y: 0.8 },
      });
    } catch (err) {}

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 animate-slide-up max-h-[92vh] overflow-y-auto pb-safe-bottom">
        {/* Header Modal */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Thêm Giao Dịch Mới
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3 Tabs: Chi Tiêu - Thu Nhập - Chuyển Tiền / Trả Thẻ */}
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl mt-4">
          <button
            type="button"
            onClick={() => {
              setType(TransactionType.EXPENSE);
              const expCats = categories.filter((c) => c.type === 'EXPENSE');
              if (expCats.length > 0) setCategoryId(expCats[0].id);
            }}
            className={`py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1 ${
              type === TransactionType.EXPENSE
                ? 'bg-rose-500 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <TrendingDown className="w-3.5 h-3.5" />
            <span>Chi tiêu</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setType(TransactionType.INCOME);
              const incCats = categories.filter((c) => c.type === 'INCOME');
              if (incCats.length > 0) setCategoryId(incCats[0].id);
            }}
            className={`py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1 ${
              type === TransactionType.INCOME
                ? 'bg-emerald-500 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Thu nhập</span>
          </button>

          <button
            type="button"
            onClick={() => setType(TransactionType.TRANSFER)}
            className={`py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1 ${
              type === TransactionType.TRANSFER
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Chuyển / Trả thẻ</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Nhập số tiền */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Số tiền (VND) *
              </label>
              {/* Nút Tối Đa khi chuyển tiền hoặc trả nợ thẻ */}
              {type === TransactionType.TRANSFER && (() => {
                const targetWallet = wallets.find((w) => w.id === toWalletId);
                const targetDebt = targetWallet && targetWallet.type === WalletType.CREDIT ? Math.abs(targetWallet.balance < 0 ? targetWallet.balance : 0) : 0;
                return (
                  <button
                    type="button"
                    onClick={() => setAmountStr(targetDebt.toString())}
                    className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 active:scale-95 text-white shadow-xs transition-all flex items-center space-x-1 cursor-pointer"
                  >
                    <span>⚡ Tối đa (Dư nợ: {formatVND(targetDebt)})</span>
                  </button>
                );
              })()}
            </div>

            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                required
                autoFocus
                placeholder="0"
                value={amountStr ? Number(amountStr.replace(/\D/g, '')).toLocaleString('vi-VN') : ''}
                onChange={(e) => {
                  const rawVal = e.target.value.replace(/\D/g, '');
                  setAmountStr(rawVal);
                }}
                className="w-full pl-4 pr-14 py-3 text-xl font-extrabold rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 tracking-tight"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                VNĐ
              </span>
            </div>

            {/* Quick Amount Buttons */}
            <div className="flex items-center space-x-1.5 overflow-x-auto pt-2 pb-1 text-[11px]">
              {type === TransactionType.TRANSFER && (() => {
                const targetWallet = wallets.find((w) => w.id === toWalletId);
                const targetDebt = targetWallet && targetWallet.type === WalletType.CREDIT ? Math.abs(targetWallet.balance < 0 ? targetWallet.balance : 0) : 0;
                if (targetDebt > 0) {
                  return (
                    <button
                      type="button"
                      onClick={() => setAmountStr(targetDebt.toString())}
                      className="px-3 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/25 font-bold whitespace-nowrap active:scale-95 transition-all flex items-center space-x-1 cursor-pointer"
                    >
                      <span>Trả trọn nợ ({formatVND(targetDebt)})</span>
                    </button>
                  );
                }
                return null;
              })()}

              {[50000, 100000, 200000, 500000, 1000000, 2000000, 5000000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickAmount(val)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold whitespace-nowrap active:scale-95 transition-all cursor-pointer"
                >
                  {val >= 1000000 ? `${val / 1000000}Tr` : `${val / 1000}k`}
                </button>
              ))}
            </div>
          </div>

          {/* Chọn Người thực hiện */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Người thực hiện
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: Member.HUSBAND, label: '👨 Chồng' },
                { id: Member.WIFE, label: '👩 Vợ Yêu' },
                { id: Member.FAMILY, label: '👨‍👩‍👧 Cả nhà' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMember(m.id)}
                  className={`py-2 rounded-xl text-xs font-semibold border transition-all ${
                    member === m.id
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 font-bold'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Chọn Ví nguồn / Ví đích */}
          {type === TransactionType.TRANSFER ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Từ Ví (Nguồn)
                </label>
                <select
                  value={walletId}
                  onChange={(e) => setWalletId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({formatVND(w.balance)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Sang Ví (Đích / Trả thẻ)
                </label>
                <select
                  value={toWalletId}
                  onChange={(e) => setToWalletId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} {w.type === WalletType.CREDIT ? `(Nợ: ${formatVND(Math.abs(w.balance))})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ví thanh toán / Nhận tiền
                </label>
                {type === TransactionType.EXPENSE && (() => {
                  const bestRec = getBestCreditCardForToday(wallets);
                  if (!bestRec) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setWalletId(bestRec.bestCard.id);
                        setMember(bestRec.bestCard.owner);
                      }}
                      className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/15 hover:bg-amber-500/25 px-2 py-0.5 rounded-lg flex items-center space-x-1 transition-all cursor-pointer"
                    >
                      <Lightbulb className="w-3 h-3 fill-amber-500/30" />
                      <span>Quẹt tối ưu: {bestRec.bestCard.name.split('(')[0]} ({bestRec.daysFree} ngày)</span>
                    </button>
                  );
                })()}
              </div>
              <select
                value={walletId}
                onChange={(e) => setWalletId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} • {w.type === WalletType.CREDIT ? `Dư nợ: ${formatVND(Math.abs(w.balance))}` : `Số dư: ${formatVND(w.balance)}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Chọn Danh Mục (Cho Expense / Income) */}
          {type !== TransactionType.TRANSFER && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Danh mục
              </label>
              <div className="grid grid-cols-4 gap-2 max-h-40 overflow-y-auto p-1">
                {currentCategories.map((cat) => {
                  const isSelected = categoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(cat.id)}
                      className={`flex flex-col items-center justify-center p-2 rounded-2xl border transition-all text-center ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 font-bold shadow-sm'
                          : 'border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                      }`}
                    >
                      <div
                        className="w-7 h-7 rounded-xl flex items-center justify-center mb-1"
                        style={{
                          backgroundColor: `${cat.color}20`,
                          color: cat.color,
                        }}
                      >
                        <CategoryIcon name={cat.icon} className="w-4 h-4" />
                      </div>
                      <span className="text-[10px] leading-tight line-clamp-2">{cat.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Ghi chú & Ngày giờ */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Ghi chú chi tiết
              </label>
              <input
                type="text"
                placeholder="VD: Cà phê Highlands, Tiền điện EVN..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Thời gian giao dịch
              </label>
              <input
                type="datetime-local"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Submit Button */}
          <div className="pt-2">
            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 active:scale-98 text-white text-sm font-bold shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center space-x-1.5"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>Ghi Nhận Giao Dịch</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
