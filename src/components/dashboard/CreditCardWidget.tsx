'use client';

import React from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Wallet, WalletType } from '@/types';
import { calculateCreditCardCycle, formatVND, getBestCreditCardForToday } from '@/lib/utils/formatters';
import { CreditCard, AlertCircle, ArrowRight, Lightbulb, ChevronRight } from 'lucide-react';

interface CreditCardWidgetProps {
  onPayCard: (cardId: string) => void;
  onSelectCardForDetail?: (wallet: Wallet) => void;
}

export const CreditCardWidget: React.FC<CreditCardWidgetProps> = ({ onPayCard, onSelectCardForDetail }) => {
  const { wallets } = useFinanceStore();
  const creditWallets = wallets.filter((w) => w.type === WalletType.CREDIT && !w.isArchived);
  const bestCardRec = getBestCreditCardForToday(wallets);

  if (creditWallets.length === 0) return null;

  return (
    <div className="space-y-3">
      {/* 1. Header Widget */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <CreditCard className="w-4 h-4 text-indigo-500" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            Theo Dõi Thẻ Tín Dụng & Sao Kê
          </h3>
        </div>
        <span className="text-[11px] font-medium text-slate-400">
          {creditWallets.length} thẻ kích hoạt • Bấm để xem chi tiết
        </span>
      </div>

      {/* 2. Banner Gợi Ý Quẹt Thẻ Tối Ưu Hôm Nay */}
      {bestCardRec && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelectCardForDetail && onSelectCardForDetail(bestCardRec.bestCard)}
          className="relative overflow-hidden rounded-2xl p-3.5 bg-gradient-to-r from-amber-500/10 via-indigo-500/10 to-purple-500/10 border border-amber-500/30 dark:border-amber-400/20 shadow-sm flex items-center justify-between gap-3 cursor-pointer hover:border-amber-500/50 active:scale-[0.99] transition-all group"
        >
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Lightbulb className="w-4 h-4 fill-amber-500/30" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-1.5 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Hôm nay nên quẹt:
                </span>
                <span className="text-xs font-extrabold text-amber-600 dark:text-amber-400 truncate">
                  {bestCardRec.bestCard.name}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                🎉 Miễn lãi tối đa <strong className="text-indigo-600 dark:text-indigo-400">{bestCardRec.daysFree} ngày</strong> (hạn trả: {bestCardRec.dueDateFormatted})
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-1.5 shrink-0">
            <span className="hidden sm:inline text-[10px] font-bold px-2 py-1 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shadow-2xs">
              {bestCardRec.reason}
            </span>
            <ChevronRight className="w-4 h-4 text-amber-500 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </div>
      )}

      {/* 3. Danh Sách Thẻ Tín Dụng & Paylater Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {creditWallets.map((wallet) => {
          const cycle = calculateCreditCardCycle(wallet);
          if (!cycle) return null;

          const utilizationRate = cycle.creditLimit > 0 ? (cycle.currentDebt / cycle.creditLimit) * 100 : 0;
          const isHighUtilization = utilizationRate > 70;
          const isBestCard = bestCardRec?.bestCard.id === wallet.id;

          return (
            <div
              key={wallet.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectCardForDetail && onSelectCardForDetail(wallet)}
              className={`glass-card rounded-2xl p-4 border transition-all duration-200 relative overflow-hidden cursor-pointer group active:scale-[0.98] ${
                cycle.isUrgent
                  ? 'border-rose-500/60 bg-rose-500/5 dark:bg-rose-950/20 shadow-md shadow-rose-500/10'
                  : isBestCard
                  ? 'border-indigo-500/50 bg-indigo-500/5 dark:bg-indigo-950/20 hover:border-indigo-500'
                  : 'border-slate-200/80 dark:border-slate-800 hover:border-indigo-500/50'
              }`}
            >
              {/* Header Thẻ */}
              <div className="flex items-start justify-between">
                <div className="flex items-center space-x-2.5">
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-sm shrink-0 group-hover:scale-105 transition-transform"
                    style={{ backgroundColor: wallet.color || '#6366f1' }}
                  >
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center space-x-1.5">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {wallet.name}
                      </h4>
                      {isBestCard && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-500 border border-amber-400/30">
                          Tối ưu
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Hạn mức: <span className="font-semibold">{formatVND(cycle.creditLimit)}</span>
                    </p>
                  </div>
                </div>

                {/* Badge đếm ngược ngày đến hạn */}
                <div
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center space-x-1 ${
                    cycle.isUrgent
                      ? 'bg-rose-500 text-white animate-pulse'
                      : cycle.daysUntilDue <= 7
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cycle.isUrgent && <AlertCircle className="w-3 h-3 mr-0.5" />}
                  <span>Hạn trả: còn {cycle.daysUntilDue} ngày</span>
                </div>
              </div>

              {/* Dư nợ & Tiến độ hạn mức */}
              <div className="mt-3.5">
                <div className="flex justify-between items-baseline">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                    Dư nợ hiện tại (Bấm xem lịch sử):
                  </span>
                  <span className={`text-base font-extrabold tracking-tight ${cycle.currentDebt > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                    {formatVND(cycle.currentDebt)}
                  </span>
                </div>

                {/* Progress bar sử dụng hạn mức */}
                <div className="mt-1.5">
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isHighUtilization
                          ? 'bg-rose-500'
                          : utilizationRate > 40
                          ? 'bg-amber-500'
                          : 'bg-indigo-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, utilizationRate))}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                    <span>Đã dùng {utilizationRate.toFixed(0)}%</span>
                    <span>Còn lại: {formatVND(cycle.availableLimit)}</span>
                  </div>
                </div>
              </div>

              {/* Thông tin chu kỳ & Nút Trả nợ thẻ */}
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                <div className="text-[10px] text-slate-500 dark:text-slate-400 space-y-0.5">
                  <div>Chốt sao kê: Ngày {cycle.statementDay} (còn {cycle.daysUntilStatement} ngày)</div>
                  <div>Hạn thanh toán: Ngày {cycle.dueDay} ({cycle.dueDateFormatted})</div>
                </div>

                {cycle.currentDebt > 0 ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPayCard(wallet.id);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs font-semibold shadow-sm transition-all flex items-center space-x-1 cursor-pointer"
                  >
                    <span>Trả nợ thẻ</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <span className="text-[11px] font-bold text-emerald-500 bg-emerald-500/10 px-2.5 py-1 rounded-xl">
                    Đã thanh toán đủ
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
