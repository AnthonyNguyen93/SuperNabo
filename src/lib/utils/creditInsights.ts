import { TransactionType, WalletType } from '@/types';
import type { CashbackRule, CashbackTag, Transaction, Wallet } from '@/types';
import { calendarDate, vietnamDate } from '@/lib/utils/calendar';
import { containsPhrase } from '@/lib/utils/autoCategorize';
import { transactionFlow } from '@/lib/utils/financeFlows';
import { remainingStatement } from '@/lib/utils/cardManagement';

const positiveMoney = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

export const cashbackTags: CashbackTag[] = ['shopee', 'tiktok', 'dining', 'supermarket', 'online', 'all'];

export const CASHBACK_TAG_LABELS: Record<CashbackTag, string> = {
  shopee: 'Shopee',
  tiktok: 'TikTok',
  dining: 'Ăn uống',
  supermarket: 'Siêu thị',
  online: 'Mua online',
  all: 'Tất cả',
};

export function cashbackTagLabel(tag: CashbackTag): string {
  return CASHBACK_TAG_LABELS[tag] || tag;
}

export function validCashbackRule(rule: CashbackRule): boolean {
  return Boolean(rule && ['VND', 'SHOPEE_XU'].includes(rule.rewardUnit) &&
    ['STATEMENT_CYCLE', 'CALENDAR_MONTH'].includes(rule.capPeriod) && positiveMoney(rule.minCycleSpend) &&
    positiveMoney(rule.capAmount) && rule.capAmount > 0 && Number.isFinite(rule.ratePercent) &&
    rule.ratePercent > 0 && rule.ratePercent <= 100 && Array.isArray(rule.applicableTags) &&
    rule.applicableTags.length > 0 && rule.applicableTags.every(tag => cashbackTags.includes(tag)));
}

export function creditCapacity(card: Wallet, wallets: Wallet[]) {
  const group = card.creditDetails?.sharedLimitGroupId;
  const members = group ? wallets.filter(wallet => wallet.type === WalletType.CREDIT && !wallet.isArchived &&
    wallet.creditDetails?.sharedLimitGroupId === group) : [card];
  if (!members.some(wallet => wallet.id === card.id)) members.push(card);
  const configured = members.map(wallet => wallet.creditDetails?.sharedLimitAmount)
    .filter((amount): amount is number => positiveMoney(amount) && amount > 0);
  const individual = positiveMoney(card.creditLimit) ? card.creditLimit : 0;
  // Inconsistent shared configuration must not overstate what the family can spend.
  const groupLimit = configured.length ? Math.min(...configured) : 0;
  const limit = group ? groupLimit : individual;
  const debt = members.reduce((sum, wallet) => sum + Math.max(0, -wallet.balance), 0);
  const available = Math.max(0, limit - debt);
  return { limit, debt, available,
    group, groupAvailable: available, inconsistent: new Set(configured).size > 1 };
}

export function totalCreditCapacity(wallets: Wallet[]) {
  const groups = new Map<string, ReturnType<typeof creditCapacity>>();
  for (const card of wallets) {
    if (card.type !== WalletType.CREDIT || card.isArchived) continue;
    const capacity = creditCapacity(card, wallets);
    groups.set(capacity.group ? 'group:' + capacity.group : 'card:' + card.id, capacity);
  }
  return Array.from(groups.values()).reduce((out, capacity) => ({
    limit: out.limit + capacity.limit, available: out.available + capacity.groupAvailable,
  }), { limit: 0, available: 0 });
}

export function statementWindow(day: number, now: Date) {
  const today = vietnamDate(now);
  const [year, month] = today.split('-').map(Number);
  const close = calendarDate(year, month - 1, day);
  const startMonth = today >= close ? month - 1 : month - 2;
  return { from: calendarDate(year, startMonth, day), to: calendarDate(year, startMonth + 1, day), today };
}

