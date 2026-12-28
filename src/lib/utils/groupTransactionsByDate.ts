import { Transaction } from '@/types';
import { historyTotals } from './transactionHistory';
import { vietnamDate } from './calendar';

export interface DayTransactionGroup {
  dayKey: string;       // YYYY-MM-DD
  label: string;        // e.g. "Hôm nay · 28/12/2026" or "Thứ 2 · 28/12/2026"
  transactions: Transaction[];
  income: number;
  expense: number;
  transfers: number;
}

export interface MonthTransactionGroup {
  monthKey: string;     // YYYY-MM
  label: string;        // e.g. "Tháng 12/2026"
  count: number;
  income: number;
  expense: number;
  transfers: number;
  days: DayTransactionGroup[];
}

const WEEKDAYS_VI = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

function formatDayGroupLabel(dayKey: string, todayKey: string, yesterdayKey: string): string {
  const parts = dayKey.split('-');
  if (parts.length !== 3) return dayKey;
  const [y, m, d] = parts.map(Number);
  const shortDate = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
  if (dayKey === todayKey) return `Hôm nay · ${shortDate}`;
  if (dayKey === yesterdayKey) return `Hôm qua · ${shortDate}`;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = WEEKDAYS_VI[dt.getUTCDay()] || '';
  return weekday ? `${weekday} · ${shortDate}` : shortDate;
}

export function groupTransactionsByMonthAndDay(
  transactions: Transaction[],
  includeResale: boolean,
  now = new Date(),
): MonthTransactionGroup[] {
  const todayKey = vietnamDate(now);
  const yesterdayKey = vietnamDate(new Date(now.getTime() - 86_400_000));

  const monthMap = new Map<string, Map<string, Transaction[]>>();

  for (const tx of transactions) {
    const rawDate = (tx.date || '').slice(0, 10);
    const dayKey = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '0000-00-00';
    const monthKey = dayKey.slice(0, 7);

    let dayMap = monthMap.get(monthKey);
    if (!dayMap) {
      dayMap = new Map<string, Transaction[]>();
      monthMap.set(monthKey, dayMap);
    }
    const list = dayMap.get(dayKey) || [];
    list.push(tx);
    dayMap.set(dayKey, list);
  }

  const sortedMonths = Array.from(monthMap.keys()).sort((a, b) => b.localeCompare(a));

  return sortedMonths.map((monthKey) => {
    const dayMap = monthMap.get(monthKey)!;
    const sortedDays = Array.from(dayMap.keys()).sort((a, b) => b.localeCompare(a));
    const allMonthTxs: Transaction[] = [];

    const days: DayTransactionGroup[] = sortedDays.map((dayKey) => {
      const txs = dayMap.get(dayKey)!;
      allMonthTxs.push(...txs);
      const totals = historyTotals(txs, includeResale);
      return {
        dayKey,
        label: dayKey === '0000-00-00' ? 'Không rõ ngày' : formatDayGroupLabel(dayKey, todayKey, yesterdayKey),
        transactions: txs,
        income: totals.income,
        expense: totals.expense,
        transfers: totals.transfers,
      };
    });

    const monthTotals = historyTotals(allMonthTxs, includeResale);
    const [year, month] = monthKey.split('-');
    const label = monthKey === '0000-00' ? 'Khác' : `Tháng ${Number(month)}/${year}`;

    return {
      monthKey,
      label,
      count: allMonthTxs.length,
      income: monthTotals.income,
      expense: monthTotals.expense,
      transfers: monthTotals.transfers,
      days,
    };
  });
}
