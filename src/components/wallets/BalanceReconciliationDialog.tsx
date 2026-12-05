'use client';

import { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { balanceDifference, reconciliationTransaction, type ReconciliationKind } from '@/lib/utils/balanceReconciliation';
import { vietnamDate } from '@/lib/utils/calendar';
import { formatVND } from '@/lib/utils/formatters';
import { WalletDialog } from './WalletDialog';

const button = 'min-h-10 rounded-lg border px-3 py-2 text-sm font-semibold dark:border-slate-700';

export function BalanceReconciliationDialog({ walletId, onClose }: { walletId: string; onClose: () => void }) {
  const wallets = useFinanceStore(state => state.wallets);
  const wallet = wallets.find(row => row.id === walletId);
  const [value, setValue] = useState('');
  const [transfer, setTransfer] = useState(false);
  const [counterId, setCounterId] = useState('');
  const [error, setError] = useState('');
  if (!wallet) return null;
  const actual = /^-?\d[\d., ]*$/.test(value.trim()) ? Number(value.replace(/[., ]/g, '')) : NaN;
  const delta = Number.isSafeInteger(actual) ? balanceDifference(actual, wallet.balance) : undefined;
  const counters = wallets.filter(row => !row.isArchived && row.id !== wallet.id &&
    (row.currency || 'VND') === (wallet.currency || 'VND'));

  function save(kind: ReconciliationKind) {
    try {
      const state = useFinanceStore.getState();
      const current = state.wallets.find(row => row.id === walletId && !row.isArchived);
      if (!current || current.balance !== wallet?.balance) return setError('Số dư vừa thay đổi. Kiểm tra chênh lệch rồi thử lại.');
      state.addTransaction(reconciliationTransaction(current, actual, kind, vietnamDate(), state.wallets.find(row => row.id === counterId)));
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chưa lưu được giao dịch.');
    }
  }

  return (
    <WalletDialog title="⚡ Khớp số dư" onClose={onClose}>
      <div className="mt-4 space-y-3">
        <p className="break-words text-sm">{wallet.name} · Số dư trên app {formatVND(wallet.balance)}</p>
        <label className="block text-sm">Số dư thực tế
          <input className="mt-1 block w-full rounded-lg border bg-white p-2 dark:border-slate-700 dark:bg-slate-950"
            inputMode="decimal" value={value} placeholder="VD 12.500.000"
            onChange={event => { setValue(event.target.value); setError(''); }} />
        </label>
        {delta === 0 ? <p role="status" className="font-semibold">Số dư đã khớp.</p> : delta !== undefined && (
          <>
            <p role="status" className="break-words text-sm font-semibold">Chênh lệch {delta > 0 ? '+' : '−'}{formatVND(Math.abs(delta))}</p>
            <div className="flex flex-wrap gap-2">
              {delta > 0 ? <>
                <button type="button" className={button} onClick={() => save('salary')}>💼 Lương</button>
                <button type="button" className={button} onClick={() => save('sale')}>📱 Tiền bán máy</button>
                <button type="button" className={button} onClick={() => save('bonus')}>🎁 Cashback/Thưởng</button>
              </> : <button type="button" className={button} onClick={() => save('expense')}>Ghi bù chi tiêu</button>}
              <button type="button" className={button} onClick={() => setTransfer(true)}>
                {delta > 0 ? '🔄 Chuyển từ ví khác' : '🔄 Chuyển đến ví khác'}
              </button>
            </div>
            {transfer && <form className="space-y-2" onSubmit={event => { event.preventDefault(); save('transfer'); }}>
              <label className="block text-sm">Ví đối ứng
                <select required value={counterId} onChange={event => setCounterId(event.target.value)}
                  className="mt-1 block w-full rounded-lg border bg-white p-2 dark:border-slate-700 dark:bg-slate-950">
                  <option value="">Chọn ví</option>
                  {counters.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
                </select>
              </label>
              <button className={button}>Ghi chuyển khoản</button>
            </form>}
          </>
        )}
        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        <button type="button" onClick={onClose} className={button}>Hủy</button>
      </div>
    </WalletDialog>
  );
}
