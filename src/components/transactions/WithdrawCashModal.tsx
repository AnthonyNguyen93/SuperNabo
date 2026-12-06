'use client';

import { NegativeBalanceConfirmation } from '@/components/ui/NegativeBalanceConfirmation';
import { balanceConfirmationKey, transactionWarnings } from '@/lib/utils/transactionWarnings';
import { maxManualTransactionVnd, parseWholeVnd } from '@/lib/utils/vndInput';

import React, { useEffect, useState } from 'react';
import { vietnamDate } from '@/lib/utils/calendar';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Member, TransactionType, Wallet, WalletType } from '@/types';
import { formatVND, getMemberLabel } from '@/lib/utils/formatters';
import { Banknote, ArrowRight, X, Check, Landmark, CreditCard, Sparkles, Building2 } from 'lucide-react';

interface WithdrawCashModalProps {
  isOpen: boolean;
  onClose: () => void;
}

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
  const [amount, setAmount] = useState<string>('2000000');
  const [selectedMember, setSelectedMember] = useState<string>(
    sourceBankWallets[0]?.owner ? String(sourceBankWallets[0].owner) : (members.find(member => member.isDefault)?.id || Member.FAMILY)
  );
  const [note, setNote] = useState<string>('Rút tiền mặt từ ATM');

  const [approvedDeficit, setApprovedDeficit] = useState('');
  const [date, setDate] = useState(() => vietnamDate());
  useEffect(() => {
    if (isOpen) setDate(vietnamDate());
  }, [isOpen]);

  if (!isOpen) return null;

  const quickAmounts = [500000, 1000000, 2000000, 5000000];

  const handleSourceWalletChange = (walletId: string) => {
    setSourceWalletId(walletId);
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
      alert(`Nhập số nguyên VND lớn hơn 0 và tối đa ${formatVND(maxManualTransactionVnd)}.`);
      return;
    }

    if (!sourceBankWallets.some(wallet => wallet.id === sourceWalletId)) {
      alert('Vui lòng chọn tài khoản ngân hàng nguồn cần rút tiền');
      return;
    }

    if (!cashWallet || !date) {
      alert('Cần ví tiền mặt đang hoạt động và ngày giao dịch.');
      return;
    }

    if (deficitKey && approvedDeficit !== deficitKey) {
      alert('Xác nhận số dư âm trước khi rút tiền.');
      return;
    }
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 animate-slide-up max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center space-x-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Banknote className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Rút Tiền Mặt ATM
              </h3>
              <p className="text-xs text-slate-500">
                Chuyển từ tài khoản ngân hàng sang ví tiền mặt (Tổng tài sản giữ nguyên)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 flex items-center justify-center transition-all cursor-pointer active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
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
                        : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center space-x-1.5">
                        <span className="text-xs font-bold truncate">{w.name}</span>
                      </div>
                      <span className="text-[10px] text-slate-500 font-medium block truncate">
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
            onChange={checked => setApprovedDeficit(checked ? deficitKey : '')}/>
          <div>
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
              2. Số tiền rút (VNĐ):
            </label>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                value={amount}
                onChange={event => setAmount(event.target.value)}
                placeholder="2.000.000"
                className="w-full min-h-[50px] px-4 py-2.5 text-xl font-black rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-extrabold text-slate-400">
                VNĐ
              </span>
            </div>

            {/* Nút chọn nhanh số tiền */}
            <div className="grid grid-cols-4 gap-2 mt-2">
              {quickAmounts.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setAmount(q.toString())}
                  className="min-h-[40px] px-2 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-amber-500/10 hover:text-amber-600 dark:hover:text-amber-400 text-slate-600 dark:text-slate-300 text-xs font-bold transition-all active:scale-95 cursor-pointer text-center"
                >
                  {formatVND(q)}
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
                    className={`min-h-[40px] min-w-0 max-w-full px-3 py-2 rounded-2xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 ${
                      isSelected
                        ? 'bg-amber-600 text-white shadow-md shadow-amber-600/25'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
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
              className="w-full min-h-[44px] px-4 py-2 text-xs sm:text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <label className="block space-y-1 text-xs font-bold">
            <span>Ngày giao dịch</span>
            <input type="date" required value={date} onChange={event => setDate(event.target.value)}
              className="block min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-800"/>
          </label>

          {/* Footer Submit */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end space-x-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs sm:text-sm font-bold transition-all cursor-pointer active:scale-95"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-6 py-2.5 rounded-2xl bg-amber-600 hover:bg-amber-700 active:scale-95 text-white text-xs sm:text-sm font-extrabold shadow-lg shadow-amber-600/25 transition-all flex items-center space-x-1.5 cursor-pointer"
            >
              <Banknote className="w-4 h-4" />
              <span>Xác Nhận Rút Tiền</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
