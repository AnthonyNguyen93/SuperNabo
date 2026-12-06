import { calendarDate, vietnamDate } from './calendar';
import { ManualStatement, remainingStatement } from './cardManagement';

function dayNumber(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Ngày không hợp lệ.');
  const date = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error('Ngày không tồn tại.');
  return date.getTime() / 86400000;
}

export function validateStatementDate(statement: ManualStatement): void {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(statement.period)) throw new Error('Kỳ sao kê không hợp lệ.');
  dayNumber(statement.dueDate);
  remainingStatement(statement);
}

interface ReminderWallet {
  id: string;
  type: string;
  isArchived?: boolean;
  dueDay?: number;
  creditDetails?: {remindersEnabled?: boolean; reviewScheduleEnabled?: boolean; statement?: ManualStatement};
}

export interface CardReminder {walletId: string; period: string; dueDate: string; days: number; kind?: 'review'}

export function nextScheduledDueDate(dueDay?: number, now = new Date()) {
  if (!dueDay || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) return undefined;
  const today = vietnamDate(now);
  const [year, month] = today.split('-').map(Number);
  const current = calendarDate(year, month - 1, dueDay);
  return current >= today ? current : calendarDate(year, month, dueDay);
}

export function planCardReminders(wallets: ReminderWallet[], now = new Date()): CardReminder[] {
  const today = dayNumber(vietnamDate(now));
  return wallets.flatMap((wallet): CardReminder[] => {
    if (wallet.type !== 'CREDIT' || wallet.isArchived || !wallet.id) return [];
    const details = wallet.creditDetails;
    const statement = details?.statement;
    if (details?.remindersEnabled && statement) {
      try {
        validateStatementDate(statement);
        if ((remainingStatement(statement) ?? 0) > 0) {
          const days = dayNumber(statement.dueDate) - today;
          return [5, 3, 1, 0].includes(days) ?
            [{walletId: wallet.id, period: statement.period, dueDate: statement.dueDate, days}] : [];
        }
      } catch { /* An invalid statement cannot trigger payment reminders. */ }
    }
    const dueDate = details?.reviewScheduleEnabled ? nextScheduledDueDate(wallet.dueDay, now) : undefined;
    if (!dueDate) return [];
    const days = dayNumber(dueDate) - today;
    return [5, 3, 1, 0].includes(days) ?
      [{walletId: wallet.id, period: dueDate.slice(0, 7), dueDate, days, kind: 'review'}] : [];
  });
}
