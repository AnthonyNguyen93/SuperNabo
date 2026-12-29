'use client';

import { CompactVndTick } from '@/components/ui/CompactVndTick';

import { categoryDisplayName } from '@/lib/utils/memberPresentation';
import { budgetRate, budgetTotals, pocketSavingsLabel } from '@/lib/utils/reportMetrics';

import React, { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Member, TransactionType, Category, Transaction } from '@/types';
import { formatCompactVND, formatVND, getMemberLabel, formatDisplayDate } from '@/lib/utils/formatters';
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
import {
  TrendingUp,
  TrendingDown,
  PiggyBank,
  CreditCard,
  Users,
  PieChart as PieIcon,
  Target,
  AlertTriangle,
  CheckCircle,
  Edit3,
  X,
  Trash2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
} from 'lucide-react';
import { inTransactionHistory } from '@/lib/utils/transactionHistory';
import { groupTransactionsByMonthAndDay } from '@/lib/utils/groupTransactionsByDate';
import { inFinancialReport } from '@/lib/utils/financeFlows';
import { RETIRED_WALLET_IDS } from '@/lib/sync/merger';
import { WalletDialog } from '@/components/wallets/WalletDialog';
import { FlowScopeToggle } from '@/components/dashboard/FlowScopeToggle';
import { CashflowTrendChart } from '@/components/dashboard/CashflowTrendChart';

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

interface MonthlyReportViewProps {
  onEditTransaction?: (tx: Transaction) => void;
  onViewTransaction?: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
}

