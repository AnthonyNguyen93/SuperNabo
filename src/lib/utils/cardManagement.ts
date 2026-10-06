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
