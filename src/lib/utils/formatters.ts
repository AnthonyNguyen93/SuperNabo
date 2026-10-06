import { CreditCardStatementInfo, Member, MemberProfile, Wallet, WalletType } from '@/types';
import { format, parseISO, isToday, isYesterday, differenceInDays } from 'date-fns';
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
  if (members && members.length > 0) {
    const found = members.find((m) => m.id === memberId);
    if (found) {
      return {
        name: found.name,
        tag: found.name,
        avatar: found.avatar || '👤',
        color: found.color || '#3b82f6',
        badgeColor: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
      };
    }
  }

  // Fallback for default enum/legacy IDs
  switch (memberId) {
    case Member.HUSBAND:
    case 'HUSBAND':
      return { name: 'Chồng', tag: 'Anh', avatar: '👨', color: '#3b82f6', badgeColor: 'bg-blue-500/15 text-blue-400 border-blue-500/30' };
    case Member.WIFE:
    case 'WIFE':
      return { name: 'Vợ Yêu', tag: 'Vợ Yêu', avatar: '👩', color: '#ec4899', badgeColor: 'bg-pink-500/15 text-pink-400 border-pink-500/30' };
    case Member.FAMILY:
    case 'FAMILY':
      return { name: 'Cả nhà', tag: 'Chung', avatar: '👨‍👩‍👧', color: '#10b981', badgeColor: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' };
    default:
      return { name: memberId || 'Chung', tag: memberId || 'Chung', avatar: '👤', color: '#64748b', badgeColor: 'bg-slate-500/15 text-slate-400 border-slate-500/30' };
  }
}

/**
 * Tính toán chu kỳ sao kê và ngày đến hạn thanh toán của Thẻ tín dụng
 */
export function calculateCreditCardCycle(wallet: Wallet): CreditCardStatementInfo | null {
  if (wallet.type !== WalletType.CREDIT || !wallet.statementDay || !wallet.dueDay) {
    return null;
  }

  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth(); // 0 - 11
  const currentDate = today.getDate();

  const creditLimit = wallet.creditLimit || 0;
  // Số dư thẻ tín dụng luôn âm khi nợ, chuyển về số dương biểu thị dư nợ
  const currentDebt = Math.abs(wallet.balance < 0 ? wallet.balance : 0);
  const availableLimit = Math.max(0, creditLimit - currentDebt);

  // Tính ngày sao kê tiếp theo
  let nextStatementDate = new Date(currentYear, currentMonth, wallet.statementDay);
  if (currentDate > wallet.statementDay) {
    // Nếu đã qua ngày sao kê tháng này, ngày sao kê tiếp là tháng sau
    nextStatementDate = new Date(currentYear, currentMonth + 1, wallet.statementDay);
  }

  // Tính ngày đến hạn thanh toán tiếp theo
  let nextDueDate = new Date(currentYear, currentMonth, wallet.dueDay);
  if (currentDate > wallet.dueDay) {
    nextDueDate = new Date(currentYear, currentMonth + 1, wallet.dueDay);
  }

  const daysUntilDue = differenceInDays(nextDueDate, today);
  const daysUntilStatement = differenceInDays(nextStatementDate, today);

  const isUrgent = currentDebt > 0 && daysUntilDue >= 0 && daysUntilDue <= 3;

  return {
    walletId: wallet.id,
    walletName: wallet.name,
    owner: wallet.owner,
    creditLimit,
    currentDebt,
    availableLimit,
    statementDay: wallet.statementDay,
    dueDay: wallet.dueDay,
    daysUntilDue: Math.max(0, daysUntilDue),
    daysUntilStatement: Math.max(0, daysUntilStatement),
    isUrgent,
    dueDateFormatted: format(nextDueDate, 'dd/MM/yyyy'),
    statementDateFormatted: format(nextStatementDate, 'dd/MM/yyyy'),
  };
}

export interface BestCardRecommendation {
  bestCard: Wallet;
  daysFree: number;
  dueDateFormatted: string;
  reason: string;
}

/**
 * Thuật toán tính toán Thẻ tín dụng tối ưu nhất để quẹt hôm nay (Tối đa ngày miễn lãi)
 */
export function getBestCreditCardForToday(wallets: Wallet[]): BestCardRecommendation | null {
  const creditCards = wallets.filter(
    (w) => w.type === WalletType.CREDIT && !w.isArchived && w.statementDay && w.dueDay
  );

  if (creditCards.length === 0) return null;

  const today = new Date();
  const currentDate = today.getDate();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();

  let bestCard: Wallet | null = null;
  let maxDaysFree = -1;
  let bestDueDateStr = '';
  let bestReason = '';

  creditCards.forEach((card) => {
    const stmtDay = card.statementDay || 20;
    const dueDay = card.dueDay || 5;

    let targetDueDate: Date;
    // Nếu hôm nay đã qua ngày chốt sao kê, giao dịch này rơi vào kỳ sao kê tháng sau -> hạn trả là tháng kế tiếp nữa
    if (currentDate >= stmtDay) {
      targetDueDate = new Date(currentYear, currentMonth + 2, dueDay);
    } else {
      // Chưa qua ngày chốt sao kê tháng này -> hạn trả là tháng sau
      targetDueDate = new Date(currentYear, currentMonth + 1, dueDay);
    }

    const daysFree = differenceInDays(targetDueDate, today);

    if (daysFree > maxDaysFree) {
      maxDaysFree = daysFree;
      bestCard = card;
      bestDueDateStr = format(targetDueDate, 'dd/MM/yyyy');
      if (currentDate >= stmtDay) {
        bestReason = `Vừa qua ngày chốt sao kê (${stmtDay}/${currentMonth + 1}) nên được miễn lãi tối đa`;
      } else {
        bestReason = `Hạn trả nợ xa nhất (${bestDueDateStr})`;
      }
    }
  });

  if (!bestCard) return null;

  return {
    bestCard,
    daysFree: maxDaysFree,
    dueDateFormatted: bestDueDateStr,
    reason: bestReason,
  };
}

