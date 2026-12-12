import { findMember, memberDisplayName } from '@/lib/utils/memberPresentation';
import { creditCapacity, creditProgress } from '@/lib/utils/creditInsights';
import type { Transaction } from '@/types';
import { CreditCardStatementInfo, Member, MemberProfile, Wallet, WalletType } from '@/types';
import { format, parseISO, isToday, isYesterday } from 'date-fns';
import { calendarDate, calendarDay, vietnamDate } from './calendar';
import { remainingStatement } from './cardManagement';
import { vi } from 'date-fns/locale';

/**
 * Format số tiền VND (Ví dụ: 1.500.000 ₫)
 */
export function formatVND(amount: number, showSign: boolean = false): string {
  const isNegative = amount < 0;
  const absAmount = Math.abs(Math.round(amount));
  const formatted = new Intl.NumberFormat('vi-VN').format(absAmount) + ' ₫';
  
  if (showSign) {
    if (amount > 0) return `+${formatted}`;
    if (amount < 0) return `-${formatted}`;
  }
  return isNegative ? `-${formatted}` : formatted;
}

// Hiển thị phần trừ Quỹ tiết kiệm chung trong công thức "Tiền được phép tiêu":
// tránh in hai dấu trừ ("− -1.000.000 ₫") khi quỹ đang âm.
export function formatFundDeduction(fund: number): string {
  if (fund < 0) return `+ ${formatVND(Math.abs(fund))} (quỹ đang âm)`;
  return `− ${formatVND(fund)}`;
}

export function formatFundInlineFormula(netWorth: number, fund: number): string {
  if (fund < 0) {
    return `Tài sản ròng ${formatVND(netWorth)} + ${formatVND(Math.abs(fund))} (quỹ đang âm)`;
  }
  return `Tài sản ròng ${formatVND(netWorth)} − Quỹ ${formatVND(fund)}`;
}

/**
 * Format số tiền rút gọn (Ví dụ: 1.5 tr, 500k)
 */
export function formatCompactVND(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000_000) {
    return (amount / 1_000_000_000).toFixed(1).replace('.0', '') + ' tỷ';
  }
  if (abs >= 1_000_000) {
    return (amount / 1_000_000).toFixed(1).replace('.0', '') + ' tr';
  }
  if (abs >= 1_000) {
    return (amount / 1_000).toFixed(0) + 'k';
  }
  return formatVND(amount);
}

/**
 * Format số tiền cho ô Input với dấu chấm phân tách hàng nghìn (VD: 100.000.000)
 */
export function formatNumberInputWithDots(val: string | number | undefined | null): string {
  if (val === undefined || val === null || val === '') return '';
  const cleanStr = val.toString().replace(/[^\d]/g, '');
  if (!cleanStr) return '';
  return new Intl.NumberFormat('vi-VN').format(Number(cleanStr));
}

/**
 * Chuyển chuỗi có dấu chấm phân tách về số nguyên chuẩn
 */
export function parseNumberInput(val: string | undefined | null): number {
  if (!val) return 0;
  const cleanStr = val.toString().replace(/[^\d]/g, '');
  return parseFloat(cleanStr) || 0;
}

/**
 * Format ngày tháng chỉ để lại ngày tháng năm (dd/MM/yyyy), loại bỏ hoàn toàn giờ phút
 */
export function formatDisplayDate(dateStr: string | undefined | null): string {
  if (!dateStr) return '';
  try {
    const raw = String(dateStr).trim();
    // Cắt bỏ phần giờ phút nếu có (ví dụ: 2026-09-07T14:30:00 hay 2026-09-07 14:30)
    const datePart = raw.includes('T') ? raw.split('T')[0] : raw.split(' ')[0];

    // Dạng YYYY-MM-DD
    const isoMatch = datePart.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (isoMatch) {
      const year = isoMatch[1];
      const month = isoMatch[2].padStart(2, '0');
      const day = isoMatch[3].padStart(2, '0');
      return `${day}/${month}/${year}`;
    }

    // Dạng DD/MM/YYYY
    const slashMatch = datePart.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (slashMatch) {
      const day = slashMatch[1].padStart(2, '0');
      const month = slashMatch[2].padStart(2, '0');
      const year = slashMatch[3];
      return `${day}/${month}/${year}`;
    }

    const d = parseISO(datePart);
    if (!isNaN(d.getTime())) {
      return format(d, 'dd/MM/yyyy');
    }

    return datePart;
  } catch (e) {
    return String(dateStr).slice(0, 10);
  }
}

