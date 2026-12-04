'use client';

import React, { useState } from 'react';
import { inFinancialReport, transactionFlow } from '@/lib/utils/financeFlows';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Member, Transaction, TransactionType } from '@/types';
import { formatDisplayDate, formatVND, getMemberLabel } from '@/lib/utils/formatters';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { ArrowRightLeft, Search, Trash2, Sparkles, PlusCircle, Calendar as CalendarIcon, List, Users, Flame, Edit3 } from 'lucide-react';
import { parseISO, getMonth, getYear, getDate, getDaysInMonth, startOfMonth, getDay } from 'date-fns';

interface RecentTransactionsProps {
  onOpenAddModal: () => void;
  onEditTransaction?: (tx: Transaction) => void;
}

export const RecentTransactions: React.FC<RecentTransactionsProps> = ({ onOpenAddModal, onEditTransaction }) => {
  const {
    transactions,
    categories,
    wallets,
    members,
    deleteTransaction,
    selectedMonth,
    selectedYear,
    includeResale,
  } = useFinanceStore();

  const [filterType, setFilterType] = useState<string>('ALL');
  const [filterMember, setFilterMember] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'LIST' | 'CALENDAR'>('LIST');
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const filteredTransactions = transactions.filter((tx) => {
    try {
      const d = parseISO(tx.date);
      const txMonth = getMonth(d) + 1;
      const txYear = getYear(d);
      const txDay = getDate(d);

      if (txMonth !== selectedMonth || txYear !== selectedYear || (transactionFlow(tx) !== 'INTERNAL' && !inFinancialReport(tx, includeResale))) {
        return false;
      }

      if (selectedDay !== null && txDay !== selectedDay) {
        return false;
      }

      if (filterType !== 'ALL' && tx.type !== filterType) {
        return false;
      }

      if (filterMember !== 'ALL' && tx.member !== filterMember) {
        return false;
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const cat = categories.find((c) => c.id === tx.categoryId);
        const matchNote = tx.note?.toLowerCase().includes(query);
        const matchCat = cat?.name.toLowerCase().includes(query);
        const matchAmount = tx.amount.toString().includes(query);
        return matchNote || matchCat || matchAmount;
      }

      return true;
    } catch (e) {
      return false;
    }
  }).sort((a, b) => {
    // 1. So sánh ngày giao dịch (chỉ lấy YYYY-MM-DD, bỏ hẳn giờ phút để không bị nhảy loạn)
    const dayA = a.date ? a.date.slice(0, 10) : '';
    const dayB = b.date ? b.date.slice(0, 10) : '';
    if (dayB !== dayA) {
      return dayB.localeCompare(dayA);
    }
    // 2. Nếu cùng một ngày: Giao dịch nào tạo sau / gần nhất (createdAt) xuất hiện ở ĐẦU DANH SÁCH!
    const createdA = new Date(a.createdAt || a.date).getTime();
    const createdB = new Date(b.createdAt || b.date).getTime();
    return createdB - createdA;
  });

  const daysInCurrentMonth = getDaysInMonth(new Date(selectedYear, selectedMonth - 1, 1));
  const firstDayOfMonth = getDay(startOfMonth(new Date(selectedYear, selectedMonth - 1, 1)));
  const startDayOffset = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1;

  const dailyStats: Record<number, { income: number; expense: number; count: number; transactions: Transaction[] }> = {};
  for (let i = 1; i <= daysInCurrentMonth; i++) {
    dailyStats[i] = { income: 0, expense: 0, count: 0, transactions: [] };
  }

  transactions.forEach((tx) => {
    try {
      if (transactionFlow(tx) !== 'INTERNAL' && !inFinancialReport(tx, includeResale)) return;
      const d = parseISO(tx.date);
      if (getMonth(d) + 1 === selectedMonth && getYear(d) === selectedYear) {
        const day = getDate(d);
        if (dailyStats[day]) {
          if (inFinancialReport(tx, includeResale) && tx.type === TransactionType.EXPENSE) dailyStats[day].expense += tx.amount;
          if (inFinancialReport(tx, includeResale) && tx.type === TransactionType.INCOME) dailyStats[day].income += tx.amount;
          dailyStats[day].count += 1;
          dailyStats[day].transactions.push(tx);
        }
      }
    } catch (e) {}
  });

  return (
    <div className="space-y-4">
      {/* 1. Header & View Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-2.5">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Lịch Sử Giao Dịch
          </h3>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
            {filteredTransactions.length} GD
          </span>
          {selectedDay !== null && (
            <button
              onClick={() => setSelectedDay(null)}
              className="min-h-[30px] text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-indigo-100 text-indigo-700 hover:bg-indigo-200 flex items-center space-x-1 cursor-pointer"
            >
              <span>Ngày {selectedDay} ✕</span>
            </button>
          )}
        </div>

        {/* View Mode Toggle: List vs Calendar */}
        <div className="flex items-center space-x-1 bg-slate-200 dark:bg-slate-800 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => { setViewMode('LIST'); setSelectedDay(null); }}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center space-x-1.5 transition-all cursor-pointer ${
              viewMode === 'LIST'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <List className="w-4 h-4" />
            <span>Danh sách</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('CALENDAR')}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center space-x-1.5 transition-all cursor-pointer ${
              viewMode === 'CALENDAR'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <CalendarIcon className="w-4 h-4" />
            <span>Lịch tháng</span>
          </button>
        </div>
      </div>

      {/* 2. Bộ Lọc Thành Viên */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-1 no-scrollbar">
        <span className="text-xs font-black text-slate-500 shrink-0 mr-1 flex items-center space-x-1">
          <Users className="w-4 h-4" />
          <span>Thành viên:</span>
        </span>
        <button
          type="button"
          onClick={() => setFilterMember('ALL')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 border ${
            filterMember === 'ALL'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-white/10 dark:border-white/10 hover:bg-slate-100'
          }`}
        >
          Tất cả
        </button>
        {members.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setFilterMember(m.id)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 border flex items-center space-x-1.5 ${
              filterMember === m.id
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-white/10 dark:border-white/10 hover:bg-slate-100'
            }`}
          >
            <span>{m.avatar || '👤'}</span>
            <span>{m.name}</span>
          </button>
        ))}
      </div>

      {/* 3. Search & Type Filters */}
      <div className="space-y-2.5">
        <div className="flex items-center space-x-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setFilterType('ALL')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 border ${
              filterType === 'ALL'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-white/10 shadow-xs'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-white/10 dark:border-white/10 hover:bg-slate-100'
            }`}
          >
            Tất cả loại
          </button>
          <button
            type="button"
            onClick={() => setFilterType(TransactionType.EXPENSE)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 border ${
              filterType === TransactionType.EXPENSE
                ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-white/10 dark:border-white/10 hover:bg-slate-100'
            }`}
          >
            Chi tiêu
          </button>
          <button
            type="button"
            onClick={() => setFilterType(TransactionType.INCOME)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 border ${
              filterType === TransactionType.INCOME
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-white/10 dark:border-white/10 hover:bg-slate-100'
            }`}
          >
            Thu nhập
          </button>
          <button
            type="button"
            onClick={() => setFilterType(TransactionType.TRANSFER)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 border ${
              filterType === TransactionType.TRANSFER
                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-white/10 dark:border-white/10 hover:bg-slate-100'
            }`}
          >
            Trả thẻ / Chuyển
          </button>
        </div>

        {/* Ô Tìm Kiếm (Flat White) */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm kiếm giao dịch (Highlands, Winmart, Lương...)"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm rounded-xl border border-white/10 dark:border-white/10 font-semibold"
          />
        </div>
      </div>

      {/* 4. Calendar View */}
      {viewMode === 'CALENDAR' && (
        <div className="flat-card rounded-2xl p-4 sm:p-5 border border-white/10 dark:border-white/10 bg-white dark:bg-slate-900 animate-fade-in">
          <div className="text-center mb-3">
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Lịch Dòng Tiền Tháng {selectedMonth}/{selectedYear}
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Chạm vào từng ngày để lọc xem chi tiêu / thu nhập của ngày đó
            </p>
          </div>

          {/* Weekday Header */}
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-slate-500 mb-1.5">
            <span>T2</span>
            <span>T3</span>
            <span>T4</span>
            <span>T5</span>
            <span>T6</span>
            <span className="text-indigo-600 font-extrabold">T7</span>
            <span className="text-rose-600 font-extrabold">CN</span>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: startDayOffset }).map((_, idx) => (
              <div key={`empty-${idx}`} className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800/40 opacity-30" />
            ))}

            {Array.from({ length: daysInCurrentMonth }).map((_, idx) => {
              const day = idx + 1;
              const stats = dailyStats[day];
              const isSelected = selectedDay === day;
              const hasHighExpense = stats && stats.expense >= 1000000;

              return (
                <button
                  key={`day-${day}`}
                  type="button"
                  onClick={() => setSelectedDay(selectedDay === day ? null : day)}
                  className={`h-14 p-1.5 rounded-xl border flex flex-col justify-between text-left transition-all cursor-pointer relative overflow-hidden active:scale-95 ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 ring-2 ring-indigo-500'
                      : stats.count > 0
                      ? 'border-white/10 dark:border-white/10 bg-white dark:bg-slate-900 hover:border-indigo-400'
                      : 'border-white/10 dark:border-white/10 bg-slate-50 dark:bg-slate-900/30 text-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-bold ${isSelected ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-800 dark:text-slate-200'}`}>
                      {day}
                    </span>
                    {hasHighExpense && (
                      <span title="Chi tiêu lớn > 1tr">
                        <Flame className="w-3 h-3 text-rose-500 animate-pulse" />
                      </span>
                    )}
                  </div>

                  <div className="space-y-0.5 text-[9px] leading-tight font-bold">
                    {stats.income > 0 && (
                      <div className="text-emerald-600 truncate">
                        +{stats.income >= 1000000 ? `${(stats.income / 1000000).toFixed(1)}Tr` : `${Math.round(stats.income / 1000)}k`}
                      </div>
                    )}
                    {stats.expense > 0 && (
                      <div className="text-rose-600 truncate">
                        -{stats.expense >= 1000000 ? `${(stats.expense / 1000000).toFixed(1)}Tr` : `${Math.round(stats.expense / 1000)}k`}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. Transactions List (Solid Flat Cards with Compact Icon & Clean 1-Line Text) */}
      <div className="space-y-2.5">
        {filteredTransactions.length === 0 ? (
          <div className="flat-card rounded-2xl p-6 sm:p-8 text-center border border-white/10 dark:border-white/10 bg-white dark:bg-slate-900">
            <div className="w-12 h-12 rounded-full bg-indigo-100 dark:bg-indigo-950/50 text-indigo-600 flex items-center justify-center mx-auto mb-2">
              <Sparkles className="w-6 h-6" />
            </div>
            <h4 className="text-base font-black text-slate-900 dark:text-white">
              {selectedDay !== null ? `Không có giao dịch ngày ${selectedDay}/${selectedMonth}` : 'Chưa có giao dịch nào phù hợp'}
            </h4>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-xs mx-auto">
              Thử thay đổi bộ lọc hoặc bấm thêm khoản chi tiêu mới.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenAddModal}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-sm font-extrabold shadow-xs transition-all cursor-pointer flex items-center space-x-1.5"
              >
                <span>+ Thêm Giao Dịch Mới</span>
              </button>
            </div>
          </div>
        ) : (
          filteredTransactions.map((tx) => {
            const category = categories.find((c) => c.id === tx.categoryId);
            const fromWallet = wallets.find((w) => w.id === tx.walletId);
            const toWallet = wallets.find((w) => w.id === tx.toWalletId);
            const memberInfo = getMemberLabel(tx.member, members);

            const isExpense = tx.type === TransactionType.EXPENSE;
            const isIncome = tx.type === TransactionType.INCOME;
            const isTransfer = tx.type === TransactionType.TRANSFER;

            return (
              <div
                key={tx.id}
                className="flat-card rounded-xl p-3.5 border border-white/10 dark:border-white/10 bg-white dark:bg-slate-900 hover:border-indigo-400 transition-all flex items-center justify-between group shadow-2xs"
              >
                {/* Left: Compact Icon & Clean Text */}
                <div className="flex items-center space-x-3 flex-1 min-w-0 pr-3">
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: isTransfer
                        ? '#2563eb'
                        : category?.color
                        ? `${category.color}20`
                        : '#4f46e520',
                      color: isTransfer
                        ? '#ffffff'
                        : category?.color || '#4f46e5',
                    }}
                  >
                    {isTransfer ? (
                      <ArrowRightLeft className="w-4 h-4" />
                    ) : (
                      <CategoryIcon name={category?.icon || 'Tag'} className="w-4 h-4" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2 flex-wrap gap-y-0.5">
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {isTransfer ? 'Chuyển tiền / Trả nợ' : category?.name || 'Chi tiêu'}
                      </span>
                      {memberInfo && (
                        <span className="text-[11px] font-semibold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {memberInfo.name}
                        </span>
                      )}
                      {tx.isAutoCategorized && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          Auto
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400 font-normal truncate mt-0.5">
                      {isTransfer
                        ? `${fromWallet?.name || 'Ví'} ➔ ${toWallet?.name || 'Ví'}`
                        : tx.note || 'Không có ghi chú'}
                    </p>

                    <p className="text-[11px] text-slate-400 dark:text-slate-500 font-normal mt-0.5">
                      {formatDisplayDate(tx.date)} • {fromWallet?.name || 'Ví'}
                    </p>
                  </div>
                </div>

                {/* Right: Amount & Actions */}
                <div className="flex items-center space-x-2 shrink-0">
                  <div className="text-right">
                    <div
                      className={`text-base sm:text-lg font-bold tracking-tight ${
                        isExpense
                          ? 'text-rose-600 dark:text-rose-400'
                          : isIncome
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-blue-600 dark:text-blue-400'
                      }`}
                    >
                      {isExpense ? `-${formatVND(tx.amount)}` : `+${formatVND(tx.amount)}`}
                    </div>
                    <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                      {isExpense ? 'CHI TIÊU' : isIncome ? 'THU NHẬP' : 'CHUYỂN KHOẢN'}
                    </span>
                  </div>

                  <div className="flex items-center space-x-1 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    {onEditTransaction && (
                      <button
                        type="button"
                        onClick={() => onEditTransaction(tx)}
                        className="w-8 h-8 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 flex items-center justify-center cursor-pointer transition-colors"
                        title="Sửa giao dịch"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button disabled={Boolean(tx.phoneTradeRole)}
                      type="button"
                      onClick={() => {
                        if (confirm('Bạn có chắc chắn muốn xóa giao dịch này?')) {
                          deleteTransaction(tx.id);
                        }
                      }}
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center cursor-pointer transition-colors"
                      title="Xóa giao dịch"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
