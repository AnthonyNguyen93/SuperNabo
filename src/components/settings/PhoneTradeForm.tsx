'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { PhoneTrade, validTrade } from '@/lib/utils/phoneNotebook';
import { NegativeBalanceConfirmation } from '@/components/ui/NegativeBalanceConfirmation';
import { balanceConfirmationKey, transactionWarnings } from '@/lib/utils/transactionWarnings';
import { maxManualTransactionVnd } from '@/lib/utils/vndInput';
import { phoneEntryId } from '@/lib/utils/phoneLedger';
import { cashbackTagLabel, cashbackTags } from '@/lib/utils/creditInsights';
import { formatDisplayDate, formatVND } from '@/lib/utils/formatters';
import { vietnamDate } from '@/lib/utils/calendar';
import { BankParserEngine } from '@/lib/parser/bankParser';
import { TransactionType, WalletType } from '@/types';
import type { Transaction, Wallet } from '@/types';
import { RETIRED_WALLET_IDS } from '@/lib/sync/merger';
import { NotebookField, fieldClass, actionClass, formText, formMoney } from './NotebookFields';

interface Props {
  initial?: Partial<PhoneTrade>;
  wallets: Wallet[];
  transactions: Transaction[];
  onSave: (phone: PhoneTrade) => boolean;
  onCancel: () => void;
  onDelete?: () => void;
}

