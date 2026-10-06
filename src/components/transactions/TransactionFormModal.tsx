'use client';

import React, { useState, useEffect } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Member, Transaction, TransactionType, WalletType } from '@/types';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { formatVND, getBestCreditCardForToday } from '@/lib/utils/formatters';
import { playTapSound } from '@/lib/utils/soundAndHaptics';
import { evaluateExpression, formatExpressionDisplay } from '@/lib/utils/calculator';
import { X, ArrowRightLeft, TrendingDown, TrendingUp, Check, Lightbulb, CreditCard, Banknote, Calculator, ChevronDown } from 'lucide-react';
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
  onKey: (key: string) => void;
  onClose: () => void;
}

const CalculatorKeypad: React.FC<CalculatorKeypadProps> = ({ onKey, onClose }) => {
  return (
    <div className="p-2 sm:p-3 bg-slate-100/95 dark:bg-slate-900/95 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg animate-fade-in w-full max-w-full overflow-hidden">
      {/* Preset Row: Nạp nhanh tiền chẵn */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-2 border-b border-slate-200 dark:border-slate-800 no-scrollbar w-full max-w-full touch-pan-x">
        {['+10k', '+50k', '+100k', '+500k', '+1tr'].map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => onKey(preset)}
            className="px-3 py-1 text-xs font-black rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 shadow-2xs active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            {preset}
          </button>
        ))}
      </div>

      {/* 4-column Calculator Grid Chuẩn Công Thái Học */}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2 text-base font-bold select-none w-full">
        {/* Row 1: C, ÷, ×, ⌫ */}
        <button type="button" onClick={() => onKey('C')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800 active:scale-95 font-black">C</button>
        <button type="button" onClick={() => onKey('÷')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800 active:scale-95 text-xl font-black">÷</button>
        <button type="button" onClick={() => onKey('×')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800 active:scale-95 text-xl font-black">×</button>
        <button type="button" onClick={() => onKey('⌫')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800 active:scale-95 text-lg font-black">⌫</button>

        {/* Row 2: 7, 8, 9, - */}
        <button type="button" onClick={() => onKey('7')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">7</button>
        <button type="button" onClick={() => onKey('8')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">8</button>
        <button type="button" onClick={() => onKey('9')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">9</button>
        <button type="button" onClick={() => onKey('-')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800 active:scale-95 text-2xl font-black">-</button>

        {/* Row 3: 4, 5, 6, + */}
        <button type="button" onClick={() => onKey('4')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">4</button>
        <button type="button" onClick={() => onKey('5')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">5</button>
        <button type="button" onClick={() => onKey('6')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">6</button>
        <button type="button" onClick={() => onKey('+')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800 active:scale-95 text-2xl font-black">+</button>

        {/* Row 4: 1, 2, 3, = */}
        <button type="button" onClick={() => onKey('1')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">1</button>
        <button type="button" onClick={() => onKey('2')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">2</button>
        <button type="button" onClick={() => onKey('3')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">3</button>
        <button type="button" onClick={() => onKey('=')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md active:scale-95 text-2xl font-black">=</button>

        {/* Row 5: 0, 000, Xong (span 2) */}
        <button type="button" onClick={() => onKey('0')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">0</button>
        <button type="button" onClick={() => onKey('000')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-slate-200/80 dark:bg-slate-700/80 text-slate-800 dark:text-slate-200 active:scale-95 text-xs sm:text-sm font-black">000</button>
        <button type="button" onClick={onClose} className="col-span-2 min-w-0 h-11 sm:h-12 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-md active:scale-95 text-xs sm:text-sm font-black flex items-center justify-center space-x-1 cursor-pointer">
          <span>Xong ✓</span>
        </button>
      </div>
    </div>
  );
};

const getTodayLocalDate = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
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
  const [amountExpr, setAmountExpr] = useState<string>('');
  const [showCalculator, setShowCalculator] = useState<boolean>(true);
  const [walletId, setWalletId] = useState<string>('');
  const [toWalletId, setToWalletId] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [memberId, setMemberId] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [date, setDate] = useState<string>(getTodayLocalDate());

  const prevIsOpenRef = React.useRef(false);

  // Khóa cuộn trang nền khi mở modal để chống xô lệch màn hình trên điện thoại
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      const originalTouchAction = document.body.style.touchAction;
      document.body.style.overflow = 'hidden';
      document.body.style.touchAction = 'none';
      return () => {
        document.body.style.overflow = originalOverflow;
        document.body.style.touchAction = originalTouchAction;
      };
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      const defaultMember = members.find((m) => m.isDefault)?.id || members[0]?.id || 'FAMILY';

      if (editingTransaction) {
        // Chế độ chỉnh sửa giao dịch cũ
        setType(editingTransaction.type);
        setAmountExpr(editingTransaction.amount ? editingTransaction.amount.toString() : '');
        setShowCalculator(false);
        setNote(editingTransaction.note || '');
        setDate(editingTransaction.date ? editingTransaction.date.slice(0, 10) : getTodayLocalDate());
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
          const isWife =
            editingTransaction.member === 'WIFE' ||
            (typeof editingTransaction.member === 'string' && editingTransaction.member.toLowerCase().includes('hà'));
          setWalletId(isWife ? 'w-bidv-vo' : 'w-mb-chong');
        }
      } else if (!prevIsOpenRef.current) {
        // Chế độ tạo giao dịch mới: Bật ngay máy tính
        setType(initialType);
        setAmountExpr('');
        setShowCalculator(true);
        setNote('');
        setDate(getTodayLocalDate());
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
        } else if (initialType === TransactionType.INCOME) {
          // THU NHẬP: Lương chồng về MB, lương vợ về BIDV
          const isWife = defaultMember === 'WIFE';
          setWalletId(isWife ? 'w-bidv-vo' : 'w-mb-chong');
          setCategoryId(isWife ? 'cat-sal-wife' : 'cat-sal-hus');
          setPaymentMode('REGULAR');
        } else {
          // EXPENSE: Nếu có truyền ví nguồn vào thì ưu tiên chọn qua thẻ, còn lại mặc định Giao dịch thường
          if (initialSourceWalletId && wallets.some((w) => w.id === initialSourceWalletId)) {
            setPaymentMode('CARD');
            setWalletId(initialSourceWalletId);
            const w = wallets.find((x) => x.id === initialSourceWalletId);
            if (w?.owner) {
              setMemberId(String(w.owner));
            }
          } else {
            setPaymentMode('REGULAR');
            setWalletId(defaultMember === 'WIFE' ? 'w-bidv-vo' : 'w-mb-chong');
          }
        }

        // Danh mục mặc định
        if (initialType !== TransactionType.INCOME) {
          const availableCats = categories.filter((c) => c.type === 'EXPENSE');
          if (availableCats.length > 0) {
            setCategoryId(availableCats[0].id);
          }
        }
      }
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, initialType, initialSourceWalletId, initialTargetWalletId, editingTransaction, categories, wallets, members]);

  if (!isOpen) return null;

  const currentCategories = categories.filter((c) => c.type === (type === TransactionType.INCOME ? 'INCOME' : 'EXPENSE'));

  const handleQuickAmount = (val: number) => {
    playTapSound('keypad');
    setAmountExpr(val.toString());
  };

  const handleKeypadAction = (key: string) => {
    if (key === 'C') {
      playTapSound('delete');
      setAmountExpr('');
      return;
    }
    if (key === '⌫') {
      playTapSound('delete');
      setAmountExpr((prev) => (prev.length > 0 ? prev.slice(0, -1) : ''));
      return;
    }
    if (['+10k', '+50k', '+100k', '+500k', '+1tr'].includes(key)) {
      playTapSound('keypad');
      const addMap: Record<string, number> = {
        '+10k': 10000,
        '+50k': 50000,
        '+100k': 100000,
        '+500k': 500000,
        '+1tr': 1000000,
      };
      const currentVal = evaluateExpression(amountExpr);
      const nextVal = currentVal + (addMap[key] || 0);
      setAmountExpr(String(nextVal));
      return;
    }
    if (['+', '-', '×', '÷'].includes(key)) {
      playTapSound('operator');
      if (!amountExpr) {
        setAmountExpr('0' + key);
        return;
      }
      const lastChar = amountExpr[amountExpr.length - 1];
      if (['+', '-', '×', '÷', '*', '/'].includes(lastChar)) {
        setAmountExpr((prev) => prev.slice(0, -1) + key);
      } else {
        setAmountExpr((prev) => prev + key);
      }
      return;
    }
    if (key === '=') {
      playTapSound('success');
      const res = evaluateExpression(amountExpr);
      setAmountExpr(res > 0 ? String(res) : '');
      return;
    }
    // Phím số
    playTapSound('keypad');
    if (key === '000') {
      if (amountExpr && !['+', '-', '×', '÷', '*', '/'].includes(amountExpr.slice(-1))) {
        setAmountExpr((prev) => prev + '000');
      }
      return;
    }
    setAmountExpr((prev) => (prev === '0' ? key : prev + key));
  };

  const handleSelectWallet = (selectedId: string) => {
    setWalletId(selectedId);
    const targetW = wallets.find((w) => w.id === selectedId);
    if (targetW && targetW.owner) {
      setMemberId(String(targetW.owner));
    }
    if (showCalculator) setShowCalculator(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Case 1: Tự động tính toán biểu thức nếu chưa bấm dấu =
    const amount = evaluateExpression(amountExpr);
    if (isNaN(amount) || amount <= 0) {
      alert('Vui lòng nhập số tiền hợp lệ lớn hơn 0');
      return;
    }

    const defaultMember = members.find((m) => m.isDefault)?.id || members[0]?.id || 'FAMILY';
    const finalMember = memberId || defaultMember;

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
      if (paymentMode === 'CARD' && walletId) {
        finalWalletId = walletId;
      } else {
        // Giao dịch thường / tiền mặt:
        // Đảm bảo số dư tổng tiền LUÔN LUÔN nhảy số!
        // Lương/thu nhập chồng về MB (w-mb-chong), vợ về BIDV (w-bidv-vo)
        const isWife =
          finalMember === 'WIFE' ||
          (typeof finalMember === 'string' && finalMember.toLowerCase().includes('hà')) ||
          categoryId === 'cat-sal-wife' ||
          note.toLowerCase().includes('lương vợ') ||
          note.toLowerCase().includes('vợ');

        if (type === TransactionType.INCOME) {
          finalWalletId = walletId || (isWife ? 'w-bidv-vo' : 'w-mb-chong');
        } else {
          finalWalletId = walletId || (isWife ? 'w-bidv-vo' : 'w-mb-chong');
        }
      }
    }

    // Lưu ngày thuần túy dạng YYYY-MM-DD (chỉ để lại ngày tháng năm, bỏ hoàn toàn giờ phút)
    const cleanDate = date
      ? (date.includes('T') ? date.slice(0, 10) : date.split(' ')[0])
      : getTodayLocalDate();

    if (editingTransaction) {
      // Cập nhật giao dịch cũ
      updateTransaction(editingTransaction.id, {
        type,
        amount,
        walletId: finalWalletId,
        toWalletId: type === TransactionType.TRANSFER ? toWalletId : undefined,
        categoryId: type !== TransactionType.TRANSFER ? categoryId : undefined,
        member: finalMember,
        date: cleanDate,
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
        date: cleanDate,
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
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end sm:justify-center sm:items-center bg-black/65 backdrop-blur-xs overscroll-none animate-fade-in touch-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          playTapSound('tick');
          onClose();
        }
      }}
    >
      <div
        className="w-full max-w-full sm:max-w-lg bg-white dark:bg-slate-900 h-[92dvh] max-h-[calc(100dvh-max(env(safe-area-inset-top,0px),20px)-8px)] sm:h-[88vh] sm:max-h-[850px] rounded-t-[28px] sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl border-t sm:border border-slate-200/80 dark:border-slate-800 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pull Indicator Pill cho Mobile */}
        <div className="pt-2 pb-1 flex justify-center shrink-0 sm:hidden bg-white dark:bg-slate-900">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Fixed Header */}
        <div className="shrink-0 flex items-center justify-between px-3.5 sm:px-6 py-2.5 sm:py-3.5 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 z-10">
          <div className="flex items-center space-x-2 min-w-0">
            {/* Nút HỦY to rõ ràng, không bao giờ bị che */}
            <button
              type="button"
              onClick={() => {
                playTapSound('tick');
                onClose();
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-extrabold text-xs flex items-center space-x-1 cursor-pointer active:scale-95 transition-all shrink-0"
            >
              <X className="w-3.5 h-3.5 text-slate-500" />
              <span>Hủy</span>
            </button>
            <h3 className="text-sm sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
              {editingTransaction ? 'Chỉnh Sửa Giao Dịch' : 'Thêm Giao Dịch Mới'}
            </h3>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            {/* Nút X tròn to dễ bấm */}
            <button
              type="button"
              onClick={() => {
                playTapSound('tick');
                onClose();
              }}
              aria-label="Đóng"
              className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer active:scale-95 transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-3.5 sm:px-6 py-3.5 space-y-4 w-full max-w-full">
          {/* 3 Tabs: Chi Tiêu - Thu Nhập - Chuyển Tiền / Trả Thẻ */}
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl w-full">
            <button
              type="button"
              onClick={() => {
                setType(TransactionType.EXPENSE);
                const expCats = categories.filter((c) => c.type === 'EXPENSE');
                if (expCats.length > 0 && !expCats.some((c) => c.id === categoryId)) {
                  setCategoryId(expCats[0].id);
                }
              }}
              className={`min-h-[42px] py-2 px-1 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center space-x-1 cursor-pointer active:scale-95 min-w-0 ${
                type === TransactionType.EXPENSE
                  ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <TrendingDown className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Chi tiêu</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setType(TransactionType.INCOME);
                const isWife = memberId === 'WIFE' || (typeof memberId === 'string' && memberId.toLowerCase().includes('hà'));
                setWalletId(isWife ? 'w-bidv-vo' : 'w-mb-chong');
                const targetCat = isWife ? 'cat-sal-wife' : 'cat-sal-hus';
                setCategoryId(targetCat);
              }}
              className={`min-h-[42px] py-2 px-1 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center space-x-1 cursor-pointer active:scale-95 min-w-0 ${
                type === TransactionType.INCOME
                  ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/25'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Thu nhập</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setType(TransactionType.TRANSFER);
                setPaymentMode('CARD');
                if (!walletId && wallets.length > 0) setWalletId(wallets[0].id);
                if (!toWalletId && wallets.length > 1) setToWalletId(wallets[1].id);
              }}
              className={`min-h-[42px] py-2 px-1 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center space-x-1 cursor-pointer active:scale-95 min-w-0 ${
                type === TransactionType.TRANSFER
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Chuyển / Trả</span>
            </button>
          </div>

          {/* Nhập số tiền & Máy tính */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
              <label className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
                Số tiền (VND) *
              </label>
              <div className="flex items-center space-x-1.5 ml-auto">
                {type === TransactionType.TRANSFER && (() => {
                  const targetWallet = wallets.find((w) => w.id === toWalletId);
                  const targetDebt =
                    targetWallet && targetWallet.type === WalletType.CREDIT
                      ? Math.abs(targetWallet.balance < 0 ? targetWallet.balance : 0)
                      : 0;
                  if (targetDebt <= 0) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setAmountExpr(targetDebt.toString());
                      }}
                      className="min-h-[30px] text-[11px] font-bold px-2 py-0.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-xs active:scale-95 transition-all flex items-center space-x-1 cursor-pointer max-w-[170px]"
                    >
                      <span className="truncate">⚡ Nợ: {formatVND(targetDebt)}</span>
                    </button>
                  );
                })()}

                <button
                  type="button"
                  onClick={() => setShowCalculator(!showCalculator)}
                  className={`min-h-[30px] px-2.5 py-0.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1 cursor-pointer shrink-0 ${
                    showCalculator
                      ? 'bg-indigo-100 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 border border-indigo-300 dark:border-indigo-700'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>{showCalculator ? 'Thu gọn' : 'Bàn phím'}</span>
                </button>
              </div>
            </div>

            {/* Ô số tiền tương tác (Bấm để bật/mở rộng bàn phím) */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setShowCalculator(true)}
              className={`w-full min-h-[56px] px-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border transition-all cursor-pointer flex flex-col justify-center select-none ${
                showCalculator
                  ? 'border-indigo-500 ring-2 ring-indigo-500/25'
                  : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-2xl font-black text-slate-900 dark:text-white tracking-tight break-all">
                  {formatExpressionDisplay(amountExpr || '0')}
                </span>
                <span className="text-sm font-extrabold text-slate-400 shrink-0 ml-2">
                  VNĐ
                </span>
              </div>

              {/* Hiển thị tính trước kết quả nếu có phép tính (+ - × ÷) */}
              {/[+\-×÷*/]/.test(amountExpr) && (() => {
                const liveVal = evaluateExpression(amountExpr);
                if (liveVal > 0) {
                  return (
                    <div className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
                      = {formatVND(liveVal)}
                    </div>
                  );
                }
                return null;
              })()}
            </div>
          </div>

          {/* LỰA CHỌN PHƯƠNG THỨC: GIAO DỊCH THƯỜNG VS GIAO DỊCH QUA THẺ (Cho Expense & Income) */}
          {type !== TransactionType.TRANSFER ? (
            <div className="space-y-3">
              {type === TransactionType.INCOME && (
                <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2 animate-fade-in">
                  <span className="text-base shrink-0">💰</span>
                  <span>
                    {memberId === 'WIFE'
                      ? 'Lương / Thu nhập của Vợ (Hà) tự động cộng vào Tài khoản BIDV'
                      : 'Lương / Thu nhập của Chồng (Nam) tự động cộng vào Tài khoản MB'}
                  </span>
                </div>
              )}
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
                    <Banknote className="w-4 h-4 shrink-0" />
                    <span className="truncate">Giao dịch thường</span>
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
                    <CreditCard className="w-4 h-4 shrink-0" />
                    <span className="truncate">Giao dịch qua thẻ</span>
                  </button>
                </div>
              </div>

              {/* Nếu chọn Giao dịch qua thẻ: Hiển thị chọn Thẻ/Ví */}
              {paymentMode === 'CARD' ? (
                <div className="space-y-1.5 animate-fade-in">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <label className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
                      Chọn Thẻ / Tài khoản ví
                    </label>
                    {type === TransactionType.EXPENSE && (() => {
                      const bestRec = getBestCreditCardForToday(wallets);
                      if (!bestRec) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => handleSelectWallet(bestRec.bestCard.id)}
                          className="min-h-[28px] text-[11px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/15 hover:bg-amber-500/25 px-2 py-0.5 rounded-xl flex items-center space-x-1 transition-all cursor-pointer max-w-full"
                        >
                          <Lightbulb className="w-3.5 h-3.5 fill-amber-500/30 shrink-0" />
                          <span className="truncate">Gợi ý: {bestRec.bestCard.name.split('(')[0]} ({bestRec.daysFree} ngày)</span>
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
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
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
                  <div className="flex items-center space-x-2 overflow-x-auto pb-1 w-full max-w-full no-scrollbar touch-pan-x">
                    {members.map((mem) => {
                      const isSelected = memberId === mem.id;
                      return (
                        <button
                          key={mem.id}
                          type="button"
                          onClick={() => {
                            setMemberId(mem.id);
                            if (type === TransactionType.INCOME) {
                              const isWife = mem.id === 'WIFE' || (mem.name && mem.name.toLowerCase().includes('hà'));
                              setWalletId(isWife ? 'w-bidv-vo' : 'w-mb-chong');
                              setCategoryId(isWife ? 'cat-sal-wife' : 'cat-sal-hus');
                            }
                            if (showCalculator) setShowCalculator(false);
                          }}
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fade-in w-full">
              <div>
                <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Từ Ví (Nguồn chuyển)
                </label>
                {wallets.length === 0 ? (
                  <p className="text-xs text-rose-500">Chưa có ví nào trong hệ thống</p>
                ) : (
                  <select
                    value={walletId}
                    onChange={(e) => {
                      setWalletId(e.target.value);
                      if (showCalculator) setShowCalculator(false);
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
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
                    onChange={(e) => {
                      setToWalletId(e.target.value);
                      if (showCalculator) setShowCalculator(false);
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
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
              <div className="grid grid-cols-4 gap-2 max-h-48 overflow-y-auto p-1 w-full">
                {currentCategories.map((cat) => {
                  const isSelected = categoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setCategoryId(cat.id);
                        if (type === TransactionType.INCOME) {
                          if (
                            cat.id === 'cat-sal-hus' ||
                            cat.name.toLowerCase().includes('chồng') ||
                            cat.name.toLowerCase().includes('nam')
                          ) {
                            setMemberId('HUSBAND');
                            setWalletId('w-mb-chong');
                          } else if (
                            cat.id === 'cat-sal-wife' ||
                            cat.name.toLowerCase().includes('vợ') ||
                            cat.name.toLowerCase().includes('hà')
                          ) {
                            setMemberId('WIFE');
                            setWalletId('w-bidv-vo');
                          }
                        }
                        if (showCalculator) setShowCalculator(false);
                      }}
                      className={`min-h-[64px] min-w-0 w-full flex flex-col items-center justify-center p-1.5 rounded-2xl border transition-all text-center cursor-pointer active:scale-95 ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 font-bold shadow-sm ring-2 ring-indigo-500/30'
                          : 'border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                      }`}
                    >
                      <div
                        className="w-7 h-7 rounded-xl flex items-center justify-center mb-1 shrink-0"
                        style={{
                          backgroundColor: `${cat.color}20`,
                          color: cat.color,
                        }}
                      >
                        <CategoryIcon name={cat.icon} className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-[10px] sm:text-[11px] font-semibold leading-tight line-clamp-2 break-words w-full text-center px-0.5">{cat.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Ghi chú & Ngày giao dịch */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Ghi chú chi tiết
              </label>
              <input
                type="text"
                placeholder="VD: Cà phê Highlands, Tiền điện EVN..."
                value={note}
                onFocus={() => {
                  if (showCalculator) setShowCalculator(false);
                }}
                onChange={(e) => setNote(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Ngày giao dịch (ngày/tháng/năm)
              </label>
              <input
                type="date"
                value={date}
                onFocus={() => {
                  if (showCalculator) setShowCalculator(false);
                }}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
              />
            </div>
          </div>
        </form>

        {/* Bottom-Docked Section: Gắn cố định ở đáy modal */}
        {showCalculator ? (
          <div className="shrink-0 w-full max-w-full bg-white/98 dark:bg-slate-900/98 border-t border-slate-200 dark:border-slate-800 shadow-[0_-10px_25px_-5px_rgba(0,0,0,0.12)] z-30 pb-[max(12px,env(safe-area-inset-bottom))] overflow-x-hidden">
            {/* Mini Toolbar */}
            <div className="flex items-center justify-between px-3.5 py-1.5 bg-slate-50 dark:bg-slate-850 border-b border-slate-200/60 dark:border-slate-800/60 text-xs w-full">
              <div className="flex items-center space-x-1.5 font-bold text-slate-500 dark:text-slate-400 truncate">
                <span className="shrink-0">Máy tính</span>
                {/[+\-×÷*/]/.test(amountExpr) && (() => {
                  const liveVal = evaluateExpression(amountExpr);
                  if (liveVal > 0) {
                    return (
                      <span className="text-emerald-600 dark:text-emerald-400 font-extrabold ml-1.5 truncate">
                        = {formatVND(liveVal)}
                      </span>
                    );
                  }
                  return null;
                })()}
              </div>
              <button
                type="button"
                onClick={() => {
                  playTapSound('tick');
                  const finalVal = evaluateExpression(amountExpr);
                  if (finalVal > 0) setAmountExpr(String(finalVal));
                  setShowCalculator(false);
                }}
                className="px-2.5 py-1 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-extrabold flex items-center space-x-1 active:scale-95 cursor-pointer text-xs shrink-0"
              >
                <span>Thu gọn</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Phím máy tính */}
            <div className="p-2 sm:p-2.5 w-full">
              <CalculatorKeypad
                onKey={handleKeypadAction}
                onClose={() => {
                  playTapSound('tick');
                  const finalVal = evaluateExpression(amountExpr);
                  if (finalVal > 0) setAmountExpr(String(finalVal));
                  setShowCalculator(false);
                }}
              />
            </div>
          </div>
        ) : (
          <div className="shrink-0 p-3 sm:p-4 bg-white/95 dark:bg-slate-900/95 border-t border-slate-200 dark:border-slate-800 flex items-center space-x-2 z-30 pb-[max(14px,env(safe-area-inset-bottom))] w-full">
            <button
              type="button"
              onClick={() => setShowCalculator(true)}
              className="min-h-[48px] px-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center space-x-1.5 font-bold text-xs active:scale-95 cursor-pointer shrink-0"
            >
              <Calculator className="w-4 h-4" />
              <span>Bàn phím</span>
            </button>

            <button
              type="button"
              onClick={handleSubmit}
              className="flex-1 min-h-[48px] py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 active:scale-98 text-white text-sm sm:text-base font-extrabold shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center space-x-2 cursor-pointer truncate"
            >
              <Check className="w-5 h-5 stroke-[3] shrink-0" />
              <span className="truncate">{editingTransaction ? 'Lưu Thay Đổi Giao Dịch' : 'Ghi Nhận Giao Dịch'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
