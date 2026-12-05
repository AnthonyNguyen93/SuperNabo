'use client';
import React, {useEffect,useState} from 'react';
import {PriceQuote, validQuote} from '@/lib/utils/phoneNotebook';
import {formatVND} from '@/lib/utils/formatters';
import {NotebookField, actionClass, fieldClass, formText, formMoney} from './NotebookFields';
export function ReferencePrices({quotes,onAdd,disabled,onEditingChange}: {quotes:PriceQuote[];onAdd:(q:PriceQuote)=>boolean;disabled:boolean;onEditingChange?:(editing:boolean)=>void}) {
  const [adding,setAdding] = useState(false);
  useEffect(()=>{onEditingChange?.(adding);return()=>onEditingChange?.(false);},[adding,onEditingChange]);
  const [search,setSearch] = useState('');
  const [error,setError] = useState('');
  function submit(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const data = new FormData(e.currentTarget);
    const quote:PriceQuote = {id:crypto.randomUUID(),product:formText(data,'product'),buyer:formText(data,'buyer'),date:formText(data,'date'),price:formMoney(data,'price'),brand:formText(data,'brand'),version:formText(data,'version'),condition:formText(data,'condition'),activated:formText(data,'activated')};
    if (!validQuote(quote)) {setError('Kiểm tra dòng máy, người thu, ngày và giá nguyên dương.');return;}
    if (onAdd(quote)) {setAdding(false);setError('');}
  }
  const filtered = quotes.filter(q => `${q.product} ${q.version||''} ${q.buyer}`.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi'))).sort((a,b) => b.date.localeCompare(a.date));
  const today = new Date(); today.setHours(0,0,0,0);
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-bold">Giá thợ thu tham khảo</h3><p className="text-xs text-slate-500 mt-1">Mỗi lần cập nhật là một báo giá mới, giữ lại lịch sử giá.</p></div>{!adding && <button type="button" className={actionClass} disabled={disabled} onClick={()=>{setError('');setAdding(true);}}>+ Thêm báo giá</button>}</div>
    {adding && <form onSubmit={submit} className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 grid sm:grid-cols-2 gap-3">
      <NotebookField name="brand" label="Loại máy / hãng"/><NotebookField name="product" label="Dòng máy *" required/>
      <NotebookField name="version" label="Dung lượng / phiên bản"/><NotebookField name="condition" label="Tình trạng máy"/>
      <NotebookField name="activated" label="Ngày kích hoạt bảo hành (nếu có)" type="date"/>
      <NotebookField name="buyer" label="Thợ / nơi thu *" required/><NotebookField name="date" label="Ngày báo giá *" type="date" required/>
      <NotebookField name="price" label="Giá thu tham khảo (đ) *" type="number" required/>
      {error&&<p role="alert" className="text-sm text-rose-600 sm:col-span-2">{error}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button className={actionClass}>Lưu báo giá mới</button>
        <button type="button" onClick={()=>setAdding(false)} className="rounded-xl border px-4 py-2 text-sm">Hủy</button>
      </div>
    </form>}
    <label className="block text-xs space-y-1"><span>Tìm dòng máy / phiên bản / thợ thu</span><input value={search} onChange={e=>setSearch(e.target.value)} className={fieldClass} placeholder="Ví dụ: iPhone 16 128GB"/></label>
    {!filtered.length?<p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{quotes.length?'Không có báo giá phù hợp.':'Chưa có báo giá. Thêm giá thợ báo để so sánh trước khi mua.'}</p>:
      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700"><table className="w-full text-sm text-left min-w-[570px]">
        <thead className="bg-slate-50 dark:bg-slate-800 text-xs text-slate-500"><tr>{['Máy / phiên bản','Kích hoạt','Thợ thu / ngày giá','Giá tham khảo'].map(t=><th key={t} className="p-3 font-medium">{t}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-700">{filtered.map(q=>{
          const stale = today.getTime()-new Date(q.date+'T00:00:00').getTime()>7*86400000;
          return <tr key={q.id}><td className="p-3"><strong>{q.product}</strong><p className="text-xs text-slate-500">{[q.brand,q.version,q.condition].filter(Boolean).join(' · ')||'Chưa bổ sung phiên bản'}</p></td><td className="p-3 text-xs">{q.activated||'Chưa rõ'}</td><td className="p-3">{q.buyer}<p className="text-xs text-slate-500">{q.date}{stale&&<span className="text-amber-600"> · Giá hơn 7 ngày</span>}</p></td><td className="p-3 font-semibold whitespace-nowrap">{formatVND(q.price)}</td></tr>;
        })}</tbody></table></div>}
    <p className="text-xs text-slate-500">Giá tham khảo không phải giá bán thực tế và không được cộng vào dòng tiền.</p>
  </div>;
}

