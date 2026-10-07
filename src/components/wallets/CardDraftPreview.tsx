'use client';
import React, {useEffect,useState} from 'react';
import {CardDraft,readCardDrafts,mergeCardDrafts,cardProfileKey} from '@/lib/utils/cardIntake';
import {getBankBranding} from '@/lib/constants/bankBranding';
import {formatVND} from '@/lib/utils/formatters';
import {BankLogo} from './BankLogo';
import {CardProfileEditor} from './CardProfileEditor';
const sandbox = process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true';
const profileKey = cardProfileKey(sandbox);
export function CardDraftPreview() {
  const [cards,setCards] = useState<CardDraft[]>([]);
  const [error,setError] = useState('');
  const [editing,setEditing] = useState<string|null>(null);
  const [notice,setNotice] = useState('');
  const [ready,setReady] = useState(false);
  const [intake,setIntake] = useState('');
  useEffect(()=>{
    try {
      const saved = localStorage.getItem(profileKey);
      if (saved!==null) {setCards(readCardDrafts(JSON.parse(saved)));setReady(true);return;}
    } catch {setError('Không đọc được thông tin thẻ đã lưu; giữ nguyên dữ liệu, không ghi đè.');return;}
    if (!sandbox) {setReady(true);return;}
    const controller = new AbortController();
    fetch('/preview-card-intake.json',{cache:'no-store',signal:controller.signal}).then(async response=>{
      if (response.status===404) return [];
      if (!response.ok) throw Error();
      return readCardDrafts(await response.json());
    }).then(value=>{setCards(value);setReady(true);}).catch(()=>{if (!controller.signal.aborted) setError('Chưa đọc được bản nháp thẻ. Không thay đổi ví/giao dịch.');});
    return ()=>controller.abort();
  },[]);
  function save(original:CardDraft,updated:CardDraft) {
    if (!ready) return;
    try {
      const next = readCardDrafts(cards.map(c=>c.bankId===original.bankId&&c.last4===original.last4&&c.holder===original.holder?updated:c));
      localStorage.setItem(profileKey,JSON.stringify(next));
      setCards(next);setEditing(null);setError('');setNotice('Đã lưu thông tin trên thiết bị này.');
    } catch {setError('Chưa lưu được. Kiểm tra ngày từ 1–31, hạn mức dương và thông tin không trống. Dữ liệu trước vẫn giữ nguyên.');}
  }
  function importProfiles() {
    if (!ready) return;
    try {
      const next = mergeCardDrafts(cards,JSON.parse(intake));
      localStorage.setItem(profileKey,JSON.stringify(next));
      setCards(next);setIntake('');setError('');setNotice('Đã nhập hồ sơ trên thiết bị này; hồ sơ trùng được giữ nguyên. Không tạo ví hay thay đổi dư nợ.');
    } catch {setError('Chưa nhập được hồ sơ. Kiểm tra JSON, các trường thông tin và quyền lưu. Dữ liệu trước vẫn giữ nguyên.');}
  }
  function exportProfiles() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(cards,null,2)],{type:'application/json'}));
    const link = document.createElement('a');link.href=url;link.download='nabo-ho-so-the.json';link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="space-y-4 mb-6" aria-label="Thẻ mới chờ xác nhận">
    <div><h2 className="text-xl font-semibold">Hồ sơ thẻ · chưa nhập dư nợ</h2><p className="text-xs text-slate-500 mt-1">Thông tin riêng, chưa tham gia tính số dư/giao dịch và chưa bật nhắc hạn. Chỉ lưu trên thiết bị/trình duyệt này, chưa đồng bộ cloud. Xuất hồ sơ trước khi xóa dữ liệu trình duyệt; có thể nhập lại trên thiết bị khác.</p></div>
    <details className="border rounded-xl p-3"><summary className="cursor-pointer text-sm font-semibold">Nhập / xuất hồ sơ thẻ</summary><div className="space-y-3 mt-3"><label className="block text-sm">Dữ liệu hồ sơ thẻ JSON<textarea value={intake} onChange={e=>setIntake(e.target.value)} className="mt-1 w-full border rounded-xl p-3 bg-transparent" rows={4}/></label><p className="text-xs text-slate-500">Chỉ thêm hồ sơ chưa có; không ghi đè hồ sơ trùng. Không nhập số thẻ đầy đủ hoặc số tài khoản trích nợ.</p><div className="flex gap-3"><button disabled={!ready||!intake.trim()} onClick={importProfiles} className="border rounded-xl px-3 py-2 text-sm disabled:opacity-40">Nhập hồ sơ</button><button disabled={!ready||!cards.length} onClick={exportProfiles} className="border rounded-xl px-3 py-2 text-sm disabled:opacity-40">Xuất hồ sơ JSON</button></div></div></details>
    {error&&<p role="alert" className="text-sm text-rose-600">{error}</p>}
    {notice&&<p role="status" className="text-xs text-emerald-600">{notice}</p>}
    <div className="grid sm:grid-cols-2 gap-4">{cards.map(card=><article key={card.bankId+card.last4} className="flat-card p-5 space-y-4">
      <div className="flex justify-between items-start gap-3"><span className="text-xs border rounded-lg px-2 py-1">THẺ TÍN DỤNG · BẢN NHÁP</span><BankLogo brand={getBankBranding(card.bankId)}/></div>
      <div><h3 className="font-semibold text-xl tracking-tight">{card.name}</h3><p className="text-sm tracking-wider">•••• {card.last4}</p><p className="text-xs text-slate-500 mt-1">{card.holder}</p></div>
      <dl className="grid grid-cols-2 gap-3 border-t pt-3 text-sm"><div><dt className="text-xs text-slate-500">Tổng dư nợ hiện tại</dt><dd className="font-semibold">Chưa xác nhận</dd></div><div><dt className="text-xs text-slate-500">Cần trả kỳ này</dt><dd className="font-semibold">Chưa có sao kê</dd></div><div><dt className="text-xs text-slate-500">Ngày chốt sao kê</dt><dd>{card.statementDay?`Ngày ${card.statementDay}`:'Chưa xác nhận'}</dd></div><div><dt className="text-xs text-slate-500">Ngày đến hạn</dt><dd>{card.dueDay?`Ngày ${card.dueDay}`:'Chưa xác nhận'}</dd></div></dl>
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-xs"><strong>Hạn mức: {formatVND(card.limit)}</strong><p className="mt-1">{card.limitNote}</p></div>
      <details className="border-t pt-3"><summary className="cursor-pointer text-sm font-semibold py-2">Xem cashback & thể lệ</summary><div className="space-y-3 text-sm mt-3"><div><h4 className="font-semibold">Cashback / ưu đãi</h4><p className="whitespace-pre-line">{card.cashback}</p></div><div><h4 className="font-semibold">Thanh toán tự động</h4><p>{card.autopay}</p></div><div><h4 className="font-semibold">Phí thường niên</h4><p>{card.annualFee}</p></div><p className="text-xs text-slate-500">Tổng hợp theo ảnh đã gửi, chưa đủ toàn bộ thể lệ; không tự tính cashback. Số dư, chi tiêu và tiền hoàn trong ảnh là ảnh chụp thời điểm cũ, không dùng làm số hiện tại.</p></div></details>
      {editing===card.bankId+card.last4?<CardProfileEditor card={card} onSave={value=>save(card,value)} onCancel={()=>setEditing(null)}/>:<button onClick={()=>setEditing(card.bankId+card.last4)} className="text-sm font-semibold border rounded-xl px-3 py-2">Sửa / bổ sung thông tin</button>}
    </article>)}</div>
  </section>;
}
