import { parseISO } from 'date-fns';
import { Member, TransactionType } from '@/types';
import type { Category, MemberProfile, Transaction } from '@/types';
import { normalizeVi } from '@/lib/utils/autoCategorize';
import { inFinancialReport, transactionFlow } from '@/lib/utils/financeFlows';
import { categoryDisplayName, findMember } from '@/lib/utils/memberPresentation';

export interface HistoryFilters {
  year: number;
  month: number;
  includeResale: boolean;
  type: 'ALL' | TransactionType;
  member: string;
  query: string;
  walletId?: string;
}

export function filterHistory(transactions: Transaction[], categories: Category[], members: MemberProfile[], filters: HistoryFilters) {
  const query = normalizeVi(filters.query).trim();
  const categoryById = new Map(categories.map(category => [category.id, category]));
  return transactions.flatMap(tx => {
    const date = parseISO(tx.date);
    if (date.getFullYear() !== filters.year || date.getMonth() + 1 !== filters.month) return [];
    if (!inTransactionHistory(tx, filters.includeResale)) return [];
    if (filters.walletId && filters.walletId !== 'ALL' && tx.walletId !== filters.walletId && tx.toWalletId !== filters.walletId) return [];
    if (filters.type !== 'ALL' && tx.type !== filters.type) return [];
    const member = findMember(members, tx.member)?.id || tx.member || Member.FAMILY;
    if (filters.member !== 'ALL' && member !== filters.member) return [];
    if (query) {
      const category = tx.categoryId ? categoryById.get(tx.categoryId) : undefined;
      const terms = [tx.note, categoryDisplayName(category, members), tx.amount.toString()];
      if (!terms.some(term => term && normalizeVi(term).includes(query))) return [];
    }
    return [{ tx, day: date.getDate() }];
  }).sort((a, b) => b.day - a.day || Date.parse(b.tx.createdAt || b.tx.date) - Date.parse(a.tx.createdAt || a.tx.date));
}

export function inTransactionHistory(tx: Transaction, includeResale: boolean) {
  if (tx.triageStatus === 'PENDING_TRIAGE') return false;
  return tx.phoneTradeRole === 'profit' || transactionFlow(tx) === 'INTERNAL' || inFinancialReport(tx, includeResale);
}

export function historyTotals(transactions: Transaction[], includeResale: boolean) {
  return transactions.reduce((summary, tx) => {
    if (tx.type === TransactionType.TRANSFER) summary.transfers += tx.amount;
    else if (inFinancialReport(tx, includeResale)) {
      if (tx.type === TransactionType.INCOME) summary.income += tx.amount;
      if (tx.type === TransactionType.EXPENSE) summary.expense += tx.amount;
    }
    return summary;
  }, { income: 0, expense: 0, transfers: 0 });
}
