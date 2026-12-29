'use client';

import { CompactVndTick } from '@/components/ui/CompactVndTick';

import React, { useId } from 'react';
import { cashflowTrend } from '@/lib/utils/cashflowTrend';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND } from '@/lib/utils/formatters';
import { TrendingUp, TrendingDown, ChevronRight } from 'lucide-react';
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
      const net = s.netSavings; // Thu nhập - Chi tiêu thực tế trong tháng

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

  const { difference, direction, label } = cashflowTrend(currentNet, prevNet);
  const gradientId = useId();
  // Chưa có giao dịch nào trong 6 tháng: ẩn hẳn khối biểu đồ, không để
  // khung trống + dòng chú thích chiếm chỗ trên trang Tổng quan.
  const isEmpty = chartData.every(month => month.totalIncome === 0 && month.totalExpense === 0);
  const badgeStyle = direction === 'up'
    ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300'
    : direction === 'down'
    ? 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950 dark:text-rose-300'
    : 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300';

  if (isEmpty) return null;

  return (
    <div className={`${isClickable ? 'mt-4 border-t border-slate-200 pt-3 dark:border-slate-700' : 'flat-card p-4 sm:p-5'} ${className}`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Thu trừ chi · 6 tháng</h3>
          <p className="mt-0.5 text-lg font-bold tracking-tight">{formatVND(currentNet)}</p>
        </div>
        <span title={label} className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold ${badgeStyle}`}>
          {direction === 'up' && <TrendingUp size={15} aria-label="Tăng" />}
          {direction === 'down' && <TrendingDown size={15} aria-label="Giảm" />}
          {label.split(' (')[0]}
        </span>
      </div>
      <div className="h-32 sm:h-40 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.35} />
                <stop offset="95%" stopColor="var(--primary)" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="monthKey"
              tick={{ fontSize: 11, fill: 'var(--muted)', fontWeight: 600 }}
              axisLine={{ stroke: 'var(--border)' }}
              tickLine={false}
            />
            <YAxis
              tick={<CompactVndTick />}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const data = payload[0].payload;
                  return (
                    <div className="max-w-[220px] bg-slate-900 text-white text-xs rounded-xl p-2.5 shadow-lg border border-slate-700">
                      <p className="font-bold text-blue-300 mb-1">
                        Tháng {data.monthNum}/{data.year}
                      </p>
                      <p className="font-semibold text-emerald-400">
                        Thu trừ chi: {formatVND(data['Dòng Tiền Tích Lũy'])}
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
              stroke="var(--primary)"
              strokeWidth={2.5}
              fillOpacity={1}
              fill={`url(#${gradientId})`}
              isAnimationActive={false}
              dot={{ r: 3.5, fill: 'var(--primary)', strokeWidth: 1.5, stroke: '#ffffff' }}
              activeDot={{ r: 5.5, fill: 'var(--primary)', stroke: '#ffffff', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-slate-600 dark:text-slate-300">
        <span>So với tháng trước <strong>{formatVND(difference, true)}</strong></span>
        {isClickable && onNavigateToReports && (
          <button type="button" className="flex min-h-11 items-center gap-1 font-bold text-primary-700 dark:text-primary-300" onClick={onNavigateToReports}>
            Xem báo cáo <ChevronRight size={15} />
          </button>
        )}
      </div>
    </div>
  );
};
