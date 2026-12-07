import { TransactionType } from '@/types';
import type { Transaction } from '@/types';
import { inFinancialReport } from '@/lib/utils/financeFlows';

export function budgetTotals(categories: { amount: number; budget: number }[]) {
  return categories.reduce((total, category) => {
    if (category.budget > 0) {
      total.spent += category.amount;
      total.limit += category.budget;
      total.count++;
    }
    return total;
  }, { spent: 0, limit: 0, count: 0 });
}

export function budgetRate(spent: number, limit: number) {
  return limit > 0 ? (spent / limit) * 100 : 0;
}

// Chi tiêu theo danh mục trong 1 tháng (cùng cách tính với trang Báo cáo:
// chỉ giao dịch chi, đúng tháng, thuộc báo cáo tài chính). Tổng quan dùng
// để hiện số đã chi / cảnh báo vượt ngân sách của từng danh mục có hạn mức.
export function monthlyCategorySpending(
  transactions: Transaction[],
  year: number,
  month: number,
  includeResale: boolean,
): Map<string, number> {
  const monthKey = `${year}-${String(month).padStart(2, '0')}`;
  const spent = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type !== TransactionType.EXPENSE || !tx.categoryId) continue;
    if (tx.date.slice(0, 7) !== monthKey) continue;
    if (!inFinancialReport(tx, includeResale)) continue;
    spent.set(tx.categoryId, (spent.get(tx.categoryId) || 0) + tx.amount);
  }
  return spent;
}

export function pocketSavingsLabel(income: number, net: number) {
  return income <= 0 || net < -income ? 'Mới phát sinh' : `${((net / income) * 100).toFixed(1)}%`;
}