export const MonthlyReportView: React.FC<MonthlyReportViewProps> = ({ onEditTransaction, onViewTransaction, onDeleteTransaction }) => {
  const {
    transactions,
    wallets,
    categories,
    members,
    updateCategory,
    selectedMonth,
    selectedYear,
    getMonthlySummary,
    includeResale,
  } = useFinanceStore();
  const summary = getMonthlySummary(selectedYear, selectedMonth);

  const [editingBudgetCat, setEditingBudgetCat] = useState<Category | null>(null);
  const [historyWalletId, setHistoryWalletId] = useState('ALL');
  const [budgetAmountStr, setBudgetAmountStr] = useState<string>('');
  const [isBudgetExpanded, setIsBudgetExpanded] = useState(false);
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(true);
  const [reportDayExpanded, setReportDayExpanded] = useState<Record<string, boolean>>({});

  // 1. Phân bổ chi tiêu theo Danh mục trong tháng
  const categoryExpenseMap: Record<
    string,
    { id: string; name: string; amount: number; color: string; icon: string; budget: number }
  > = {};

  categories
    .filter((c) => c.type === 'EXPENSE')
    .forEach((cat) => {
      categoryExpenseMap[cat.id] = {
        id: cat.id,
        name: categoryDisplayName(cat, members) || cat.name,
        amount: 0,
        color: cat.color || '#94a3b8',
        icon: cat.icon || 'MoreHorizontal',
        budget: cat.monthlyBudget || 0,
      };
    });

  transactions.forEach((tx) => {
    try {
      const d = parseISO(tx.date);
      if (
        getMonth(d) + 1 === selectedMonth &&
        getYear(d) === selectedYear &&
        tx.type === TransactionType.EXPENSE && inFinancialReport(tx, includeResale)
      ) {
        const catId = tx.categoryId || 'cat-other-exp';
        if (!categoryExpenseMap[catId]) {
          const cat = categories.find((c) => c.id === catId);
          categoryExpenseMap[catId] = {
            id: catId,
            name: categoryDisplayName(cat, members) || 'Chi tiêu khác',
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

  const categoryExpenseList = Object.values(categoryExpenseMap).sort(
    (a, b) => b.amount - a.amount
  );

  const categoryPieData = categoryExpenseList
    .filter((item) => item.amount > 0)
    .map((item, idx) => ({
      name: item.name,
      value: item.amount,
      color: item.color || COLORS[idx % COLORS.length],
      icon: item.icon,
    }));

  // 2. Dữ liệu so sánh Thu - Chi qua các tháng gần đây
  const monthlyComparisonData = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(selectedYear, selectedMonth - 1 - (5 - index), 1);
    const month = date.getMonth() + 1;
    const s = getMonthlySummary(date.getFullYear(), month);
    return {
      month: `T${month}`, 'Thu Nhập': s.totalIncome, 'Chi Tiêu': s.totalExpense,
      'Tiết Kiệm': s.savingsContributions || 0,
    };
  });

  // 3. Tổng ngân sách tháng và tính toán cảnh báo
  const { spent: totalSpent, limit: totalMonthlyBudget, count: budgetedCount } = budgetTotals(categoryExpenseList);
  const budgetUtilizationRate = budgetRate(totalSpent, totalMonthlyBudget);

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
    <div className="space-y-4">
      <FlowScopeToggle />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="flat-card rounded-xl p-3.5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs">
          <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 block">
            Tổng thu nhập
          </span>
          <div className="text-base sm:text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {formatVND(summary.totalIncome)}
          </div>
        </div>

        <div className="flat-card rounded-xl p-3.5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs">
          <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 block">
            Tổng chi tiêu
          </span>
          <div className="text-base sm:text-lg font-bold text-rose-600 dark:text-rose-400 mt-1">
            {formatVND(summary.totalExpense)}
          </div>
          <span className="text-xs text-slate-600 dark:text-slate-400 block mt-1">
            Túi: {formatVND(summary.cashExpense ?? 0)} • Nợ thẻ: {formatVND(summary.creditExpense || 0)}
          </span>
        </div>

        <div className="flat-card rounded-xl p-3.5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs">
          <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 block">
            Dòng tiền túi
          </span>
          <div className="text-base sm:text-lg font-bold mt-1">
            {formatVND(summary.cashFlowNet ?? (summary.totalIncome - (summary.cashExpense ?? 0)))}
          </div>
          <span className="text-xs text-slate-600 dark:text-slate-400 block mt-1">
            Chưa trừ nợ thẻ (trả kỳ sau)
          </span>
        </div>

        <div className="flat-card rounded-xl p-3.5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs">
          <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 block">
            Tỷ lệ tích lũy túi
          </span>
          <div className="text-base sm:text-lg font-bold text-amber-700 dark:text-amber-400 mt-1">
            {pocketSavingsLabel(summary.totalIncome, summary.cashFlowNet ?? 0)}
          </div>
          <span className="text-xs text-slate-600 dark:text-slate-400 block mt-1">
            Dựa trên dòng tiền túi
          </span>
        </div>
      </div>

      {/* 2. Biểu đồ sóng dòng tiền tích lũy 6 tháng */}
      <CashflowTrendChart isClickable={false} />

      {/* 3. Phân bổ chi tiêu theo Danh mục (Pie Chart) */}
      <div className="flat-card rounded-2xl p-4 sm:p-5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs">
        <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
          Cơ cấu chi tiêu tháng {selectedMonth}/{selectedYear}
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-300 mb-3">
          Tỷ trọng các danh mục chi tiêu trong gia đình
        </p>

        {categoryPieData.length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-sm">
            Chưa có dữ liệu chi tiêu trong tháng này.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            {/* Pie Chart Container */}
            <div className="h-56 w-full flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {categoryPieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number) => [formatVND(value), 'Số tiền']}
                    contentStyle={{
                      backgroundColor: '#0f172a',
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
                const percent =
                  summary.totalExpense > 0 ? (item.value / summary.totalExpense) * 100 : 0;
                return (
                  <div
                    key={item.name}
                    className="flex items-center justify-between text-xs sm:text-sm p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800"
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {item.name}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {formatVND(item.value)}
                      </span>
                      <span className="text-xs text-slate-400 ml-1.5 font-medium">
                        ({percent.toFixed(1)}%)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 4. Biểu đồ cột so sánh Thu - Chi - Tiết Kiệm (Bar Chart) */}
      <div className="flat-card rounded-2xl p-4 sm:p-5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs">
        <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
          Thu, chi và tiết kiệm trong 6 tháng
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-300 mb-3">
          Cột Tiết Kiệm là số tiền nạp ròng vào Quỹ tiết kiệm chung trong tháng (nạp − rút).
        </p>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={monthlyComparisonData}
              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" opacity={0.15} vertical={false} />
              <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} tickLine={false} />
              <YAxis
                stroke="#94a3b8"
                fontSize={10}
                tick={<CompactVndTick />}
                tickLine={false}
              />
              <Tooltip
                formatter={(value: number) => [formatVND(value)]}
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderRadius: '12px',
                  border: 'none',
                  color: '#fff',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
              <Bar dataKey="Thu Nhập" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Chi Tiêu" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Tiết Kiệm" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 5. Phân tích Chi Tiêu Theo Thành Viên */}
      <div className="flat-card rounded-2xl p-4 sm:p-5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs">
        <div className="flex items-center space-x-2 mb-3">
          <Users className="w-5 h-5 text-primary-600 dark:text-primary-400" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Phân Bổ Chi Tiêu Theo Thành Viên ({members.length})
          </h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {members.map((mem) => {
            const expense = summary.memberExpenses?.[mem.id] || 0;
            const pct =
              summary.totalExpense > 0
                ? ((expense / summary.totalExpense) * 100).toFixed(1)
                : '0';
            return (
              <div
                key={mem.id}
                className="p-3 sm:p-3.5 rounded-xl border text-center transition-all"
                style={{
                  backgroundColor: mem.color ? `${mem.color}10` : '#2563eb10',
                  borderColor: mem.color ? `${mem.color}30` : '#2563eb30',
                }}
              >
                <div className="flex items-center justify-center space-x-1.5">
                  <span className="text-sm">{mem.avatar || '👤'}</span>
                  <span
                    className="text-xs sm:text-sm font-semibold truncate"
                    style={{ color: mem.color || '#2563eb' }}
                  >
                    {mem.name}
                  </span>
                </div>
                <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-1">
                  {formatVND(expense)}
                </div>
                <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                  {pct}% tổng chi
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 6. HẠN MỨC NGÂN SÁCH (Mặc định thu gọn - Đặt xuống dưới trước Lịch Sử Giao Dịch) */}
      <div className="flat-card rounded-2xl p-4 sm:p-5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs">
        <button
          type="button"
          aria-expanded={isBudgetExpanded}
          onClick={() => setIsBudgetExpanded(!isBudgetExpanded)}
          className="w-full min-h-11 flex items-center justify-between text-left cursor-pointer"
        >
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary-50 dark:bg-primary-950/50 text-primary-600 dark:text-primary-400 border border-primary-200 dark:border-primary-800 flex items-center justify-center shrink-0">
              <Target className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Hạn mức ngân sách tháng {selectedMonth}/{selectedYear}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium" title={totalMonthlyBudget > 0 ? `${formatVND(totalSpent)} / ${formatVND(totalMonthlyBudget)}` : undefined}>
                {totalMonthlyBudget > 0
                  ? `${budgetedCount} danh mục đã đặt hạn mức · ${formatCompactVND(totalSpent)} / ${formatCompactVND(totalMonthlyBudget)}`
                  : `Chưa đặt hạn mức • Chạm để ${isBudgetExpanded ? 'thu gọn' : 'cài đặt'}`}
              </p>
            </div>
          </div>

          <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0 border border-slate-200 dark:border-slate-700">
            {isBudgetExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </button>

        {/* Nội dung hạn mức ngân sách khi mở rộng */}
        {isBudgetExpanded && (
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3.5 animate-fade-in">
            {/* Total Budget Progress Bar */}
            {totalMonthlyBudget > 0 && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="flex justify-between items-center text-xs sm:text-sm mb-1.5">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Chi trong các danh mục có hạn mức
                  </span>
                  <span
                    className={`font-bold ${
                      budgetUtilizationRate >= 100
                        ? 'text-rose-600'
                        : budgetUtilizationRate >= 80
                        ? 'text-amber-600'
                        : 'text-emerald-600'
                    }`}
                  >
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
              {categoryExpenseList.map((item) => {
                const catObj = categories.find((c) => c.id === item.id);
                const budget = item.budget || 0;
                const hasBudget = budget > 0;
                const rate = budgetRate(item.amount, budget);
                const isOverspent = hasBudget && item.amount > budget;

                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col space-y-1.5 shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center space-x-2.5 min-w-0">
                        <div
                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${item.color}20`, color: item.color }}
                        >
                          <CategoryIcon name={item.icon} className="w-3.5 h-3.5" />
                        </div>
                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {item.name}
                        </span>
                      </div>

                      <div className="flex items-center space-x-1.5 shrink-0">
                        <div className="text-right">
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-100 block">
                            {formatVND(item.amount)}
                          </span>
                          <span className="text-xs text-slate-400 font-medium" title={hasBudget ? formatVND(budget) : undefined}>
                            {hasBudget
                              ? `Hạn mức: ${formatCompactVND(budget)}`
                              : 'Chưa đặt hạn mức'}
                          </span>
                        </div>

                        <button
                          type="button"
                          aria-label={`Đặt hạn mức ngân sách cho ${item.name}`}
                          onClick={() => catObj && handleOpenBudgetModal(catObj)}
                          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl text-slate-500 hover:text-primary-600 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
                          title="Đặt hạn mức ngân sách"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Progress bar if budget exists */}
                    {hasBudget && (
                      <div>
                        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isOverspent
                                ? 'bg-rose-500'
                                : rate >= 80
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${Math.min(100, rate)}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                          <span>Đã dùng {rate.toFixed(0)}%</span>
                          {isOverspent && (
                            <span className="text-rose-500 font-bold">
                              Vượt {formatVND(item.amount - budget)}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 7. Lịch Sử Giao Dịch Chi Tiết Trong Tháng */}
      <div className="flat-card rounded-2xl p-4 sm:p-5 border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs space-y-3">
        <button
          type="button"
          onClick={() => setIsHistoryExpanded((prev) => !prev)}
          aria-expanded={isHistoryExpanded}
          className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-primary-50 dark:bg-primary-950/50 text-primary-600 dark:text-primary-400 border border-primary-200 dark:border-primary-800 flex items-center justify-center shrink-0">
              <PieIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Lịch sử giao dịch tháng {selectedMonth}/{selectedYear}
              </h3>
              <p className="text-xs text-slate-500">
                Chia theo ngày trong tháng — bấm để thu gọn hoặc mở rộng
              </p>
            </div>
          </div>
          <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
            {isHistoryExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {isHistoryExpanded && (
          <>
            <label className="mb-3 flex flex-wrap items-center gap-2 text-sm">Lọc theo ví
              <select value={historyWalletId} onChange={event => setHistoryWalletId(event.target.value)}
                className="min-w-0 max-w-full min-h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white px-3 py-2 text-sm dark:bg-slate-800">
                <option value="ALL">Tất cả ví và thẻ</option>
                {wallets.filter(wallet => !RETIRED_WALLET_IDS.includes(wallet.id)).map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
              </select>
            </label>

            {/* Transaction List for Selected Month (Grouped by Day) */}
            {(() => {
              const monthTxs = transactions.filter((tx) => {
                try {
                  const d = parseISO(tx.date);
                  return d.getMonth() + 1 === selectedMonth && d.getFullYear() === selectedYear &&
                    inTransactionHistory(tx, includeResale) &&
                    (historyWalletId === 'ALL' || tx.walletId === historyWalletId || tx.toWalletId === historyWalletId);
                } catch (e) {
                  return false;
                }
              });

              if (monthTxs.length === 0) {
                return (
                  <div className="py-8 text-center text-slate-400">
                    <p className="text-sm font-semibold">
                      Chưa có giao dịch nào trong Tháng {selectedMonth}/{selectedYear}
                    </p>
                    <p className="text-xs mt-1">Các giao dịch phát sinh sẽ được hiển thị chi tiết tại đây.</p>
                  </div>
                );
              }

              const dayGroups = groupTransactionsByMonthAndDay(monthTxs, includeResale).flatMap((m) => m.days);

              return (
                <div className="space-y-2">
                  {dayGroups.map((dayGroup, dayIndex) => {
                    const dayOpen = dayGroup.dayKey in reportDayExpanded ? reportDayExpanded[dayGroup.dayKey] : dayIndex < 2;
                    return (
                      <div
                        key={dayGroup.dayKey}
                        className="rounded-xl border border-slate-200 dark:border-slate-700/80 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setReportDayExpanded((prev) => ({ ...prev, [dayGroup.dayKey]: !dayOpen }))}
                          aria-expanded={dayOpen}
                          className="w-full min-h-[44px] px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-slate-50/90 dark:bg-slate-800/60 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {dayOpen ? (
                              <ChevronDown className="w-4 h-4 text-primary-600 dark:text-primary-400 shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                              {dayGroup.label}
                            </span>
                            <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              {dayGroup.transactions.length} GD
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs font-bold">
                            {dayGroup.income > 0 && (
                              <span className="text-emerald-600 dark:text-emerald-400">+{formatVND(dayGroup.income)}</span>
                            )}
                            {dayGroup.expense > 0 && (
                              <span className="text-rose-600 dark:text-rose-400">−{formatVND(dayGroup.expense)}</span>
                            )}
                          </div>
                        </button>

                        {dayOpen && (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800 px-2.5">
                            {dayGroup.transactions.map((tx) => {
                              const category = categories.find((c) => c.id === tx.categoryId);
                              const isExpense = tx.type === TransactionType.EXPENSE;
                              const isIncome = tx.type === TransactionType.INCOME;
                              const isTransfer = tx.type === TransactionType.TRANSFER;
                              const isFund = Boolean(tx.fundOnly);
                              const fundIn = tx.fundFlow === 'IN';
                              const rowTitle = isFund
                                ? (fundIn ? 'Nạp vào Quỹ tiết kiệm chung' : 'Rút từ Quỹ tiết kiệm chung')
                                : isTransfer
                                ? 'Chuyển tiền / Trả nợ'
                                : categoryDisplayName(category, members) || 'Chi tiêu khác';

                              return (
                                <div
                                  key={tx.id}
                                  className="py-3 flex items-center justify-between gap-2.5 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 rounded-xl px-1 -mx-1 transition-colors"
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => onViewTransaction?.(tx)}
                                  onKeyDown={(e) => {
                                    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                                      e.preventDefault();
                                      onViewTransaction?.(tx);
                                    }
                                  }}
                                >
                                  <div className="flex items-start space-x-2.5 min-w-0 flex-1">
                                    <div
                                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                                      style={{
                                        backgroundColor: isFund ? '#0d948820' : category?.color ? `${category.color}20` : '#2563eb20',
                                        color: isFund ? '#0d9488' : category?.color || '#2563eb',
                                      }}
                                    >
                                      {isFund ? (
                                        <PiggyBank className="w-4 h-4" />
                                      ) : (
                                        <CategoryIcon name={category?.icon || 'MoreHorizontal'} className="w-4 h-4" />
                                      )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-start justify-between gap-2">
                                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-snug line-clamp-2 min-w-0">
                                          {rowTitle}
                                        </span>
                                        <span
                                          className={`text-sm font-bold shrink-0 whitespace-nowrap ${
                                            isFund
                                              ? (fundIn ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400')
                                              : isIncome
                                              ? 'text-emerald-600 dark:text-emerald-400'
                                              : isExpense
                                              ? 'text-rose-600 dark:text-rose-400'
                                              : 'text-primary-600 dark:text-primary-400'
                                          }`}
                                        >
                                          {isFund
                                            ? (fundIn ? `+${formatVND(tx.amount)}` : `−${formatVND(tx.amount)}`)
                                            : isTransfer
                                            ? formatVND(tx.amount)
                                            : isExpense
                                            ? `−${formatVND(tx.amount)}`
                                            : `+${formatVND(tx.amount)}`}
                                        </span>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1 text-xs text-slate-500 dark:text-slate-400">
                                        <span className="text-[11px] px-1.5 py-0.5 rounded-md font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                          {getMemberLabel(tx.member, members).name}
                                        </span>
                                        <span className="truncate min-w-0">
                                          {tx.note || (isFund ? 'Quỹ tiết kiệm chung' : 'Không có ghi chú')} • {formatDisplayDate(tx.date)}
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  {!tx.phoneTradeId && !tx.phoneTradeRole && <div className="hidden sm:flex items-center space-x-1 shrink-0">
                                    {onEditTransaction && (
                                      <button
                                        type="button"
                                        aria-label="Sửa giao dịch"
                                        onClick={(e) => { e.stopPropagation(); onEditTransaction(tx); }}
                                        className="w-11 h-11 rounded-xl text-slate-500 hover:text-primary-600 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                                        title="Sửa giao dịch"
                                      >
                                        <Edit3 className="w-4 h-4" />
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      aria-label="Xóa giao dịch"
                                      onClick={(e) => { e.stopPropagation(); onDeleteTransaction(tx.id); }}
                                      className="w-11 h-11 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                                      title="Xóa giao dịch"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </>
        )}
      </div>

      {/* Modal Cài Đặt Hạn Mức Ngân Sách */}
      {editingBudgetCat && (
        <WalletDialog title={`Ngân Sách: ${editingBudgetCat.name}`} onClose={() => setEditingBudgetCat(null)}>
          <form onSubmit={handleSaveBudget} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Hạn mức chi tiêu tháng (VND)
              </label>
              <input
                type="number"
                placeholder="VD: 5000000 (0 để hủy hạn mức)"
                value={budgetAmountStr}
                onChange={(e) => setBudgetAmountStr(e.target.value)}
                className="w-full min-h-11 px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
              />
            </div>

            <div className="flex space-x-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditingBudgetCat(null)}
                className="flex-1 min-h-11 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-semibold hover:bg-slate-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="flex-1 min-h-11 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-bold shadow-xs active:scale-95 transition-all cursor-pointer"
              >
                Lưu Ngân Sách
              </button>
            </div>
          </form>
        </WalletDialog>
      )}
    </div>
  );
};
