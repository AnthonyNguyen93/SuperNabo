'use client';

import React, { useState, useMemo } from 'react';
import { categoryDisplayName } from '@/lib/utils/memberPresentation';
import { filterHistory, historyTotals } from '@/lib/utils/transactionHistory';
import { groupTransactionsByMonthAndDay } from '@/lib/utils/groupTransactionsByDate';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Member, Transaction, TransactionType } from '@/types';
import { formatDisplayDate, formatVND, getMemberLabel } from '@/lib/utils/formatters';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import {
  ArrowRightLeft, Search, Trash2, Sparkles, PlusCircle, Calendar as CalendarIcon,
  List, ListFilter, Users, Flame, Edit3, PiggyBank, ChevronDown, ChevronRight, ChevronsUpDown,
} from 'lucide-react';
import { getDaysInMonth, startOfMonth, getDay } from 'date-fns';
import { RETIRED_WALLET_IDS } from '@/lib/sync/merger';

interface RecentTransactionsProps {
  onOpenAddModal: () => void;
  onEditTransaction?: (tx: Transaction) => void;
  onViewTransaction?: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
}

export const RecentTransactions: React.FC<RecentTransactionsProps> = ({ onOpenAddModal, onEditTransaction, onViewTransaction, onDeleteTransaction }) => {
  const {
    transactions,
    categories,
    wallets,
    members,
    selectedMonth,
    selectedYear,
    includeResale,
  } = useFinanceStore();

  const [filterType, setFilterType] = useState<'ALL' | TransactionType>('ALL');
  const [filterWallet, setFilterWallet] = useState('ALL');
  const [filterMember, setFilterMember] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'LIST' | 'CALENDAR'>('LIST');
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  React.useEffect(() => setSelectedDay(null), [selectedMonth, selectedYear]);
  const activeFilters = [filterType, filterMember, filterWallet].filter(value => value !== 'ALL').length;
  const [collapsedMonths, setCollapsedMonths] = useState<Record<string, boolean>>({});
  const [dayExpandedOverrides, setDayExpandedOverrides] = useState<Record<string, boolean>>({});

  const calendarRows = filterHistory(transactions, categories, members, {
    year: selectedYear, month: selectedMonth, type: filterType, member: filterMember, query: searchQuery, includeResale, walletId: filterWallet,
  });
  const filteredTransactions = calendarRows.filter(row => selectedDay === null || row.day === selectedDay).map(row => row.tx);
  const totals = historyTotals(filteredTransactions, includeResale);
  const monthGroups = useMemo(
    () => groupTransactionsByMonthAndDay(filteredTransactions, includeResale),
    [filteredTransactions, includeResale],
  );
  const autoExpandAll = Boolean(searchQuery.trim() || selectedDay !== null);

  const isMonthExpanded = (monthKey: string) => !collapsedMonths[monthKey];
  const isDayExpanded = (dayKey: string, dayIndex: number) => {
    if (autoExpandAll) return true;
    if (dayKey in dayExpandedOverrides) return dayExpandedOverrides[dayKey];
    // Mặc định mở 2 ngày gần nhất, các ngày cũ hơn thu gọn cho gọn mắt.
    return dayIndex < 2;
  };

  const toggleMonth = (monthKey: string) => {
    setCollapsedMonths((prev) => ({ ...prev, [monthKey]: !prev[monthKey] }));
  };

  const toggleDay = (dayKey: string, currentlyExpanded: boolean) => {
    setDayExpandedOverrides((prev) => ({ ...prev, [dayKey]: !currentlyExpanded }));
  };

  const allDayKeys = monthGroups.flatMap((m) => m.days.map((d, idx) => ({ dayKey: d.dayKey, idx })));
  const anyDayExpanded = monthGroups.some(
    (m) => isMonthExpanded(m.monthKey) && m.days.some((d, idx) => isDayExpanded(d.dayKey, idx)),
  );

  const handleToggleAllGroups = () => {
    if (anyDayExpanded) {
      const nextDays: Record<string, boolean> = {};
      for (const { dayKey } of allDayKeys) nextDays[dayKey] = false;
      setDayExpandedOverrides(nextDays);
    } else {
      setCollapsedMonths({});
      const nextDays: Record<string, boolean> = {};
      for (const { dayKey } of allDayKeys) nextDays[dayKey] = true;
      setDayExpandedOverrides(nextDays);
    }
  };

  const monthDate = new Date(selectedYear, selectedMonth - 1, 1);
  const daysInCurrentMonth = getDaysInMonth(monthDate);
  const startDayOffset = (getDay(startOfMonth(monthDate)) + 6) % 7;
  const rowsByDay = new Map<number, Transaction[]>();
  for (const { tx, day } of calendarRows) {
    const rows = rowsByDay.get(day) || [];
    rows.push(tx);
    rowsByDay.set(day, rows);
  }
  const dailyStats = Array.from({ length: daysInCurrentMonth + 1 }, (_, day) => {
    const rows = rowsByDay.get(day) || [];
    return { ...historyTotals(rows, includeResale), count: rows.length, transactions: rows };
  });

  return (
    <div className="space-y-4">
      {/* 1. Header & View Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-2.5">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Lịch sử giao dịch
          </h3>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
            {filteredTransactions.length} GD
          </span>
          {selectedDay !== null && (
            <button
              onClick={() => setSelectedDay(null)}
              className="min-h-11 text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-primary-100 text-primary-700 hover:bg-primary-200 flex items-center space-x-1 cursor-pointer"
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
            className={`min-h-11 flex-1 justify-center px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center space-x-1.5 transition-all cursor-pointer ${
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
            className={`min-h-11 flex-1 justify-center px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center space-x-1.5 transition-all cursor-pointer ${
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

      {/* Ô Tìm Kiếm (Flat White) */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          aria-label="Tìm giao dịch" placeholder="Tìm giao dịch…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
        />
      </div>
      <details className="flat-card px-4 py-1">
        <summary className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <ListFilter size={17} />Lọc giao dịch {activeFilters > 0 && `(${activeFilters})`}
          <ChevronDown size={17} className="ml-auto" />
        </summary>
        <div className="space-y-3 pb-3">
          <label className="flex flex-wrap items-center gap-2 text-sm">Lọc theo ví
            <select value={filterWallet} onChange={event => setFilterWallet(event.target.value)}
              className="min-h-11 min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900">
              <option value="ALL">Tất cả ví và thẻ</option>
              {wallets.filter(wallet => !RETIRED_WALLET_IDS.includes(wallet.id)).map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
            </select>
          </label>

          {/* 2. Bộ Lọc Thành Viên */}
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="text-xs font-black text-slate-500 shrink-0 mr-1 flex items-center space-x-1">
              <Users className="w-4 h-4" />
              <span>Thành viên:</span>
            </span>
            <button
              type="button"
              onClick={() => setFilterMember('ALL')}
                aria-pressed={filterMember === 'ALL'}
              className={`min-h-11 px-2 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all break-words max-w-full cursor-pointer active:scale-95 border ${
                filterMember === 'ALL'
                  ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
              }`}
            >
              Tất cả
            </button>
            {members.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setFilterMember(m.id)}
                aria-pressed={filterMember === m.id}
                className={`min-h-11 px-2 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all break-words max-w-full cursor-pointer active:scale-95 border flex items-center space-x-1.5 ${
                  filterMember === m.id
                    ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>{m.avatar || '👤'}</span>
                <span>{m.name}</span>
              </button>
            ))}
          </div>

          {/* 3. Search & Type Filters */}
          <div className="space-y-2.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFilterType('ALL')}
                aria-pressed={filterType === 'ALL'}
                className={`min-h-11 px-2 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all break-words max-w-full cursor-pointer active:scale-95 border ${
                  filterType === 'ALL'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-slate-900 dark:border-slate-100 shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => setFilterType(TransactionType.EXPENSE)}
                aria-pressed={filterType === TransactionType.EXPENSE}
                className={`min-h-11 px-2 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all break-words max-w-full cursor-pointer active:scale-95 border ${
                  filterType === TransactionType.EXPENSE
                    ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                Chi tiêu
              </button>
              <button
                type="button"
                onClick={() => setFilterType(TransactionType.INCOME)}
                aria-pressed={filterType === TransactionType.INCOME}
                className={`min-h-11 px-2 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all break-words max-w-full cursor-pointer active:scale-95 border ${
                  filterType === TransactionType.INCOME
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                Thu nhập
              </button>
              <button
                type="button"
                onClick={() => setFilterType(TransactionType.TRANSFER)}
                aria-pressed={filterType === TransactionType.TRANSFER}
                className={`min-h-11 px-2 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all break-words max-w-full cursor-pointer active:scale-95 border ${
                  filterType === TransactionType.TRANSFER
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                Trả thẻ / Chuyển
              </button>
            </div>

            <dl aria-label="Tổng theo bộ lọc" aria-live="polite" className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-900">
              <div className="min-w-0"><dt>Thu theo bộ lọc</dt><dd className="break-words font-bold text-emerald-700 dark:text-emerald-300">{formatVND(totals.income)}</dd></div>
              <div className="min-w-0"><dt>Chi theo bộ lọc</dt><dd className="break-words font-bold text-rose-700 dark:text-rose-300">{formatVND(totals.expense)}</dd></div>
              {filterType === TransactionType.TRANSFER && <div className="col-span-2"><dt>Chuyển theo bộ lọc</dt><dd className="font-bold">{formatVND(totals.transfers)}</dd></div>}
            </dl>
          </div>
          <button type="button" className="min-h-11 text-sm font-bold text-primary-700 dark:text-primary-300"
            onClick={() => { setFilterMember('ALL'); setFilterWallet('ALL'); setFilterType('ALL'); setSearchQuery(''); setSelectedDay(null); }}>
            Xóa bộ lọc
          </button>
        </div>
      </details>

      {/* 4. Calendar View */}
      {viewMode === 'CALENDAR' && (
        <div className="flat-card rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 animate-fade-in">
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
            <span className="text-primary-600 font-extrabold">T7</span>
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
                  className={`h-14 p-1 rounded-xl border flex flex-col justify-between text-left transition-all cursor-pointer relative overflow-hidden active:scale-95 ${
                    isSelected
                      ? 'border-primary-600 bg-primary-50 dark:bg-primary-950/60 ring-2 ring-primary-500'
                      : stats.count > 0
                      ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-primary-400'
                      : 'border-slate-200/70 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/30 text-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-bold ${isSelected ? 'text-primary-600 dark:text-primary-400' : 'text-slate-800 dark:text-slate-200'}`}>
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
                        +{stats.income >= 1000000 ? `${(stats.income / 1000000).toFixed(1).replace(/\.0$/, '')}Tr` : `${Math.round(stats.income / 1000)}k`}
                      </div>
                    )}
                    {stats.expense > 0 && (
                      <div className="text-rose-600 truncate">
                        −{stats.expense >= 1000000 ? `${(stats.expense / 1000000).toFixed(1).replace(/\.0$/, '')}Tr` : `${Math.round(stats.expense / 1000)}k`}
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
          <div className="flat-card rounded-2xl p-6 sm:p-8 text-center border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
            <div className="w-12 h-12 rounded-full bg-primary-100 dark:bg-primary-950/50 text-primary-600 flex items-center justify-center mx-auto mb-2">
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
                className="min-h-[44px] px-5 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 active:scale-95 text-white text-sm font-extrabold shadow-xs transition-all cursor-pointer flex items-center space-x-1.5"
              >
                <span>+ Thêm Giao Dịch Mới</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Thanh điều khiển thu gọn / mở rộng nhanh */}
            {allDayKeys.length > 1 && (
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {allDayKeys.length} ngày có giao dịch
                </span>
                <button
                  type="button"
                  onClick={handleToggleAllGroups}
                  className="min-h-11 px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                >
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                  <span>{anyDayExpanded ? 'Thu gọn tất cả' : 'Mở rộng tất cả'}</span>
                </button>
              </div>
            )}

            {monthGroups.map((monthGroup) => {
              const monthOpen = isMonthExpanded(monthGroup.monthKey);
              return (
                <div
                  key={monthGroup.monthKey}
                  className="rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/40 overflow-hidden"
                >
                  {/* Header cấp Tháng */}
                  <button
                    type="button"
                    onClick={() => toggleMonth(monthGroup.monthKey)}
                    aria-expanded={monthOpen}
                    className="w-full min-h-[48px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-slate-100/90 dark:bg-slate-800/80 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {monthOpen ? (
                        <ChevronDown className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
                      )}
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {monthGroup.label}
                      </span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        {monthGroup.count} GD · {monthGroup.days.length} ngày
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 text-xs font-bold">
                      {monthGroup.income > 0 && (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          +{formatVND(monthGroup.income)}
                        </span>
                      )}
                      {monthGroup.expense > 0 && (
                        <span className="text-rose-600 dark:text-rose-400">
                          −{formatVND(monthGroup.expense)}
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Danh sách các nhóm Ngày trong Tháng */}
                  {monthOpen && (
                    <div className="p-2 sm:p-2.5 space-y-2">
                      {monthGroup.days.map((dayGroup, dayIndex) => {
                        const dayOpen = isDayExpanded(dayGroup.dayKey, dayIndex);
                        return (
                          <div
                            key={dayGroup.dayKey}
                            className="rounded-xl border border-slate-200/80 dark:border-slate-700/70 bg-white/80 dark:bg-slate-900/70 overflow-hidden"
                          >
                            {/* Header cấp Ngày */}
                            <button
                              type="button"
                              onClick={() => toggleDay(dayGroup.dayKey, dayOpen)}
                              aria-expanded={dayOpen}
                              className="w-full min-h-[44px] px-3 py-2 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer text-left"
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
                                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                  {dayGroup.transactions.length} GD
                                </span>
                              </div>

                              <div className="flex items-center gap-2 text-xs font-bold">
                                {dayGroup.income > 0 && (
                                  <span className="text-emerald-600 dark:text-emerald-400">
                                    +{formatVND(dayGroup.income)}
                                  </span>
                                )}
                                {dayGroup.expense > 0 && (
                                  <span className="text-rose-600 dark:text-rose-400">
                                    −{formatVND(dayGroup.expense)}
                                  </span>
                                )}
                                {dayGroup.income === 0 && dayGroup.expense === 0 && dayGroup.transfers > 0 && (
                                  <span className="text-primary-600 dark:text-primary-400">
                                    ⇄ {formatVND(dayGroup.transfers)}
                                  </span>
                                )}
                              </div>
                            </button>

                            {/* Các giao dịch trong Ngày */}
                            {dayOpen && (
                              <div className="px-2 pb-2 pt-1 space-y-2 border-t border-slate-100 dark:border-slate-800">
                                {dayGroup.transactions.map((tx) => {
                                  const category = categories.find((c) => c.id === tx.categoryId);
                                  const fromWallet = wallets.find((w) => w.id === tx.walletId);
                                  const toWallet = wallets.find((w) => w.id === tx.toWalletId);
                                  const memberInfo = getMemberLabel(tx.member, members);

                                  const isExpense = tx.type === TransactionType.EXPENSE;
                                  const isIncome = tx.type === TransactionType.INCOME;
                                  const isTransfer = tx.type === TransactionType.TRANSFER;
                                  // Giao dịch quỹ thuần túy (nạp/rút Quỹ tiết kiệm chung): không chạm
                                  // ví nào, chỉ đổi số quỹ. Hiện riêng để không nhầm với chuyển tiền.
                                  const isFund = Boolean(tx.fundOnly);
                                  const fundIn = tx.fundFlow === 'IN';

                                  return (
                                    <div
                                      key={tx.id}
                                      className="flat-card rounded-xl p-3 border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-900 hover:border-primary-400 transition-all flex items-center justify-between gap-2 group shadow-2xs cursor-pointer"
                                      role="button"
                                      tabIndex={0}
                                      onClick={() => onViewTransaction?.(tx)}
                                      onKeyDown={(e) => {
                                        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onViewTransaction?.(tx); }
                                      }}
                                    >
                                      {/* Left: Compact Icon & Clean Text */}
                                      <div className="flex items-center space-x-3 flex-1 min-w-0">
                                        <div
                                          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                                          style={{
                                            backgroundColor: isFund
                                              ? '#0d948820'
                                              : isTransfer
                                              ? '#2563eb'
                                              : category?.color
                                              ? `${category.color}20`
                                              : '#2563eb20',
                                            color: isFund
                                              ? '#0d9488'
                                              : isTransfer
                                              ? '#ffffff'
                                              : category?.color || '#2563eb',
                                          }}
                                        >
                                          {isFund ? (
                                            <PiggyBank className="w-4 h-4" />
                                          ) : isTransfer ? (
                                            <ArrowRightLeft className="w-4 h-4" />
                                          ) : (
                                            <CategoryIcon name={category?.icon || 'Tag'} className="w-4 h-4" />
                                          )}
                                        </div>

                                        <div className="flex-1 min-w-0">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                              {isFund ? (fundIn ? 'Nạp vào Quỹ tiết kiệm chung' : 'Rút từ Quỹ tiết kiệm chung')
                                                : isTransfer ? 'Chuyển tiền / Trả nợ' : categoryDisplayName(category, members) || 'Chi tiêu'}
                                            </span>
                                            {memberInfo && (
                                              <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                                {memberInfo.name}
                                              </span>
                                            )}
                                            {tx.isAutoCategorized && (
                                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                                Auto
                                              </span>
                                            )}
                                          </div>

                                          <p className="text-xs text-slate-500 dark:text-slate-400 font-normal truncate mt-0.5">
                                            {isFund
                                              ? (tx.note || 'Quỹ tiết kiệm chung')
                                              : isTransfer
                                              ? `${fromWallet?.name || 'Ví'} ➔ ${toWallet?.name || 'Ví'}${tx.note ? ` · ${tx.note}` : ''}`
                                              : tx.note || 'Không có ghi chú'}
                                          </p>

                                          <p className="text-[11px] text-slate-400 dark:text-slate-500 font-normal mt-0.5">
                                            {formatDisplayDate(tx.date)} • {isFund ? 'Quỹ tiết kiệm chung' : fromWallet?.name || 'Ví'}
                                            {tx.fundFlow && !isFund ? (tx.fundFlow === 'IN' ? ' · Cho vào Quỹ' : ' · Rút từ Quỹ') : ''}
                                          </p>
                                        </div>
                                      </div>

                                      {/* Right: Amount & Actions */}
                                      <div className="flex items-center space-x-1.5 shrink-0">
                                        <div className="text-right">
                                          <div
                                            className={`text-base sm:text-lg font-bold tracking-tight whitespace-nowrap ${
                                              isFund
                                                ? fundIn
                                                  ? 'text-emerald-600 dark:text-emerald-400'
                                                  : 'text-rose-600 dark:text-rose-400'
                                                : isExpense
                                                ? 'text-rose-600 dark:text-rose-400'
                                                : isIncome
                                                ? 'text-emerald-600 dark:text-emerald-400'
                                                : 'text-primary-600 dark:text-primary-400'
                                            }`}
                                          >
                                            {isFund
                                              ? fundIn
                                                ? `+${formatVND(tx.amount)}`
                                                : `−${formatVND(tx.amount)}`
                                              : isTransfer
                                              ? formatVND(tx.amount)
                                              : isExpense
                                              ? `−${formatVND(tx.amount)}`
                                              : `+${formatVND(tx.amount)}`}
                                          </div>
                                          <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                                            {isFund ? 'QUỸ TIẾT KIỆM' : tx.phoneTradeRole === 'profit' ? 'LÃI ĐÃ CHỐT' : isExpense ? 'CHI TIÊU' : isIncome ? 'THU NHẬP' : 'CHUYỂN KHOẢN'}
                                          </span>
                                        </div>

                                        {!tx.phoneTradeId && !tx.phoneTradeRole && <div className="hidden sm:flex items-center space-x-1 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                          {onEditTransaction && (
                                            <button
                                              type="button"
                                              onClick={(e) => { e.stopPropagation(); onEditTransaction(tx); }}
                                              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-950/50 flex items-center justify-center cursor-pointer transition-colors"
                                              title="Sửa giao dịch"
                                              aria-label="Sửa giao dịch"
                                            >
                                              <Edit3 className="w-4 h-4" />
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onDeleteTransaction(tx.id);
                                            }}
                                            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center cursor-pointer transition-colors"
                                            title="Xóa giao dịch"
                                            aria-label="Xóa giao dịch"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        </div>}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
