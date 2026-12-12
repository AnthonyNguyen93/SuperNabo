'use client';

import { dueCountdownLabel } from '@/lib/utils/calendar';

import React from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Wallet, WalletType } from '@/types';
import { calculateCreditCardCycle, formatVND, getBestCreditCardForToday } from '@/lib/utils/formatters';
import { creditCapacity } from '@/lib/utils/creditInsights';
import { CreditCard, AlertCircle, ArrowRight, Lightbulb, ChevronRight, Sparkles } from 'lucide-react';

interface CreditCardWidgetProps {
  onPayCard: (cardId: string) => void;
  onSelectCardForDetail?: (wallet: Wallet) => void;
}

export const CreditCardWidget: React.FC<CreditCardWidgetProps> = ({ onPayCard, onSelectCardForDetail }) => {
  const { wallets, transactions } = useFinanceStore();
  const creditWallets = wallets.filter((w) => w.type === WalletType.CREDIT && !w.isArchived);
  const bestCardRec = getBestCreditCardForToday(wallets, undefined, transactions);

  if (creditWallets.length === 0) return null;

  return (
    <div className="space-y-3">
      {/* 1. Header Widget */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <CreditCard className="w-4 h-4 text-primary-500" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            Theo Dõi Thẻ Tín Dụng & Sao Kê
          </h3>
        </div>
        <span className="text-[11px] font-medium text-slate-400">
          {creditWallets.length} thẻ đang quản lý
        </span>
      </div>

      {/* 2. Banner Gợi Ý Quẹt Thẻ Tối Ưu Hôm Nay */}
      {bestCardRec && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelectCardForDetail && onSelectCardForDetail(bestCardRec.bestCard)}
          onKeyDown={(e) => {
            if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onSelectCardForDetail?.(bestCardRec.bestCard);
            }
          }}
          className="relative overflow-hidden rounded-2xl p-3.5 bg-gradient-to-r from-primary-500/15 via-primary-300/30 to-primary-500/15 backdrop-blur-xl border border-primary-300/50 dark:border-primary-700/60 shadow-md flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-all group"
        >
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-primary-500/15 text-primary-600 dark:text-primary-300 flex items-center justify-center shrink-0 border border-primary-300/50 dark:border-primary-700/60">
              <Lightbulb className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-1.5 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Hôm nay nên quẹt:
                </span>
                <span className="text-xs font-black text-primary-700 dark:text-primary-300 truncate">
                  {bestCardRec.bestCard.name}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                ✨ Miễn lãi tối đa <strong className="text-emerald-600 dark:text-emerald-400">{bestCardRec.daysFree} ngày</strong>
                {bestCardRec.hasAmountOwed
                  ? ` (hạn trả: ${bestCardRec.dueDateFormatted})`
                  : bestCardRec.debtAlert
                    ? ` · ⚠️ ${bestCardRec.debtAlert.cardName} còn nợ ${formatVND(bestCardRec.debtAlert.amount)}, hạn trả ${bestCardRec.debtAlert.dueDateFormatted}`
                    : ' · Không có khoản phải trả'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-1.5 shrink-0">
            <span className="hidden text-[10px] font-bold px-2 py-1 rounded-lg bg-white/40 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border border-white/20 shadow-2xs backdrop-blur-md">
              {bestCardRec.reason}
            </span>
            <ChevronRight className="w-4 h-4 text-primary-500 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </div>
      )}

      {/* 3. Danh Sách Thẻ Tín Dụng Grid */}
      <div className="grid grid-cols-1 gap-3">
        {creditWallets.map((wallet) => {
          const cycle = calculateCreditCardCycle(wallet, undefined, wallets);
          const capacity = creditCapacity(wallet, wallets);
          // Thẻ chưa cấu hình ngày chốt/trả vẫn phải hiện: dùng hạn mức và dư nợ
          // từ creditCapacity thay vì ẩn cả thẻ (VIB, VPBank MC, MB MC từng bị ẩn).
          const creditLimit = cycle?.creditLimit ?? capacity.limit;
          const currentDebt = cycle?.currentDebt ?? Math.max(0, -wallet.balance);
          const availableLimit = cycle?.availableLimit ?? capacity.available;

          const utilizationRate = creditLimit > 0 ? (currentDebt / creditLimit) * 100 : 0;
          const isHighUtilization = utilizationRate > 70;
          const isBestCard = bestCardRec?.bestCard.id === wallet.id;

          return (
            <div
              key={wallet.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectCardForDetail && onSelectCardForDetail(wallet)}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onSelectCardForDetail?.(wallet);
                }
              }}
              className={`glass-card rounded-2xl p-4 transition-all duration-200 relative overflow-hidden cursor-pointer group active:scale-[0.98] ${
                cycle?.isUrgent
                  ? 'border-rose-500/40 bg-rose-500/10 shadow-lg shadow-rose-500/10'
                  : isBestCard
                  ? 'border-primary-500/40 bg-primary-500/10'
                  : 'border-slate-200 dark:border-slate-700 hover:border-primary-500/40'
              }`}
            >
              {/* Header Thẻ */}
              <div className="flex items-start justify-between">
                <div className="flex items-center space-x-2.5">
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-xs shrink-0 group-hover:scale-105 transition-transform"
                    style={{ backgroundColor: wallet.color || '#2563eb' }}
                  >
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center space-x-1.5">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-primary-600 transition-colors">
                        {wallet.name}
                      </h4>
                      {isBestCard && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-primary-500/15 text-primary-700 dark:text-primary-300 border border-primary-300/50 dark:border-primary-700/60">
                          Tối ưu
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      {creditLimit > 0 ? <>Hạn mức: <span className="font-semibold">{formatVND(creditLimit)}</span></> : 'Chưa nhập hạn mức'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPayCard(wallet.id);
                  }}
                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-white/20 hover:bg-white/30 text-slate-800 dark:text-slate-200 border border-white/20 backdrop-blur-md transition-all active:scale-95 cursor-pointer"
                >
                  Trả nợ
                </button>
              </div>

              {/* Dư nợ & Tiến độ */}
              <div className="mt-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Dư nợ hiện tại</span>
                  <span className="text-sm font-black text-rose-600 dark:text-rose-400">
                    {formatVND(currentDebt)}
                  </span>
                </div>

                <div className="mt-1.5 h-1.5 w-full bg-slate-200/60 dark:bg-slate-800/60 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      isHighUtilization ? 'bg-rose-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(utilizationRate, 100)}%` }}
                  />
                </div>
              </div>

              {/* Footer hạn thanh toán */}
              <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                <span>Khả dụng: <strong className="text-emerald-600 dark:text-emerald-400 font-bold">{formatVND(availableLimit)}</strong></span>
                <span className={cycle?.hasAmountOwed && cycle?.isUrgent ? 'text-rose-500 font-bold' : ''}>
                  {!cycle ? 'Chưa cấu hình ngày chốt/trả' : cycle.hasAmountOwed ? `Hạn trả ngày ${cycle.dueDay} (${dueCountdownLabel(cycle.daysUntilDue)})` : 'Không có khoản phải trả'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
