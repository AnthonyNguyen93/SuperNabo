'use client';

import { CompactVndTick } from '@/components/ui/CompactVndTick';

import React, { useId } from 'react';
import { cashflowTrend } from '@/lib/utils/cashflowTrend';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatVND } from '@/lib/utils/formatters';
import { TrendingUp, TrendingDown } from 'lucide-react';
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
  // Chưa có giao dịch nào trong 6 tháng: ẩn biểu đồ trống (trục Y 0–4đ không
  // có thông tin) và chỉ hiện 1 dòng gọn.
  const isEmpty = chartData.every(month => month.totalIncome === 0 && month.totalExpense === 0);
  const badgeStyle = direction === 'up'
    ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300'
    : direction === 'down'
    ? 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950 dark:text-rose-300'
    : 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300';

  const handleClick = () => {
    if (isClickable && onNavigateToReports) {
      onNavigateToReports();
    }
  };

  if (isEmpty) {
    return (
      <div
        role={isClickable ? 'button' : undefined}
        tabIndex={isClickable ? 0 : undefined}
        onClick={handleClick}
        className={`flat-card rounded-2xl p-4 sm:p-5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 transition-all shadow-xs ${
          isClickable ? 'hover:border-amber-500 active:scale-[0.99] cursor-pointer' : ''
        } ${className}`}
      >
        <span className="text-sm font-bold text-slate-900 dark:text-white block">
          Xu Hướng Dòng Tiền Tích Lũy
        </span>
        <p className="text-xs text-slate-500 dark:text-slate-400 font-normal mt-0.5">
          Chưa có giao dịch trong 6 tháng gần nhất nên chưa vẽ được xu hướng.
        </p>
      </div>
    );
  }

  return (
    <div
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onClick={handleClick}
      className={`flat-card rounded-2xl p-4 sm:p-5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 transition-all shadow-xs ${
        isClickable ? 'hover:border-amber-500 active:scale-[0.99] cursor-pointer' : ''
      } ${className}`}
    >
      {/* Header: Tiêu đề & Mũi tên tăng trưởng */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div>
          <span className="text-sm font-bold text-slate-900 dark:text-white block">
            Xu Hướng Dòng Tiền Tích Lũy
          </span>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-normal mt-0.5">
            Tổng thu nhập - Tổng chi tiêu tích lũy qua từng tháng
          </p>
        </div>

        {/* Badge Mũi Tên Xu Hướng */}
        <div
          className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold shrink-0 border ${badgeStyle}`}
        >
          {direction === 'up' && <TrendingUp className="w-3.5 h-3.5" aria-label="Tăng" />}
          {direction === 'down' && <TrendingDown className="w-3.5 h-3.5" aria-label="Giảm" />}
          <span>{label}</span>
        </div>
      </div>

      {/* Biểu Đồ Sóng Màu Vàng (Golden AreaChart with Smooth Wave) */}
      <div className="h-36 sm:h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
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
              tick={<CompactVndTick />}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const data = payload[0].payload;
                  return (
                    <div className="bg-slate-900 text-white text-xs rounded-xl p-2.5 shadow-lg border border-slate-700">
                      <p className="font-bold text-amber-300 mb-1">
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
              stroke="#f59e0b"
              strokeWidth={2.5}
              fillOpacity={1}
              fill={`url(#${gradientId})`}
              isAnimationActive={false}
              dot={{ r: 3.5, fill: '#f59e0b', strokeWidth: 1.5, stroke: '#ffffff' }}
              activeDot={{ r: 5.5, fill: '#d97706', stroke: '#ffffff', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Footer Chú Thích Nhỏ */}
      <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-normal">
        <span>T{selectedMonth}: <strong className="font-semibold text-slate-800 dark:text-slate-200">{formatVND(currentNet)}</strong></span>
        <span>So với tháng trước: <strong className="font-semibold">{formatVND(difference, true)}</strong></span>
      </div>
    </div>
  );
};