export function PhoneTradeForm({ initial, wallets, transactions, onSave, onCancel, onDelete }: Props) {
  const missingPurchase = Boolean(initial?.linkedTransactionId && !transactions.some(tx => tx.id === initial.linkedTransactionId));
  const missingSale = Boolean(initial?.saleTransactionId && !transactions.some(tx => tx.id === initial.saleTransactionId));
  const [id] = useState(() => initial?.id || crypto.randomUUID());
  const [status, setStatus] = useState<PhoneTrade['status']>(initial?.status || 'arriving');
  const [purchaseLink, setPurchaseLink] = useState(!initial || Boolean(initial?.linkedTransactionId || initial?.purchaseWalletId));
  const [saleLink, setSaleLink] = useState(Boolean(initial?.saleTransactionId || initial?.saleWalletId));
  const [buyWallet, setBuyWallet] = useState(initial?.purchaseWalletId || '');
  const [sellWallet, setSellWallet] = useState(initial?.saleWalletId || '');
  const [buyTx, setBuyTx] = useState(!missingPurchase && initial?.linkedTransactionId && (!initial.id || initial.linkedTransactionId !== phoneEntryId({ id: initial.id }, 'purchase')) ? initial.linkedTransactionId : '');
  const [sellTx, setSellTx] = useState(!missingSale && initial?.saleTransactionId && (!initial.id || initial.saleTransactionId !== phoneEntryId({ id: initial.id }, 'sale')) ? initial.saleTransactionId : '');
  const [buyDate, setBuyDate] = useState(initial?.purchased || vietnamDate());
  const [sellDate, setSellDate] = useState(initial?.sold || '');
  const [cost, setCost] = useState(String(initial?.cost || ''));
  const [sale, setSale] = useState(String(initial?.sale || ''));
  const [error, setError] = useState('');

  const [approvedDeficit, setApprovedDeficit] = useState('');
  const priorPurchase = transactions.find(tx => tx.id === initial?.linkedTransactionId || tx.id === buyTx);
  const negative = purchaseLink ? transactionWarnings(wallets,
    [{type: TransactionType.EXPENSE, amount: Number(cost), walletId: buyWallet}], priorPurchase).negative : [];
  const deficitKey = balanceConfirmationKey(negative);
  const purchaseWallets = wallets.filter(wallet => !wallet.isArchived && [WalletType.CHECKING, WalletType.CASH, WalletType.CREDIT].includes(wallet.type));
  const saleWallets = wallets.filter(wallet => !wallet.isArchived && [WalletType.CHECKING, WalletType.CASH].includes(wallet.type));
  const saleRequired = Boolean((initial?.saleTransactionId && !missingSale) || initial?.profitTransactionId);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if ((purchaseLink && !buyWallet && !buyTx) || (status === 'sold' && saleLink && !sellWallet && !sellTx)) {
      return setError('Chọn tài khoản hoặc giao dịch sẵn có cho mỗi liên kết.');
    }
    const phone: PhoneTrade = {
      // Dung lượng/phiên bản gộp vào tên máy: máy cũ giữ version đã lưu, máy mới ghi thẳng vào tên (vd "iPhone 16 Pro Max 256GB").
      id, brand: initial?.brand || '', model: formText(data, 'model'), version: initial?.version || '',
      condition: initial?.condition || '', activated: initial?.activated || '', purchased: buyDate,
      cost: Number(cost), fees: formMoney(data, 'fees'), card: purchaseLink
        ? wallets.find(wallet => wallet.id === buyWallet)?.name || initial?.card || '' : initial?.card || '',
      status, sold: status === 'sold' ? sellDate : '', sale: status === 'sold' ? Number(sale) : 0,
      cashback: formMoney(data, 'cashback'), cashbackReceivedAt: formText(data, 'cashbackReceivedAt') || undefined,
      shopeeXu: formMoney(data, 'shopeeXu'),
      purchaseTag: (formText(data,'purchaseTag') || undefined) as PhoneTrade['purchaseTag'], notes: formText(data, 'notes'),
      purchaseWalletId: purchaseLink ? buyWallet || initial?.purchaseWalletId : undefined,
      linkedTransactionId: purchaseLink ? buyTx || (!missingPurchase ? initial?.linkedTransactionId : undefined) : undefined,
      saleWalletId: status === 'sold' && saleLink ? sellWallet || initial?.saleWalletId : undefined,
      saleTransactionId: status === 'sold' && saleLink ? sellTx || (!missingSale ? initial?.saleTransactionId : undefined) : undefined,
      profitTransactionId: initial?.profitTransactionId,
    };
    if ((phone.cost !== initial?.cost && phone.cost > maxManualTransactionVnd && !buyTx) ||
        (phone.sale !== initial?.sale && phone.sale > maxManualTransactionVnd && !sellTx)) {
      return setError(`Tối đa ${formatVND(maxManualTransactionVnd)} cho mỗi giao dịch nhập tay.`);
    }
    if (deficitKey && approvedDeficit !== deficitKey) return setError('Xác nhận số dư âm trước khi lưu.');
    if (!validTrade(phone)) return setError('Kiểm tra ngày, giá mua và giá bán. Ngày bán không được trước ngày mua.');
    try {
      if (onSave(phone)) onCancel();
      else setError('Chưa lưu được bản ghi. Hãy kiểm tra trạng thái đồng bộ rồi thử lại.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Chưa ghi nhận được giao dịch.'); }
  }

  function selectTransaction(value: string, side: 'purchase' | 'sale') {
    const tx = transactions.find(row => row.id === value);
    if (side === 'purchase') {
      setBuyTx(value);
      if (tx) { setBuyWallet(tx.walletId || ''); setCost(String(tx.amount)); setBuyDate(tx.date.slice(0, 10)); }
    } else {
      setSellTx(value);
      if (tx) { setSellWallet(tx.walletId || ''); setSale(String(tx.amount)); setSellDate(tx.date.slice(0, 10)); }
    }
  }

  return <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-700 sm:grid-cols-2">
    <h4 className="font-bold sm:col-span-2">{initial?.id ? 'Sửa thông tin máy' : 'Ghi nhận một máy mới'}</h4>
    <NotebookField name="model" label="Tên máy (ghi cả dung lượng, vd iPhone 16 Pro Max 256GB)" value={initial?.model ? `${initial.model}${initial.version ? ` ${initial.version}` : ''}` : undefined} required/>
    <label className="min-w-0 text-xs">Ngày mua *{buyDate ? ` (${formatDisplayDate(buyDate)})` : ''}<input className={fieldClass} type="date" value={buyDate} onChange={event => setBuyDate(event.target.value)} required/></label>
    <label className="min-w-0 text-xs">Giá mua thực tế (đ) *<input className={fieldClass} type="number" min="1" max={1e12} value={cost} onChange={event => setCost(event.target.value)} required/></label>
    {(missingPurchase || missingSale) && <p className="text-sm text-amber-800 dark:text-amber-300 sm:col-span-2">
      Giao dịch đã liên kết không còn trong lịch sử. Nếu khoản tiền vẫn có thật, hãy chọn giao dịch đang có hoặc xác nhận ví để ghi lại.
    </p>}
    <LinkFields side="purchase" enabled={purchaseLink} hideToggle
      locked={Boolean(initial?.linkedTransactionId && !missingPurchase)} wallets={purchaseWallets} transactions={transactions} phoneId={id}
      walletId={buyWallet} transactionId={buyTx} onWallet={setBuyWallet} onTransaction={value => selectTransaction(value, 'purchase')}/>
    {status === 'sold' && <>
      <label className="min-w-0 text-xs">Ngày bán / nhận tiền *{sellDate ? ` (${formatDisplayDate(sellDate)})` : ''}<input className={fieldClass} type="date" value={sellDate} onChange={event => setSellDate(event.target.value)} required/></label>
      <label className="min-w-0 text-xs">Tiền thực thu (đ) *<input className={fieldClass} type="number" min="1" max={1e12} value={sale} onChange={event => setSale(event.target.value)} required/></label>
      <LinkFields side="sale" enabled={saleLink} onToggle={setSaleLink}
        locked={Boolean(initial?.saleTransactionId && !missingSale)} wallets={saleWallets} transactions={transactions} phoneId={id}
        walletId={sellWallet} transactionId={sellTx} onWallet={setSellWallet} onTransaction={value => selectTransaction(value, 'sale')}/>
    </>}
    <details className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 sm:col-span-2">
      <summary className="cursor-pointer text-sm font-semibold">Thêm chi tiết (trạng thái, hoàn thẻ, chi phí, ghi chú)</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
    <label className="min-w-0 text-xs">Trạng thái<select aria-label="Trạng thái máy" className={fieldClass} value={status} disabled={saleRequired}
      onChange={event => {
        const next = event.target.value as PhoneTrade['status'];
        if (next === 'sold' && status !== 'sold') setSaleLink(true);
        setStatus(next);
      }}>
      <option value="arriving">Đang về</option><option value="holding">Chưa pass</option><option value="sold">Đã pass</option>
    </select></label>
    <label className="flex items-start gap-2 text-sm font-semibold">
      <input type="checkbox" checked={!purchaseLink} disabled={Boolean(initial?.linkedTransactionId && !missingPurchase)}
        onChange={event => setPurchaseLink(!event.target.checked)}/>
      Chỉ lưu trong Sổ máy, không ghi tiền mua vào ví
    </label>
    <NotebookField name="cashback" label="Tiền hoàn thẻ đã nhận (đ)" type="number" value={initial?.cashback || 0}/>
    <NotebookField name="cashbackReceivedAt" label="Ngày nhận tiền hoàn thẻ" type="date" value={initial?.cashbackReceivedAt}/>
    <NotebookField name="fees" label="Chi phí thêm đã trả (đ)" type="number" value={initial?.fees || 0}/>
    <NotebookField name="shopeeXu" label="Shopee Xu nhận được" type="number" value={initial?.shopeeXu || 0}/>
    <label className="min-w-0 text-xs">Nhóm hoàn thẻ khi mua
      <select name="purchaseTag" aria-label="Nhóm cashback khi mua" className={fieldClass} defaultValue={initial?.purchaseTag || ''}>
        <option value="">Nhận diện từ giao dịch</option>
        {cashbackTags.map(tag => <option key={tag} value={tag}>{cashbackTagLabel(tag)}</option>)}
      </select>
    </label>
    <NotebookField name="notes" label="Ghi chú" value={initial?.notes}/>
      </div>
    </details>
    <NegativeBalanceConfirmation wallets={negative} checked={approvedDeficit === deficitKey}
      onChange={checked => setApprovedDeficit(checked ? deficitKey : '')}/>
    {error && <p role="alert" className="sm:col-span-2 text-sm text-rose-600">{error}</p>}
    <div className="flex flex-wrap gap-2 sm:col-span-2"><button className={actionClass}>Lưu máy</button>
      <button type="button" onClick={onCancel} className="min-h-11 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm">Hủy</button>
      {onDelete && <button type="button" onClick={onDelete} className="min-h-11 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-semibold text-rose-700 dark:text-rose-300">Xóa máy</button>}</div>
  </form>;
}

