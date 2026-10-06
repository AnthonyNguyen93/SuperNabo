'use client';
import React, {useEffect, useState} from 'react';
import {formatVND} from '@/lib/utils/formatters';
interface Quote {id: string; product: string; buyer: string; date: string; price: number}
const storageKey = process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true' ? 'nabo-preview-prices-v1' : 'nabo-prices-v1';
export function ProductPrices() {
  const [open, setOpen] = useState(false);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [error, setError] = useState('');
  const [readable, setReadable] = useState(false);
  useEffect(() => {
    try {
      const data: unknown = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (!Array.isArray(data) || !data.every(q => q && typeof q.id === 'string' && typeof q.product === 'string' && typeof q.buyer === 'string' && typeof q.date === 'string' && Number.isSafeInteger(q.price) && q.price > 0)) throw Error();
      setQuotes(data); setReadable(true);
    } catch {setError('Không đọc được giá đã lưu; không ghi đè dữ liệu.');}
  }, []);
  function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const data = new FormData(form);
    const quote = {id: crypto.randomUUID(), product: String(data.get('product')).trim(), buyer: String(data.get('buyer')).trim(), date: String(data.get('date')), price: Number(data.get('price'))};
    if (!readable || !quote.product || !quote.buyer || !quote.date || !Number.isSafeInteger(quote.price) || quote.price <= 0) {setError('Cần thông tin và giá hợp lệ.'); return;}
    try {const next = [quote, ...quotes]; localStorage.setItem(storageKey, JSON.stringify(next)); setQuotes(next); setError(''); form.reset();}
    catch {setError('Không lưu được trên thiết bị; hãy thử lại.');}
  }
  return <section className="flat-card p-4 space-y-3">
    <button type="button" aria-expanded={open} className="font-bold w-full text-left py-2" onClick={() => setOpen(!open)}>Giá mặt hàng {open ? '−' : '+'}</button>
    {open && <>
      <p className="text-xs text-slate-500">Lưu giá thợ thu theo ngày và phiên bản sản phẩm. Bản đầu chỉ lưu trên thiết bị này, chưa đồng bộ cloud, không ảnh hưởng giao dịch.</p>
      <form onSubmit={add} className="grid sm:grid-cols-2 gap-3 text-sm">
        {([['product','Mặt hàng / phiên bản','text'],['buyer','Người thu','text'],['date','Ngày báo giá','date'],['price','Giá thu (đ)','number']] as const).map(([name,label,type]) => <label key={name}>{label}<input name={name} type={type} required min={type === 'number' ? 1 : undefined} step={type === 'number' ? 1 : undefined} className="w-full p-2 border rounded-lg bg-white text-slate-900 dark:bg-slate-800 dark:text-white"/></label>)}
        <button disabled={!readable} className="px-3 py-2 bg-slate-900 text-white rounded-lg">Lưu báo giá</button>
      </form>
      {error && <p role="alert" className="text-rose-600">{error}</p>}
      {!quotes.length && <p>Chưa có báo giá.</p>}
      <ul className="divide-y divide-slate-200">{quotes.map(q => <li key={q.id} className="py-3 flex flex-wrap justify-between gap-2"><div className="min-w-0 break-words"><strong>{q.product}</strong><p className="text-xs">{q.buyer} · {q.date}</p></div><strong>{formatVND(q.price)}</strong></li>)}</ul>
    </>}
  </section>;
}