/**
 * Format ngày ngắn (dd/MM)
 */
export function formatShortDate(dateStr: string): string {
  try {
    const d = parseISO(dateStr);
    return format(d, 'dd/MM');
  } catch (e) {
    return dateStr;
  }
}

/**
 * Lấy nhãn hiển thị thành viên linh hoạt
 */
export function getMemberLabel(
  memberId?: string | Member,
  members?: MemberProfile[]
): { name: string; tag: string; avatar: string; color: string; badgeColor: string } {
  const found = findMember(members || [], memberId);
  if (found) {
    return {
      name: found.name, tag: found.name, avatar: found.avatar || '👤', color: found.color || '#3b82f6',
      badgeColor: 'bg-primary-500/15 text-primary-700 dark:text-primary-300 border-primary-500/30',
    };
  }

  const name = memberDisplayName([], memberId || Member.FAMILY);
  const common = !memberId || memberId === Member.FAMILY;
  return {
    name, tag: name, avatar: common ? '👨‍👩‍👧' : '👤', color: common ? '#10b981' : '#64748b',
    badgeColor: common ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : 'bg-slate-500/15 text-slate-400 border-slate-500/30',
  };
}

/**
 * Tính toán chu kỳ sao kê và ngày đến hạn thanh toán của Thẻ tín dụng
 */
export function calculateCreditCardCycle(wallet: Wallet, now = new Date(), wallets = [wallet]): CreditCardStatementInfo | null {
  if (wallet.type !== WalletType.CREDIT || !wallet.statementDay || !wallet.dueDay) {
    return null;
  }

  const today = vietnamDate(now);
  const [year, month] = today.split('-').map(Number);
  const nextDate = (day: number) => {
    const thisMonth = calendarDate(year, month - 1, day);
    return thisMonth >= today ? thisMonth : calendarDate(year, month, day);
  };

  const capacity = creditCapacity(wallet, wallets);
  const creditLimit = capacity.limit;
  // Số dư thẻ tín dụng luôn âm khi nợ, chuyển về số dương biểu thị dư nợ
  const currentDebt = Math.abs(wallet.balance < 0 ? wallet.balance : 0);
  const availableLimit = capacity.available;

  const statementDate = nextDate(wallet.statementDay);
  let dueDate = nextDate(wallet.dueDay);
  const actual = wallet.creditDetails?.statement;
  let statementRemaining = 0;
  if (actual) {
    try {
      calendarDay(actual.dueDate);
      statementRemaining = remainingStatement(actual) ?? 0;
      if (statementRemaining > 0) dueDate = actual.dueDate;
    } catch { /* Ignore invalid legacy statement dates. */ }
  }
  // Chỉ báo hạn trả khi thực sự còn khoản phải trả: dư nợ theo app hoặc
  // còn phải trả theo sao kê. Thẻ nợ 0đ không có hạn trả dự kiến gây hiểu nhầm.
  const daysUntilDue = calendarDay(dueDate) - calendarDay(today);
  const daysUntilStatement = calendarDay(statementDate) - calendarDay(today);
  const isUrgent = currentDebt > 0 && daysUntilDue <= 3;

  return {
    walletId: wallet.id,
    walletName: wallet.name,
    owner: wallet.owner,
    creditLimit,
    currentDebt,
    statementRemaining,
    hasAmountOwed: currentDebt > 0 || statementRemaining > 0,
    availableLimit,
    statementDay: wallet.statementDay,
    dueDay: wallet.dueDay,
    daysUntilDue: daysUntilDue,
    daysUntilStatement: daysUntilStatement,
    isUrgent,
    dueDateFormatted: formatDisplayDate(dueDate),
    statementDateFormatted: formatDisplayDate(statementDate),
  };
}

export interface BestCardRecommendation {
  bestCard: Wallet;
  daysFree: number;
  dueDateFormatted: string;
  reason: string;
  // Thẻ được gợi ý có còn khoản phải trả không. Thẻ nợ 0đ thì banner
  // không được hiện hạn trả dự kiến (cùng lỗi KB3, chỉ khác mặt hiển thị).
  hasAmountOwed: boolean;
  // Thẻ KHÁC đang nợ gần hạn nhất (khi thẻ gợi ý không nợ): banner không
  // được ghi "Không có khoản phải trả" trong khi nhà còn nợ thẻ khác (KB27).
  debtAlert?: { cardName: string; amount: number; dueDateFormatted: string } | null;
}