export function PhonePassForm({ phone, wallets, transactions, onSave, onCancel }: Pick<Props, 'wallets' | 'transactions' | 'onSave' | 'onCancel'> & { phone: PhoneTrade }) {
  const [walletId, setWalletId] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [error, setError] = useState('');
  const [sale, setSale] = useState('');
  const [sold, setSold] = useState(() => vietnamDate());
  const [fees, setFees] = useState(String(phone.fees || ''));
  const [cashback, setCashback] = useState(String(phone.cashback || ''));
  const saleWallets = wallets.filter(wallet => !wallet.isArchived && (wallet.currency || 'VND') === 'VND' &&
    [WalletType.CHECKING, WalletType.CASH].includes(wallet.type));

  function selectSaleTransaction(id: string) {
    setTransactionId(id);
    const tx = transactions.find(row => row.id === id);
    if (!tx) return;
    setWalletId(tx.walletId || '');
    setSale(String(tx.amount));
    setSold(tx.date.slice(0, 10));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!saleWallets.some(wallet => wallet.id === walletId)) return setError('Chọn tài khoản đã nhận tiền bán máy.');
    const amount = sale.trim();
    const supported = /^(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+|\d+(?:[.,]\d+)?\s*(?:tr|triệu))$/i.test(amount);
    const next: PhoneTrade = { ...phone, status: 'sold', sold, sale: supported ? BankParserEngine.parseAmount(amount) : 0,
      fees: Number(fees) || 0, cashback: Number(cashback) || 0,
      saleWalletId: walletId, saleTransactionId: transactionId || undefined };
    if (!transactionId && next.sale > maxManualTransactionVnd) return setError(`Tối đa ${formatVND(maxManualTransactionVnd)} cho mỗi giao dịch nhập tay.`);
    if (!validTrade(next)) return setError('Nhập tiền thực thu và chọn ngày pass từ ngày mua trở đi.');
    try {
      if (onSave(next)) onCancel();
      else setError('Chưa lưu được kết quả pass máy.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Chưa lưu được kết quả pass máy.'); }
  }

  return <form onSubmit={submit} className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
    <label className="block text-sm">Tiền thực thu (đ)
      <input className={fieldClass} name="sale" placeholder="39,4 tr" inputMode="decimal" value={sale}
        onChange={event => setSale(event.target.value)} readOnly={Boolean(transactionId)} required />
    </label>
    <label className="block text-sm">Ngày pass{sold ? ` (${formatDisplayDate(sold)})` : ''}
      <input className={fieldClass} type="date" value={sold} onChange={event => setSold(event.target.value)}
        readOnly={Boolean(transactionId)} required />
    </label>
    <LinkFields side="sale" enabled hideToggle locked={false} wallets={saleWallets} transactions={transactions} phoneId={phone.id}
      walletId={walletId} transactionId={transactionId} onWallet={setWalletId} onTransaction={selectSaleTransaction}/>
    <details className="rounded-xl border border-slate-200 dark:border-slate-700 p-3">
      <summary className="cursor-pointer text-sm font-semibold">Thêm chi tiết (phí, hoàn thẻ)</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">Chi phí thêm (đ)
          <input className={fieldClass} type="number" min="0" value={fees} onChange={event => setFees(event.target.value)} />
        </label>
        <label className="block text-sm">Tiền hoàn thẻ đã nhận (đ)
          <input className={fieldClass} type="number" min="0" value={cashback} onChange={event => setCashback(event.target.value)} />
        </label>
      </div>
    </details>
    {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <button className={actionClass}>Lưu đã pass</button>
      <button type="button" onClick={onCancel} className="min-h-11 rounded-xl border border-slate-300 dark:border-slate-700 px-4">Hủy</button>
    </div>
  </form>;
}

