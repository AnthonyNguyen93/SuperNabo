'use client';
import type { Transaction } from '@/types';
import React, {useEffect,useId,useState} from 'react';
import {ChevronDown,ChevronUp} from 'lucide-react';
import {Notebook,PhoneTrade,PriceQuote} from '@/lib/utils/phoneNotebook';
import {phoneEntryId} from '@/lib/utils/phoneLedger';
import {useFinanceStore} from '@/store/useFinanceStore';
import {ReferencePrices} from './ReferencePrices';
import {PhoneTrades} from './PhoneTrades';
import {useNotebookCloud} from './useNotebookCloud';
import {NotebookSyncPanel} from './NotebookSyncPanel';
const sandbox = process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true';
export function ProductPrices({ openNotebook, focusTrade, bankTransaction }: {openNotebook?:boolean; focusTrade?:string; bankTransaction?:Transaction}) {
  const [expanded,setExpanded] = useState(Boolean(openNotebook));
  const [linksEnabled,setLinksEnabled] = useState(false);
  const [linkError,setLinkError] = useState('');
  const preference = sandbox ? 'supernabo-preview-phone-ledger' : 'supernabo-phone-ledger';
  useEffect(() => {setLinksEnabled(localStorage.getItem(preference) === 'true');},[preference]);
  useEffect(() => {
    if (openNotebook || focusTrade) {setExpanded(true);setTab('trades');}
  },[openNotebook,focusTrade]);
  const contentId = useId();
  const [tab,setTab] = useState<'quotes'|'trades'>(openNotebook ? 'trades' : 'quotes');
  const sync = useNotebookCloud('notebook');
  const data = sync.data as Notebook;
  const {ready,persist} = sync;
  const wallets = useFinanceStore(s=>s.wallets);
  const transactions = useFinanceStore(s=>s.transactions);
  const saveLedger = useFinanceStore(s=>s.savePhoneLedger);
  function addQuote(quote:PriceQuote) {return persist({...data,quotes:[quote,...data.quotes]});}
  function saveTrade(phone:PhoneTrade) {
    setLinkError('');
    return saveLedger(phone, planned => persist({...data,trades:data.trades.some(p=>p.id===planned.id)?
      data.trades.map(p=>p.id===planned.id?planned:p):[planned,...data.trades]}));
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
  return <section className="flat-card p-4 sm:p-5" aria-label="Sổ máy">
    <h2><button type="button" aria-expanded={expanded} aria-controls={contentId} onClick={()=>setExpanded(value=>!value)} className="w-full flex items-center justify-between gap-3 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
      <span><span className="block text-base font-semibold text-slate-900 dark:text-white">Sổ máy</span><span className="block text-xs text-slate-500 font-medium mt-1">Giá tham khảo & lịch sử mua bán · Chạm để {expanded?'thu gọn':'mở rộng'}</span></span>
      <span className="w-8 h-8 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">{expanded?<ChevronUp aria-hidden="true" className="w-4 h-4"/>:<ChevronDown aria-hidden="true" className="w-4 h-4"/>}</span>
    </button></h2>
    <div id={contentId} hidden={!expanded} className="mt-5 space-y-5">
    <div className="flex justify-end"><button type="button" disabled={!sync.loaded} onClick={exportData} className="border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-xs disabled:opacity-40">Xuất sổ JSON</button></div>
    <NotebookSyncPanel sync={sync}/>
    {sandbox&&ready&&!data.quotes.length&&!data.trades.length&&<button onClick={demo} className="text-sm underline">Xem dữ liệu minh họa (chỉ preview)</button>}
    <div className="flex gap-2 border-b border-slate-200 dark:border-slate-700 pb-3" role="group" aria-label="Chọn bảng sổ máy">{([['quotes','Giá tham khảo'],['trades','Máy đã mua / bán']] as const).map(([key,label])=><button key={key} aria-pressed={tab===key} onClick={()=>setTab(key)} className={`flex-1 rounded-xl px-3 py-3 text-sm font-semibold ${tab===key?'bg-slate-900 text-white dark:bg-white dark:text-slate-900':'border border-slate-200 dark:border-slate-700 text-slate-500'}`}>{label}</button>)}</div>
    {tab==='quotes'?<ReferencePrices quotes={data.quotes} onAdd={addQuote} disabled={!ready} onEditingChange={sync.pause}/>:<>
      <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={linksEnabled} onChange={event => {
        setLinksEnabled(event.target.checked);localStorage.setItem(preference,String(event.target.checked));
      }}/>Cho phép liên kết Ví &amp; Thẻ trên thiết bị này</label>
      {linkError && <p role="alert" className="text-sm text-rose-600">{linkError}</p>}
      <PhoneTrades trades={data.trades} wallets={wallets} transactions={transactions} linksEnabled={linksEnabled} focusTrade={focusTrade} bankTransaction={bankTransaction}
        onSave={saveTrade} onRecognize={phone => {
          try {
            if (!saveTrade({...phone,profitTransactionId:phoneEntryId(phone,'profit')})) setLinkError('Chưa chốt được lãi. Hãy thử lại.');
          } catch (error) {setLinkError(error instanceof Error ? error.message : 'Chưa chốt được lãi.');}
        }} disabled={!ready} onEditingChange={sync.pause}/>
    </>}

    </div>
  </section>;
}
