'use client';

import React, { useState } from 'react';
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
    loadSampleDemoData,
  } = useFinanceStore();

  const [filterType, setFilterType] = useState<string>('ALL');
  const [filterMember, setFilterMember] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'LIST' | 'CALENDAR'>('LIST');
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  // Lọc theo tháng/năm đã chọn, loại giao dịch, thành viên và tìm kiếm
  const filteredTransactions = transactions.filter((tx) => {
    try {
      const d = parseISO(tx.date);
      const txMonth = getMonth(d) + 1;
      const txYear = getYear(d);
      const txDay = getDate(d);

      if (txMonth !== selectedMonth || txYear !== selectedYear) {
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
  });

  // Tính toán dữ liệu Lịch Dòng Tiền trong tháng
  const daysInCurrentMonth = getDaysInMonth(new Date(selectedYear, selectedMonth - 1, 1));
  const firstDayOfMonth = getDay(startOfMonth(new Date(selectedYear, selectedMonth - 1, 1))); // 0 (Sun) - 6 (Sat)
  // Chuyển sang thứ 2 là đầu tuần (0: Mon, 6: Sun)
  const startDayOffset = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1;

  const dailyStats: Record<number, { income: number; expense: number; count: number; transactions: Transaction[] }> = {};
  for (let i = 1; i <= daysInCurrentMonth; i++) {
    dailyStats[i] = { income: 0, expense: 0, count: 0, transactions: [] };
  }

  transactions.forEach((tx) => {
    try {
      const d = parseISO(tx.date);
      if (getMonth(d) + 1 === selectedMonth && getYear(d) === selectedYear) {
        const day = getDate(d);
        if (dailyStats[day]) {
          if (tx.type === TransactionType.EXPENSE) dailyStats[day].expense += tx.amount;
          if (tx.type === TransactionType.INCOME) dailyStats[day].income += tx.amount;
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
          <h3 className="text-base font-extrabold text-slate-800 dark:text-slate-200">
            Lịch Sử Giao Dịch
          </h3>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
            {filteredTransactions.length} GD
          </span>
          {selectedDay !== null && (
            <button
              onClick={() => setSelectedDay(null)}
              className="min-h-[32px] text-xs font-bold px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-500 hover:bg-indigo-500/30 flex items-center space-x-1 cursor-pointer"
            >
              <span>Ngày {selectedDay} ✕</span>
            </button>
          )}
        </div>

        {/* View Mode Toggle: List vs Calendar */}
        <div className="flex items-center space-x-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => { setViewMode('LIST'); setSelectedDay(null); }}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold flex items-center space-x-1.5 transition-all cursor-pointer ${
              viewMode === 'LIST'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <List className="w-4 h-4" />
            <span>Danh sách</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('CALENDAR')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold flex items-center space-x-1.5 transition-all cursor-pointer ${
              viewMode === 'CALENDAR'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <CalendarIcon className="w-4 h-4" />
            <span>Lịch tháng</span>
          </button>
        </div>
      </div>

      {/* 2. Bộ Lọc Thành Viên Nhanh 1 Chạm (Member Filter) */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-1">
        <span className="text-xs font-bold text-slate-400 shrink-0 mr-1 flex items-center space-x-1">
          <Users className="w-4 h-4" />
          <span>Thành viên:</span>
        </span>
        <button
          type="button"
          onClick={() => setFilterMember('ALL')}
          className={`min-h-[40px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 ${
            filterMember === 'ALL'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          Tất cả
        </button>
        {members.map((mem) => {
          const isSelected = filterMember === mem.id;
          return (
            <button
              key={mem.id}
              type="button"
              onClick={() => setFilterMember(mem.id)}
              className={`min-h-[40px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 flex items-center space-x-1.5 ${
                isSelected
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <span>{mem.avatar || '👤'}</span>
              <span>{mem.name}</span>
            </button>
          );
        })}
      </div>

      {/* 3. Bộ Lọc Loại Giao Dịch & Tìm Kiếm */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="flex items-center space-x-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setFilterType('ALL')}
            className={`min-h-[40px] px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 ${
              filterType === 'ALL'
                ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            Tất cả loại
          </button>
          <button
            type="button"
            onClick={() => setFilterType(TransactionType.EXPENSE)}
            className={`min-h-[40px] px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 ${
              filterType === TransactionType.EXPENSE
                ? 'bg-rose-500 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            Chi tiêu
          </button>
          <button
            type="button"
            onClick={() => setFilterType(TransactionType.INCOME)}
            className={`min-h-[40px] px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 ${
              filterType === TransactionType.INCOME
                ? 'bg-emerald-500 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            Thu nhập
          </button>
          <button
            type="button"
            onClick={() => setFilterType(TransactionType.TRANSFER)}
            className={`min-h-[40px] px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 ${
              filterType === TransactionType.TRANSFER
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            Trả thẻ / Chuyển
          </button>
        </div>

        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm kiếm giao dịch..."
            className="w-full min-h-[42px] pl-10 pr-4 py-2 text-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-slate-800 dark:text-slate-100 shadow-sm"
          />
        </div>
      </div>

      {/* 4. CHẾ ĐỘ XEM LỊCH THÁNG (Calendar Heatmap View) */}
      {viewMode === 'CALENDAR' && (
        <div className="glass-card rounded-3xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm animate-fade-in">
          <div className="text-center mb-3">
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              Lịch Dòng Tiền Tháng {selectedMonth}/{selectedYear}
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Chạm vào từng ngày để lọc xem chi tiêu / thu nhập của ngày đó
            </p>
          </div>

          {/* Weekday Header */}
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-slate-400 mb-1.5">
            <span>T2</span>
            <span>T3</span>
            <span>T4</span>
            <span>T5</span>
            <span>T6</span>
            <span className="text-indigo-500 font-extrabold">T7</span>
            <span className="text-rose-500 font-extrabold">CN</span>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1">
            {/* Empty slots for start day offset */}
            {Array.from({ length: startDayOffset }).map((_, idx) => (
              <div key={`empty-${idx}`} className="h-14 sm:h-16 rounded-2xl bg-slate-50/40 dark:bg-slate-900/30 opacity-30" />
            ))}

            {/* Actual Month Days */}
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
                  className={`h-14 sm:h-16 p-1.5 rounded-2xl border flex flex-col justify-between text-left transition-all cursor-pointer relative overflow-hidden active:scale-95 ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 shadow-md ring-2 ring-indigo-500/40'
                      : stats.count > 0
                      ? 'border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 hover:border-indigo-400'
                      : 'border-slate-100 dark:border-slate-800/40 bg-slate-50/50 dark:bg-slate-900/30 text-slate-400'
                  }`}
                >
                  {/* Top: Day number & Spike icon */}
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-bold ${isSelected ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-700 dark:text-slate-300'}`}>
                      {day}
                    </span>
                    {hasHighExpense && (
                      <span title="Chi tiêu lớn > 1tr">
                        <Flame className="w-3 h-3 text-rose-500 animate-pulse" />
                      </span>
                    )}
                  </div>

                  {/* Bottom: Mini badges for Income & Expense */}
                  <div className="space-y-0.5 text-[9px] leading-tight font-bold">
                    {stats.income > 0 && (
                      <div className="text-emerald-500 truncate">
                        +{stats.income >= 1000000 ? `${(stats.income / 1000000).toFixed(1)}Tr` : `${Math.round(stats.income / 1000)}k`}
                      </div>
                    )}
                    {stats.expense > 0 && (
                      <div className="text-rose-500 truncate">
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

      {/* 5. Transactions List */}
      <div className="space-y-2.5">
        {filteredTransactions.length === 0 ? (
          <div className="glass-card rounded-3xl p-6 sm:p-10 text-center border border-slate-200/80 dark:border-slate-800">
            <div className="w-14 h-14 rounded-full bg-indigo-500/10 text-indigo-500 flex items-center justify-center mx-auto mb-3">
              <Sparkles className="w-7 h-7" />
            </div>
            <h4 className="text-base font-bold text-slate-800 dark:text-slate-200">
              {selectedDay !== null ? `Không có giao dịch ngày ${selectedDay}/${selectedMonth}` : 'Chưa có giao dịch nào phù hợp'}
            </h4>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-xs mx-auto">
              Thử thay đổi bộ lọc hoặc bấm thêm khoản chi tiêu mới.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenAddModal}
                className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs sm:text-sm font-bold shadow-md shadow-indigo-500/20 transition-all cursor-pointer flex items-center space-x-1.5"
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
                className="glass-card rounded-3xl p-4 border border-slate-200/80 dark:border-slate-800/80 hover:border-indigo-500/30 transition-all duration-200 flex items-center justify-between group shadow-sm"
              >
                {/* Left: Icon & Description */}
                <div className="flex items-center space-x-3.5 flex-1 min-w-0 pr-3">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-sm"
                    style={{
                      backgroundColor: isTransfer
                        ? '#3b82f6'
                        : category?.color
                        ? `${category.color}20`
                        : '#6366f120',
                      color: isTransfer
                        ? '#ffffff'
                        : category?.color || '#6366f1',
                    }}
                  >
                    {isTransfer ? (
                      <ArrowRightLeft className="w-5 h-5" />
                    ) : (
                      <CategoryIcon name={category?.icon || 'MoreHorizontal'} className="w-5 h-5" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center space-x-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {isTransfer
                          ? `Chuyển: ${fromWallet?.name || 'Ví'} ➔ ${toWallet?.name || 'Ví'}`
                          : category?.name || 'Khác'}
                      </span>

                      {/* Member Tag */}
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${memberInfo.badgeColor}`}
                      >
                        {memberInfo.name}
                      </span>

                      {/* Auto Tag */}
                      {tx.isAutoCategorized && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                          Auto
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 font-medium">
                      {tx.note || (isTransfer ? 'Chuyển tiền nội bộ / Trả nợ thẻ' : fromWallet?.name || 'Giao dịch thường')}
                    </p>

                    <div className="flex items-center space-x-2 mt-1 text-xs text-slate-400 dark:text-slate-500">
                      <span>{formatDisplayDate(tx.date)}</span>
                      <span>•</span>
                      <span>{fromWallet?.name || 'Tiền mặt / Thường'}</span>
                    </div>
                  </div>
                </div>

                {/* Right: Amount & Actions */}
                <div className="text-right shrink-0 flex items-center space-x-1.5 sm:space-x-2">
                  <div>
                    <div
                      className={`text-sm sm:text-base font-black tracking-tight ${
                        isExpense
                          ? 'text-rose-500'
                          : isIncome
                          ? 'text-emerald-500'
                          : 'text-blue-500 dark:text-blue-400'
                      }`}
                    >
                      {isExpense && `-${formatVND(tx.amount)}`}
                      {isIncome && `+${formatVND(tx.amount)}`}
                      {isTransfer && formatVND(tx.amount)}
                    </div>
                    <span className="text-[10px] uppercase font-bold text-slate-400">
                      {isTransfer ? 'Trả thẻ / Chuyển' : isExpense ? 'Chi tiêu' : 'Thu nhập'}
                    </span>
                  </div>

                  {/* Edit Button */}
                  <button
                    type="button"
                    onClick={() => onEditTransaction ? onEditTransaction(tx) : null}
                    className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:text-indigo-500 hover:bg-indigo-500/10 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
                    title="Chỉnh sửa giao dịch"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>

                  {/* Delete Button (with min-width 40px min-height 40px) */}
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('Bạn có chắc muốn xoá giao dịch này? Số dư ví sẽ được hoàn lại.')) {
                        deleteTransaction(tx.id);
                      }
                    }}
                    className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
                    title="Xoá giao dịch"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