function LinkFields({ side, enabled, onToggle, hideToggle, locked, wallets, transactions, phoneId, walletId, transactionId, onWallet, onTransaction }: {
  side: 'purchase' | 'sale'; enabled: boolean; onToggle?: (value: boolean) => void; hideToggle?: boolean; locked: boolean;
  wallets: Wallet[]; transactions: Transaction[]; phoneId: string; walletId: string; transactionId: string;
  onWallet: (id: string) => void; onTransaction: (id: string) => void;
}) {
  const buy = side === 'purchase';
  const candidates = transactions.filter(tx => tx.type === (buy ? TransactionType.EXPENSE : TransactionType.INCOME) &&
    (!tx.phoneTradeId || (tx.phoneTradeId === phoneId && tx.phoneTradeRole === side)) &&
    !tx.id.startsWith('phone:') && wallets.some(wallet => wallet.id === tx.walletId));
  // Dropdown gắn giao dịch chỉ hiện khi thật sự có giao dịch để gắn — trước đây
  // nó chỉ có 1 lựa chọn "Ghi khoản mới" vẫn hiện, gây loạn.
  const showTxSelect = candidates.length > 0 || Boolean(transactionId);
  return <fieldset className="min-w-0 space-y-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3 sm:col-span-2">
    {onToggle && !hideToggle && <label className="flex items-start gap-2 text-sm font-semibold">
      <input type="checkbox" disabled={locked} checked={enabled} onChange={event => onToggle(event.target.checked)}/>
      {buy ? 'Ghi nhận tiền mua vào ví hoặc thẻ' : 'Ghi nhận tiền bán vào tài khoản'}
    </label>}
    {!enabled && <p className="text-xs text-slate-600 dark:text-slate-300">Chỉ lưu trong Máy mua bán.</p>}
    {enabled && <>
      <label className="block min-w-0 text-xs">{buy ? 'Nguồn tiền mua' : 'Tài khoản nhận tiền'}
        <select aria-label={buy ? 'Nguồn tiền mua' : 'Tài khoản nhận tiền'} className={fieldClass} value={walletId} onChange={event => onWallet(event.target.value)} disabled={Boolean(transactionId)}>
          <option value="">Chọn ví…</option>
          {wallets.filter(wallet => !RETIRED_WALLET_IDS.includes(wallet.id)).map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
        </select>
      </label>
      {showTxSelect && <label className="block min-w-0 text-xs">{buy ? 'Gắn với giao dịch mua có sẵn' : 'Gắn với giao dịch nhận tiền có sẵn'}
        <select aria-label={buy ? 'Gắn với giao dịch mua có sẵn' : 'Gắn với giao dịch nhận tiền có sẵn'} className={fieldClass} value={transactionId} onChange={event => onTransaction(event.target.value)} disabled={locked}>
          <option value="">{buy ? 'Ghi khoản mua mới' : 'Ghi khoản nhận tiền mới'}</option>
          {transactionId && !candidates.some(tx => tx.id === transactionId) && <option value={transactionId}>Giao dịch đã liên kết</option>}
          {candidates.map(tx => <option key={tx.id} value={tx.id}>
            {formatDisplayDate(tx.date)} · {formatVND(tx.amount)} · {tx.note || wallets.find(wallet => wallet.id === tx.walletId)?.name}
          </option>)}
        </select>
      </label>}
    </>}
  </fieldset>;
}
