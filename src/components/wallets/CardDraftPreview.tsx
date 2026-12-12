'use client';
import React, {useEffect,useState} from 'react';
import {useFinanceStore} from '@/store/useFinanceStore';
import {cardProfileId,profileWallet} from '@/lib/utils/cardActivation';
import {CardDraft,readCardDrafts,mergeCardDrafts} from '@/lib/utils/cardIntake';
import {getBankBranding} from '@/lib/constants/bankBranding';
import {formatVND} from '@/lib/utils/formatters';
import {BankLogo} from './BankLogo';
import {CardProfileEditor} from './CardProfileEditor';
import {useNotebookCloud} from '@/components/settings/useNotebookCloud';
import {profileIdentity} from '@/lib/utils/notebookSync';
import {previewCardProfiles} from '@/lib/constants/previewCardProfiles';
import {CreditCard, Edit2} from 'lucide-react';
export function CardDraftPreview({children}: {children: (cards: React.ReactNode, count: number, controls: React.ReactNode) => React.ReactNode}) {
  const sync = useNotebookCloud('profiles');
  const cards = sync.data as CardDraft[];
  const wallets = useFinanceStore(state => state.wallets);
  const activate = useFinanceStore(state => state.activateProfile);
  const visible = cards.filter(card => profileWallet(card, wallets)?.creditDetails?.profileId !== cardProfileId(card));
  const [activating, setActivating] = useState<string|null>(null);
  const {ready} = sync;
  const [error,setError] = useState('');
  const [editing,setEditing] = useState<string|null>(null);
  useEffect(()=>{sync.pause(!!editing);return()=>sync.pause(false);},[editing,sync.pause]);
  const [notice,setNotice] = useState('');
  const [intake,setIntake] = useState('');
  const offerDemo = sync.sandbox && previewCardProfiles.some(sample =>
    !cards.some(card => profileIdentity(card) === profileIdentity(sample)));
  function save(original:CardDraft,updated:CardDraft) {
    if (!ready) return;
    try {
      const next = readCardDrafts(cards.map(c=>c.bankId===original.bankId&&c.last4===original.last4&&c.holder===original.holder?updated:c));
      if (!sync.persist(next)) return;
      setEditing(null);setError('');setNotice('Đã lưu hồ sơ; thông tin sẽ tự cập nhật trên các thiết bị.');
    } catch {setError('Chưa lưu được. Kiểm tra ngày từ 1–31, hạn mức dương và thông tin không trống. Dữ liệu trước vẫn giữ nguyên.');}
  }
  function importProfiles() {
    if (!ready) return;
    try {
      const next = mergeCardDrafts(cards,JSON.parse(intake));
      if (!sync.persist(next)) return;
      setIntake('');setError('');setNotice('Đã nhập hồ sơ; hồ sơ trùng được giữ nguyên. Không tạo ví hay thay đổi dư nợ.');
    } catch {setError('Chưa nhập được hồ sơ. Kiểm tra JSON, các trường thông tin và quyền lưu. Dữ liệu trước vẫn giữ nguyên.');}
  }
  function exportProfiles() {
    const json = JSON.stringify(cards, null, 2);
    setIntake(json);
    setNotice('Đã tạo JSON hồ sơ thẻ. Có thể tải xuống hoặc sao chép từ ô bên trên.');
    const url = URL.createObjectURL(new Blob([json],{type:'application/json'}));
    const link = document.createElement('a');link.href=url;link.download='nabo-ho-so-the.json';link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const controls = <div className="mt-4 space-y-3">
    {offerDemo && <button type="button" disabled={!ready} className="rounded-xl border px-3 py-2 text-sm"
      onClick={() => {
        if (sync.persist(mergeCardDrafts(cards,previewCardProfiles))) setNotice('Đã nạp hồ sơ thẻ minh họa vào preview.');
      }}>Nạp 3 hồ sơ thẻ minh họa</button>}
    {sync.status==='loading'&&<p role="status" className="text-xs text-slate-500">Đang tải hồ sơ thẻ…</p>}
    {(sync.status==='pending'||sync.status==='locked'||sync.status==='conflict')&&<p role="status" className="text-xs text-amber-700">{sync.message}</p>}
    {sync.status==='conflict'&&<button type="button" onClick={sync.takeCloud} className="border rounded-xl px-3 py-2 text-sm">Đã xuất JSON — lấy bản cloud</button>}
    <details className="border rounded-xl p-3"><summary className="cursor-pointer text-sm font-semibold">Nhập / xuất hồ sơ thẻ</summary><div className="space-y-3 mt-3"><label className="block text-sm">Dữ liệu hồ sơ thẻ JSON<textarea value={intake} onChange={e=>setIntake(e.target.value)} className="mt-1 w-full border rounded-xl p-3 bg-transparent" rows={4}/></label><p className="text-xs text-slate-500">Chỉ thêm hồ sơ chưa có; không ghi đè hồ sơ trùng. Không nhập số thẻ đầy đủ hoặc số tài khoản trích nợ.</p><div className="flex gap-3"><button disabled={!ready||!intake.trim()} onClick={importProfiles} className="border rounded-xl px-3 py-2 text-sm disabled:opacity-40">Nhập hồ sơ</button><button disabled={!sync.loaded||!cards.length} onClick={exportProfiles} className="border rounded-xl px-3 py-2 text-sm disabled:opacity-40">Xuất hồ sơ JSON</button></div></div></details>
    {error&&<p role="alert" className="text-sm text-rose-600">{error}</p>}
    {notice&&<p role="status" className="text-xs text-emerald-600">{notice}</p>}
  </div>;
  const tiles = visible.map(card => <article key={profileIdentity(card)} aria-label={card.name} className="rounded-3xl p-5 sm:p-6 text-slate-900 min-h-[200px] flex flex-col justify-between border border-slate-200 bg-white" style={{boxShadow:'0 16px 30px -18px rgba(15,23,42,0.3)'}}>
    <div className="flex justify-between items-start gap-3">
      <div className="flex flex-wrap gap-2">
        <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-600">{card.holder}</span>
        <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-600 inline-flex items-center gap-1"><CreditCard className="w-3.5 h-3.5"/>THẺ TÍN DỤNG</span>
      </div>
      <button aria-label={`Sửa thông tin ${card.name}`} disabled={!ready} onClick={()=>setEditing(profileIdentity(card))} className="w-9 h-9 shrink-0 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center disabled:opacity-40"><Edit2 className="w-4 h-4"/></button>
    </div>
    <div className="my-3 flex min-h-8 items-center justify-between gap-3"><div aria-hidden="true" className="w-10 h-7 rounded bg-amber-300 border border-amber-500 flex items-center justify-center"><div className="w-6 h-4 border border-amber-500 rounded-sm"/></div><BankLogo brand={getBankBranding(card.bankId)}/></div>
    <div><h3 className="text-xl font-semibold tracking-tight">{card.name}</h3><p className="text-sm font-mono tracking-widest font-medium mt-1">Thẻ: •••• •••• •••• {card.last4}</p></div>
    <div className="mt-3 pt-3 border-t border-slate-200"><span className="text-xs uppercase font-semibold block">Dư nợ hiện tại:</span><p className="text-xl font-semibold tracking-tight mt-0.5">Chưa xác nhận</p></div>
    <div className="mt-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between p-2.5 rounded-xl font-medium gap-1 border border-slate-300 text-slate-700"><span>Hạn mức: {formatVND(card.limit)}</span><span className="text-amber-600">Hạn trả: {card.dueDay?`Ngày ${card.dueDay}`:'Chưa xác nhận'}</span></div>
    <details className="mt-3"><summary className="cursor-pointer text-sm font-medium py-2">Chi tiết thẻ & cashback</summary><div className="space-y-3 text-sm mt-3">
      <p>Ngày chốt sao kê: {card.statementDay?`Ngày ${card.statementDay}`:'Chưa xác nhận'}</p><p>Cần trả kỳ này: Chưa có sao kê</p><p>{card.limitNote}</p>
      <div><h4 className="font-semibold">Cashback / ưu đãi</h4><p className="whitespace-pre-line">{card.cashback}</p></div><div><h4 className="font-semibold">Thanh toán tự động</h4><p>{card.autopay}</p></div><div><h4 className="font-semibold">Phí thường niên</h4><p>{card.annualFee}</p></div>
      <p className="text-xs text-slate-500">Chưa có dư nợ hiện tại nên chưa tính vào tổng nợ và chưa bật nhắc hạn. Thông tin ưu đãi theo ảnh đã gửi, chưa tự tính cashback.</p>
    </div></details>
    {activating === profileIdentity(card) ? <form className="mt-3 space-y-2" onSubmit={event => {
      event.preventDefault();
      const debt = new FormData(event.currentTarget).get('debt');
      try {
        activate(card, debt === null || debt === '' ? undefined : Number(debt));
        setActivating(null); setError(''); setNotice('Đã chuyển hồ sơ sang thẻ đang dùng. Bản hồ sơ cũ vẫn còn trong dữ liệu xuất.');
      } catch (reason) {setError(reason instanceof Error ? reason.message : 'Chưa chuyển được hồ sơ.');}
    }}>
      {profileWallet(card, wallets) ? <p className="text-xs">Gắn hồ sơ vào thẻ đã có, giữ số dư và giao dịch hiện tại.</p> :
        <label className="block text-xs font-semibold">Dư nợ ban đầu đã đối chiếu (VNĐ)
          <input type="number" name="debt" required min="0" step="1" className="mt-1 block w-full rounded-lg border bg-white p-2"/>
        </label>}
      <div className="flex flex-wrap gap-2">
        <button className="rounded-lg bg-primary-600 px-3 py-2 text-xs text-white">Xác nhận chuyển</button>
        <button type="button" className="px-3 py-2 text-xs" onClick={() => setActivating(null)}>Hủy</button>
      </div>
    </form> : <button type="button" disabled={!ready} className="mt-3 rounded-lg border px-3 py-2 text-sm font-semibold"
      onClick={() => setActivating(profileIdentity(card))}>Chuyển thành thẻ đang dùng</button>}
    {editing===profileIdentity(card)&&<CardProfileEditor card={card} onSave={value=>save(card,value)} onCancel={()=>setEditing(null)}/>}
  </article>);
  return <>{children(tiles, visible.length, controls)}</>;
}
