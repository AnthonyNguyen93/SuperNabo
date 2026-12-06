'use client';
import type { Transaction } from '@/types';
import React, {useEffect,useId,useState} from 'react';
import {ChevronDown,ChevronUp} from 'lucide-react';
import {Notebook,PhoneTrade} from '@/lib/utils/phoneNotebook';
import {phoneEntryId,planPhoneDeletion} from '@/lib/utils/phoneLedger';
import {emailPhonePurchase} from '@/lib/utils/phonePurchases';
import {useFinanceStore} from '@/store/useFinanceStore';
import {WalletDialog} from '@/components/wallets/WalletDialog';
import {PhoneTrades} from './PhoneTrades';
import type {useNotebookCloud} from './useNotebookCloud';
import {NotebookSyncPanel} from './NotebookSyncPanel';
const sandbox = process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true';
export function ProductPrices({ openNotebook, focusTrade, bankTransaction, sync }: {
  openNotebook?:boolean; focusTrade?:string; bankTransaction?:Transaction; sync:ReturnType<typeof useNotebookCloud>;
}) {
  const [expanded,setExpanded] = useState(Boolean(openNotebook));
  const [linkError,setLinkError] = useState('');
  const [deleting,setDeleting] = useState<{ phone: PhoneTrade; onDeleted: () => void }>();
  const [deleteError,setDeleteError] = useState('');
  useEffect(() => {
    if (openNotebook || focusTrade) setExpanded(true);
  },[openNotebook,focusTrade]);
  const contentId = useId();
  const data = sync.data as Notebook;
  const {ready,persist} = sync;
  const wallets = useFinanceStore(s=>s.wallets);
  const transactions = useFinanceStore(s=>s.transactions);
  const deleteEntries = useFinanceStore(s=>s.deletePhoneEntries);
  const saveLedger = useFinanceStore(s=>s.savePhoneLedger);
  const existingPurchases = new Set(data.trades.map(phone => phone.linkedTransactionId));
  const existingIds = new Set(data.trades.map(phone => phone.id));
  const walletById = new Map(wallets.map(wallet => [wallet.id, wallet]));
  const emailPurchases = transactions.flatMap(tx => {
    if (existingPurchases.has(tx.id) || (tx.phoneTradeId && existingIds.has(tx.phoneTradeId))) return [];
    const phone = emailPhonePurchase(tx, walletById.get(tx.walletId || ''));
    return phone ? [phone] : [];
  });
  const trades = [...data.trades, ...emailPurchases];
  function saveTrade(phone:PhoneTrade) {
    setLinkError('');
    return saveLedger(phone, planned => persist({...data,trades:data.trades.some(p=>p.id===planned.id)?
      data.trades.map(p=>p.id===planned.id?planned:p):[planned,...data.trades]}));
  }
  function exportData() {
    const blob = new Blob([JSON.stringify({...data,trades},null,2)],{type:'application/json'});
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href=url;link.download='supernabo-may-mua-ban-'+new Date().toISOString().slice(0,10)+'.json';link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function demo() {
    const phone:PhoneTrade = {id:crypto.randomUUID(),brand:'Apple',model:'iPhone 16',version:'128GB',condition:'Đã kích hoạt',activated:'2026-10-01',purchased:'2026-10-02',cost:18000000,fees:50000,card:'Thẻ mẫu (không phải thẻ thật)',status:'sold',sold:'2026-10-05',sale:18700000,cashback:0,notes:'DỮ LIỆU MINH HỌA — không ghi vào ví/giao dịch'};
    persist({...data,trades:[phone,{...phone,id:crypto.randomUUID(),model:'iPhone 17',cost:23000000,status:'holding',sold:'',sale:0}]});
  }
  return <section className="flat-card p-4 sm:p-5" aria-label="Máy mua bán">
    <h2><button type="button" aria-expanded={expanded} aria-controls={contentId} onClick={()=>setExpanded(value=>!value)} className="w-full flex items-center justify-between gap-3 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
      <span><span className="block text-base font-semibold text-slate-900 dark:text-white">Máy mua bán</span><span className="block text-xs text-slate-500 font-medium mt-1">Máy đã mua, đã pass và kết quả từng tháng</span></span>
      <span className="w-8 h-8 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">{expanded?<ChevronUp aria-hidden="true" className="w-4 h-4"/>:<ChevronDown aria-hidden="true" className="w-4 h-4"/>}</span>
    </button></h2>
    <div id={contentId} hidden={!expanded} className="mt-5 space-y-5">
    <div className="flex justify-end"><button type="button" disabled={!sync.loaded} onClick={exportData} className="border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-xs disabled:opacity-40">Xuất sổ JSON</button></div>
    <NotebookSyncPanel sync={sync}/>
    {sandbox&&ready&&!trades.length&&<button onClick={demo} className="text-sm underline">Xem dữ liệu minh họa (chỉ preview)</button>}
      {linkError && <p role="alert" className="text-sm text-rose-600">{linkError}</p>}
      <PhoneTrades trades={trades} wallets={wallets} transactions={transactions} focusTrade={focusTrade} bankTransaction={bankTransaction}
        onSave={saveTrade} onDelete={(phone,onDeleted) => { setDeleteError(''); setDeleting({phone,onDeleted}); }} onRecognize={phone => {
          try {
            if (!saveTrade({...phone,profitTransactionId:phoneEntryId(phone,'profit')})) setLinkError('Chưa chốt được lãi. Hãy thử lại.');
          } catch (error) {setLinkError(error instanceof Error ? error.message : 'Chưa chốt được lãi.');}
        }} disabled={!ready} onEditingChange={sync.pause}/>

    </div>
    {deleting && <WalletDialog title="Xóa máy" onClose={() => setDeleting(undefined)}>
      <div className="mt-4 space-y-4">
        <p className="break-words">{deleting.phone.model}</p>
        <p className="text-sm">Xóa máy, giao dịch mua và bán đã liên kết, cùng lãi đã chốt. Số dư và báo cáo sẽ tính lại.</p>
        {deleteError && <p role="alert" className="text-sm text-rose-600">{deleteError}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="min-h-11 rounded-xl border px-4" onClick={() => setDeleting(undefined)}>Hủy</button>
          <button type="button" className="min-h-11 rounded-xl bg-rose-700 px-4 font-semibold text-white" onClick={() => {
            try {
              const plan = planPhoneDeletion(deleting.phone, transactions);
              deleteEntries(plan.ids, () => sync.stageRestore({...data,trades:data.trades.filter(phone => phone.id !== deleting.phone.id)},
                'Đã xóa máy trên thiết bị, đang chờ đồng bộ.'));
              deleting.onDeleted();
              setDeleting(undefined);
            } catch (error) { setDeleteError(error instanceof Error ? error.message : 'Chưa xóa được máy.'); }
          }}>Xóa máy và giao dịch</button>
        </div>
      </div>
    </WalletDialog>}
  </section>;
}
