'use client';

import { NegativeBalanceConfirmation } from '@/components/ui/NegativeBalanceConfirmation';
import { balanceConfirmationKey, transactionWarnings } from '@/lib/utils/transactionWarnings';
import { maxManualTransactionVnd, parseWholeVnd } from '@/lib/utils/vndInput';

import React, { useEffect, useState } from 'react';
import { vietnamDate } from '@/lib/utils/calendar';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Member, TransactionType, Wallet, WalletType } from '@/types';
import { formatDisplayDate, formatNumberInputWithDots, formatVND, getMemberLabel } from '@/lib/utils/formatters';
import { Banknote, ArrowRight, X, Check } from 'lucide-react';

interface WithdrawCashModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const QUICK_AMOUNTS = [
  { value: 500000, label: '500k' },
  { value: 1000000, label: '1tr' },
  { value: 2000000, label: '2tr' },
  { value: 5000000, label: '5tr' },
];

export const WithdrawCashModal: React.FC<WithdrawCashModalProps> = ({ isOpen, onClose }) => {
  const { wallets, members, addTransaction } = useFinanceStore();

  // Chỉ cho phép rút tiền từ Tài khoản thanh toán ngân hàng (CHECKING)
  const sourceBankWallets = wallets.filter(
    (w) => !w.isArchived && w.type === WalletType.CHECKING
  );

  // Ví tiền mặt mặc định
  const cashWallet = wallets.find((w) => !w.isArchived && w.type === WalletType.CASH);

  const [sourceWalletId, setSourceWalletId] = useState<string>(
    sourceBankWallets[0]?.id || ''
  );
  const [amount, setAmount] = useState<string>('2.000.000');
  const [selectedMember, setSelectedMember] = useState<string>(
    sourceBankWallets[0]?.owner ? String(sourceBankWallets[0].owner) : (members.find(member => member.isDefault)?.id || Member.FAMILY)
  );
  const [note, setNote] = useState<string>('Rút tiền mặt từ ATM');
  const [error, setError] = useState<string>('');

  const [approvedDeficit, setApprovedDeficit] = useState('');
  const [date, setDate] = useState(() => vietnamDate());
  useEffect(() => {
    if (!isOpen) return;
    setDate(vietnamDate());
    setError('');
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
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSourceWalletChange = (walletId: string) => {
    setSourceWalletId(walletId);
    setError('');
    const targetW = wallets.find((w) => w.id === walletId);
    if (targetW?.owner) {
      setSelectedMember(String(targetW.owner));
    }
  };

  const amountNum = parseWholeVnd(amount);
  const negative = transactionWarnings(wallets, [{type: TransactionType.TRANSFER, amount: amountNum, walletId: sourceWalletId, toWalletId: cashWallet?.id}]).negative;
  const deficitKey = balanceConfirmationKey(negative);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > maxManualTransactionVnd) {
      setError(`Nhập số nguyên VND lớn hơn 0 và tối đa ${formatVND(maxManualTransactionVnd)}.`);
      return;
    }

    if (!sourceBankWallets.some(wallet => wallet.id === sourceWalletId)) {
      setError('Vui lòng chọn tài khoản ngân hàng nguồn cần rút tiền.');
      return;
    }

    if (!cashWallet || !date) {
      setError('Cần ví tiền mặt đang hoạt động và ngày giao dịch.');
      return;
    }

    if (deficitKey && approvedDeficit !== deficitKey) {
      setError('Xác nhận số dư âm trước khi rút tiền.');
      return;
    }
    setError('');
    // Tạo giao dịch chuyển khoản nội bộ sang ví tiền mặt (TRANSFER)
    addTransaction({
      type: TransactionType.TRANSFER,
      amount: amountNum,
      walletId: sourceWalletId,
      toWalletId: cashWallet.id,
      member: selectedMember as any,
      note: note.trim() || 'Rút tiền mặt từ ATM',
      date,
      source: 'MANUAL',
      isAutoCategorized: true,
    });

    onClose();
  };

  const selectedSourceWallet = wallets.find((w) => w.id === sourceWalletId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="withdraw-cash-title"
        className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 animate-slide-up max-h-[calc(100svh-2rem)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-5 sm:px-6 pt-5 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-10 h-10 shrink-0 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Banknote className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="withdraw-cash-title" className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                Rút Tiền Mặt ATM
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chuyển từ tài khoản ngân hàng sang ví tiền mặt (Tổng tài sản giữ nguyên)
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center transition-all cursor-pointer active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-4">
            {/* 1. Chọn Tài khoản nguồn */}
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                1. Rút tiền từ Tài khoản ngân hàng (ATM):
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {sourceBankWallets.map((w) => {
                  const isSelected = w.id === sourceWalletId;
                  const memberInfo = getMemberLabel(w.owner, members);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => handleSourceWalletChange(w.id)}
                      className={`min-h-[54px] p-3 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer active:scale-95 ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 shadow-sm'
                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center space-x-1.5">
                          <span className="text-xs font-bold truncate">{w.name}</span>
                        </div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium block truncate">
                          {memberInfo.name} • {w.accountNumber ? `STK: ${w.accountNumber}` : 'Thẻ ngân hàng'}
                        </span>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dòng chuyển tiếp trực quan */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-amber-500/10 dark:bg-amber-950/20 border border-amber-500/20 text-xs font-bold text-amber-800 dark:text-amber-300">
              <span className="truncate">{selectedSourceWallet?.name || 'Thẻ ngân hàng'}</span>
              <ArrowRight className="w-4 h-4 text-amber-600 shrink-0 mx-2" />
              <span className="truncate">💵 {cashWallet?.name || 'Ví Tiền Mặt'}</span>
            </div>

            {/* 2. Nhập số tiền rút */}
            <NegativeBalanceConfirmation wallets={negative} checked={approvedDeficit === deficitKey}
              onChange={checked => { setApprovedDeficit(checked ? deficitKey : ''); setError(''); }}/>
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                2. Số tiền rút (VNĐ):
              </label>
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  value={amount}
                  onChange={event => {
                    setAmount(formatNumberInputWithDots(event.target.value));
                    setError('');
                  }}
                  placeholder="2.000.000"
                  className="w-full min-h-[50px] px-4 py-2.5 text-xl font-black rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-extrabold text-slate-400">
                  VNĐ
                </span>
              </div>

              {/* Nút chọn nhanh số tiền */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
                {QUICK_AMOUNTS.map((q) => (
                  <button
                    key={q.value}
                    type="button"
                    onClick={() => {
                      setAmount(formatNumberInputWithDots(String(q.value)));
                      setError('');
                    }}
                    className="min-h-11 px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-amber-500/10 hover:text-amber-700 dark:hover:text-amber-400 text-slate-700 dark:text-slate-200 text-xs font-bold transition-all active:scale-95 cursor-pointer text-center"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Người thực hiện */}
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                3. Người thực hiện rút tiền:
              </label>
              <div className="flex flex-wrap gap-2 pb-1">
                {members.map((m) => {
                  const isSelected = selectedMember === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMember(m.id)}
                      aria-pressed={isSelected}
                      className={`min-h-11 min-w-0 max-w-full px-3 py-2 rounded-2xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 ${
                        isSelected
                          ? 'bg-amber-600 text-white shadow-md shadow-amber-600/25'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                      }`}
                    >
                      <span>{m.avatar}</span>
                      <span className="min-w-0 break-words text-left">{m.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Ghi chú */}
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                4. Ghi chú:
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Rút tiền mặt ATM chi tiêu vặt..."
                className="w-full min-h-[44px] px-4 py-2 text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <label className="block space-y-1 text-xs font-bold text-slate-700 dark:text-slate-300">
              <span>Ngày giao dịch{date ? ` (${formatDisplayDate(date)})` : ''}</span>
              <input type="date" required value={date} onChange={event => { setDate(event.target.value); setError(''); }}
                className="block min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"/>
            </label>

            {error && (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                {error}
              </p>
            )}
          </div>

          {/* Sticky Footer Submit */}
          <div className="shrink-0 px-5 sm:px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-5 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-bold transition-all cursor-pointer active:scale-95"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="min-h-11 px-5 py-2.5 rounded-2xl bg-amber-600 hover:bg-amber-700 active:scale-95 text-white text-xs sm:text-sm font-extrabold shadow-lg shadow-amber-600/25 transition-all flex items-center space-x-1.5 cursor-pointer"
            >
              <Banknote className="w-4 h-4 shrink-0" />
              <span>Xác Nhận Rút Tiền</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
