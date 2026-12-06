'use client';

import { useState } from 'react';
import { WalletDialog } from '@/components/wallets/WalletDialog';
import { useFinanceStore } from '@/store/useFinanceStore';
import { pairedBankAlerts, type TriageChoice } from '@/lib/utils/bankTriage';
import { formatVND } from '@/lib/utils/formatters';
import { categoryDisplayName } from '@/lib/utils/memberPresentation';
import { TransactionType, type Transaction } from '@/types';

const buttonClass = 'min-h-10 rounded-lg border px-3 py-2 text-sm font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';
const selectClass = 'block w-full rounded-lg border bg-white p-2 dark:border-slate-700 dark:bg-slate-950';

export function BankTriageInbox({ onNotebook }: { onNotebook: (tx: Transaction) => void }) {
  const { transactions, wallets, categories, members, confirmBankTransaction } = useFinanceStore();
  const pending = transactions.filter(tx => tx.triageStatus === 'PENDING_TRIAGE');
  const [selection, setSelection] = useState<{ id: string; flow: 'FAMILY' | 'INTERNAL' }>();
  const [choice, setChoice] = useState('');
  const [paired, setPaired] = useState('');
  const [error, setError] = useState('');
  const active = pending.find(tx => tx.id === selection?.id);

  function confirm(tx: Transaction, action: TriageChoice) {
    setError('');
    try {
      const result = confirmBankTransaction(tx.id, action);
      setSelection(undefined);
      if (action.flow === 'RESALE') onNotebook(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chưa xác nhận được giao dịch.');
    }
  }

  function open(tx: Transaction, flow: 'FAMILY' | 'INTERNAL') {
    setSelection({ id: tx.id, flow });
    setChoice('');
    setPaired('');
    setError('');
  }

  const from = wallets.find(wallet => wallet.id === active?.walletId);
  const candidates = wallets.filter(wallet => !wallet.isArchived && wallet.id !== from?.id &&
    (wallet.currency || 'VND') === (from?.currency || 'VND'));
  const matching = active && choice && selection?.flow === 'INTERNAL' ? pairedBankAlerts(active, choice, transactions) : [];

  return (
    <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/40">
      <h2 className="text-lg font-bold">📥 Hộp Chờ Xác Nhận ({pending.length})</h2>
      {!pending.length && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Chưa có giao dịch cần xác nhận.</p>}
      {!active && error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      <ul className="mt-3 space-y-2">
        {pending.map(tx => {
          const wallet = wallets.find(row => row.id === tx.walletId);
          const currency = wallet?.currency || 'VND';
          const amount = currency === 'VND' ? formatVND(tx.amount) :
            new Intl.NumberFormat('vi-VN', { style: 'currency', currency }).format(tx.amount);
          return (
            <li key={tx.id} className="space-y-2 rounded-xl bg-white p-3 dark:bg-slate-900">
              <p className="break-words text-sm font-bold">{tx.note} · {tx.type === TransactionType.EXPENSE ? '−' : '+'}{amount}</p>
              <p className="text-xs text-slate-500 dark:text-slate-300">{wallet?.name} · {tx.date}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={buttonClass} onClick={() => open(tx, 'FAMILY')}>🏠 Chi gia đình</button>
                <button type="button" className={buttonClass} onClick={() => confirm(tx, { flow: 'RESALE' })}>📱 Mua / pass máy</button>
                <button type="button" className={buttonClass} onClick={() => open(tx, 'INTERNAL')}>🔄 Nội bộ / Trả thẻ</button>
              </div>
            </li>
          );
        })}
      </ul>
      {active && selection && (
        <WalletDialog title={selection.flow === 'FAMILY' ? '🏠 Chi gia đình' : '🔄 Nội bộ / Trả thẻ'} onClose={() => setSelection(undefined)}>
          {selection.flow === 'FAMILY' ? (
            <div className="mt-4 grid grid-cols-2 gap-2">
              {categories.filter(category => category.type === active.type).map(category => (
                <button key={category.id} type="button" className={buttonClass}
                  onClick={() => confirm(active, { flow: 'FAMILY', categoryId: category.id })}>
                  {categoryDisplayName(category, members)}
                </button>
              ))}
            </div>
          ) : (
            <form className="mt-4 space-y-3" onSubmit={event => {
              event.preventDefault();
              confirm(active, { flow: 'INTERNAL', counterWalletId: choice, matchingTransactionId: paired || undefined });
            }}>
              <label className="block text-sm">Ví đối ứng
                <select className={selectClass} value={choice} onChange={event => { setChoice(event.target.value); setPaired(''); }} required>
                  <option value="">Chọn ví</option>
                  {candidates.map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
                </select>
              </label>
              {!!matching.length && <label className="block text-sm">Giao dịch đối ứng đã ghi nhận
                <select className={selectClass} value={paired || 'none'} onChange={event => setPaired(event.target.value === 'none' ? '' : event.target.value)}>
                  <option value="none">Ghi thêm dòng tiền ở ví đối ứng</option>
                  {matching.map(tx => <option key={tx.id} value={tx.id}>{tx.note} · {tx.date}</option>)}
                </select>
              </label>}
              <button className={buttonClass} disabled={!choice}>Xác nhận chuyển tiền</button>
            </form>
          )}
          {error && <p role="alert" className="mt-3 text-sm text-rose-600">{error}</p>}
        </WalletDialog>
      )}
    </section>
  );
}
