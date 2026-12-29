'use client';

import React, { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { commonSavingsFund, walletAssetValue } from '@/lib/utils/financeFlows';
import { formatDisplayDate, formatFundInlineFormula, formatNumberInputWithDots, formatVND, parseNumberInput } from '@/lib/utils/formatters';
import { vietnamDate } from '@/lib/utils/calendar';
import { Member, TransactionType, WalletType } from '@/types';
import { PiggyBank, Plus, Minus, X } from 'lucide-react';
import { WalletDialog } from './WalletDialog';

const FUND_DEPOSIT_NOTE = 'Nạp vào Quỹ tiết kiệm chung';
const FUND_WITHDRAW_NOTE = 'Rút từ Quỹ tiết kiệm chung';

// Thẻ Quỹ tiết kiệm chung (tab Ví & Thẻ): số quỹ là tiền khái niệm, nằm lẫn
// trong VIB / Siêu lãi MB nên không phải số dư ví. Quỹ không sửa tay — chỉ
// đổi bằng giao dịch nạp/rút (ghi lại để cả nhà đối soát được). Số quỹ =
// 5.000.000đ ban đầu + tổng nạp vào − tổng rút ra.
export const CommonSavingsFundCard: React.FC = () => {
  const { wallets, transactions, members, commonFundInitial, addTransaction } = useFinanceStore();
  const fund = commonSavingsFund(transactions, commonFundInitial);
  const totalAssets = wallets.reduce((sum, wallet) => sum + walletAssetValue(wallet), 0);
  const totalCreditDebt = wallets
    .filter((w) => w.type === WalletType.CREDIT && !w.isArchived && w.balance < 0)
    .reduce((sum, w) => sum + Math.abs(w.balance), 0);
  const netWorth = totalAssets - totalCreditDebt;
  const spendable = netWorth - fund;

  const [mode, setMode] = useState<'IN' | 'OUT' | null>(null);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(vietnamDate());
  const [note, setNote] = useState('');
  const [member, setMember] = useState<string>(members.find((m) => m.isDefault)?.id || Member.FAMILY);
  const [error, setError] = useState('');

  const fundTransactions = transactions
    .filter((tx) => tx.fundFlow)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 5);

  function openMode(next: 'IN' | 'OUT') {
    setMode(next);
    setAmount('');
    setDate(vietnamDate());
    setNote('');
    setMember(members.find((m) => m.isDefault)?.id || Member.FAMILY);
    setError('');
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!mode) return;
    const value = parseNumberInput(amount);
    if (!Number.isSafeInteger(value) || value <= 0) return setError('Nhập số tiền lớn hơn 0.');
    if (!date) return setError('Chọn ngày giao dịch.');
    // Giao dịch quỹ thuần túy: chỉ đổi số quỹ, không chạm số dư ví (tiền đã
    // nằm trong tài khoản, chỉ đổi cách phân bổ). Ghi rõ trong lịch sử để đối soát.
    addTransaction({
      type: TransactionType.TRANSFER,
      amount: value,
      fundOnly: true,
      fundFlow: mode,
      flowType: 'INTERNAL',
      note: note.trim() || (mode === 'IN' ? FUND_DEPOSIT_NOTE : FUND_WITHDRAW_NOTE),
      member,
      date,
      source: 'MANUAL',
      triageStatus: 'CONFIRMED',
    });
    setMode(null);
  }

  return (
    <div className="flat-card rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 flex items-center justify-center shrink-0">
            <PiggyBank className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Quỹ tiết kiệm chung</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tiền quỹ nằm lẫn trong VIB / Siêu lãi MB, không phải ví riêng. Chỉ đổi bằng giao dịch nạp/rút dưới đây.
            </p>
          </div>
        </div>
        <div className="flex gap-2 sm:min-w-72">
          <button
            type="button"
            onClick={() => openMode('IN')}
            className="min-h-11 flex flex-1 justify-center items-center gap-1.5 rounded-xl bg-primary-600 px-2 py-2 text-sm font-bold text-white active:scale-95"
          >
            <Plus className="w-4 h-4" /> Nạp vào quỹ
          </button>
          <button
            type="button"
            onClick={() => openMode('OUT')}
            className="min-h-11 flex flex-1 justify-center items-center gap-1.5 rounded-xl bg-slate-700 px-2 py-2 text-sm font-bold text-white active:scale-95"
          >
            <Minus className="w-4 h-4" /> Rút từ quỹ
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
        <span>
          Số quỹ hiện tại: <strong className={`text-lg ${fund < 0 ? 'text-rose-600' : 'text-primary-700 dark:text-primary-300'}`}>{formatVND(fund)}</strong>
        </span>
        <span className="text-slate-600 dark:text-slate-400">
          Tiền được phép tiêu: <strong className="text-slate-900 dark:text-white">{formatVND(spendable)}</strong>
          <span className="text-xs"> ({formatFundInlineFormula(netWorth, fund)})</span>
        </span>
      </div>

      {fundTransactions.length > 0 && (
        <ul className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 text-sm dark:border-slate-700">
          {fundTransactions.map((tx) => (
            <li key={tx.id} className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="min-w-0">
                <span className={tx.fundFlow === 'IN' ? 'font-semibold text-emerald-700 dark:text-emerald-300' : 'font-semibold text-amber-700 dark:text-amber-300'}>
                  {tx.fundFlow === 'IN' ? 'Nạp vào quỹ' : 'Rút từ quỹ'}
                </span>
                <span className="text-slate-500 dark:text-slate-400"> · {tx.note && tx.note !== FUND_DEPOSIT_NOTE && tx.note !== FUND_WITHDRAW_NOTE ? `${tx.note} · ` : ''}{formatDisplayDate(tx.date)}</span>
              </span>
              <span className={`font-bold ${tx.fundFlow === 'IN' ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-400'}`}>
                {tx.fundFlow === 'IN' ? '+' : '−'}{formatVND(tx.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {mode && (
        <WalletDialog title={mode === 'IN' ? 'Nạp vào Quỹ tiết kiệm chung' : 'Rút từ Quỹ tiết kiệm chung'} onClose={() => setMode(null)}>
          <form onSubmit={submit} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Số tiền (VND) *</label>
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="VD: 5.000.000"
                value={amount}
                onChange={(event) => { setAmount(formatNumberInputWithDots(event.target.value)); setError(''); }}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
              />
              {mode === 'OUT' && parseNumberInput(amount) > fund && (
                <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">
                  Số tiền vượt quá quỹ hiện tại ({formatVND(fund)}). Phần vượt sẽ làm quỹ bị âm.
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Người thực hiện</label>
              <select
                value={member}
                onChange={(event) => setMember(event.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
              >
                {!members.some((m) => m.id === Member.FAMILY) && <option value={Member.FAMILY}>Cả nhà (Chung)</option>}
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Ghi chú</label>
              <input
                type="text"
                placeholder={mode === 'IN' ? 'VD: Hà đưa thêm tiền tiết kiệm' : 'VD: Cần tiền gấp, rút quỹ ra tiêu'}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Ngày giao dịch {date ? <span className="font-normal text-slate-500">({formatDisplayDate(date)})</span> : null}
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
              />
            </div>
            {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setMode(null)}
                className="flex-1 min-h-[46px] rounded-xl bg-slate-200 dark:bg-slate-800 text-sm font-bold"
              >
                Hủy
              </button>
              <button
                type="submit"
                className={`flex-1 min-h-[46px] rounded-xl text-sm font-extrabold text-white active:scale-95 ${mode === 'IN' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-amber-600 hover:bg-amber-700'}`}
              >
                {mode === 'IN' ? 'Nạp vào quỹ' : 'Rút từ quỹ'}
              </button>
            </div>
          </form>
        </WalletDialog>
      )}
    </div>
  );
};
