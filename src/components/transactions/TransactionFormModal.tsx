'use client';

import React, { useState, useEffect } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Member, Transaction, TransactionType, WalletType } from '@/types';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { formatVND, getBestCreditCardForToday } from '@/lib/utils/formatters';
import { playTapSound } from '@/lib/utils/soundAndHaptics';
import { X, ArrowRightLeft, TrendingDown, TrendingUp, Check, Lightbulb, CreditCard, Banknote } from 'lucide-react';
import confetti from 'canvas-confetti';

interface TransactionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialType?: TransactionType;
  initialSourceWalletId?: string;
  initialTargetWalletId?: string;
  editingTransaction?: Transaction | null;
}


interface CalculatorKeypadProps {
  currentAmount: number;
  onChangeAmount: (val: number) => void;
}

const CalculatorKeypad: React.FC<CalculatorKeypadProps> = ({ currentAmount, onChangeAmount }) => {
  const handleKey = (key: string) => {
    playTapSound('keypad');
    if (key === 'C') {
      onChangeAmount(0);
      return;
    }
    if (key === '⌫') {
      const str = String(currentAmount);
      const next = str.length > 1 ? str.slice(0, -1) : '0';
      onChangeAmount(Number(next));
      return;
    }
    if (key === '+10k') {
      onChangeAmount(currentAmount + 10_000);
      return;
    }
    if (key === '+50k') {
      onChangeAmount(currentAmount + 50_000);
      return;
    }
    if (key === '+100k') {
      onChangeAmount(currentAmount + 100_000);
      return;
    }
    if (key === '+500k') {
      onChangeAmount(currentAmount + 500_000);
      return;
    }
    if (key === '+1tr') {
      onChangeAmount(currentAmount + 1_000_000);
      return;
    }
    if (key === '000') {
      if (currentAmount > 0) {
        onChangeAmount(currentAmount * 1000);
      }
      return;
    }
    const str = currentAmount === 0 ? key : String(currentAmount) + key;
    const parsed = Number(str);
    if (Number.isSafeInteger(parsed) && parsed < 100_000_000_000) {
      onChangeAmount(parsed);
    }
  };

  return (
    <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 mb-3">
      {/* Preset Row */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-2 border-b border-slate-200 dark:border-slate-800">
        <button type="button" onClick={() => handleKey('+10k')} className="px-3 py-1 text-xs font-bold rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 active:scale-95 transition-all shrink-0 cursor-pointer">+10k</button>
        <button type="button" onClick={() => handleKey('+50k')} className="px-3 py-1 text-xs font-bold rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 active:scale-95 transition-all shrink-0 cursor-pointer">+50k</button>
        <button type="button" onClick={() => handleKey('+100k')} className="px-3 py-1 text-xs font-bold rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 active:scale-95 transition-all shrink-0 cursor-pointer">+100k</button>
        <button type="button" onClick={() => handleKey('+500k')} className="px-3 py-1 text-xs font-bold rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 active:scale-95 transition-all shrink-0 cursor-pointer">+500k</button>
        <button type="button" onClick={() => handleKey('+1tr')} className="px-3 py-1 text-xs font-bold rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 active:scale-95 transition-all shrink-0 cursor-pointer">+1tr</button>
      </div>

      {/* Grid 4x4 */}
      <div className="grid grid-cols-4 gap-2">
        <button type="button" onClick={() => handleKey('7')} className="h-12 text-lg font-bold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-2xs">7</button>
        <button type="button" onClick={() => handleKey('8')} className="h-12 text-lg font-bold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-2xs">8</button>
        <button type="button" onClick={() => handleKey('9')} className="h-12 text-lg font-bold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-2xs">9</button>
        <button type="button" onClick={() => handleKey('⌫')} className="h-12 text-sm font-bold rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-300 dark:border-rose-800 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-2xs">⌫</button>

        <button type="button" onClick={() => handleKey('4')} className="h-12 text-lg font-bold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-2xs">4</button>
        <button type="button" onClick={() => handleKey('5')} className="h-12 text-lg font-bold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-2xs">5</button>
        <button type="button" onClick={() => handleKey('6')} className="h-12 text-lg font-bold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-2xs">6</button>
        <button type="button" onClick={() => handleKey('C')} className="h-12 text-sm font-bold rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-300 dark:border-amber-800 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-2xs">C</button>

        <button type="button" onClick={() => handleKey('1')} className="h-12 text-lg font-bold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-2xs">1</button>
        <button type="button" onClick={() => handleKey('2')} className="h-12 text-lg font-bold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-2xs">2</button>
        <button type="button" onClick={() => handleKey('3')} className="h-12 text-lg font-bold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-2xs">3</button>
        <button type="button" onClick={() => handleKey('000')} className="h-12 text-sm font-bold rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-2xs">000</button>

        <button type="button" onClick={() => handleKey('0')} className="col-span-4 h-12 text-lg font-bold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-2xs">0</button>
      </div>
    </div>
  );
};

export const TransactionFormModal: React.FC<TransactionFormModalProps> = ({
  isOpen,
  onClose,
  initialType = TransactionType.EXPENSE,
  initialSourceWalletId,
  initialTargetWalletId,
  editingTransaction,
}) => {
  const { wallets, categories, members, addTransaction, updateTransaction } = useFinanceStore();

  const [type, setType] = useState<TransactionType>(initialType);
  const [paymentMode, setPaymentMode] = useState<'REGULAR' | 'CARD'>('REGULAR');
  const [amountStr, setAmountStr] = useState<string>('');
  const [showCalculator, setShowCalculator] = useState<boolean>(true);
  const [walletId, setWalletId] = useState<string>('');
  const [toWalletId, setToWalletId] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [memberId, setMemberId] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 16));

  const prevIsOpenRef = React.useRef(false);

  useEffect(() => {
    if (isOpen) {
      const defaultMember = members.find((m) => m.isDefault)?.id || members[0]?.id || 'FAMILY';

      if (editingTransaction) {
        // Chế độ chỉnh sửa giao dịch cũ
        setType(editingTransaction.type);
        setAmountStr(editingTransaction.amount ? editingTransaction.amount.toString() : '');
        setNote(editingTransaction.note || '');
        setDate(editingTransaction.date ? editingTransaction.date.slice(0, 16) : new Date().toISOString().slice(0, 16));
        setCategoryId(editingTransaction.categoryId || '');
        setToWalletId(editingTransaction.toWalletId || '');
        setMemberId(editingTransaction.member ? String(editingTransaction.member) : defaultMember);

        if (editingTransaction.type === TransactionType.TRANSFER) {
          setPaymentMode('CARD');
          setWalletId(editingTransaction.walletId || (wallets[0]?.id || ''));
        } else if (editingTransaction.walletId && wallets.some((w) => w.id === editingTransaction.walletId)) {
          setPaymentMode('CARD');
          setWalletId(editingTransaction.walletId);
        } else {
          setPaymentMode('REGULAR');
          setWalletId('');
        }
      } else if (!prevIsOpenRef.current) {
        // Chế độ tạo giao dịch mới
        setType(initialType);
        setAmountStr('');
        setNote('');
        setDate(new Date().toISOString().slice(0, 16));
        setMemberId(defaultMember);

        if (initialType === TransactionType.TRANSFER) {
          setPaymentMode('CARD');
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
        } else {
          // Nếu có truyền ví nguồn vào thì ưu tiên chọn qua thẻ, còn lại mặc định Giao dịch thường
          if (initialSourceWalletId && wallets.some((w) => w.id === initialSourceWalletId)) {
            setPaymentMode('CARD');
            setWalletId(initialSourceWalletId);
            const w = wallets.find((x) => x.id === initialSourceWalletId);
            if (w?.owner) {
              setMemberId(String(w.owner));
            }
          } else {
            setPaymentMode('REGULAR');
            setWalletId('');
          }
        }

        // Danh mục mặc định
        const availableCats = categories.filter((c) => c.type === (initialType === TransactionType.INCOME ? 'INCOME' : 'EXPENSE'));
        if (availableCats.length > 0) {
          setCategoryId(availableCats[0].id);
        }
      }
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, initialType, initialSourceWalletId, initialTargetWalletId, editingTransaction, categories, wallets, members]);

  if (!isOpen) return null;

  const currentCategories = categories.filter((c) => c.type === (type === TransactionType.INCOME ? 'INCOME' : 'EXPENSE'));

  const handleQuickAmount = (val: number) => {
    setAmountStr(val.toString());
  };

  const handleSelectWallet = (selectedId: string) => {
    setWalletId(selectedId);
    const targetW = wallets.find((w) => w.id === selectedId);
    if (targetW && targetW.owner) {
      setMemberId(String(targetW.owner));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(amountStr);
    if (isNaN(amount) || amount <= 0) {
      alert('Vui lòng nhập số tiền hợp lệ lớn hơn 0');
      return;
    }

    let finalWalletId: string | undefined = undefined;

    if (type === TransactionType.TRANSFER) {
      if (!walletId) {
        alert('Vui lòng chọn ví nguồn để chuyển tiền / trả nợ');
        return;
      }
      if (!toWalletId || toWalletId === walletId) {
        alert('Vui lòng chọn ví đích khác ví nguồn');
        return;
      }
      finalWalletId = walletId;
    } else {
      if (paymentMode === 'CARD') {
        if (!walletId && wallets.length > 0) {
          finalWalletId = wallets[0].id;
        } else {
          finalWalletId = walletId || undefined;
        }
      } else {
        finalWalletId = undefined; // Giao dịch thường / tiền mặt
      }
    }

    const defaultMember = members.find((m) => m.isDefault)?.id || members[0]?.id || 'FAMILY';
    const finalMember = memberId || defaultMember;

    if (editingTransaction) {
      // Cập nhật giao dịch cũ
      updateTransaction(editingTransaction.id, {
        type,
        amount,
        walletId: finalWalletId,
        toWalletId: type === TransactionType.TRANSFER ? toWalletId : undefined,
        categoryId: type !== TransactionType.TRANSFER ? categoryId : undefined,
        member: finalMember,
        date: new Date(date).toISOString(),
        note: note.trim() || undefined,
      });
    } else {
      // Tạo giao dịch mới
      addTransaction({
        type,
        amount,
        walletId: finalWalletId,
        toWalletId: type === TransactionType.TRANSFER ? toWalletId : undefined,
        categoryId: type !== TransactionType.TRANSFER ? categoryId : undefined,
        member: finalMember,
        date: new Date(date).toISOString(),
        note: note.trim() || undefined,
        source: 'MANUAL',
      });

      // Bắn pháo hoa ăn mừng khi tạo mới
      try {
        confetti({
          particleCount: 40,
          spread: 60,
          origin: { y: 0.8 },
        });
      } catch (err) {}
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 animate-slide-up max-h-[92vh] overflow-y-auto pb-safe-bottom">
        {/* Header Modal */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
            {editingTransaction ? 'Chỉnh Sửa Giao Dịch' : 'Thêm Giao Dịch Mới'}
          </h3>
          <button
            onClick={onClose}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3 Tabs: Chi Tiêu - Thu Nhập - Chuyển Tiền / Trả Thẻ */}
        <div className="grid grid-cols-3 gap-2 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-2xl mt-4">
          <button
            type="button"
            onClick={() => {
              setType(TransactionType.EXPENSE);
              const expCats = categories.filter((c) => c.type === 'EXPENSE');
              if (expCats.length > 0 && !expCats.some((c) => c.id === categoryId)) {
                setCategoryId(expCats[0].id);
              }
            }}
            className={`min-h-[44px] py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center space-x-1.5 cursor-pointer active:scale-95 ${
              type === TransactionType.EXPENSE
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <TrendingDown className="w-4 h-4" />
            <span>Chi tiêu</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setType(TransactionType.INCOME);
              const incCats = categories.filter((c) => c.type === 'INCOME');
              if (incCats.length > 0 && !incCats.some((c) => c.id === categoryId)) {
                setCategoryId(incCats[0].id);
              }
            }}
            className={`min-h-[44px] py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center space-x-1.5 cursor-pointer active:scale-95 ${
              type === TransactionType.INCOME
                ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Thu nhập</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setType(TransactionType.TRANSFER);
              setPaymentMode('CARD');
              if (!walletId && wallets.length > 0) setWalletId(wallets[0].id);
              if (!toWalletId && wallets.length > 1) setToWalletId(wallets[1].id);
            }}
            className={`min-h-[44px] py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center space-x-1.5 cursor-pointer active:scale-95 ${
              type === TransactionType.TRANSFER
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <ArrowRightLeft className="w-4 h-4" />
            <span>Trả thẻ / Chuyển</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Nhập số tiền */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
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
                    className="min-h-[36px] text-xs font-bold px-3 py-1 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 active:scale-95 text-white shadow-xs transition-all flex items-center space-x-1 cursor-pointer"
                  >
                    <span>⚡ Trả hết nợ: {formatVND(targetDebt)}</span>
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
                className="w-full min-h-[54px] pl-4 pr-14 py-3 text-2xl font-black rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 tracking-tight"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-extrabold text-slate-400">
                VNĐ
              </span>
            </div>

            {/* Quick Amount Buttons */}
            <div className="flex items-center space-x-2 overflow-x-auto pt-2.5 pb-1">
              {[50000, 100000, 200000, 500000, 1000000, 2000000, 5000000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickAmount(val)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs sm:text-sm font-bold whitespace-nowrap active:scale-95 transition-all cursor-pointer"
                >
                  {val >= 1000000 ? `${val / 1000000}Tr` : `${val / 1000}k`}
                </button>
              ))}
            </div>
          </div>

          {/* LỰA CHỌN PHƯƠNG THỨC: GIAO DỊCH THƯỜNG VS GIAO DỊCH QUA THẺ (Cho Expense & Income) */}
          {type !== TransactionType.TRANSFER ? (
            <div className="space-y-3">
              <div>
                <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Hình thức ghi nhận
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMode('REGULAR');
                      setWalletId('');
                    }}
                    className={`min-h-[46px] px-3 py-2.5 rounded-2xl text-xs sm:text-sm font-bold border transition-all flex items-center justify-center space-x-2 cursor-pointer active:scale-95 ${
                      paymentMode === 'REGULAR'
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 shadow-sm ring-2 ring-indigo-500/30'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                    }`}
                  >
                    <Banknote className="w-4 h-4" />
                    <span>Giao dịch thường</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMode('CARD');
                      if (!walletId && wallets.length > 0) {
                        setWalletId(wallets[0].id);
                      }
                    }}
                    className={`min-h-[46px] px-3 py-2.5 rounded-2xl text-xs sm:text-sm font-bold border transition-all flex items-center justify-center space-x-2 cursor-pointer active:scale-95 ${
                      paymentMode === 'CARD'
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 shadow-sm ring-2 ring-indigo-500/30'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Giao dịch qua thẻ</span>
                  </button>
                </div>
              </div>

              {/* Nếu chọn Giao dịch qua thẻ: Hiển thị chọn Thẻ/Ví */}
              {paymentMode === 'CARD' ? (
                <div className="space-y-1.5 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
                      Chọn Thẻ / Tài khoản ví
                    </label>
                    {type === TransactionType.EXPENSE && (() => {
                      const bestRec = getBestCreditCardForToday(wallets);
                      if (!bestRec) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => handleSelectWallet(bestRec.bestCard.id)}
                          className="min-h-[32px] text-[11px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1 rounded-xl flex items-center space-x-1 transition-all cursor-pointer"
                        >
                          <Lightbulb className="w-3.5 h-3.5 fill-amber-500/30" />
                          <span>Gợi ý: {bestRec.bestCard.name.split('(')[0]} ({bestRec.daysFree} ngày miễn lãi)</span>
                        </button>
                      );
                    })()}
                  </div>

                  {wallets.length === 0 ? (
                    <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-amber-700 dark:text-amber-300 text-xs">
                      Chưa có thẻ/ví nào được lưu. Giao dịch sẽ được ghi nhận chung, bạn có thể tạo thêm thẻ ở tab Ví & Thẻ.
                    </div>
                  ) : (
                    <select
                      value={walletId}
                      onChange={(e) => handleSelectWallet(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} • {w.type === WalletType.CREDIT ? `Dư nợ: ${formatVND(Math.abs(w.balance))}` : `Số dư: ${formatVND(w.balance)}`}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ) : (
                /* Nếu chọn Giao dịch thường: Hiển thị chọn Người thực hiện / Thành viên */
                <div className="space-y-1.5 animate-fade-in">
                  <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
                    Người thực hiện (Mặc định: {members.find(m => m.isDefault)?.name || 'Cả nhà'})
                  </label>
                  <div className="flex items-center space-x-2 overflow-x-auto pb-1">
                    {members.map((mem) => {
                      const isSelected = memberId === mem.id;
                      return (
                        <button
                          key={mem.id}
                          type="button"
                          onClick={() => setMemberId(mem.id)}
                          className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold border transition-all flex items-center space-x-1.5 shrink-0 cursor-pointer active:scale-95 ${
                            isSelected
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 ring-2 ring-indigo-500/30'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                          }`}
                        >
                          <span>{mem.avatar || '👤'}</span>
                          <span>{mem.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Khi là TRANSFER: Hiển thị Ví Nguồn & Ví Đích */
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fade-in">
              <div>
                <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Từ Ví (Nguồn chuyển)
                </label>
                {wallets.length === 0 ? (
                  <p className="text-xs text-rose-500">Chưa có ví nào trong hệ thống</p>
                ) : (
                  <select
                    value={walletId}
                    onChange={(e) => setWalletId(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({formatVND(w.balance)})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Sang Ví (Đích / Trả thẻ)
                </label>
                {wallets.length === 0 ? (
                  <p className="text-xs text-rose-500">Chưa có ví nào trong hệ thống</p>
                ) : (
                  <select
                    value={toWalletId}
                    onChange={(e) => setToWalletId(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} {w.type === WalletType.CREDIT ? `(Nợ: ${formatVND(Math.abs(w.balance))})` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )}

          {/* Chọn Danh Mục (Cho Expense / Income) */}
          {type !== TransactionType.TRANSFER && (
            <div>
              <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Danh mục
              </label>
              <div className="grid grid-cols-4 gap-2.5 max-h-48 overflow-y-auto p-1">
                {currentCategories.map((cat) => {
                  const isSelected = categoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(cat.id)}
                      className={`min-h-[64px] flex flex-col items-center justify-center p-2 rounded-2xl border transition-all text-center cursor-pointer active:scale-95 ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 font-bold shadow-sm ring-2 ring-indigo-500/30'
                          : 'border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                      }`}
                    >
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center mb-1"
                        style={{
                          backgroundColor: `${cat.color}20`,
                          color: cat.color,
                        }}
                      >
                        <CategoryIcon name={cat.icon} className="w-4 h-4" />
                      </div>
                      <span className="text-[11px] font-semibold leading-tight line-clamp-2">{cat.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Ghi chú & Ngày giờ */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Ghi chú chi tiết
              </label>
              <input
                type="text"
                placeholder="VD: Cà phê Highlands, Tiền điện EVN..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Thời gian giao dịch
              </label>
              <input
                type="datetime-local"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Submit Button */}
          <div className="pt-2">
            <button
              type="submit"
              className="w-full min-h-[50px] py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 active:scale-98 text-white text-base font-extrabold shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center space-x-2 cursor-pointer"
            >
              <Check className="w-5 h-5 stroke-[3]" />
              <span>{editingTransaction ? 'Lưu Thay Đổi Giao Dịch' : 'Ghi Nhận Giao Dịch'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
