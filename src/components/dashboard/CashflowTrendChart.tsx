'use client';

import React from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND, formatCompactVND } from '@/lib/utils/formatters';
import { TrendingUp, TrendingDown, ArrowRight, Activity } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

interface CashflowTrendChartProps {
  onNavigateToReports?: () => void;
  isClickable?: boolean;
  className?: string;
}

export const CashflowTrendChart: React.FC<CashflowTrendChartProps> = ({
  onNavigateToReports,
  isClickable = true,
  className = '',
}) => {
  const { getMonthlySummary, selectedMonth, selectedYear } = useFinanceStore();

  // Lấy dữ liệu dòng tiền 6 tháng gần nhất (tính đến tháng đang chọn)
  const chartData = [5, 4, 3, 2, 1, 0]
    .map((offset) => {
      let m = selectedMonth - offset;
      let y = selectedYear;
      if (m <= 0) {
        m += 12;
        y -= 1;
      }
      const s = getMonthlySummary(y, m);
      const net = s.totalIncome === 0 ? (s.cashFlowNet ?? 0) : s.netSavings;

      return {
        monthKey: `T${m}`,
        monthNum: m,
        year: y,
        'Dòng Tiền Tích Lũy': net,
        totalIncome: s.totalIncome,
        totalExpense: s.totalExpense,
        isCurrent: m === selectedMonth && y === selectedYear,
      };
    });

  const currentMonthData = chartData[chartData.length - 1];
  const prevMonthData = chartData[chartData.length - 2];

  const currentNet = currentMonthData?.['Dòng Tiền Tích Lũy'] ?? 0;
  const prevNet = prevMonthData?.['Dòng Tiền Tích Lũy'] ?? 0;

  const diff = currentNet - prevNet;
  const isGrowing = diff >= 0;

  // Tính tỷ lệ tăng trưởng
  const growthPercent =
    prevNet !== 0
      ? Math.abs(Math.round((diff / Math.abs(prevNet)) * 100))
      : currentNet > 0
      ? 100
      : 0;

  const handleClick = () => {
    if (isClickable && onNavigateToReports) {
      onNavigateToReports();
    }
  };

  return (
    <div
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onClick={handleClick}
      className={`flat-card rounded-2xl p-4 sm:p-5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 transition-all shadow-xs ${
        isClickable ? 'hover:border-indigo-500 active:scale-[0.99] cursor-pointer' : ''
      } ${className}`}
    >
      {/* Header: Xu hướng dòng tiền & Mũi tên tăng trưởng */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center space-x-1.5">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Xu Hướng Dòng Tiền 6 Tháng
              </span>
              {isClickable && (
                <span className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold flex items-center">
                  (Chi tiết <ArrowRight className="w-3 h-3 ml-0.5" />)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Biểu đồ sóng tích lũy qua từng tháng
            </p>
          </div>
        </div>

        {/* Badge Mũi Tên Xu Hướng */}
        <div
          className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 border ${
            isGrowing
              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800'
          }`}
        >
          {isGrowing ? (
            <>
              <TrendingUp className="w-3.5 h-3.5" />
              <span>+{growthPercent}% (Đi lên)</span>
            </>
          ) : (
            <>
              <TrendingDown className="w-3.5 h-3.5" />
              <span>-{growthPercent}% (Đi xuống)</span>
            </>
          )}
        </div>
      </div>

      {/* Biểu Đồ Sóng (AreaChart with Smooth Curve) */}
      <div className="h-36 sm:h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="cashflowWaveGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis
              dataKey="monthKey"
              tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }}
              axisLine={{ stroke: '#cbd5e1' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 10, fill: '#64748b', fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(val) => formatCompactVND(val)}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const data = payload[0].payload;
                  return (
                    <div className="bg-slate-900 text-white text-xs rounded-xl p-2.5 shadow-lg border border-slate-700">
                      <p className="font-bold text-indigo-300 mb-1">
                        Tháng {data.monthNum}/{data.year}
                      </p>
                      <p className="font-semibold text-emerald-400">
                        Tích lũy: {formatVND(data['Dòng Tiền Tích Lũy'])}
                      </p>
                      <p className="text-[11px] text-slate-300 mt-0.5">
                        Thu: {formatVND(data.totalIncome)} • Chi: {formatVND(data.totalExpense)}
                      </p>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Area
              type="monotone"
              dataKey="Dòng Tiền Tích Lũy"
              stroke="#4f46e5"
              strokeWidth={2.5}
              fillOpacity={1}
              fill="url(#cashflowWaveGradient)"
              dot={{ r: 3, fill: '#4f46e5', strokeWidth: 1, stroke: '#ffffff' }}
              activeDot={{ r: 5, fill: '#4f46e5', stroke: '#ffffff', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Footer Chú Thích Nhỏ */}
      <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
        <span>T{selectedMonth}: <strong>{formatVND(currentNet)}</strong></span>
        <span>So với tháng trước: <strong className={isGrowing ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>{diff >= 0 ? `+${formatVND(diff)}` : formatVND(diff)}</strong></span>
      </div>
    </div>
  );
};
