'use client';

import { CreditCard, Lightbulb, ChevronRight } from 'lucide-react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Wallet, WalletType } from '@/types';
import { dueCountdownLabel } from '@/lib/utils/calendar';
import { calculateCreditCardCycle, formatVND, getBestCreditCardForToday } from '@/lib/utils/formatters';
import { creditCapacity } from '@/lib/utils/creditInsights';

interface CreditCardWidgetProps {
  onPayCard: (cardId: string) => void;
  onSelectCardForDetail?: (wallet: Wallet) => void;
}

export function CreditCardWidget({ onPayCard, onSelectCardForDetail }: CreditCardWidgetProps) {
  const { wallets, transactions } = useFinanceStore();
  const cards = wallets.filter(w => w.type === WalletType.CREDIT && !w.isArchived)
    .map(wallet => {
      const cycle = calculateCreditCardCycle(wallet, undefined, wallets);
      return { wallet, cycle, order: cycle?.hasAmountOwed ? cycle.daysUntilDue : Infinity };
    }).sort((a, b) => a.order - b.order);
  const best = getBestCreditCardForToday(wallets, undefined, transactions);

  if (!cards.length) return <p className="text-sm">Chưa có thẻ tín dụng.</p>;

  return (
    <div>
      {best && (
        <button type="button" onClick={() => onSelectCardForDetail?.(best.bestCard)}
          className="mb-1 flex w-full items-center gap-2 rounded-xl bg-primary-50 p-3 text-left text-xs text-primary-800 dark:bg-primary-950 dark:text-primary-200">
          <Lightbulb size={19} className="shrink-0" />
          <span className="min-w-0 flex-1">
            <strong className="block text-sm">Gợi ý hôm nay · {best.bestCard.name}</strong>
            Miễn lãi tối đa {best.daysFree} ngày
            {best.hasAmountOwed ? ` · Hạn trả ${best.dueDateFormatted}`
              : best.debtAlert ? ` · ${best.debtAlert.cardName} còn nợ ${formatVND(best.debtAlert.amount)}, hạn ${best.debtAlert.dueDateFormatted}`
              : ' · Không có khoản phải trả'}
          </span>
          <ChevronRight size={16} />
        </button>
      )}
      <div className="divide-y divide-slate-200 dark:divide-slate-700">
        {cards.map(({ wallet, cycle }) => {
          const capacity = creditCapacity(wallet, wallets);
          const currentDebt = cycle?.currentDebt ?? Math.max(0, -wallet.balance);
          const utilization = capacity.limit ? capacity.debt / capacity.limit * 100 : 0;
          return (
            <article key={wallet.id} className="relative py-4">
              <div className="flex items-center gap-2">
                <CreditCard className="shrink-0" style={{ color: wallet.color }} size={21} />
                <button type="button" onClick={() => onSelectCardForDetail?.(wallet)}
                  className="min-h-11 min-w-0 flex-1 text-left after:absolute after:inset-0">
                  <strong className="block text-sm">{wallet.name}</strong>
                  <span className={`block text-xs ${cycle?.hasAmountOwed && cycle.daysUntilDue <= 3 ? 'font-bold text-rose-700 dark:text-rose-300' : 'text-slate-600 dark:text-slate-400'}`}>
                    {!cycle ? 'Chưa cấu hình ngày chốt/trả' : cycle.hasAmountOwed
                      ? `Hạn ${cycle.dueDateFormatted} · ${dueCountdownLabel(cycle.daysUntilDue)}` : 'Không có khoản phải trả'}
                  </span>
                </button>
                <button type="button" aria-label={`Trả nợ ${wallet.name}`} onClick={() => onPayCard(wallet.id)}
                  className="relative min-h-11 shrink-0 rounded-xl border border-primary-200 px-3 text-xs font-bold text-primary-700 hover:bg-primary-50 dark:border-primary-800 dark:text-primary-300 dark:hover:bg-primary-950">
                  Trả nợ
                </button>
              </div>
              <div className="mt-2 flex flex-wrap justify-between gap-1 text-sm">
                <span>Dư nợ thẻ</span><strong>{formatVND(currentDebt)}</strong>
              </div>
              {capacity.limit > 0 ? <>
                <div className="my-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                  <div className={`h-full rounded-full ${utilization > 70 ? 'bg-rose-500' : 'bg-primary-500'}`}
                    style={{ width: `${Math.min(utilization, 100)}%` }} />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {capacity.group ? 'Hạn mức chung' : 'Hạn mức'} còn {formatVND(capacity.available)} / {formatVND(capacity.limit)}
                </p>
              </> : <p className="text-xs">Chưa nhập hạn mức</p>}
              {capacity.inconsistent && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">Các thẻ khai báo hạn mức chung khác nhau. Đang dùng mức thấp nhất.</p>}
            </article>
          );
        })}
      </div>
    </div>
  );
}
