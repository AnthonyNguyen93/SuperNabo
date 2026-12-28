import type { Wallet } from '@/types';

export interface ManualStatement {
  period: string;
  dueDate: string;
  amount: number;
  paid: number;
}

export function remainingStatement(statement?: Pick<ManualStatement, 'amount' | 'paid'>): number | undefined {
  if (!statement) return undefined;
  if (![statement.amount, statement.paid].every(n => Number.isSafeInteger(n) && n >= 0) || statement.paid > statement.amount) {
    throw new Error('Số tiền phải là số nguyên không âm; đã trả không vượt dư nợ sao kê.');
  }
  return statement.amount - statement.paid;
}

export function isDataSandbox(environment?: string, localFlag?: string): boolean {
  return environment === 'preview' || (environment !== 'production' && localFlag === 'true');
}

function isoDayNumber(value: string): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return undefined;
  return date.getTime() / 86_400_000;
}

function isTxInStatementWindow(statement: ManualStatement, txDate: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(statement.period)) return false;
  const dueDay = isoDayNumber(statement.dueDate);
  const startMonthDay = isoDayNumber(`${statement.period}-01`);
  const txDay = isoDayNumber((txDate || '').slice(0, 10));
  if (dueDay === undefined || startMonthDay === undefined || txDay === undefined) return false;
  return txDay >= startMonthDay - 35 && txDay <= dueDay + 15;
}

export function applyCardPaymentToStatement(wallet: Wallet, amount: number, txDate: string, now: string): Wallet {
  if (wallet.type !== 'CREDIT' || !wallet.creditDetails?.statement) return wallet;
  if (!Number.isSafeInteger(amount) || amount <= 0) return wallet;
  const statement = wallet.creditDetails.statement;
  let remaining: number | undefined;
  try {
    remaining = remainingStatement(statement);
  } catch {
    return wallet;
  }
  if (!remaining || remaining <= 0) return wallet;
  if (!isTxInStatementWindow(statement, txDate)) return wallet;
  return {
    ...wallet,
    creditDetails: {
      ...wallet.creditDetails,
      statement: {
        ...statement,
        paid: Math.min(statement.amount, statement.paid + amount),
      },
    },
    updatedAt: now,
  };
}

export function revertCardPaymentFromStatement(wallet: Wallet, amount: number, txDate: string, now: string): Wallet {
  if (wallet.type !== 'CREDIT' || !wallet.creditDetails?.statement) return wallet;
  if (!Number.isSafeInteger(amount) || amount <= 0) return wallet;
  const statement = wallet.creditDetails.statement;
  try {
    remainingStatement(statement);
  } catch {
    return wallet;
  }
  if (statement.paid <= 0) return wallet;
  if (!isTxInStatementWindow(statement, txDate)) return wallet;
  return {
    ...wallet,
    creditDetails: {
      ...wallet.creditDetails,
      statement: {
        ...statement,
        paid: Math.max(0, statement.paid - amount),
      },
    },
    updatedAt: now,
  };
}