function tags(tx: Transaction) {
  if (Array.isArray(tx.cashbackTags) && tx.cashbackTags.length) return tx.cashbackTags;
  const note = tx.note || '';
  const has = (...keywords: string[]) => keywords.some(keyword => containsPhrase(note, keyword));
  const result: CashbackTag[] = [];
  if (has('shopee')) result.push('shopee', 'online');
  if (has('tiktok', 'tik tok')) result.push('tiktok', 'online');
  if (has('online', 'lazada', 'tiki')) result.push('online');
  if (has('nhà hàng', 'cà phê', 'dining') || tx.categoryId === 'cat-food') result.push('dining');
  if (has('siêu thị', 'supermarket', 'winmart', 'lotte mart')) result.push('supermarket');
  return result;
}

export function creditProgress(card: Wallet, transactions: Transaction[], now = new Date()) {
  const today = vietnamDate(now);
  const cycle = card.statementDay ? statementWindow(card.statementDay, now) : undefined;
  const purchases = transactions.filter(tx => tx.walletId === card.id && tx.type === TransactionType.EXPENSE &&
    tx.amount > 0 && tx.date.slice(0, 10) <= today && transactionFlow(tx) !== 'INTERNAL');
  const sum = (rows: Transaction[]) => rows.reduce((total, tx) => total + tx.amount, 0);
  const currentCycle = cycle ? purchases.filter(tx => tx.date.slice(0, 10) >= cycle.from && tx.date.slice(0, 10) < cycle.to) : [];
  const spend = sum(currentCycle);
  const monthPurchases = purchases.filter(tx => tx.date.slice(0, 7) === today.slice(0, 7));
  const priorMonthCycle = monthPurchases.filter(tx => cycle && tx.date.slice(0, 10) < cycle.from);
  const previousCycleFrom = cycle && statementWindow(card.statementDay!, new Date(new Date(cycle.from + 'T00:00:00+07:00').getTime() - 1)).from;
  const previousCycleSpend = previousCycleFrom ? sum(purchases.filter(tx => tx.date.slice(0, 10) >= previousCycleFrom && tx.date.slice(0, 10) < cycle!.from)) : 0;
  const details = card.creditDetails;
  const rules = Array.isArray(details?.cashbackRules) ? details.cashbackRules.filter(validCashbackRule) : [];
  const rewards = rules.map(rule => {
    const eligible = (tx: Transaction) => rule.applicableTags.includes('all') || tags(tx).some(tag => rule.applicableTags.includes(tag));
    const earlier = rule.capPeriod === 'CALENDAR_MONTH' && previousCycleSpend >= rule.minCycleSpend
      ? sum(priorMonthCycle.filter(eligible)) : 0;
    const inPeriod = rule.capPeriod === 'STATEMENT_CYCLE' ? currentCycle : currentCycle.filter(tx => tx.date.slice(0, 7) === today.slice(0, 7));
    const qualifyingSpend = earlier + (cycle && spend >= rule.minCycleSpend ? sum(inPeriod.filter(eligible)) : 0);
    const reward = Math.min(rule.capAmount, Math.floor(qualifyingSpend * rule.ratePercent / 100));
    return { rule, qualifyingSpend, reward, remainingSpend: cycle ? Math.max(0, rule.minCycleSpend - spend) : undefined };
  });
  let outstanding: number | undefined;
  try { outstanding = remainingStatement(details?.statement); } catch { /* Invalid legacy statement. */ }
  const statementBalance = details?.statement?.amount ?? details?.statementBalance;
  const unbilledBalance = details?.unbilledBalance ??
    (outstanding !== undefined ? Math.max(0, -card.balance - outstanding) : undefined);
  const annualEnd = details?.annualFeeMilestoneDate;
  let annualStart = today.slice(0, 4) + '-01-01';
  if (annualEnd) {
    const [year, month, day] = annualEnd.split('-').map(Number);
    if (year && month && day) annualStart = calendarDate(year - 1, month - 1, day);
  }
  const annualSpend = sum(purchases.filter(tx => tx.date.slice(0, 10) >= annualStart && (!annualEnd || tx.date.slice(0, 10) <= annualEnd)));
  return { cycle, spend, rewards, statementBalance, unbilledBalance, annualSpend };
}
