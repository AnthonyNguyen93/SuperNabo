'use client';

import React, { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Member, TransactionType, Category } from '@/types';
import { formatCompactVND, formatVND } from '@/lib/utils/formatters';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import { parseISO, getMonth, getYear } from 'date-fns';
import { TrendingUp, TrendingDown, PiggyBank, CreditCard, Users, PieChart as PieIcon, Target, AlertTriangle, CheckCircle, Edit3, X } from 'lucide-react';

const COLORS = [
  '#f97316', // orange
  '#10b981', // emerald
  '#ec4899', // pink
  '#3b82f6', // blue
  '#eab308', // yellow
  '#ef4444', // red
  '#8b5cf6', // purple
  '#14b8a6', // teal
  '#64748b', // slate
];

export const MonthlyReportView: React.FC = () => {
  const { transactions, categories, updateCategory, selectedMonth, selectedYear, getMonthlySummary } = useFinanceStore();
  const summary = getMonthlySummary(selectedYear, selectedMonth);

  const [editingBudgetCat, setEditingBudgetCat] = useState<Category | null>(null);
  const [budgetAmountStr, setBudgetAmountStr] = useState<string>('');

  // 1. Phân bổ chi tiêu theo Danh mục trong tháng
  const categoryExpenseMap: Record<string, { id: string; name: string; amount: number; color: string; icon: string; budget: number }> = {};

  // Khởi tạo các danh mục chi tiêu
  categories.filter(c => c.type === 'EXPENSE').forEach(cat => {
    categoryExpenseMap[cat.id] = {
      id: cat.id,
      name: cat.name,
      amount: 0,
      color: cat.color || '#94a3b8',
      icon: cat.icon || 'MoreHorizontal',
      budget: cat.monthlyBudget || 0,
    };
  });

  transactions.forEach((tx) => {
    try {
      const d = parseISO(tx.date);
      if (getMonth(d) + 1 === selectedMonth && getYear(d) === selectedYear && tx.type === TransactionType.EXPENSE) {
        const catId = tx.categoryId || 'cat-other-exp';
        if (!categoryExpenseMap[catId]) {
          const cat = categories.find((c) => c.id === catId);
          categoryExpenseMap[catId] = {
            id: catId,
            name: cat?.name || 'Chi tiêu khác',
            amount: 0,
            color: cat?.color || '#94a3b8',
            icon: cat?.icon || 'MoreHorizontal',
            budget: cat?.monthlyBudget || 0,
          };
        }
        categoryExpenseMap[catId].amount += tx.amount;
      }
    } catch (e) {}
  });

  const categoryExpenseList = Object.values(categoryExpenseMap).sort((a, b) => b.amount - a.amount);

  const categoryPieData = categoryExpenseList
    .filter(item => item.amount > 0)
    .map((item, idx) => ({
      name: item.name,
      value: item.amount,
      color: item.color || COLORS[idx % COLORS.length],
      icon: item.icon,
    }));

  // 2. Dữ liệu so sánh Thu - Chi qua các tháng gần đây
  const monthlyComparisonData = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    .filter((m) => m <= selectedMonth)
    .slice(-6)
    .map((m) => {
      const s = getMonthlySummary(selectedYear, m);
      return {
        month: `T${m}`,
        'Thu Nhập': s.totalIncome,
        'Chi Tiêu': s.totalExpense,
        'Tiết Kiệm': Math.max(0, s.netSavings),
      };
    });

  // 3. Tổng ngân sách tháng và tính toán cảnh báo
  const totalMonthlyBudget = categories
    .filter(c => c.type === 'EXPENSE')
    .reduce((sum, c) => sum + (c.monthlyBudget || 0), 0);

  const totalSpent = summary.totalExpense;
  const budgetUtilizationRate = totalMonthlyBudget > 0 ? (totalSpent / totalMonthlyBudget) * 100 : 0;

  const handleOpenBudgetModal = (cat: Category) => {
    setEditingBudgetCat(cat);
    setBudgetAmountStr(cat.monthlyBudget ? cat.monthlyBudget.toString() : '');
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBudgetCat) return;

    const budgetNum = parseFloat(budgetAmountStr) || 0;
    updateCategory(editingBudgetCat.id, {
      monthlyBudget: budgetNum > 0 ? budgetNum : undefined,
    });

    setEditingBudgetCat(null);
  };

  return (
    <div className="space-y-5">
      {/* 1. Overview Metric Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="glass-card rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Tổng Thu Nhập</span>
          <div className="text-base sm:text-lg font-extrabold text-emerald-500 mt-1">
            {formatVND(summary.totalIncome)}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Tổng Chi Tiêu</span>
          <div className="text-base sm:text-lg font-extrabold text-rose-500 mt-1">
            {formatVND(summary.totalExpense)}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Tiết Kiệm Ròng</span>
          <div className="text-base sm:text-lg font-extrabold text-indigo-500 mt-1">
            {formatVND(summary.netSavings)}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Tỷ Lệ Tiết Kiệm</span>
          <div className="text-base sm:text-lg font-extrabold text-amber-500 mt-1">
            {summary.savingsRate.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* 2. QUẢN LÝ HẠN MỨC NGÂN SÁCH & CẢNH BÁO BỘI CHI (Budgeting Alert Engine) */}
      <div className="glass-card rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2">
            <Target className="w-4 h-4 text-indigo-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Hạn Mức Ngân Sách Tháng {selectedMonth}/{selectedYear}
            </h3>
          </div>
          <span className="text-[11px] font-medium text-slate-400">
            {totalMonthlyBudget > 0 ? `${formatCompactVND(totalSpent)} / ${formatCompactVND(totalMonthlyBudget)}` : 'Chưa đặt ngân sách'}
          </span>
        </div>

        {/* Total Budget Progress Bar */}
        {totalMonthlyBudget > 0 && (
          <div className="mb-4 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
            <div className="flex justify-between items-center text-xs mb-1.5">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Tiến độ chi tiêu tổng ngân sách:
              </span>
              <span className={`font-bold ${budgetUtilizationRate >= 100 ? 'text-rose-500' : budgetUtilizationRate >= 80 ? 'text-amber-500' : 'text-emerald-500'}`}>
                {budgetUtilizationRate.toFixed(1)}% ({formatVND(totalSpent)})
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  budgetUtilizationRate >= 100
                    ? 'bg-rose-500'
                    : budgetUtilizationRate >= 80
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, budgetUtilizationRate))}%` }}
              />
            </div>
          </div>
        )}

        {/* Category Budget Cards */}
        <div className="space-y-2.5">
          {categoryExpenseList.slice(0, 6).map((item) => {
            const catObj = categories.find(c => c.id === item.id);
            const budget = item.budget || 0;
            const hasBudget = budget > 0;
            const rate = hasBudget ? (item.amount / budget) * 100 : 0;
            const isOverspent = hasBudget && item.amount > budget;

            return (
              <div
                key={item.id}
                className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex flex-col space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 min-w-0">
                    <div
                      className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${item.color}20`, color: item.color }}
                    >
                      <CategoryIcon name={item.icon} className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                      {item.name}
                    </span>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    <div className="text-right">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100 block">
                        {formatVND(item.amount)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {hasBudget ? `Hạn mức: ${formatCompactVND(budget)}` : 'Chưa đặt hạn mức'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => catObj && handleOpenBudgetModal(catObj)}
                      className="p-1 rounded-lg text-slate-400 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
                      title="Đặt hạn mức ngân sách"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Progress bar if budget exists */}
                {hasBudget && (
                  <div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isOverspent ? 'bg-rose-500' : rate >= 80 ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, rate)}%` }}
                      />
                    </div>
                    {isOverspent && (
                      <div className="flex items-center space-x-1 text-[9px] text-rose-500 font-bold mt-1">
                        <AlertTriangle className="w-3 h-3" />
                        <span>Vượt ngân sách {formatVND(item.amount - budget)}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Biểu đồ tròn Cơ cấu Chi tiêu (Donut Chart) */}
      <div className="glass-card rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className="flex items-center space-x-2 mb-2">
          <PieIcon className="w-4 h-4 text-indigo-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Cơ Cấu Chi Tiêu Theo Danh Mục
          </h3>
        </div>
        <p className="text-[11px] text-slate-500 mb-4">
          Tỷ trọng phân bổ các khoản chi trong tháng {selectedMonth}/{selectedYear}
        </p>

        {categoryPieData.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Chưa có khoản chi tiêu nào được ghi nhận trong tháng này.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            {/* Chart Graphic */}
            <div className="h-56 w-full flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryPieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {categoryPieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: number) => [formatVND(val), 'Chi tiêu']}
                    contentStyle={{
                      backgroundColor: '#1e293b',
                      borderRadius: '12px',
                      border: 'none',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Legends Breakdown List */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {categoryPieData.map((item) => {
                const percent = summary.totalExpense > 0 ? (item.value / summary.totalExpense) * 100 : 0;
                return (
                  <div
                    key={item.name}
                    className="flex items-center justify-between text-xs p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60"
                  >
                    <div className="flex items-center space-x-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {item.name}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-bold text-slate-900 dark:text-slate-100">{formatVND(item.value)}</span>
                      <span className="text-[10px] text-slate-400 ml-1.5">({percent.toFixed(1)}%)</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 4. Biểu đồ cột so sánh Thu - Chi - Tiết Kiệm (Bar Chart) */}
      <div className="glass-card rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
          Xu Hướng Tài Chính Các Tháng Gần Đây
        </h3>
        <p className="text-[11px] text-slate-500 mb-4">
          So sánh tương quan giữa Thu nhập, Chi tiêu thực tế và Tiết kiệm
        </p>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyComparisonData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.15} vertical={false} />
              <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} tickLine={false} />
              <YAxis stroke="#94a3b8" fontSize={10} tickFormatter={(v) => formatCompactVND(v)} tickLine={false} />
              <Tooltip
                formatter={(value: number) => [formatVND(value)]}
                contentStyle={{
                  backgroundColor: '#1e293b',
                  borderRadius: '12px',
                  border: 'none',
                  color: '#fff',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
              <Bar dataKey="Thu Nhập" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Chi Tiêu" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Tiết Kiệm" fill="#6366f1" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 5. Phân tích Chi Tiêu: Chồng vs Vợ Yêu vs Gia đình */}
      <div className="glass-card rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className="flex items-center space-x-2 mb-3">
          <Users className="w-4 h-4 text-indigo-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Phân Bổ Chi Tiêu Giữa 2 Vợ Chồng
          </h3>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {/* Chồng */}
          <div className="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/40 text-center">
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">👨 Chồng</span>
            <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white mt-1">
              {formatVND(summary.husbandExpense)}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              {summary.totalExpense > 0 ? ((summary.husbandExpense / summary.totalExpense) * 100).toFixed(1) : 0}% tổng chi
            </div>
          </div>

          {/* Vợ Yêu */}
          <div className="p-3.5 rounded-2xl bg-pink-50/70 dark:bg-pink-950/30 border border-pink-200 dark:border-pink-800/40 text-center">
            <span className="text-xs font-bold text-pink-600 dark:text-pink-400">👩 Vợ Yêu</span>
            <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white mt-1">
              {formatVND(summary.wifeExpense)}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              {summary.totalExpense > 0 ? ((summary.wifeExpense / summary.totalExpense) * 100).toFixed(1) : 0}% tổng chi
            </div>
          </div>

          {/* Cả nhà */}
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 text-center">
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">👨‍👩‍👧 Chung</span>
            <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white mt-1">
              {formatVND(summary.familyExpense)}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              {summary.totalExpense > 0 ? ((summary.familyExpense / summary.totalExpense) * 100).toFixed(1) : 0}% tổng chi
            </div>
          </div>
        </div>
      </div>

      {/* 6. Lịch Sử Giao Dịch Chi Tiết Trong Tháng */}
      <div className="glass-card rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <PieIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Lịch Sử Giao Dịch Tháng {selectedMonth}/{selectedYear}
              </h3>
              <p className="text-[11px] text-slate-400">
                Toàn bộ các khoản thu, chi và chuyển khoản phát sinh trong tháng
              </p>
            </div>
          </div>
        </div>

        {/* Transaction List for Selected Month */}
        {(() => {
          const monthTxs = transactions.filter((tx) => {
            try {
              const d = parseISO(tx.date);
              return d.getMonth() + 1 === selectedMonth && d.getFullYear() === selectedYear;
            } catch (e) {
              return false;
            }
          });

          if (monthTxs.length === 0) {
            return (
              <div className="py-10 text-center text-slate-400">
                <p className="text-xs font-semibold">Chưa có giao dịch nào trong Tháng {selectedMonth}/{selectedYear}</p>
                <p className="text-[11px] mt-1">Các giao dịch phát sinh sẽ được hiển thị chi tiết tại đây.</p>
              </div>
            );
          }

          return (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 space-y-1 max-h-96 overflow-y-auto pr-1">
              {monthTxs.map((tx) => {
                const category = categories.find((c) => c.id === tx.categoryId);
                const isExpense = tx.type === TransactionType.EXPENSE;
                const isIncome = tx.type === TransactionType.INCOME;
                const isTransfer = tx.type === TransactionType.TRANSFER;

                return (
                  <div key={tx.id} className="py-2.5 flex items-center justify-between">
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-2xs"
                        style={{
                          backgroundColor: category?.color ? `${category.color}20` : '#3b82f620',
                          color: category?.color || '#3b82f6',
                        }}
                      >
                        <CategoryIcon name={category?.icon || 'MoreHorizontal'} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center space-x-1.5">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                            {isTransfer ? 'Chuyển tiền / Trả nợ thẻ' : category?.name || 'Chi tiêu khác'}
                          </span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded font-medium bg-slate-100 dark:bg-slate-800 text-slate-500">
                            {tx.member === Member.HUSBAND ? 'Chồng' : tx.member === Member.WIFE ? 'Vợ Yêu' : 'Chung'}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 truncate">
                          {tx.note || tx.date} • {tx.date.substring(0, 10)}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 ml-3">
                      <span
                        className={`text-xs font-bold block ${
                          isIncome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isExpense
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-indigo-600 dark:text-indigo-400'
                        }`}
                      >
                        {isIncome ? `+${formatVND(tx.amount)}` : `-${formatVND(tx.amount)}`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>

      {/* Modal Đặt Hạn Mức Ngân Sách */}
      {editingBudgetCat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 animate-slide-up">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Đặt Hạn Mức Ngân Sách
              </h3>
              <button
                onClick={() => setEditingBudgetCat(null)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBudget} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Danh mục: <span className="font-extrabold text-indigo-600">{editingBudgetCat.name}</span>
                </label>
                <div className="relative mt-2">
                  <input
                    type="number"
                    placeholder="VD: 5000000"
                    value={budgetAmountStr}
                    onChange={(e) => setBudgetAmountStr(e.target.value)}
                    className="w-full pl-4 pr-12 py-2.5 text-base font-bold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-slate-900 dark:text-white"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    VNĐ
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Nhập số tiền tối đa bạn muốn chi tiêu cho danh mục này mỗi tháng.
                </p>
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingBudgetCat(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-200 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-500/20 active:scale-95 transition-all cursor-pointer"
                >
                  Lưu Hạn Mức
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
