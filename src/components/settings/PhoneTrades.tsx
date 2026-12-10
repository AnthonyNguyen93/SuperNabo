'use client';

import { useEffect, useState } from 'react';
import { TransactionType, type Transaction, type Wallet } from '@/types';
import { prefillPhoneTrade } from '@/lib/utils/bankTriage';
import { vietnamDate } from '@/lib/utils/calendar';
import { formatDisplayDate, formatVND } from '@/lib/utils/formatters';
import { phoneDisplayName, phoneNetProfit, summarizeMonth, type PhoneTrade } from '@/lib/utils/phoneNotebook';
import { PhonePassForm, PhoneTradeForm } from './PhoneTradeForm';
import { actionClass, fieldClass } from './NotebookFields';

const secondary = 'min-h-11 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-semibold disabled:opacity-40';

export function PhoneTrades({ trades, wallets, transactions, onSave, onDelete, onRecognize, focusTrade, bankTransaction, disabled, onEditingChange }: {
  trades: PhoneTrade[];
  wallets: Wallet[];
  transactions: Transaction[];
  onSave: (phone: PhoneTrade) => boolean;
  onDelete: (phone: PhoneTrade, onDeleted: () => void) => void;
  onRecognize: (phone: PhoneTrade) => void;
  focusTrade?: string;
  bankTransaction?: Transaction;
  disabled: boolean;
  onEditingChange?: (editing: boolean) => void;
}) {
  const [editing, setEditing] = useState<Partial<PhoneTrade> | 'new' | null>(null);
  const [passId, setPassId] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const [handledBankTx, setHandledBankTx] = useState<string>();
  const [attachTarget, setAttachTarget] = useState('');
  const [search, setSearch] = useState('');
  const [month, setMonth] = useState(() => vietnamDate().slice(0, 7));
  const [status, setStatus] = useState('');
  const isEditing = Boolean(editing || passId);
  useEffect(() => {
    onEditingChange?.(isEditing);
    return () => onEditingChange?.(false);
  }, [isEditing, onEditingChange]);

  useEffect(() => {
    if (!focusTrade || focused === focusTrade || disabled) return;
    const phone = trades.find(row => row.id === focusTrade);
    if (phone) { setEditing(phone); setPassId(undefined); setFocused(focusTrade); }
  }, [focusTrade, focused, disabled, trades]);

  const bankWallet = wallets.find(wallet => wallet.id === bankTransaction?.walletId);
  const fromBank = Boolean(bankTransaction && bankTransaction.id === handledBankTx && editing && editing !== 'new' &&
    [editing.linkedTransactionId, editing.saleTransactionId].includes(bankTransaction.id));
  const isBankSale = bankTransaction?.type === TransactionType.INCOME;
  const attachable = trades.filter(phone => isBankSale ?
    !phone.saleTransactionId && !phone.profitTransactionId && phone.purchased <= bankTransaction.date :
    !phone.linkedTransactionId && (!phone.sold || phone.sold >= (bankTransaction?.date || '')));

  useEffect(() => {
    if (!bankTransaction || handledBankTx === bankTransaction.id || !bankWallet || disabled) return;
    setAttachTarget('');
    setPassId(undefined);
    setEditing(bankTransaction.type === TransactionType.INCOME ? null : prefillPhoneTrade(bankTransaction, bankWallet));
    setHandledBankTx(bankTransaction.id);
  }, [bankTransaction, bankWallet, disabled, handledBankTx]);

  const stats = summarizeMonth(trades, month);
  const query = search.trim().toLocaleLowerCase('vi');
  const filtered = trades.filter(phone => {
    const sold = phone.status === 'sold';
    return (!status || (status === 'sold' ? sold : !sold)) &&
      `${phone.model} ${phone.version}`.toLocaleLowerCase('vi').includes(query) &&
      (!month || phone.purchased.startsWith(month) || phone.sold.startsWith(month) || (status === 'unsold' && !sold));
  }).sort((a, b) => (b.sold || b.purchased).localeCompare(a.sold || a.purchased));

  // Tóm tắt tháng chỉ trả lời 3 câu: mua máy gì — giá mua bao nhiêu;
  // bán máy gì — giá bán bao nhiêu; lãi từng máy + lãi ròng tháng bao nhiêu.
  // Một ô lãi ròng duy nhất (gộp Lời/Lỗ/Lãi ròng trùng nhau trước đây).
  const summary = [
    ['Đã mua', `${stats.purchasedCount} máy · ${formatVND(stats.totalPurchase)}`],
    ['Đã bán', `${stats.soldCount} máy · ${formatVND(stats.totalSale)}`],
    ['Lãi ròng tháng', formatVND(stats.netProfit)],
  ];
  const monthTrades = stats.rows.map(row => trades.find(phone => phone.id === row.id)!).filter(Boolean);

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <label className="min-w-0 text-sm font-semibold">Tháng theo dõi
        <input type="month" value={month} onChange={event => setMonth(event.target.value)} className={fieldClass} />
      </label>
      <button type="button" onClick={() => setMonth('')} className={secondary}>Tất cả tháng</button>
      <button type="button" disabled={disabled} onClick={() => { setEditing('new'); setPassId(undefined); }} className={actionClass}>+ Thêm máy mua</button>
    </div>

    <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3" aria-label="Kết quả mua bán trong tháng">
      {summary.map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700">
        <dt className="text-xs text-slate-600 dark:text-slate-300">{label}</dt>
        <dd className="break-words text-sm font-bold">{value}</dd>
      </div>)}
    </dl>
    {stats.totalCashback > 0 && <p className="text-xs text-slate-600 dark:text-slate-300">Trong lãi ròng đã gồm hoàn thẻ {formatVND(stats.totalCashback)}.</p>}
    {monthTrades.length > 0 && <div className="space-y-1">
      <h3 className="text-sm font-bold">Từng máy trong {month ? `tháng ${month.slice(5)}/${month.slice(0, 4)}` : 'tất cả các tháng'}</h3>
      <p className="text-xs text-slate-600 dark:text-slate-300">Tổng giá mua {formatVND(stats.totalPurchase)} · Tổng tiền đã thu {formatVND(stats.totalSale)}</p>
      <ul className="space-y-1 text-sm">
        {monthTrades.map(phone => {
          const sold = phone.status === 'sold';
          const margin = phoneNetProfit(phone);
          return <li key={phone.id} className="break-words">
            {phoneDisplayName(phone)} — Mua {formatVND(phone.cost)}
            {sold ? <> · Bán {formatVND(phone.sale)} · {margin < 0 ? 'Lỗ' : margin > 0 ? 'Lời' : 'Hòa vốn'}{margin !== 0 ? ` ${formatVND(Math.abs(margin))}` : ''}</> : ' · Chưa pass'}
          </li>;
        })}
      </ul>
    </div>}

    {bankTransaction && bankWallet && bankTransaction.id === handledBankTx && ((isBankSale && !editing) || fromBank) && (
      <label className="block text-sm">{isBankSale ? 'Chọn máy đã pass để gắn tiền nhận' : 'Gắn khoản mua với máy đã ghi'}
        <select className={fieldClass} value={attachTarget} onChange={event => {
          const phone = trades.find(row => row.id === event.target.value);
          setAttachTarget(event.target.value);
          setEditing(isBankSale && !phone ? null : prefillPhoneTrade(bankTransaction, bankWallet, phone));
        }}>
          <option value="">{isBankSale ? 'Chọn máy' : 'Tạo bản ghi máy mới'}</option>
          {attachable.map(phone => <option key={phone.id} value={phone.id}>{phoneDisplayName(phone)} · {formatDisplayDate(phone.purchased)}</option>)}
        </select>
      </label>
    )}
    {editing && <PhoneTradeForm key={editing === 'new' ? 'new' : editing.id || editing.linkedTransactionId || editing.saleTransactionId}
      initial={editing === 'new' ? undefined : editing} wallets={wallets} transactions={transactions} onSave={onSave}
      onDelete={editing !== 'new' && trades.some(phone => phone.id === editing.id) ? () => {
        const existing = trades.find(phone => phone.id === editing.id);
        if (existing) onDelete(existing, () => { setEditing(null); setAttachTarget(''); });
      } : undefined}
      onCancel={() => { setEditing(null); setAttachTarget(''); }} />}

    <div className="grid grid-cols-2 gap-3">
      <label className="min-w-0 text-sm">Tìm máy<input value={search} onChange={event => setSearch(event.target.value)} className={fieldClass} placeholder="iPhone 18 Pro Max" /></label>
      <label className="min-w-0 text-sm">Trạng thái<select value={status} onChange={event => setStatus(event.target.value)} className={fieldClass}>
        <option value="">Tất cả</option><option value="unsold">Chưa pass</option><option value="sold">Đã pass</option>
      </select></label>
    </div>

    {!filtered.length && <p className="text-sm text-slate-500 dark:text-slate-300">{trades.length ? 'Chưa có máy theo bộ lọc này.' : 'Chưa có máy mua bán.'}</p>}
    <div className="grid gap-3 md:grid-cols-2">
      {filtered.map(phone => {
        const sold = phone.status === 'sold';
        const net = phoneNetProfit(phone);
        const margin = net;
        const postedProfit = transactions.some(tx => tx.id === phone.profitTransactionId && tx.phoneTradeId === phone.id);
        const linkedPurchase = transactions.some(tx => tx.id === phone.linkedTransactionId ||
          (tx.phoneTradeId === phone.id && tx.phoneTradeRole === 'purchase'));
        const linkedSale = transactions.some(tx => tx.id === phone.saleTransactionId && tx.phoneTradeId === phone.id);
        return <article key={phone.id} className="space-y-3 rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="break-words font-bold">{phoneDisplayName(phone)}</h3>
            <span className="rounded-lg border px-2 py-1 text-xs font-semibold">{sold ? 'Đã pass' : 'Chưa pass'}</span>
          </div>
          <p className="text-sm">+1 · Mua {formatVND(phone.cost)}<span className="block text-xs text-slate-600 dark:text-slate-300">
            {formatDisplayDate(phone.purchased)}{phone.card ? ` · ${phone.card}` : ''}</span></p>
          {!linkedPurchase && <p className="text-xs text-amber-800 dark:text-amber-300">Chưa có giao dịch mua trong lịch sử. Mở Sửa thông tin để gắn hoặc ghi nhận giao dịch.</p>}
          {sold && <p className="text-sm">Thu {formatVND(phone.sale)} · {margin < 0 ? 'Lỗ' : margin > 0 ? 'Lời' : 'Hòa vốn'}{margin !== 0 && ` ${formatVND(Math.abs(margin))}`}
            <span className="block text-xs text-slate-600 dark:text-slate-300">{formatDisplayDate(phone.sold)}</span></p>}
          {phone.cashback > 0 && <p className="text-sm">Hoàn thẻ ghi trong sổ {formatVND(phone.cashback)}{!sold && ' · chưa tính vào lãi máy đã pass'}</p>}
          <div className="flex flex-wrap gap-2">
            {!sold && passId !== phone.id && <button type="button" disabled={disabled} className={actionClass}
              onClick={() => { setPassId(phone.id); setEditing(null); }}>Ghi nhận pass</button>}
            <button type="button" disabled={disabled} className={secondary} onClick={() => { setPassId(undefined); setEditing(phone); }}>Sửa thông tin</button>
            <button type="button" disabled={disabled} className={`${secondary} text-rose-700 dark:text-rose-300`} onClick={() => onDelete(phone, () => {
              if (editing !== 'new' && editing?.id === phone.id) setEditing(null);
              if (passId === phone.id) setPassId(undefined);
            })}>Xóa máy</button>
          </div>
          {passId === phone.id && <PhonePassForm phone={phone} wallets={wallets} transactions={transactions}
            onSave={onSave} onCancel={() => setPassId(undefined)} />}
          {sold && net > 0 && (linkedSale || postedProfit) && <details className="text-sm">
            <summary className="cursor-pointer">Báo cáo gia đình</summary>
            <button type="button" disabled={disabled || postedProfit} onClick={() => onRecognize(phone)} className={secondary}>
              {postedProfit ? 'Đã chốt lãi' : 'Chốt lãi vào Thu nhập gia đình'}
            </button>
          </details>}
          {phone.notes && <p className="break-words text-xs text-slate-600 dark:text-slate-300">{phone.notes}</p>}
        </article>;
      })}
    </div>
  </div>;
}
