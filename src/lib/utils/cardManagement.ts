import type { Transaction, Wallet } from '@/types';

type CreditDetails = NonNullable<Wallet['creditDetails']>;
export type ManualStatement = NonNullable<CreditDetails['statement']>;
type PaymentLog = NonNullable<ManualStatement['paymentLog']>;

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

// The cap applies to the sum, never to the ledger transfer. A later payment
// may still cover the statement after an earlier payment is edited or removed.
function paidTotal(limit: number, log: PaymentLog): number {
  return log.payments.reduce((paid, row) => Math.min(limit, paid + row.amount), log.openingPaid);
}

function currentLog(statement: ManualStatement): PaymentLog | undefined {
  const log = statement.paymentLog;
  if (!log || log.period !== statement.period || !Number.isSafeInteger(log.openingPaid) ||
    log.openingPaid < 0 || log.openingPaid > statement.amount || !Array.isArray(log.payments)) return;
  const seen = new Set<string>();
  for (const row of log.payments) {
    if (!row?.txId || seen.has(row.txId) || !Number.isSafeInteger(row.amount) || row.amount <= 0) return;
    seen.add(row.txId);
  }
  if (paidTotal(statement.amount, log) === statement.paid) return log;
}

// The card form rebuilds the statement even when only reminders change.
// An explicit replacement of the paid total or period establishes a new baseline.
export function saveCreditDetails(previous: CreditDetails | undefined, details: CreditDetails): CreditDetails {
  const old = previous?.statement;
  const next = details.statement;
  if (!next || !old?.paymentLog) return details;
  const log = old.period === next.period && old.paid === next.paid ? currentLog(old) : undefined;
  const paymentLog = log && paidTotal(next.amount, log) === next.paid ? log : undefined;
  return { ...details, statement: { ...next, paymentLog } };
}

function targetsCard(tx: Transaction | undefined, wallet: Wallet): boolean {
  return tx?.type === 'TRANSFER' && !tx.fundOnly && tx.toWalletId === wallet.id;
}

export function statementReviewNotice(wallets: Wallet[], tx: Transaction): string | undefined {
  const card = wallets.find(w => w.type === 'CREDIT' && targetsCard(tx, w));
  const statement = card?.creditDetails?.statement;
  if (card && statement && statement.paid > 0 && isTxInStatementWindow(statement, tx.date) &&
    !currentLog(statement)?.payments.some(row => row.txId === tx.id)) {
    return `Chưa rõ khoản này đã được tính bao nhiêu vào kỳ ${statement.period} của ${card.name}. Ứng dụng sẽ giữ nguyên số đã trả của kỳ này. Hãy đối chiếu với ngân hàng ở mục “Sao kê & nhắc hạn”.`;
  }
}

export function updateStatementPayment(
  wallet: Wallet, before: Transaction | undefined, after: Transaction | undefined, now: string,
): Wallet {
  const statement = wallet.creditDetails?.statement;
  if (wallet.type !== 'CREDIT' || !statement || (!targetsCard(before, wallet) && !targetsCard(after, wallet))) return wallet;
  try {
    remainingStatement(statement);
  } catch {
    return wallet;
  }
  if (before && after && targetsCard(before, wallet) && targetsCard(after, wallet) &&
    before.amount === after.amount && before.date === after.date) return wallet;
  const log = currentLog(statement);
  const id = before?.id ?? after?.id;
  const previous = log?.payments.find(row => row.txId === id);
  // An in-window legacy transfer might already be included in a manual total.
  // Neither subtract its face value nor post it again on an edit.
  if (!previous && before && targetsCard(before, wallet) && isTxInStatementWindow(statement, before.date)) return wallet;
  const amount = after && targetsCard(after, wallet) && isTxInStatementWindow(statement, after.date) &&
    Number.isSafeInteger(after.amount) && after.amount > 0 ? after.amount : 0;
  if (!id || (previous?.amount ?? 0) === amount) return wallet;

  const payments = log?.payments.filter(row => row.txId !== id) ?? [];
  if (amount) payments.push({ txId: id, amount });
  const paymentLog = { period: statement.period, openingPaid: log?.openingPaid ?? statement.paid, payments };
  const paid = paidTotal(statement.amount, paymentLog);
  return {
    ...wallet,
    creditDetails: {
      ...wallet.creditDetails,
      statement: { ...statement, paid, paymentLog: payments.length ? paymentLog : undefined },
    },
    updatedAt: new Date(Math.max(Date.parse(now), (Date.parse(wallet.updatedAt) || 0) + 1)).toISOString(),
  };
}
