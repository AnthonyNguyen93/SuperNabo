'use client';
import React, {useEffect,useState} from 'react';
import {PhoneTrade,phoneNetProfit,summarizeTrades} from '@/lib/utils/phoneNotebook';
import { TransactionType } from '@/types';
import { prefillPhoneTrade } from '@/lib/utils/bankTriage';
import type {Transaction,Wallet} from '@/types';
import {formatVND} from '@/lib/utils/formatters';
import {PhoneTradeForm} from './PhoneTradeForm';
import {actionClass,fieldClass} from './NotebookFields';
const statuses = {arriving:'Đang về',holding:'Đang giữ',sold:'Đã bán'};
export function PhoneTrades({trades,wallets,transactions,onSave,onRecognize,focusTrade,bankTransaction,disabled,onEditingChange}: {
  trades:PhoneTrade[];wallets:Wallet[];transactions:Transaction[];onSave:(p:PhoneTrade)=>boolean;
  onRecognize:(p:PhoneTrade)=>void;focusTrade?:string;bankTransaction?:Transaction;disabled:boolean;onEditingChange?:(editing:boolean)=>void;
}) {
  const [editing,setEditing] = useState<Partial<PhoneTrade>|'new'|null>(null);
  const [focused,setFocused] = useState<string>();
  useEffect(()=>{onEditingChange?.(!!editing);return()=>onEditingChange?.(false);},[editing,onEditingChange]);
  useEffect(()=>{
    if (!focusTrade || focused === focusTrade || disabled) return;
    const phone = trades.find(row => row.id === focusTrade);
    if (phone) {setEditing(phone);setFocused(focusTrade);}
  },[focusTrade,focused,disabled,trades]);
  const [handledBankTx, setHandledBankTx] = useState<string>();
  const [attachTarget, setAttachTarget] = useState('');
  const bankWallet = wallets.find(wallet => wallet.id === bankTransaction?.walletId);
  const fromBank = Boolean(bankTransaction && bankTransaction.id === handledBankTx && editing &&
    editing !== 'new' && [editing.linkedTransactionId, editing.saleTransactionId].includes(bankTransaction.id));
  useEffect(() => {
    if (!bankTransaction || handledBankTx === bankTransaction.id || !bankWallet || disabled) return;
    setEditing(prefillPhoneTrade(bankTransaction, bankWallet));
    setHandledBankTx(bankTransaction.id);
  }, [bankTransaction, bankWallet, disabled, handledBankTx]);
  const attachable = trades.filter(phone => bankTransaction?.type === TransactionType.INCOME ?
    !phone.saleTransactionId && !phone.profitTransactionId && phone.purchased <= bankTransaction.date :
    !phone.linkedTransactionId && (!phone.sold || phone.sold >= (bankTransaction?.date || '')));
  const [search,setSearch] = useState('');
  const [month,setMonth] = useState('');
  const [status,setStatus] = useState('');
  const stats = summarizeTrades(trades,month);
  const filtered = trades.filter(p => (!status||p.status===status) && `${p.model} ${p.version} ${p.brand}`.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')) && (!month||p.purchased.startsWith(month)||p.sold.startsWith(month)));
  return <div className="space-y-5">
    <div className="flex flex-wrap justify-between gap-3 items-center"><div><h3 className="font-bold">Máy đã mua / bán</h3><p className="text-xs text-slate-500 mt-1">Theo dõi từng máy từ lúc đặt mua đến khi thu tiền.</p></div><button disabled={disabled} onClick={()=>setEditing('new')} className={actionClass}>+ Thêm máy</button></div>
    {fromBank && bankTransaction && bankWallet && !!attachable.length && (
      <label className="block text-sm">Máy cần liên kết
        <select className={fieldClass} value={attachTarget} onChange={event => {
          setAttachTarget(event.target.value);
          setEditing(prefillPhoneTrade(bankTransaction, bankWallet, trades.find(phone => phone.id === event.target.value)));
        }}>
          <option value="">Ghi nhận máy mới</option>
          {attachable.map(phone => <option key={phone.id} value={phone.id}>{phone.model} · {phone.purchased}</option>)}
        </select>
      </label>
    )}
    {editing&&<PhoneTradeForm key={editing==='new'?'new':editing.id || editing.linkedTransactionId || editing.saleTransactionId} initial={editing==='new'?undefined:editing} wallets={wallets} transactions={transactions} onSave={onSave} onCancel={()=>setEditing(null)}/>}
    <div className="grid sm:grid-cols-3 gap-3"><label className="text-xs space-y-1"><span>Tìm máy</span><input value={search} onChange={e=>setSearch(e.target.value)} className={fieldClass} placeholder="Tên dòng máy"/></label><label className="text-xs space-y-1"><span>Tháng mua / bán</span><input type="month" value={month} onChange={e=>setMonth(e.target.value)} className={fieldClass}/></label><label className="text-xs space-y-1"><span>Trạng thái</span><select value={status} onChange={e=>setStatus(e.target.value)} className={fieldClass}><option value="">Tất cả</option>{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
    {month&&<button onClick={()=>setMonth('')} className="text-xs underline">Xem tất cả tháng</button>}
    {!filtered.length?<p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{trades.length?'Không có máy phù hợp bộ lọc.':'Chưa ghi nhận máy. Thêm máy mua đầu tiên để theo dõi vốn và lãi.'}</p>:
      <div className="grid lg:grid-cols-2 gap-3">{filtered.map(p=>{
        const profit = phoneNetProfit(p);
        const profitPosted = transactions.some(tx => tx.id === p.profitTransactionId && tx.phoneTradeId === p.id);
        const saleWallet = wallets.find(wallet => wallet.id === p.saleWalletId && !wallet.isArchived);
        const salePosted = transactions.some(tx => tx.id === p.saleTransactionId && tx.phoneTradeId === p.id && tx.walletId === saleWallet?.id);
        return <article key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2"><div><h4 className="font-bold">{p.model} <span className="font-normal text-sm">{p.version}</span></h4><p className="text-xs text-slate-500">{[p.brand,p.condition].filter(Boolean).join(' · ')}</p></div><span className="rounded-lg border px-2 py-1 text-xs whitespace-nowrap">{statuses[p.status]}</span></div>
          <p className="text-xs text-slate-500">Kích hoạt: {p.activated||'Chưa rõ'} · Mua: {p.purchased}<br/>Nguồn mua: {p.card||'Chưa chọn'}</p>
          <dl className="grid grid-cols-2 gap-3 text-sm"><div><dt className="text-xs text-slate-500">Giá mua</dt><dd className="font-semibold">{formatVND(p.cost)}</dd></div><div><dt className="text-xs text-slate-500">Chi phí thêm</dt><dd>{formatVND(p.fees)}</dd></div><div><dt className="text-xs text-slate-500">Bán thực thu</dt><dd className="font-semibold">{p.status==='sold'?formatVND(p.sale):'Chưa bán'}</dd></div><div><dt className="text-xs text-slate-500">Lãi / lỗ ròng</dt><dd className={p.status==='sold'?(profit>=0?'text-emerald-600 font-bold':'text-rose-600 font-bold'):'text-slate-500'}>{p.status==='sold'?formatVND(profit):'Chưa chốt lãi'}</dd></div></dl>
          {p.status==='sold'&&<p className="text-xs text-slate-500">Bán ngày {p.sold}{p.cashback>0&&<> · Cashback tiền mặt: {formatVND(p.cashback)}</>}</p>}
          {!!p.shopeeXu && <p className="text-xs">Shopee Xu nhận được: {p.shopeeXu.toLocaleString('vi-VN')}</p>}
          {(p.linkedTransactionId || p.saleTransactionId) && <p className="text-xs text-slate-500">
            {p.linkedTransactionId && (transactions.some(tx => tx.id === p.linkedTransactionId && tx.phoneTradeId === p.id) ? 'Mua đã liên kết. ' : 'Mua đang chờ liên kết. ')}
            {p.saleTransactionId && (transactions.some(tx => tx.id === p.saleTransactionId && tx.phoneTradeId === p.id) ? 'Bán đã liên kết.' : 'Bán đang chờ liên kết.')}
          </p>}
          {p.status === 'sold' && profit > 0 && <>
            <button type="button" disabled={disabled || profitPosted || !salePosted}
              onClick={() => onRecognize(p)} className={actionClass}>{profitPosted ? 'Đã chốt lãi' : 'Chốt lãi vào Thu nhập gia đình'}</button>
            <p className="text-xs text-slate-600 dark:text-slate-300">{salePosted
              ? `Tiền bán đã về ${saleWallet?.name}. Chốt lãi ghi phần lợi nhuận vào báo cáo, cùng ví nhận tiền bán.`
              : profitPosted ? 'Khoản lãi cũ chưa có ví nhận tiền bán để đối chiếu.' : 'Liên kết tiền bán với ví nhận trước khi chốt lãi.'}</p>
          </>}
          {p.notes&&<p className="text-xs break-words border-t pt-2">{p.notes}</p>}
          <button disabled={disabled} onClick={()=>setEditing(p)} className="text-sm font-semibold border rounded-xl px-3 py-2">{p.status==='sold'?'Sửa thông tin':'Cập nhật / ghi nhận bán'}</button>
        </article>;
      })}</div>}
    <section className="border-t border-slate-200 dark:border-slate-700 pt-5 space-y-3">
      <h3 className="font-bold">Tổng hợp {month?`tháng ${month}`:'toàn bộ'}</h3>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[['Vốn mua trong kỳ',stats.purchases],['Tiền bán đã thu',stats.sales],['Lãi / lỗ ròng máy đã bán',stats.netProfit],['Vốn đang nằm ở máy chưa bán (tất cả)',stats.inventory]].map(([label,value])=><div key={String(label)} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3"><p className="text-xs text-slate-500 min-h-8">{label}</p><p className="font-bold mt-2 break-words">{formatVND(Number(value))}</p></div>)}</div>
      <p className="font-bold">Kho Shopee Xu: {stats.shopeeXu.toLocaleString('vi-VN')} xu</p>
      <p className="text-xs text-slate-500">Vốn mua là giá trị hàng mua (kể cả bằng thẻ), không phải tiền đã trả ngân hàng. Chi phí thêm ghi theo ngày mua: {formatVND(stats.fees)}. Chênh lệch thu bán − vốn mua − phí: {formatVND(stats.sales-stats.purchases-stats.fees)} (không phải lợi nhuận). Lãi ròng tính theo ngày bán và gồm cashback tiền mặt đã nhận. Bộ lọc trạng thái/tìm kiếm chỉ lọc danh sách máy, không lọc tổng hợp.</p>
      <h4 className="text-sm font-semibold pt-2">Top dòng máy bán nhiều · {month||'tất cả thời gian'}</h4>
      {!stats.ranking.length?<p className="text-sm text-slate-500">Chưa có máy đã bán trong kỳ.</p>:<ol className="space-y-2">{stats.ranking.slice(0,5).map((r,i)=><li key={r.model} className="flex flex-wrap justify-between gap-2 text-sm"><span>{i+1}. {r.model}</span><span><strong>{r.count} máy</strong> · lãi {formatVND(r.profit)}</span></li>)}</ol>}
    </section>
  </div>;
}

