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
  creditDetails?: {remindersEnabled?: boolean; statement?: ManualStatement};
}
export interface CardReminder {walletId: string; period: string; dueDate: string; days: number}

export function planCardReminders(wallets: ReminderWallet[], now = new Date()): CardReminder[] {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)?.value;
  const today = dayNumber(`${part('year')}-${part('month')}-${part('day')}`);
  return wallets.flatMap(wallet => {
    const statement = wallet.creditDetails?.statement;
    if (wallet.type !== 'CREDIT' || wallet.isArchived || !wallet.id || wallet.creditDetails?.remindersEnabled !== true || !statement) return [];
    try {
      validateStatementDate(statement);
      const days = dayNumber(statement.dueDate) - today;
      if ((remainingStatement(statement) ?? 0) <= 0 || ![5, 3, 1, 0].includes(days)) return [];
      return [{walletId: wallet.id, period: statement.period, dueDate: statement.dueDate, days}];
    } catch { return []; } // Invalid imported records must not generate reminders.
  });
}
