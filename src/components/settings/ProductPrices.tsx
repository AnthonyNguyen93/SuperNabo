'use client';
import React, {useEffect,useState} from 'react';
import {Notebook,PhoneTrade,PriceQuote,readNotebook,mergeLegacyQuotes} from '@/lib/utils/phoneNotebook';
import {useFinanceStore} from '@/store/useFinanceStore';
import {ReferencePrices} from './ReferencePrices';
import {PhoneTrades} from './PhoneTrades';
const sandbox = process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true';
const storageKey = sandbox?'nabo-preview-phone-notebook-v1':'nabo-phone-notebook-v1';
const legacyKey = sandbox?'nabo-preview-prices-v1':'nabo-prices-v1';
export function ProductPrices() {
  const [tab,setTab] = useState<'quotes'|'trades'>('quotes');
  const [data,setData] = useState<Notebook>({version:1,quotes:[],trades:[]});
  const [ready,setReady] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const wallets = useFinanceStore(s=>s.wallets);
  useEffect(()=>{
    try {
      const notebook = readNotebook(localStorage.getItem(storageKey));
      setData(mergeLegacyQuotes(notebook,localStorage.getItem(legacyKey)));
      setReady(true);
    } catch {setError('Không đọc được sổ đã lưu. Đã khóa ghi để không ghi đè; giữ nguyên dữ liệu cũ.');}
  },[]);
  function persist(next:Notebook) {
    if (!ready) return false;
    try {
      readNotebook(JSON.stringify(next));
      localStorage.setItem(storageKey,JSON.stringify(next));
      setData(next);setError('');setNotice('Đã lưu trên thiết bị này.');return true;
    } catch {setError('Chưa lưu được. Dữ liệu trước vẫn giữ nguyên; kiểm tra dung lượng/quyền lưu của trình duyệt.');return false;}
  }
  function addQuote(quote:PriceQuote) {return persist({...data,quotes:[quote,...data.quotes]});}
  function saveTrade(phone:PhoneTrade) {
    return persist({...data,trades:data.trades.some(p=>p.id===phone.id)?data.trades.map(p=>p.id===phone.id?phone:p):[phone,...data.trades]});
  }
  function exportData() {
    const blob = new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href=url;link.download='nabo-so-may-'+new Date().toISOString().slice(0,10)+'.json';link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function demo() {
    const phone:PhoneTrade = {id:crypto.randomUUID(),brand:'Apple',model:'iPhone 16',version:'128GB',condition:'Đã kích hoạt',activated:'2026-10-01',purchased:'2026-10-02',cost:18000000,fees:50000,card:'Thẻ mẫu (không phải thẻ thật)',status:'sold',sold:'2026-10-05',sale:18700000,cashback:0,notes:'DỮ LIỆU MINH HỌA — không ghi vào ví/giao dịch'};
    persist({...data,quotes:[{id:crypto.randomUUID(),product:'iPhone 16',version:'128GB',condition:'Đã kích hoạt',activated:'2026-10-01',buyer:'Thợ mẫu',date:'2026-10-07',price:18700000}],trades:[phone,{...phone,id:crypto.randomUUID(),model:'iPhone 17',cost:23000000,status:'holding',sold:'',sale:0}]});
  }
  return <section className="flat-card p-4 sm:p-5 space-y-5" aria-label="Sổ máy">
    <header className="flex flex-wrap justify-between items-start gap-3"><div><h2 className="text-xl font-bold">Sổ máy</h2><p className="text-xs text-slate-500 mt-1">Giá tham khảo & lịch sử mua bán</p></div><button disabled={!ready} onClick={exportData} className="border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-xs disabled:opacity-40">Xuất sổ JSON</button></header>
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-500">Chỉ lưu trên thiết bị/trình duyệt này, chưa đồng bộ cloud. Không liên kết số dư ví hay tạo giao dịch. Báo giá cũ được giữ lại; không xóa dữ liệu trình duyệt khi chưa xuất sổ.</div>
    {sandbox&&ready&&!data.quotes.length&&!data.trades.length&&<button onClick={demo} className="text-sm underline">Xem dữ liệu minh họa (chỉ preview)</button>}
    <div className="flex gap-2 border-b border-slate-200 dark:border-slate-700 pb-3" role="group" aria-label="Chọn bảng sổ máy">{([['quotes','Giá tham khảo'],['trades','Máy đã mua / bán']] as const).map(([key,label])=><button key={key} aria-pressed={tab===key} onClick={()=>setTab(key)} className={`flex-1 rounded-xl px-3 py-3 text-sm font-semibold ${tab===key?'bg-slate-900 text-white dark:bg-white dark:text-slate-900':'border border-slate-200 dark:border-slate-700 text-slate-500'}`}>{label}</button>)}</div>
    {error&&<p role="alert" className="text-sm text-rose-600">{error}</p>}
    <p role="status" className="text-xs text-emerald-600">{notice||(!ready&&!error?'Đang đọc sổ…':'')}</p>
    {tab==='quotes'?<ReferencePrices quotes={data.quotes} onAdd={addQuote} disabled={!ready}/>:<PhoneTrades trades={data.trades} cards={wallets.filter(w=>!w.isArchived).map(w=>[w.name,w.cardHolder,w.accountNumber?'•••• '+w.accountNumber.slice(-4):''].filter(Boolean).join(' · '))} onSave={saveTrade} disabled={!ready}/>}
  </section>;
}
