import type { ManualMailboxResult } from '@/lib/utils/manualGmailReconcile';

const statusLabels = {
  complete: 'Đã quét', partial: 'Chưa quét hết', error: 'Lỗi quét', unconfigured: 'Chưa cấu hình',
};

export function GmailScanDetails({ mailboxes }: { mailboxes: ManualMailboxResult[] }) {
  if (!mailboxes.length) return null;
  return <ul className="space-y-2 text-sm">
    {mailboxes.map(box => <li key={box.slot} className="border-t border-slate-200 pt-2 dark:border-slate-700">
      <span className="font-semibold">Gmail {box.slot} · {statusLabels[box.status]}</span>
      <p className="text-xs leading-5">
        Đọc {box.checked} thư · Lưu {box.added} · Khớp {box.matched} · Cần xem {box.needsReview}
      </p>
      {Boolean(box.alreadyProcessed) && <p className="text-xs">{box.alreadyProcessed} thư đã xử lý trước đó.</p>}
    </li>)}
  </ul>;
}
