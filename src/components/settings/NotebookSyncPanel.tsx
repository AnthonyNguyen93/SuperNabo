'use client';
import React,{useState} from 'react';
import {useNotebookCloud} from './useNotebookCloud';
export function NotebookSyncPanel({sync}: {sync:ReturnType<typeof useNotebookCloud>}) {
  const [password,setPassword] = useState(''),[busy,setBusy] = useState(false);
  async function submit(event:React.FormEvent) {
    event.preventDefault();setBusy(true);
    try {if (await sync.login(password)) setPassword('');} finally {setBusy(false);}
  }
  return <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-3 text-sm">
    <div className="flex flex-wrap justify-between items-center gap-2"><span className="font-medium">Đồng bộ hồ sơ thẻ & Sổ máy</span>{sync.authenticated&&<button type="button" onClick={sync.logout} className="text-xs underline min-h-10">Đăng xuất đồng bộ</button>}</div>
    <p role="status" className={`text-xs ${sync.status==='synced'?'text-emerald-700 dark:text-emerald-400':'text-slate-600 dark:text-slate-300'}`}>{sync.message||'Đang đọc bản lưu…'}</p>
    {sync.sandbox&&<p className="text-xs text-amber-700">Preview cách ly dữ liệu thật. Mật khẩu thử: preview-only. Dữ liệu thử có thể mất khi server khởi động lại.</p>}
    {!sync.authenticated&&sync.status!=='loading'&&sync.status!=='locked'&&<form onSubmit={submit} className="flex flex-wrap gap-2 items-end"><label className="flex-1 min-w-40 text-xs">Mật khẩu chung<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} maxLength={128} required className="block w-full bg-transparent border rounded-xl px-3 py-2 mt-1 text-sm"/></label><button disabled={busy} className="border rounded-xl px-3 py-2 min-h-10 text-sm disabled:opacity-50">{busy?'Đang mở…':'Mở đồng bộ'}</button></form>}
    {sync.authenticated&&sync.status!=='conflict'&&<button type="button" onClick={sync.retry} className="text-xs underline min-h-10">Đồng bộ ngay</button>}
    {sync.status==='conflict'&&<button type="button" onClick={sync.takeCloud} className="border rounded-xl px-3 py-2 text-sm">Đã xuất JSON — lấy bản cloud</button>}
    <p className="text-xs text-slate-500">Lưu riêng theo mã gia đình. Không tạo giao dịch hay thay đổi số dư ví. Phiên được nhớ 30 ngày; mật khẩu không lưu trong trình duyệt.</p>
  </div>;
}