/**
 * Thuật toán tính toán Thẻ tín dụng tối ưu nhất để quẹt hôm nay (Tối đa ngày miễn lãi)
 */
export function getBestCreditCardForToday(wallets: Wallet[], now = new Date(), transactions: Transaction[] = []): BestCardRecommendation | null {
  const creditCards = wallets.filter(
    (w) => w.type === WalletType.CREDIT && !w.isArchived && w.statementDay && w.dueDay && creditCapacity(w, wallets).available > 0
  );

  if (creditCards.length === 0) return null;

  const today = vietnamDate(now);
  const [year, month] = today.split('-').map(Number);

  let bestCard: Wallet | null = null;
  let bestCardId = '';
  let maxDaysFree = -1;
  let bestDueDateStr = '';
  let bestReason = '';
  let bestRank = -Infinity;
  let bestHasAmountOwed = false;

  creditCards.forEach((card) => {
    const stmtDay = card.statementDay || 20;
    const dueDay = card.dueDay || 5;

    const afterStatement = today >= calendarDate(year, month - 1, stmtDay);
    const statementMonth = month - 1 + (afterStatement ? 1 : 0);
    const statementDate = calendarDate(year, statementMonth, stmtDay);
    let dueDate = calendarDate(year, statementMonth, dueDay);
    if (dueDate <= statementDate) dueDate = calendarDate(year, statementMonth + 1, dueDay);
    const daysFree = calendarDay(dueDate) - calendarDay(today);

    const capacity = creditCapacity(card, wallets);
    const progress = creditProgress(card, transactions, now);
    const hasRewardHeadroom = progress.rewards.some(row => row.reward < row.rule.capAmount);
    const capped = progress.rewards.length > 0 && !hasRewardHeadroom;
    const rank = daysFree + (hasRewardHeadroom ? 0.4 : capped ? -0.4 : 0) + 0.1 * capacity.available / (capacity.available + 1e6);
    if (rank > bestRank) {
      bestRank = rank;
      maxDaysFree = daysFree;
      bestCard = card;
      bestCardId = card.id;
      bestDueDateStr = formatDisplayDate(dueDate);
      // Chỉ báo hạn trả khi thẻ gợi ý thực sự còn khoản phải trả. Thẻ nợ 0đ
      // mà hiện "Hạn trả dự kiến ..." gây hiểu nhầm như vẫn còn nợ (KB3).
      bestHasAmountOwed = calculateCreditCardCycle(card, now, wallets)?.hasAmountOwed ?? false;
      if (afterStatement) {
        bestReason = `Vừa qua ngày chốt sao kê (${stmtDay}/${month}) nên được miễn lãi tối đa`;
      } else if (bestHasAmountOwed) {
        bestReason = `Hạn trả dự kiến ${bestDueDateStr}`;
      } else {
        bestReason = 'Không có khoản phải trả';
      }
      bestReason += ` · Còn hạn mức ${formatVND(capacity.available)}${hasRewardHeadroom ? ' · Còn trần cashback' : capped ? ' · Đã chạm trần cashback' : ''}`;
    }
  });

  if (!bestCard) return null;

  // Thẻ gợi ý không nợ nhưng thẻ khác đang nợ: tìm thẻ nợ gần hạn nhất để
  // banner cảnh báo, tránh câu "Không có khoản phải trả" gây hiểu nhầm.
  let debtAlert: BestCardRecommendation['debtAlert'] = null;
  if (!bestHasAmountOwed) {
    let nearestDue = Infinity;
    creditCards.forEach((card) => {
      if (card.id === bestCardId) return;
      const cycle = calculateCreditCardCycle(card, now, wallets);
      if (!cycle?.hasAmountOwed) return;
      if (cycle.daysUntilDue < nearestDue) {
        nearestDue = cycle.daysUntilDue;
        debtAlert = { cardName: card.name, amount: cycle.currentDebt, dueDateFormatted: cycle.dueDateFormatted };
      }
    });
  }

  return {
    bestCard,
    daysFree: maxDaysFree,
    dueDateFormatted: bestDueDateStr,
    reason: bestReason,
    hasAmountOwed: bestHasAmountOwed,
    debtAlert,
  };
}

