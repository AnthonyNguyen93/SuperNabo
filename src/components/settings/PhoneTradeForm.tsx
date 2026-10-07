'use client';
import React, {useState} from 'react';
import {PhoneTrade,validTrade} from '@/lib/utils/phoneNotebook';
import {NotebookField,fieldClass,actionClass,formText,formMoney} from './NotebookFields';
export function PhoneTradeForm({initial,cards,onSave,onCancel}: {initial?:PhoneTrade;cards:string[];onSave:(p:PhoneTrade)=>boolean;onCancel:()=>void}) {
  const [status,setStatus] = useState<PhoneTrade['status']>(initial?.status||'arriving');
  const [error,setError] = useState('');
  function submit(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const data = new FormData(e.currentTarget);
    const phone:PhoneTrade = {
      id:initial?.id||crypto.randomUUID(), brand:formText(data,'brand'), model:formText(data,'model'),version:formText(data,'version'),condition:formText(data,'condition'),activated:formText(data,'activated'),purchased:formText(data,'purchased'),cost:formMoney(data,'cost'),fees:formMoney(data,'fees'),card:formText(data,'card'),status,
      sold:status==='sold'?formText(data,'sold'):'',sale:status==='sold'?formMoney(data,'sale'):0,cashback:formMoney(data,'cashback'),notes:formText(data,'notes'),
    };
    if (!validTrade(phone)) {setError('Kiểm tra ngày hợp lệ, giá mua/bán dương; ngày bán không được trước ngày mua. Tiền phải là số nguyên.');return;}
    if (onSave(phone)) onCancel();
  }
  return <form onSubmit={submit} className="grid sm:grid-cols-2 gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 p-4">
    <h4 className="sm:col-span-2 font-bold">{initial?'Sửa thông tin máy':'Ghi nhận một máy mới'}</h4>
    <NotebookField name="brand" label="Loại máy / hãng" value={initial?.brand}/><NotebookField name="model" label="Dòng máy *" value={initial?.model} required/>
    <NotebookField name="version" label="Dung lượng / phiên bản" value={initial?.version}/><NotebookField name="condition" label="Tình trạng máy" value={initial?.condition}/>
    <NotebookField name="activated" label="Ngày kích hoạt bảo hành (nếu có)" type="date" value={initial?.activated}/>
    <NotebookField name="purchased" label="Ngày mua *" type="date" value={initial?.purchased} required/>
    <NotebookField name="cost" label="Giá mua thực tế (đ) *" type="number" value={initial?.cost} required/>
    <NotebookField name="fees" label="Chi phí thêm đã trả (đ)" type="number" value={initial?.fees||0}/>
    <label className="text-xs space-y-1.5"><span>Thẻ / nguồn mua (chỉ ghi chú)</span><select name="card" defaultValue={initial?.card||''} className={fieldClass}><option value="">Chưa chọn</option>{Array.from(new Set([...cards,...(initial?.card?[initial.card]:[]),'Tiền mặt','Khác'])).map(c=><option key={c}>{c}</option>)}</select></label>
    <label className="text-xs space-y-1.5"><span>Trạng thái</span><select value={status} onChange={e=>setStatus(e.target.value as PhoneTrade['status'])} className={fieldClass}><option value="arriving">Đang về</option><option value="holding">Đang giữ</option><option value="sold">Đã bán / đã thu tiền</option></select></label>
    {status==='sold'&&<><NotebookField name="sold" label="Ngày bán / nhận tiền *" type="date" value={initial?.sold} required/><NotebookField name="sale" label="Giá bán thực thu (đ) *" type="number" value={initial?.sale||''} required/></>}
    <NotebookField name="cashback" label="Cashback tiền mặt đã nhận (đ; không nhập xu)" type="number" value={initial?.cashback||0}/>
    <NotebookField name="notes" label="Ghi chú / người thu / cashback dự kiến" value={initial?.notes}/>
    <p className="text-xs text-slate-500 sm:col-span-2">Một bản ghi = một máy. Chọn thẻ không tạo giao dịch hay trừ hạn mức. Cashback dự kiến chỉ ghi chú, không tính lãi.</p>
    {error&&<p role="alert" className="sm:col-span-2 text-sm text-rose-600">{error}</p>}
    <div className="sm:col-span-2 flex gap-2"><button className={actionClass}>Lưu máy</button><button type="button" onClick={onCancel} className="border rounded-xl px-4 py-2 text-sm">Hủy</button></div>
  </form>;
}
