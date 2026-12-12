'use client';

import { useFinanceStore } from '@/store/useFinanceStore';
import { cashbackTagLabel, creditCapacity, creditProgress } from '@/lib/utils/creditInsights';
import { formatDisplayDate, formatVND } from '@/lib/utils/formatters';
import type { Wallet } from '@/types';

export function CreditProgressView({ wallet, details = false, compact = false }: { wallet: Wallet; details?: boolean; compact?: boolean }) {
  const wallets = useFinanceStore(state => state.wallets);
  const transactions = useFinanceStore(state => state.transactions);
  const capacity = creditCapacity(wallet, wallets);
  const progress = creditProgress(wallet, transactions);
  const number = new Intl.NumberFormat('vi-VN');
  const rewardText = (amount: number, unit: string) => unit === 'VND' ? formatVND(amount) : `${number.format(amount)} Shopee Xu`;
  return <div className="min-w-0 space-y-2 rounded-xl border border-slate-300 bg-white p-3 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
    {/* Chế độ gọn (danh sách Ví & Thẻ): hạn mức chung đã có ở dòng cuối thẻ, dòng
        "chưa cấu hình cashback" lặp trên mọi thẻ nên ẩn ở đây; chi tiết thẻ vẫn hiện đủ. */}
    {!compact && capacity.group && <p className="break-words">Hạn mức chung <strong>{capacity.group}</strong> · Còn <span className="whitespace-nowrap">{formatVND(capacity.groupAvailable)}</span> / <span className="whitespace-nowrap">{formatVND(capacity.limit)}</span></p>}
    {capacity.inconsistent && <p role="status" className="text-amber-700 dark:text-amber-300">Mức nhóm chưa đồng nhất. Đang tính theo mức thấp nhất đã nhập.</p>}
    {wallet.creditDetails?.autoDebitMode === 'MINIMUM' && <p className="rounded-lg bg-amber-100 px-2 py-1 font-bold text-amber-900">Trích nợ tối thiểu · Nhớ trả đủ sao kê trước hạn</p>}
    <p>Doanh số kỳ sao kê <strong>{progress.cycle ? formatVND(progress.spend) : 'Chưa có ngày chốt'}</strong></p>
    {progress.rewards.map(({ rule, reward, remainingSpend }, index) => (
      <div key={index} className="space-y-1 border-t border-slate-200 pt-2 dark:border-slate-700">
        <p className="break-words font-semibold">{rule.applicableTags.map(cashbackTagLabel).join(', ')} · {rule.capPeriod === 'STATEMENT_CYCLE' ? 'Kỳ sao kê' : 'Tháng dương lịch'}</p>
        <p>{progress.cycle ? `${formatVND(progress.spend)} / ${formatVND(rule.minCycleSpend)}` : 'Cần cấu hình ngày chốt sao kê'}
          {remainingSpend ? ` · Còn thiếu ${formatVND(remainingSpend)}` : ''}</p>
        <progress aria-label="Tiến độ doanh số" className="block h-2 w-full accent-primary-600" max={Math.max(1, rule.minCycleSpend)}
          value={rule.minCycleSpend ? Math.min(progress.spend, rule.minCycleSpend) : 1}/>
        <p>Cashback dự kiến: <strong>{rewardText(reward, rule.rewardUnit)} / {rewardText(rule.capAmount, rule.rewardUnit)}</strong></p>
        <progress aria-label={`Tiến độ cashback ${rule.rewardUnit}`} className="block h-2 w-full accent-primary-600" max={rule.capAmount} value={reward}/>
      </div>
    ))}
    {!compact && !progress.rewards.length && <p>Chưa cấu hình quy tắc cashback.</p>}
    {details && <dl className="grid grid-cols-2 gap-1">
      <dt>Dư nợ đã chốt</dt><dd>{progress.statementBalance === undefined ? 'Chưa cập nhật' : formatVND(progress.statementBalance)}</dd>
      <dt>Chưa lên sao kê</dt><dd>{progress.unbilledBalance === undefined ? 'Chưa cập nhật' : formatVND(progress.unbilledBalance)}</dd>
      {wallet.creditDetails?.annualFeeWaiverTarget !== undefined && <>
        <dt>Mốc miễn phí thường niên</dt><dd>{formatVND(progress.annualSpend)} / {formatVND(wallet.creditDetails.annualFeeWaiverTarget)} {wallet.creditDetails.annualFeeMilestoneDate && `· ${formatDisplayDate(wallet.creditDetails.annualFeeMilestoneDate)}`}</dd>
      </>}
      {wallet.creditDetails?.annualFeeNote && <><dt>Ghi chú phí</dt><dd className="whitespace-pre-wrap break-words">{wallet.creditDetails.annualFeeNote}</dd></>}
    </dl>}
  </div>;
}
