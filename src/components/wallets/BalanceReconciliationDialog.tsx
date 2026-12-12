'use client';

import { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { balanceDifference, reconciliationTransaction, type ReconciliationKind } from '@/lib/utils/balanceReconciliation';
import { vietnamDate } from '@/lib/utils/calendar';
import { maxManualTransactionVnd, parseWholeVnd } from '@/lib/utils/vndInput';
import { formatVND } from '@/lib/utils/formatters';
import { RETIRED_WALLET_IDS } from '@/lib/sync/merger';
import { WalletDialog } from './WalletDialog';

const button = 'min-h-10 rounded-lg border px-3 py-2 text-sm font-semibold dark:border-slate-700';

export function BalanceReconciliationDialog({ walletId, onClose }: { walletId: string; onClose: () => void }) {
  const wallets = useFinanceStore(state => state.wallets);
  const wallet = wallets.find(row => row.id === walletId);
  const [value, setValue] = useState('');
  const [kind, setKind] = useState<ReconciliationKind>();
  const [counterId, setCounterId] = useState('');
  const [error, setError] = useState('');
  if (!wallet) return null;
  const actual = parseWholeVnd(value);
  const delta = Number.isSafeInteger(actual) ? balanceDifference(actual, wallet.balance) : undefined;
  const counters = wallets.filter(row => !row.isArchived && !RETIRED_WALLET_IDS.includes(row.id) && row.id !== wallet.id &&
    (row.currency || 'VND') === (wallet.currency || 'VND'));

  const choices: [ReconciliationKind, string][] = delta !== undefined && delta > 0 ?
    [['salary', '💼 Lương'], ['sale', '📱 Tiền bán máy'], ['bonus', '🎁 Cashback/Thưởng'], ['transfer', '🔄 Chuyển từ ví khác']] :
    [['expense', 'Ghi bù chi tiêu'], ['transfer', '🔄 Chuyển đến ví khác']];
  const tooLarge = delta !== undefined && Math.abs(delta) > maxManualTransactionVnd;

  function save() {
    if (!kind || !delta || tooLarge || !choices.some(([value]) => value === kind)) return;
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
            onChange={event => { setValue(event.target.value); setKind(undefined); setError(''); }} />
        </label>
        {delta === 0 ? <p role="status" className="font-semibold">Số dư đã khớp.</p> : delta !== undefined && (
          <>
            <p role="status" className="break-words text-sm font-semibold">Chênh lệch {delta > 0 ? '+' : '−'}{formatVND(Math.abs(delta))}</p>
            <div className="flex flex-wrap gap-2">
              {choices.map(([choice, label]) => <button key={choice} type="button" aria-pressed={kind === choice}
                className={`${button} aria-pressed:bg-primary-100 dark:aria-pressed:bg-primary-950`}
                onClick={() => { setKind(choice); setError(''); }}>{label}</button>)}
            </div>
            {kind === 'transfer' && <label className="block text-sm">Ví đối ứng
              <select value={counterId} onChange={event => setCounterId(event.target.value)}
                className="mt-1 block w-full rounded-lg border bg-white p-2 dark:border-slate-700 dark:bg-slate-950">
                <option value="">Chọn ví</option>
                {counters.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
              </select>
            </label>}
            {actual < 0 && <p className="text-sm text-amber-800 dark:text-amber-300">Sau khi lưu, ví này sẽ có số dư âm.</p>}
            {tooLarge && <p role="alert" className="text-sm text-rose-600">Chênh lệch vượt {formatVND(maxManualTransactionVnd)}.</p>}
            <button type="button" className={`${button} disabled:opacity-50`}
              disabled={!kind || tooLarge || (kind === 'transfer' && !counterId)}
              onClick={save}>Lưu giao dịch khớp số dư</button>
          </>
        )}
        {value.trim() && delta === undefined && <p className="text-sm text-rose-600">Nhập số dư nguyên VND.</p>}
        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        <button type="button" onClick={onClose} className={button}>Hủy</button>
      </div>
    </WalletDialog>
  );
}
