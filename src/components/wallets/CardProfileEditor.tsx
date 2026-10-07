'use client';
import React from 'react';
import {CardDraft} from '@/lib/utils/cardIntake';
import {NotebookField,fieldClass,actionClass,formText,formMoney} from '@/components/settings/NotebookFields';
export function CardProfileEditor({card,onSave,onCancel}: {card:CardDraft;onSave:(value:CardDraft)=>void;onCancel:()=>void}) {
  function submit(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    onSave({...card,name:formText(data,'name'),holder:formText(data,'holder'),limit:formMoney(data,'limit'),limitNote:formText(data,'limitNote'),statementDay:formText(data,'statementDay')?formMoney(data,'statementDay'):null,dueDay:formText(data,'dueDay')?formMoney(data,'dueDay'):null,cashback:formText(data,'cashback'),autopay:formText(data,'autopay'),annualFee:formText(data,'annualFee')});
  }
  return <form onSubmit={submit} className="space-y-3 border-t pt-3">
    <NotebookField name="name" label="Tên thẻ" value={card.name} required/>
    <NotebookField name="holder" label="Chủ thẻ" value={card.holder} required/>
    <NotebookField name="limit" label="Hạn mức (đ)" type="number" value={card.limit} required/>
    <NotebookField name="limitNote" label="Ghi chú hạn mức chung" value={card.limitNote} required/>
    <div className="grid grid-cols-2 gap-3"><NotebookField name="statementDay" label="Ngày sao kê (để trống nếu chưa rõ)" type="number" value={card.statementDay??''}/><NotebookField name="dueDay" label="Ngày đến hạn (để trống nếu chưa rõ)" type="number" value={card.dueDay??''}/></div>
    {([['cashback','Cashback / thể lệ'],['autopay','Trích nợ tự động'],['annualFee','Phí thường niên']] as const).map(([name,label])=><label className="block text-xs space-y-1" key={name}><span>{label}</span><textarea name={name} defaultValue={card[name]} className={fieldClass} rows={5} maxLength={6000} required/></label>)}
    <p className="text-xs text-slate-500">Chỉ sửa thông tin thẻ. Không nhập dư nợ giả định, không tạo giao dịch, không bật nhắc hạn từ form này.</p>
    <div className="flex gap-2"><button className={actionClass}>Lưu thông tin</button><button type="button" onClick={onCancel} className="text-sm border rounded-xl px-3 py-2">Hủy</button></div>
  </form>;
}
