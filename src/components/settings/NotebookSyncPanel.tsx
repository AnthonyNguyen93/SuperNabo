'use client';
import React from 'react';
import {useNotebookCloud} from './useNotebookCloud';
export function NotebookSyncPanel({sync}: {sync:ReturnType<typeof useNotebookCloud>}) {
  return <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-3 text-sm">
    <span className="font-medium">Máy mua bán tự đồng bộ</span>
    <p role="status" className={`text-xs ${sync.status==='synced'?'text-emerald-700 dark:text-emerald-400':'text-slate-600 dark:text-slate-300'}`}>{sync.message||'Đang đọc bản lưu…'}</p>
    {sync.sandbox&&<p className="text-xs text-amber-700 dark:text-amber-300">Preview cách ly dữ liệu thật. Dữ liệu thử có thể mất khi server khởi động lại.</p>}
    {sync.status==='pending'&&<button type="button" onClick={sync.retry} className="text-xs underline min-h-11">Thử kết nối lại</button>}
    {sync.status==='conflict'&&<button type="button" onClick={sync.takeCloud} className="min-h-11 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm">Đã xuất JSON — lấy bản cloud</button>}
    <p className="text-xs text-slate-500 dark:text-slate-400">Tự cập nhật theo mã gia đình khi có mạng. Chỉ thao tác liên kết trên từng máy mới ghi vào Ví &amp; Thẻ.</p>
  </div>;
}
