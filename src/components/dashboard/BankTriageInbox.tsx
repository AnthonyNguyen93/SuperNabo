'use client';

import { Inbox } from 'lucide-react';
import { useEffect, useState } from 'react';
import { WalletDialog } from '@/components/wallets/WalletDialog';
import { useFinanceStore } from '@/store/useFinanceStore';
import { pairedBankAlerts, type TriageChoice } from '@/lib/utils/bankTriage';
import { formatDisplayDate, formatVND } from '@/lib/utils/formatters';
import { reconcileReasonText, type ReconcileItem } from '@/lib/utils/manualGmailReconcile';
import { categoryDisplayName } from '@/lib/utils/memberPresentation';
import { TransactionType, type Transaction } from '@/types';
import { RETIRED_WALLET_IDS } from '@/lib/sync/merger';

async function loadReconcileQueue(): Promise<ReconcileItem[]> {
  const response = await fetch('/api/sync/gmail/reconcile', { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw Error('Chưa tải được danh sách đối chiếu.');
  return (await response.json()).items ?? [];
}

const buttonClass = 'min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';
const selectClass = 'block min-h-11 w-full rounded-lg border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-950';

export function BankTriageInbox({
  onOpenCardPayment,
}: {
  onOpenCardPayment?: (cardWalletId: string, amount: number, date?: string, note?: string, externalId?: string) => void;
}) {
  const { transactions, wallets, categories, members, confirmBankTransaction, fetchFromCloud } = useFinanceStore();
  const pending = transactions.filter(tx => tx.triageStatus === 'PENDING_TRIAGE');
  const [selection, setSelection] = useState<{ id: string; flow: 'FAMILY' | 'INTERNAL' }>();
  const [choice, setChoice] = useState('');
  const [paired, setPaired] = useState('');
  const [error, setError] = useState('');
  const [queue, setQueue] = useState<ReconcileItem[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [queueBusy, setQueueBusy] = useState('');
  const [queueError, setQueueError] = useState('');
  const active = pending.find(tx => tx.id === selection?.id);

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true') return;
    let generation = 0;
    const refresh = () => {
      const request = ++generation;
      void loadReconcileQueue().then(items => {
        if (request === generation) { setQueue(items); setLoadFailed(false); }
      }).catch(() => { if (request === generation) setLoadFailed(true); });
    };
    refresh();
    window.addEventListener('supernabo:gmail-reconcile-updated', refresh);
    return () => {
      generation++;
      window.removeEventListener('supernabo:gmail-reconcile-updated', refresh);
    };
  }, [transactions.length, retry]);

  async function resolveQueue(item: ReconcileItem, action: 'link' | 'create' | 'dismiss', txId?: string) {
    setQueueBusy(`${item.externalId}:${action}`);
    setQueueError('');
    try {
      const response = await fetch('/api/sync/gmail/reconcile', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ externalId: item.externalId, action, txId }),
        signal: AbortSignal.timeout(15_000) });
      const result = await response.json();
      if (!response.ok || !result.success) throw Error(result.error || 'Chưa xử lý được khoản này.');
      setQueue(items => items.filter(row => row.externalId !== item.externalId));
      window.dispatchEvent(new Event('supernabo:gmail-reconcile-updated'));
      if (!await fetchFromCloud(true)) setQueueError('Đã xử lý thư. Hãy đồng bộ để cập nhật giao dịch trên máy.');
    } catch (reason) {
      setQueueError(reason instanceof Error ? reason.message : 'Chưa xử lý được khoản này.');
    } finally {
      setQueueBusy('');
    }
  }

  function confirm(tx: Transaction, action: TriageChoice) {
    setError('');
    try {
      confirmBankTransaction(tx.id, action);
      setSelection(undefined);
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
  const candidates = wallets.filter(wallet => !wallet.isArchived && !RETIRED_WALLET_IDS.includes(wallet.id) && wallet.id !== from?.id &&
    (wallet.currency || 'VND') === (from?.currency || 'VND'));
  const matching = active && choice && selection?.flow === 'INTERNAL' ? pairedBankAlerts(active, choice, transactions) : [];
  const familyActionLabel = (type: TransactionType) => (type === TransactionType.INCOME ? '🏠 Thu gia đình' : '🏠 Chi gia đình');

  return (
    <section className="flat-card p-4 sm:p-5">
      <h2 className="flex items-center gap-2 font-bold"><Inbox size={20} className="text-primary-600 dark:text-primary-300" />Hộp chờ xác nhận</h2>
      {loadFailed && <button type="button" className="min-h-11 text-left text-sm text-amber-700 dark:text-amber-300" onClick={() => setRetry(value => value + 1)}>Chưa tải được thư đối chiếu · Thử lại</button>}
      {queueError && <p role="alert" className="text-sm text-rose-600">{queueError}</p>}
      {!pending.length && !queue.length && !loadFailed && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Chưa có giao dịch cần xác nhận.</p>}
      {!active && error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      <ul className="mt-3 space-y-2 empty:hidden">
        {pending.map(tx => {
          const wallet = wallets.find(row => row.id === tx.walletId);
          const currency = wallet?.currency || 'VND';
          const amount = currency === 'VND' ? formatVND(tx.amount) :
            new Intl.NumberFormat('vi-VN', { style: 'currency', currency }).format(tx.amount);
          return (
            <li key={tx.id} className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
              <p className="break-words text-sm font-bold">{tx.note} · {tx.type === TransactionType.EXPENSE ? '−' : '+'}{amount}</p>
              <p className="text-xs text-slate-500 dark:text-slate-300">{wallet?.name} · {formatDisplayDate(tx.date)}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={buttonClass} onClick={() => open(tx, 'FAMILY')}>{familyActionLabel(tx.type)}</button>
                <button type="button" className={buttonClass} onClick={() => open(tx, 'INTERNAL')}>🔄 Nội bộ / Trả thẻ</button>
                {tx.type === TransactionType.EXPENSE && (
                  <button type="button" className={buttonClass} onClick={() => confirm(tx, { flow: 'FAMILY', categoryId: 'cat-other-exp' })}>💸 Chi tiêu khác</button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {queue.length > 0 && (
        <div className="mt-4 space-y-2">
          <h3 className="text-sm font-bold">🔍 Cần đối chiếu với email ngân hàng</h3>
          {queue.map(item => {
            const wallet = wallets.find(row => row.id === item.walletId);
            const candidates = item.candidateTxIds.map(id => transactions.find(tx => tx.id === id)).filter((tx): tx is Transaction => Boolean(tx));
            return (
              <div key={item.externalId} className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                <p className="break-words text-sm font-bold">{item.note}{item.amount !== undefined ? ` · ${item.direction === 'DEBIT' ? '−' : '+'}${formatVND(item.amount)}` : ''}</p>
                <p className="text-xs text-slate-500 dark:text-slate-300">
                  {item.bankCode ? `${item.bankCode} · ` : ''}{wallet?.name || 'Chưa rõ ví/thẻ'}{item.last4 ? ` •${item.last4}` : ''} · {formatDisplayDate(item.occurredAt)}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">{reconcileReasonText(item)}</p>
                <div className="flex flex-wrap gap-2">
                  {candidates.map(tx => (
                    <button key={tx.id} type="button" className={buttonClass} disabled={Boolean(queueBusy)} onClick={() => void resolveQueue(item, 'link', tx.id)}>
                      Khớp với: {tx.note} · {formatVND(tx.amount)} · {formatDisplayDate(tx.date)}
                    </button>
                  ))}
                  {item.reason === 'card_payment' && item.amount !== undefined && item.walletId ? (
                    <button
                      type="button"
                      className={buttonClass}
                      disabled={Boolean(queueBusy)}
                      onClick={() => onOpenCardPayment?.(item.walletId!, item.amount!, item.occurredAt.slice(0, 10), item.note, item.externalId)}
                    >
                      💳 Ghi trả nợ thẻ
                    </button>
                  ) : item.amount !== undefined && item.walletId ? (
                    <button type="button" className={buttonClass} disabled={Boolean(queueBusy)} onClick={() => void resolveQueue(item, 'create')}>Tạo giao dịch mới</button>
                  ) : null}
                  <button type="button" className={buttonClass} disabled={Boolean(queueBusy)} onClick={() => void resolveQueue(item, 'dismiss')}>Bỏ qua</button>
                </div>
              </div>
            );
          })}

        </div>
      )}
      {active && selection && (
        <WalletDialog title={selection.flow === 'FAMILY' ? familyActionLabel(active.type) : '🔄 Nội bộ / Trả thẻ'} onClose={() => setSelection(undefined)}>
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
                  {matching.map(tx => <option key={tx.id} value={tx.id}>{tx.note} · {formatDisplayDate(tx.date)}</option>)}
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
