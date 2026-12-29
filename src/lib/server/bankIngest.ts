import { createHash, randomUUID } from 'node:crypto';
import { describeAlertWalletMismatch, matchAlertWallet, type BankAlert, type BankCode } from '@/lib/email-parsers';
import { mergeFullState, recalculateWalletBalances, RETIRED_WALLET_IDS } from '@/lib/sync/merger';
import { containsPhrase, matchCategory, normalizeVi, suggestsInternal } from '@/lib/utils/autoCategorize';
import { calendarDay, vietnamDate } from '@/lib/utils/calendar';
import { applyCardPaymentToStatement } from '@/lib/utils/cardManagement';
import { formatVND } from '@/lib/utils/formatters';
import { buildReconcileItem, canAcquireLock, findManualMatch, linkManualTx, shouldQueueItem,
  shouldRetryFailed, type ManualMailboxProgress, type ReconcileItem } from '@/lib/utils/manualGmailReconcile';
import { isVndPurchaseWallet, marketplacePhone } from '@/lib/utils/phonePurchases';
import { Member, TransactionType, WalletType, type Transaction, type Wallet } from '@/types';
import { CloudDbManager, type FamilyData } from './cloudDb';
import { PushNotificationManager } from './pushManager';

export const defaultTriageThreshold = 3_000_000;
const cooldown = 20_000;
const leaseDuration = 90_000;
const maxGmailMessageId = BigInt('0xffffffffffffffff');

export type GmailScanStage = 'connect' | 'search' | 'read' | 'save';

type EventStatus = 'success' | 'duplicate' | 'pending' | 'parse_error' | 'unmatched' | 'sync_error' | 'scan_complete' | 'matched' | 'skipped';

interface IngestLog {
  at: string;
  status: EventStatus;
  bankCode?: string;
  txId?: string;
  reportedBalance?: number;
  balanceAfter?: number;
  reason?: string;
  scanErrors?: { slot: number; stage: GmailScanStage }[];
}
interface IngestEvent extends IngestLog {
  externalId: string;
  walletId: string;
  amount: number;
  direction: BankAlert['direction'];
  occurredAt: string;
  balanceBefore: number;
}

type GmailScanCursor = { mailbox: string; since: string; uid: number; startedAt: string };
export interface GmailMailboxProgress {
  cursor?: GmailScanCursor;
  completedAt?: string;
  lastConnectedAt?: string;
  lastScanStatus?: 'complete' | 'partial' | 'error';
  scanErrorStage?: GmailScanStage;
  checked?: number;
  added?: number;
}

export interface BankAutomation {
  processedMessageIds?: Record<string, string>;
  // Thư đã thử mà lỗi (không đọc được hoặc không ghép được ví): ghi lại một lần
  // kèm lý do, để các lần quét sau không ghi log trùng cho cùng một thư. Tăng
  // GMAIL_PARSER_VERSION mỗi khi sửa parser thì thư cũ được thử lại một lần.
  failedMessageIds?: Record<string, { status: 'parse_error' | 'unmatched'; reason: string; at: string; parser: number }>;
  ingestEvents?: Record<string, IngestEvent>;
  logs?: IngestLog[];
  triageThreshold?: number;
  lastSyncedAt?: string;
  lastAttemptAt?: string;
  lastConnectedAt?: string;
  scanCursor?: GmailScanCursor;
  gmailMailboxes?: Record<string, GmailMailboxProgress>;
  gmailLegacyMigrated?: boolean;
  // Tiến độ quét tay ("Cập nhật giao dịch"): lưu riêng từng Gmail, không chạm
  // tới mốc completedAt/cursor của lịch tự động để cron còn quét bù được.
  manualGmailMailboxes?: Record<string, ManualMailboxProgress>;
  // Thư quét tay chưa xử lý dứt (khớp mơ hồ, chưa khớp ví, lỗi đọc): đưa vào
  // Hộp Chờ Xác Nhận kèm lý do, không tạo giao dịch tiền để tránh trùng.
  reconcileQueue?: Record<string, ReconcileItem>;
  // Thư trong Hộp Chờ đã được người dùng bấm "Bỏ qua": lần quét sau không đưa
  // lại vào Hộp Chờ, nhưng thêm ví/thẻ rồi quét lại vẫn khớp được bình thường.
  dismissedReconcileIds?: Record<string, string>;
  lock?: { token: string; until: number };
  cooldownUntil?: number;
}

export const digest = (text: string) => createHash('sha256').update(text).digest('hex');

// Tăng số này mỗi khi sửa parser/ghép ví Gmail: thư từng lỗi sẽ được thử lại
// một lần với parser mới, thay vì bị bỏ qua vĩnh viễn.
// v6: bỏ qua thư sao kê ngân hàng (trước đây sao kê BIDV/VPBank bị bóc thành
// giao dịch rác); thư sao kê từng kẹt lỗi/hàng chờ sẽ được thử lại và bỏ qua.
export const GMAIL_PARSER_VERSION = 6;

export function normalizeMessageId(value?: string) {
  const clean = value?.trim().replace(/^<\s*|\s*>$/g, '').trim().toLowerCase();
  return clean && /^[^\s<>@]+@[^\s<>@]+$/.test(clean) ? clean : undefined;
}

interface Receipt {
  externalId: string;
  keys: string[];
  legacyGmailId?: string;
}

export function gmailReceipt(mailbox: string, uidValidity: bigint, uid: number,
  messageId?: string, emailId?: string): Receipt {
  const identity = normalizeMessageId(messageId);
  const uidKey = `uid:${digest(mailbox.toLowerCase())}:${uidValidity}:${uid}`;
  const externalId = identity ? `gmail:${digest(identity)}` : uidKey;
  // X-GM-MSGID is an unsigned 64-bit decimal. The old script stored the same ID in hex.
  const numericId = emailId && /^[1-9]\d{0,19}$/.test(emailId) ? BigInt(emailId) : undefined;
  const legacyGmailId = numericId && numericId <= maxGmailMessageId ? numericId.toString(16) : undefined;
  const keys = identity ? [uidKey, externalId] : [uidKey];
  if (legacyGmailId) keys.push(`gm:${digest(legacyGmailId)}`);
  return { externalId, keys, legacyGmailId };
}

export function quickReceipt(text: string, eventId?: string) {
  const normalized = text.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  const externalId = `quick:${digest(JSON.stringify(eventId ? ['id', eventId.trim()] : ['text', normalized]))}`;
  return { externalId, keys: [externalId] };
}

export function automationSettings(current: FamilyData) {
  const automation = current.bankAutomation;
  const mailboxes = Object.values(automation?.gmailMailboxes || {});
  return {
    triageThreshold: automation?.triageThreshold ?? defaultTriageThreshold,
    lastSyncedAt: mailboxes.flatMap(mailbox => mailbox.completedAt || []).sort().at(-1) || automation?.lastSyncedAt,
    lastAttemptAt: automation?.lastAttemptAt,
    lastConnectedAt: mailboxes.flatMap(mailbox => mailbox.lastConnectedAt || []).sort().at(-1) || automation?.lastConnectedAt,
    reconcileQueueCount: Object.keys(automation?.reconcileQueue || {}).length,
    logs: automation?.logs || [],
  };
}

export function gmailMailboxProgress(automation: BankAutomation | undefined, key: string, primary: boolean): GmailMailboxProgress {
  const saved = automation?.gmailMailboxes?.[key];
  if (saved) return saved;
  const cursor = automation?.scanCursor;
  if (!primary || automation?.gmailLegacyMigrated || (cursor && !cursor.mailbox.startsWith(key + ':'))) return {};
  return { cursor, completedAt: automation?.lastSyncedAt, lastConnectedAt: automation?.lastConnectedAt };
}

function withLog(automation: BankAutomation, log: IngestLog): BankAutomation {
  return { ...automation, logs: [log, ...(automation.logs || [])].slice(0, 10) };
}

export async function setTriageThreshold(familyCode: string, triageThreshold: number) {
  return CloudDbManager.updateFamilyData(familyCode, current => ({
    data: { ...current, bankAutomation: { ...current.bankAutomation, triageThreshold } },
    result: triageThreshold,
  }));
}

export async function acquireGmailSync(familyCode: string, now = Date.now()) {
  const token = randomUUID();
  return CloudDbManager.updateFamilyData<string | null>(familyCode, current => {
    const automation = current.bankAutomation || {};
    if (!canAcquireLock(automation, now)) return { result: null };
    return {
      data: { ...current, bankAutomation: { ...automation, lock: { token, until: now + leaseDuration }, lastAttemptAt: new Date(now).toISOString() } },
      result: token,
    };
  });
}

// Kết thúc một lượt quét tay: chỉ lưu tiến độ quét tay, không chạm tới mốc
// completedAt/cursor của lịch tự động. Lượt xong thì đặt chờ 20 giây như lịch
// tự động; lượt còn dở (partial) hoặc lỗi thì không đặt chờ để vòng quét tiếp
// theo gọi ngay được và người dùng bấm lại được ngay.
export async function finishManualGmailSync(familyCode: string, token: string,
  mailboxes: Record<string, ManualMailboxProgress>, failed = false, partial = false, now = Date.now()) {
  await CloudDbManager.updateFamilyData(familyCode, current => {
    const automation = current.bankAutomation || {};
    if (automation.lock?.token !== token || automation.lock.until <= now) return { result: undefined };
    const updated = { ...automation, lock: undefined,
      lastAttemptAt: new Date(now).toISOString(),
      ...(partial || failed ? {} : { cooldownUntil: now + cooldown }),
      manualGmailMailboxes: { ...automation.manualGmailMailboxes, ...mailboxes } };
    return { data: { ...current, bankAutomation: updated }, result: undefined };
  });
}

export async function finishGmailSync(familyCode: string, token: string,
  progress?: { mailboxes: Record<string, GmailMailboxProgress>; migratedPrimary: boolean; scanErrors?: IngestLog['scanErrors'] }, failed = false, now = Date.now()) {
  await CloudDbManager.updateFamilyData(familyCode, current => {
    const automation = current.bankAutomation || {};
    if (automation.lock?.token !== token || automation.lock.until <= now) return { result: undefined };
    const at = new Date(now).toISOString();
    const mailboxes = { ...automation.gmailMailboxes };
    for (const [key, result] of Object.entries(progress?.mailboxes || {})) {
      const lastConnectedAt = [result.lastConnectedAt, mailboxes[key]?.lastConnectedAt].flatMap(value => value || []).sort().at(-1);
      mailboxes[key] = { ...result, lastConnectedAt };
    }
    const updated = { ...automation, lock: undefined, lastAttemptAt: at, cooldownUntil: now + cooldown,
      gmailMailboxes: mailboxes, gmailLegacyMigrated: automation.gmailLegacyMigrated || progress?.migratedPrimary };
    const scanned = Object.entries(progress?.mailboxes || {});
    const recovered = scanned.length > 0 && scanned.every(([, result]) => result.lastScanStatus === 'complete') &&
      scanned.some(([key]) => automation.gmailMailboxes?.[key]?.lastScanStatus !== 'complete');
    const status = failed ? 'sync_error' : recovered ? 'scan_complete' : undefined;
    return {
      data: { ...current, bankAutomation: status ? withLog(updated, { at, status, scanErrors: progress?.scanErrors?.length ? progress.scanErrors : undefined }) : updated },
      result: undefined,
    };
  });
}

export async function recordGmailConnections(familyCode: string, connections: { key: string; primary: boolean }[]) {
  if (!connections.length) return;
  const at = new Date().toISOString();
  await CloudDbManager.updateFamilyData(familyCode, current => {
    const automation = current.bankAutomation || {};
    const mailboxes = { ...automation.gmailMailboxes };
    for (const { key, primary } of connections) {
      mailboxes[key] = { ...gmailMailboxProgress(automation, key, primary), lastConnectedAt: at };
    }
    return {
      data: { ...current, bankAutomation: { ...automation, gmailMailboxes: mailboxes,
        gmailLegacyMigrated: automation.gmailLegacyMigrated || connections.some(connection => connection.primary) } },
      result: undefined,
    };
  });
}

function familyCategory(current: FamilyData, wallet: Wallet, alert: BankAlert, type: 'INCOME' | 'EXPENSE', threshold: number) {
  const note = alert.merchantOrNote;
  const marketplace = ['shopee', 'tiktok shop', 'lazada', 'tiki'].some(shop => containsPhrase(note, shop));
  const internal = suggestsInternal(note) || [
    'chuyen khoan', 'chuyen tien', 'card payment', 'payment received', 'transfer', 'repayment',
  ].some(phrase => containsPhrase(note, phrase));
  if (alert.currency !== 'VND' || internal || alert.amount >= (marketplace ? threshold : Math.min(threshold, 2_000_000))) return;
  const category = matchCategory(note, type, current.categories, wallet.owner);
  if (category?.keywords?.some(keyword => keyword.trim().length >= 4 && containsPhrase(note, keyword))) return category;
}

type IngestResult = { status: EventStatus | 'lock_lost'; tx?: Transaction; wallet?: Wallet; balanceAfter?: number; queued?: boolean };
// Ví đích của lần chuyển tiền: khớp duy nhất theo 4 số cuối tài khoản (không
// cần biết ngân hàng đích, vì thư thường không ghi rõ). Nhiều ví cùng 4 số
// cuối hoặc không ví nào khớp thì trả undefined để giữ cách xử lý cũ.
function matchCounterWallet(alert: BankAlert, wallets: Wallet[], source: Wallet): Wallet | undefined {
  if (!alert.counterLast4) return undefined;
  const matches = wallets.filter(wallet => !wallet.isArchived && !RETIRED_WALLET_IDS.includes(wallet.id) && wallet.id !== source.id &&
    (wallet.currency || 'VND') === (source.currency || 'VND') &&
    wallet.accountNumber?.replace(/\D/g, '').slice(-4) === alert.counterLast4);
  return matches.length === 1 ? matches[0] : undefined;
}

const CARD_PAYMENT_NOTE_RE = /\b(sao ke|the tin dung|thanh toan the|tra no|trich no|card payment|credit card|visa|mastercard|jcb|auto[- ]?debit|hoan han muc)\b/i;

function isCardPaymentNote(note?: string): boolean {
  if (!note) return false;
  return CARD_PAYMENT_NOTE_RE.test(normalizeVi(note));
}

function safeCalendarDay(dateStr?: string): number | undefined {
  const part = (dateStr || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(part)) return undefined;
  try {
    return calendarDay(part);
  } catch {
    return undefined;
  }
}

function tryPairCardPayment(
  current: FamilyData,
  creditWallet: Wallet,
  amount: number,
  occurredAt: string,
  receipt: { externalId: string; keys: string[] },
  now: string,
  source: 'PARSER_EMAIL' | 'WEBHOOK',
  alert?: BankAlert,
): { kind: 'matched' | 'converted'; tx: Transaction; data: FamilyData } | null {
  if (creditWallet.type !== WalletType.CREDIT || !Number.isSafeInteger(amount) || amount <= 0) return null;
  const occurredMs = Date.parse(occurredAt);
  if (!Number.isFinite(occurredMs)) return null;
  const alertDate = vietnamDate(new Date(occurredMs)).slice(0, 10);
  const alertDay = safeCalendarDay(alertDate);
  if (alertDay === undefined) return null;

  const automation = current.bankAutomation || {};
  const receipts = automation.processedMessageIds || {};
  const { [receipt.externalId]: _failed, ...remainingFailed } = automation.failedMessageIds || {};
  const { [receipt.externalId]: _queued, ...remainingQueue } = automation.reconcileQueue || {};
  const { [receipt.externalId]: _dismissed, ...remainingDismissed } = automation.dismissedReconcileIds || {};
  const lastUpdated = new Date(Math.max(Date.now(), (Date.parse(current.lastUpdated || '') || 0) + 1)).toISOString();

  // Pass 1: Existing TRANSFER to this credit card (same amount, within ±1 day)
  const transferMatches = current.transactions.filter(row => {
    if (row.type !== TransactionType.TRANSFER || row.toWalletId !== creditWallet.id || row.amount !== amount) return false;
    const txDay = safeCalendarDay(row.date);
    return txDay !== undefined && Math.abs(txDay - alertDay) <= 1;
  });
  if (transferMatches.length === 1) {
    const existingTx = transferMatches[0];
    const alreadyRecordedCreditLeg = Object.values(automation.ingestEvents || {}).some(
      ev => ev?.txId === existingTx.id && ev.walletId === creditWallet.id && ev.direction === 'CREDIT',
    );
    // addTransaction and the email transfer path post the payment when writing
    // the TRANSFER. A manual transfer has no ingestEvent, so its absence does
    // not mean the statement is unpaid. Keep the legacy zero-paid backfill only.
    const updatedWallets = alreadyRecordedCreditLeg || creditWallet.creditDetails?.statement?.paid !== 0
      ? current.wallets
      : current.wallets.map(w => w.id === creditWallet.id
          ? applyCardPaymentToStatement(w, amount, existingTx.date, now)
          : w);
    const event: IngestEvent = {
      at: now, status: 'matched', bankCode: alert?.bankCode, externalId: receipt.externalId,
      txId: existingTx.id, walletId: creditWallet.id, amount,
      direction: 'CREDIT', occurredAt, reportedBalance: alert?.reportedBalance,
      balanceBefore: creditWallet.balance, balanceAfter: creditWallet.balance,
    };
    const updatedAutomation = withLog({
      ...automation,
      failedMessageIds: remainingFailed,
      reconcileQueue: remainingQueue,
      dismissedReconcileIds: remainingDismissed,
      ingestEvents: { ...automation.ingestEvents, [receipt.externalId]: event },
      processedMessageIds: { ...receipts, ...Object.fromEntries(receipt.keys.map(key => [key, existingTx.id])) },
    }, { at: now, status: 'matched', bankCode: alert?.bankCode, txId: existingTx.id,
      reportedBalance: alert?.reportedBalance, balanceAfter: creditWallet.balance });
    return {
      kind: 'matched',
      tx: existingTx,
      data: { ...current, wallets: updatedWallets, lastUpdated, updatedBy: source, bankAutomation: updatedAutomation },
    };
  }

  // Pass 2: Unique checking-account DEBIT email (same amount, within ±1 day)
  const checkingMatches = current.transactions.filter(row => {
    if (row.type !== TransactionType.EXPENSE || row.source !== 'PARSER_EMAIL' || row.phoneTradeId || row.amount !== amount) {
      return false;
    }
    const txDay = safeCalendarDay(row.date);
    if (txDay === undefined || Math.abs(txDay - alertDay) > 1) return false;
    const sourceWallet = current.wallets.find(w => w.id === row.walletId);
    if (!sourceWallet || sourceWallet.type !== WalletType.CHECKING || sourceWallet.isArchived) return false;
    if ((sourceWallet.currency || 'VND') !== (creditWallet.currency || 'VND')) return false;
    return row.triageStatus === 'PENDING_TRIAGE' || isCardPaymentNote(row.note);
  });
  if (checkingMatches.length === 1) {
    const sourceTx = checkingMatches[0];
    const sourceWallet = current.wallets.find(w => w.id === sourceTx.walletId)!;
    const cardLabel = `Trả thẻ ${creditWallet.name}`;
    const note = sourceTx.note
      ? (sourceTx.note.toLowerCase().includes(creditWallet.name.toLowerCase()) ? sourceTx.note : `${sourceTx.note} · ${cardLabel}`)
      : cardLabel;
    const convertedTx: Transaction = {
      ...sourceTx,
      type: TransactionType.TRANSFER,
      walletId: sourceWallet.id,
      toWalletId: creditWallet.id,
      categoryId: undefined,
      flowType: 'INTERNAL',
      triageStatus: 'CONFIRMED',
      note,
      updatedAt: now,
    };
    const updatedTransactions = current.transactions.map(row => row.id === sourceTx.id ? convertedTx : row);
    const recalculated = recalculateWalletBalances(current.wallets, updatedTransactions);
    const updatedWallets = recalculated.map(w => w.id === creditWallet.id
      ? applyCardPaymentToStatement(w, amount, convertedTx.date, now)
      : w);
    const balanceAfter = updatedWallets.find(w => w.id === creditWallet.id)?.balance ?? creditWallet.balance;
    const event: IngestEvent = {
      at: now, status: 'success', bankCode: alert?.bankCode, externalId: receipt.externalId,
      txId: convertedTx.id, walletId: creditWallet.id, amount,
      direction: 'CREDIT', occurredAt, reportedBalance: alert?.reportedBalance,
      balanceBefore: creditWallet.balance, balanceAfter,
    };
    const updatedAutomation = withLog({
      ...automation,
      failedMessageIds: remainingFailed,
      reconcileQueue: remainingQueue,
      dismissedReconcileIds: remainingDismissed,
      ingestEvents: { ...automation.ingestEvents, [receipt.externalId]: event },
      processedMessageIds: { ...receipts, ...Object.fromEntries(receipt.keys.map(key => [key, convertedTx.id])) },
    }, { at: now, status: 'success', bankCode: alert?.bankCode, txId: convertedTx.id,
      reportedBalance: alert?.reportedBalance, balanceAfter });
    return {
      kind: 'converted',
      tx: convertedTx,
      data: { ...current, transactions: updatedTransactions, wallets: updatedWallets, lastUpdated, updatedBy: source, bankAutomation: updatedAutomation },
    };
  }

  return null;
}

export async function ingestBankAlert(familyCode: string, options: {
  receipt: Receipt;
  alert?: BankAlert;
  // Lý do đọc thư lỗi do bên gọi (gmailImap) xác định; không có thì dùng lý do chung.
  parseReason?: string;
  source: 'PARSER_EMAIL' | 'WEBHOOK';
  gmailLock?: string;
  // Quét tay ("Cập nhật giao dịch"): thử lại thư từng lỗi, đối chiếu với giao
  // dịch nhập tay, thư chưa xử lý dứt thì đưa vào Hộp Chờ. Lịch tự động giữ
  // hành vi cũ (mode mặc định 'cron').
  mode?: 'cron' | 'manual';
  // Ngân hàng của thư (biết chắc từ người gửi tin cậy) và thời điểm thư đến,
  // để quét tay đưa cả thư lỗi đọc vào Hộp Chờ kèm lý do rõ ràng.
  bankCode?: BankCode;
  receivedAt?: string;
  // Bỏ qua bước đối chiếu với giao dịch nhập tay (dùng khi người dùng đã chọn
  // "Tạo giao dịch mới" trong Hộp Chờ).
  skipManualMatch?: boolean;
  // Thư cũ bỏ qua theo quyết định của parser (vd thư giao dịch thẻ MB trước
  // 2026-12-10 đã nằm trong số dư thẻ chỉnh tay, hoặc thư sao kê ngân hàng):
  // đánh dấu đã xử lý, không tạo giao dịch và không đưa vào Hộp Chờ.
  skip?: boolean;
  skipKind?: 'statement' | 'mb-card-mail-cutoff';
}): Promise<IngestResult> {
  const { receipt, alert, parseReason, source, gmailLock, mode = 'cron', bankCode, receivedAt, skipManualMatch, skip, skipKind } = options;
  return CloudDbManager.updateFamilyData<IngestResult>(familyCode, current => {
    const automation = current.bankAutomation || {};
    const now = new Date().toISOString();
    if (gmailLock && (automation.lock?.token !== gmailLock || automation.lock.until <= Date.now())) {
      return { result: { status: 'lock_lost' } };
    }
    const log = (status: EventStatus, reason?: string) => ({ at: now, status, bankCode: alert?.bankCode ?? bankCode, ...(reason ? { reason } : {}) });
    const record = (status: EventStatus, state = automation, reason?: string) => ({
      data: { ...current, bankAutomation: withLog(state, log(status, reason)) }, result: { status },
    });
    const recordFailure = (status: 'parse_error' | 'unmatched', reason: string) => record(status, {
      ...automation,
      failedMessageIds: { ...automation.failedMessageIds, [receipt.externalId]: { status, reason, at: now, parser: GMAIL_PARSER_VERSION } },
    }, reason);
    // Quét tay: thư lỗi chưa xử lý dứt thì đưa vào Hộp Chờ kèm lý do, đồng
    // thời vẫn ghi lại lỗi để lần quét sau thử lại (vd sau khi thêm ví/thẻ).
    // Người dùng đã bấm "Bỏ qua" thì không đưa lại vào Hộp Chờ nữa.
    const queueForReview = (item: ReconcileItem, failure?: { status: 'parse_error' | 'unmatched'; reason: string }) => {
      if (!shouldQueueItem(item.externalId, automation.dismissedReconcileIds)) return { result: { status: 'duplicate' as const } };
      const state: BankAutomation = { ...automation,
        ...(failure ? { failedMessageIds: { ...automation.failedMessageIds,
          [receipt.externalId]: { ...failure, at: now, parser: GMAIL_PARSER_VERSION } } } : {}),
        reconcileQueue: { ...automation.reconcileQueue, [item.externalId]: item } };
      return { data: { ...current, bankAutomation: withLog(state, log(failure?.status ?? 'pending', failure?.reason)) },
        result: { status: failure?.status ?? 'pending', queued: true } as IngestResult };
    };
    const id = `bank:${digest(receipt.externalId)}`;
    const receipts = automation.processedMessageIds || {};
    // Dấu "reconcile:<id>" chỉ nghĩa là thư từng vào Hộp Chờ đối chiếu,
    // chưa phải giao dịch đã ghi: không được tính là "đã có" để trả trùng
    // lặp, nếu không thư kẹt sẽ không bao giờ được thử lại bằng parser mới.
    const existing = receipt.keys.map(key => receipts[key]).find(value => Boolean(value) && !String(value).startsWith('reconcile:')) ||
      current.transactions.find(tx => tx.externalId === receipt.externalId)?.id ||
      (receipt.legacyGmailId && current.transactions.find(tx => tx.source === 'WEBHOOK' &&
        tx.rawMessage?.match(/^ID: ([\da-f]{1,16})\r?\n/i)?.[1].toLowerCase() === receipt.legacyGmailId)?.id) ||
      (Object.hasOwn(current.deletedTxIds || {}, id) ? id : undefined);
    if (existing) {
      const newKeys = receipt.keys.filter(key => !Object.hasOwn(receipts, key));
      const latest = automation.logs?.[0];
      if (!newKeys.length && (source === 'WEBHOOK' || latest?.status === 'duplicate')) return { result: { status: 'duplicate' } };
      return record('duplicate', { ...automation, processedMessageIds: {
        ...receipts, ...Object.fromEntries(newKeys.map(key => [key, existing])),
      } });
    }
    // Thư bỏ qua theo quyết định của parser (thư sao kê ngân hàng, hoặc thư
    // giao dịch thẻ MB trước 2026-12-10 đã nằm trong số dư thẻ chỉnh tay):
    // đánh dấu đã xử lý để lần quét sau không thử lại, ghi log, không tạo
    // giao dịch và không đưa vào Hộp Chờ.
    if (skip) {
      const { [receipt.externalId]: _failed, ...remainingFailed } = automation.failedMessageIds || {};
      const { [receipt.externalId]: _queued, ...remainingQueue } = automation.reconcileQueue || {};
      return record('skipped', { ...automation, failedMessageIds: remainingFailed, reconcileQueue: remainingQueue,
        processedMessageIds: { ...receipts,
          ...Object.fromEntries(receipt.keys.map(key => [key, `skipped:${skipKind ?? 'mb-card-mail-cutoff'}`])) } },
        parseReason || 'thư cũ đã nằm trong số dư chỉnh tay nên bỏ qua');
    }
    // Thư từng lỗi với parser hiện tại thì lịch tự động bỏ qua, không ghi log
    // trùng mỗi lần quét. Parser mới (tăng GMAIL_PARSER_VERSION) sẽ thử lại thư
    // này một lần. Quét tay thì thử lại luôn cả hai dạng lỗi.
    const failed = automation.failedMessageIds?.[receipt.externalId];
    if (failed && failed.parser === GMAIL_PARSER_VERSION && !shouldRetryFailed(failed.status, mode)) {
      return { result: { status: failed.status } };
    }
    if (!alert) {
      const reason = parseReason || 'không đọc được nội dung thư hoặc thư không phải biến động ngân hàng';
      if (mode === 'manual' && bankCode) {
        return queueForReview(buildReconcileItem({ externalId: receipt.externalId, receiptKeys: receipt.keys,
          bankCode, occurredAt: receivedAt ?? now, note: reason, candidateTxIds: [], reason: 'parse_error',
          reasonDetail: reason, at: now }), { status: 'parse_error', reason });
      }
      return recordFailure('parse_error', reason);
    }
    const wallet = matchAlertWallet(alert, current.wallets);
    if (!wallet) {
      const reason = describeAlertWalletMismatch(alert, current.wallets);
      if (mode === 'manual') {
        return queueForReview(buildReconcileItem({ externalId: receipt.externalId, receiptKeys: receipt.keys,
          alert, occurredAt: alert.occurredAt, note: alert.merchantOrNote, candidateTxIds: [],
          reason: 'unmatched', reasonDetail: reason, at: now }), { status: 'unmatched', reason });
      }
      return recordFailure('unmatched', reason);
    }
    // Quét tay: đối chiếu với giao dịch đã nhập tay trước khi ghi dòng mới.
    if (mode === 'manual' && !skipManualMatch) {
      const match = findManualMatch(alert, wallet, current.transactions);
      if (match.kind === 'unique' && match.tx) {
        const linked = linkManualTx(match.tx, receipt.externalId, now);
        const merged = mergeFullState(current, { transactions: [linked] });
        const balanceAfter = merged.wallets.find(row => row.id === wallet.id)!.balance;
        const event: IngestEvent = {
          ...log('matched'), externalId: receipt.externalId, txId: linked.id, walletId: wallet.id, amount: linked.amount,
          direction: alert.direction, occurredAt: alert.occurredAt, reportedBalance: alert.reportedBalance,
          balanceBefore: wallet.balance, balanceAfter,
        };
        const { [receipt.externalId]: _previouslyFailed, ...remainingFailed } = automation.failedMessageIds || {};
        const { [receipt.externalId]: _queued, ...remainingQueue } = automation.reconcileQueue || {};
        const { [receipt.externalId]: _dismissed, ...remainingDismissed } = automation.dismissedReconcileIds || {};
        const updated = withLog({
          ...automation,
          failedMessageIds: remainingFailed,
          reconcileQueue: remainingQueue,
          dismissedReconcileIds: remainingDismissed,
          ingestEvents: { ...automation.ingestEvents, [receipt.externalId]: event },
          processedMessageIds: { ...receipts, ...Object.fromEntries(receipt.keys.map(key => [key, linked.id])) },
        }, { ...log('matched'), txId: linked.id, reportedBalance: event.reportedBalance, balanceAfter });
        return {
          data: { ...current, ...merged, lastUpdated: new Date(Math.max(Date.now(), (Date.parse(current.lastUpdated || '') || 0) + 1)).toISOString(),
            updatedBy: source, bankAutomation: updated },
          result: { status: 'matched', tx: linked, wallet, balanceAfter },
        };
      }
      if (match.kind === 'multiple' || match.kind === 'near' || match.kind === 'missing_info') {
        const reason = match.kind === 'multiple' ? 'multiple' : match.kind === 'near' ? 'amount_mismatch' : 'missing_info';
        const item = buildReconcileItem({ externalId: receipt.externalId, receiptKeys: receipt.keys,
          alert, walletId: wallet.id, occurredAt: alert.occurredAt, note: alert.merchantOrNote,
          candidateTxIds: match.candidates.map(tx => tx.id), reason, at: now });
        if (!shouldQueueItem(item.externalId, automation.dismissedReconcileIds)) {
          return { result: { status: 'duplicate' } };
        }
        const updated = withLog({
          ...automation,
          reconcileQueue: { ...automation.reconcileQueue, [item.externalId]: item },
          processedMessageIds: { ...receipts, ...Object.fromEntries(receipt.keys.map(key => [key, `reconcile:${receipt.externalId}`])) },
        }, log('pending'));
        return { data: { ...current, bankAutomation: updated }, result: { status: 'pending', queued: true } };
      }
    }
    // Thư cần xem lại (vd hoàn hạn mức do thanh toán sao kê thẻ: không biết
    // tiền trả từ tài khoản nào nên không tự ghi được, ghi vào sẽ lệch nợ
    // thẻ và có thể trùng với thư chuyển tiền phía tài khoản nguồn). Quét tay
    // đưa vào Hộp Chờ để người dùng xem lại; lịch tự động chỉ ghi lỗi để
    // quét tay thử lại.
    if (alert.reviewReason) {
      if (wallet.type === WalletType.CREDIT && alert.direction === 'CREDIT') {
        const paired = tryPairCardPayment(current, wallet, alert.amount, alert.occurredAt, receipt, now, source, alert);
        if (paired) {
          const balanceAfter = paired.data.wallets.find(row => row.id === wallet.id)?.balance ?? wallet.balance;
          return {
            data: paired.data,
            result: paired.kind === 'matched'
              ? { status: 'matched', tx: paired.tx, wallet, balanceAfter }
              : { status: 'success', tx: paired.tx, wallet, balanceAfter },
          };
        }
      }
      const reason = alert.reviewReason;
      if (mode === 'manual') {
        const item = buildReconcileItem({ externalId: receipt.externalId, receiptKeys: receipt.keys,
          alert, walletId: wallet.id, occurredAt: alert.occurredAt, note: alert.merchantOrNote,
          candidateTxIds: [], reason: 'card_payment', reasonDetail: reason, at: now });
        if (!shouldQueueItem(item.externalId, automation.dismissedReconcileIds)) {
          return { result: { status: 'duplicate' } };
        }
        const updated = withLog({
          ...automation,
          reconcileQueue: { ...automation.reconcileQueue, [item.externalId]: item },
          processedMessageIds: { ...receipts, ...Object.fromEntries(receipt.keys.map(key => [key, `reconcile:${receipt.externalId}`])) },
        }, log('pending', reason));
        return { data: { ...current, bankAutomation: updated }, result: { status: 'pending', queued: true } };
      }
      return recordFailure('unmatched', reason);
    }
    // Chuyển tiền tự động (người dùng yêu cầu 07/12): thư ghi rõ tài khoản đích.
    // - Ví đích có trong app → ghi 1 lần chuyển tiền nội bộ (CONFIRMED), không
    //   tách thành 1 dòng chi + 1 dòng thu rời nhau.
    // - Rút tiền mặt tại ATM → chuyển sang Ví Tiền Mặt (nếu có).
    // - Ví đích không có trong app → chi tiêu (xem externalTransfer bên dưới).
    const transferDate = vietnamDate(new Date(alert.occurredAt)).slice(0, 10);
    const counter = alert.isTransfer && alert.counterLast4 ? matchCounterWallet(alert, current.wallets, wallet) : undefined;
    const cashWallet = alert.isAtmWithdrawal && alert.direction === 'DEBIT' && wallet.type !== WalletType.CASH ?
      current.wallets.find(row => row.type === WalletType.CASH && !row.isArchived) : undefined;
    const transferTarget = counter || cashWallet;
    let tx: Transaction;
    let merged: FamilyData;
    let status: 'success' | 'pending';
    if (transferTarget) {
      // Chống trùng cho chuyển khoản nội bộ & rút ATM:
      // 1. Khớp giao dịch nhập tay chưa gắn thư cùng chiều.
      // 2. Khớp thư phía ví đối ứng (ngược chiều DEBIT/CREDIT) của cùng lần
      //    chuyển chưa được ghép phía này — không nuốt lần chuyển/rút thứ 2
      //    cùng chiều trong ngày!
      // 3. Với tạo mã rút ATM: nếu có 2 thư tạo mã cùng số tiền trong cửa sổ
      //    ngắn <= 10 phút (hệ thống chậm nên bấm tạo lại) thì coi là trùng;
      //    rút 2 lần cách nhau > 10 phút vẫn ghi đủ 2 giao dịch.
      const ATM_DEDUPE_WINDOW_MS = 10 * 60 * 1000;
      const alertOccurredMs = Date.parse(alert.occurredAt);
      const eventsByTxId = new Map<string, IngestEvent[]>();
      for (const ev of Object.values(automation.ingestEvents || {})) {
        if (!ev?.txId) continue;
        const list = eventsByTxId.get(ev.txId) || [];
        list.push(ev);
        eventsByTxId.set(ev.txId, list);
      }
      const existingTransfer = current.transactions.find(row => {
        if (row.type !== TransactionType.TRANSFER || row.amount !== alert.amount || row.date.slice(0, 10) !== transferDate) {
          return false;
        }
        const sameEndpoints =
          (alert.direction === 'DEBIT' && row.walletId === wallet.id && row.toWalletId === transferTarget.id) ||
          (alert.direction === 'CREDIT' && row.walletId === transferTarget.id && row.toWalletId === wallet.id);
        if (!sameEndpoints) return false;
        const linkedEvents = eventsByTxId.get(row.id) || [];
        if (row.source === 'MANUAL' && !row.externalId) {
          return !linkedEvents.some(ev => ev.direction === alert.direction && ev.walletId === wallet.id);
        }
        const hasOppositeLeg = linkedEvents.some(ev => ev.direction !== alert.direction && ev.walletId !== wallet.id);
        const alreadyHasThisLeg = linkedEvents.some(ev => ev.direction === alert.direction && ev.walletId === wallet.id);
        if (hasOppositeLeg && !alreadyHasThisLeg) return true;
        if (alert.isAtmWithdrawal && cashWallet && transferTarget.id === cashWallet.id && Number.isFinite(alertOccurredMs)) {
          const sameDirectionClose = linkedEvents.some(ev => {
            if (ev.direction !== alert.direction || ev.walletId !== wallet.id) return false;
            const evMs = Date.parse(ev.occurredAt);
            return Number.isFinite(evMs) && Math.abs(alertOccurredMs - evMs) <= ATM_DEDUPE_WINDOW_MS;
          });
          if (sameDirectionClose) return true;
        }
        return false;
      });
      if (existingTransfer) {
        const reconcileMarker = `reconcile:${receipt.externalId}`;
        const updatedKeys = receipt.keys.filter(key => !Object.hasOwn(receipts, key) || receipts[key] === reconcileMarker);
        const dupEvent: IngestEvent = {
          ...log('duplicate'), externalId: receipt.externalId, txId: existingTransfer.id, walletId: wallet.id,
          amount: alert.amount, direction: alert.direction, occurredAt: alert.occurredAt,
          reportedBalance: alert.reportedBalance, balanceBefore: wallet.balance, balanceAfter: wallet.balance,
        };
        const { [receipt.externalId]: _previouslyFailed, ...remainingFailed } = automation.failedMessageIds || {};
        const { [receipt.externalId]: _queued, ...remainingQueue } = automation.reconcileQueue || {};
        const { [receipt.externalId]: _dismissed, ...remainingDismissed } = automation.dismissedReconcileIds || {};
        return record('duplicate', {
          ...automation,
          failedMessageIds: remainingFailed,
          reconcileQueue: remainingQueue,
          dismissedReconcileIds: remainingDismissed,
          ingestEvents: { ...automation.ingestEvents, [receipt.externalId]: dupEvent },
          processedMessageIds: {
            ...receipts, ...Object.fromEntries(updatedKeys.map(key => [key, existingTransfer.id])),
          },
        });
      }
      const from = alert.direction === 'DEBIT' ? wallet : transferTarget;
      const to = alert.direction === 'DEBIT' ? transferTarget : wallet;
      tx = { id, externalId: receipt.externalId, type: TransactionType.TRANSFER, source, amount: alert.amount,
        walletId: from.id, toWalletId: to.id, date: vietnamDate(new Date(alert.occurredAt)), note: alert.merchantOrNote,
        member: from.owner || Member.FAMILY, categoryId: undefined, isAutoCategorized: true,
        flowType: 'INTERNAL', triageStatus: 'CONFIRMED', createdAt: now, updatedAt: now };
      merged = mergeFullState(current, { transactions: [tx] });
      if (to.type === WalletType.CREDIT) {
        merged = {
          ...merged,
          wallets: merged.wallets.map(w => w.id === to.id
            ? applyCardPaymentToStatement(w, alert.amount, tx.date, now)
            : w),
        };
      }
      // Dòng đối ứng đã ghi trước đó bằng code cũ (1 dòng chi/thu rời, chưa xác
      // nhận) thì xóa đi và tính lại số dư ví, để lần chuyển này chỉ còn 1 dòng
      // TRANSFER duy nhất với số dư chuẩn.
      const counterpart = current.transactions.find(row => row.id !== id && row.walletId === transferTarget.id &&
        row.type === (alert.direction === 'DEBIT' ? TransactionType.INCOME : TransactionType.EXPENSE) &&
        row.triageStatus === 'PENDING_TRIAGE' && !row.phoneTradeId && row.amount === alert.amount &&
        row.date.slice(0, 10) === transferDate);
      if (counterpart) {
        const remainingTxs = merged.transactions.filter(row => row.id !== counterpart.id);
        merged = {
          ...merged,
          transactions: remainingTxs,
          wallets: recalculateWalletBalances(merged.wallets, remainingTxs),
          deletedTxIds: { ...(merged.deletedTxIds || {}), [counterpart.id]: now },
        };
      }
      status = 'success';
    } else {
      const type = alert.direction === 'DEBIT' ? TransactionType.EXPENSE : TransactionType.INCOME;
      const phonePurchase = source === 'PARSER_EMAIL' && type === TransactionType.EXPENSE && alert.currency === 'VND' &&
        isVndPurchaseWallet(wallet) && marketplacePhone(alert.merchantOrNote);
      // Chuyển RA (DEBIT) tài khoản/thẻ không có trong app thì tính là chi tiêu;
      // tiền VÀO (CREDIT) từ ngoài app tuyệt đối không gắn "Chi tiêu khác".
      const externalTransfer = type === TransactionType.EXPENSE && Boolean(alert.isTransfer && alert.counterLast4);
      const matchedExternalCategory = externalTransfer && !phonePurchase && alert.currency === 'VND'
        ? (() => {
            const candidate = matchCategory(alert.merchantOrNote, type, current.categories, wallet.owner);
            return candidate?.keywords?.some(keyword => keyword.trim().length >= 4 && containsPhrase(alert.merchantOrNote, keyword))
              ? candidate : undefined;
          })()
        : undefined;
      const baseCategory = phonePurchase ? undefined : (
        familyCategory(current, wallet, alert, type, automation.triageThreshold ?? defaultTriageThreshold) ||
        matchedExternalCategory
      );
      // Chi tiêu nhỏ không rõ danh mục (nội dung thư không gợi ý chuyển nội bộ
      // hay trả thẻ) thì tự ghi "Chi tiêu khác" thay vì chờ Hộp Chờ: tiền đã
      // ra khỏi tài khoản thì chắc chắn là chi tiêu, người dùng sửa lại sau
      // nếu cần. Khoản lớn (>= ngưỡng Hộp Chờ) và khoản gợi ý nội bộ vẫn chờ.
      const internalNote = suggestsInternal(alert.merchantOrNote) || ['chuyen khoan', 'chuyen tien', 'card payment', 'payment received', 'transfer', 'repayment']
        .some(phrase => containsPhrase(alert.merchantOrNote, phrase));
      const smallUncategorizedExpense = type === TransactionType.EXPENSE && alert.currency === 'VND' && !baseCategory && !internalNote &&
        alert.amount < Math.min(automation.triageThreshold ?? defaultTriageThreshold, 2_000_000);
      const fallbackExpense = !phonePurchase && !baseCategory && (externalTransfer || smallUncategorizedExpense) ?
        current.categories.find(row => row.id === 'cat-other-exp' && row.type === TransactionType.EXPENSE) : undefined;
      const category = baseCategory || fallbackExpense;
      status = fallbackExpense || phonePurchase || category ? 'success' : 'pending';
      tx = {
        id, externalId: receipt.externalId, type, source, amount: alert.amount, walletId: wallet.id,
        date: vietnamDate(new Date(alert.occurredAt)), note: alert.merchantOrNote, member: wallet.owner || Member.FAMILY,
        categoryId: category?.id, isAutoCategorized: Boolean(category),
        flowType: phonePurchase ? 'RESALE' : category ? 'FAMILY' : undefined, triageStatus: status === 'success' ? 'CONFIRMED' : 'PENDING_TRIAGE',
        createdAt: now, updatedAt: now,
      };
      merged = mergeFullState(current, { transactions: [tx] });
    }
    const balanceAfter = merged.wallets.find(row => row.id === wallet.id)!.balance;
    const event: IngestEvent = {
      ...log(status), externalId: receipt.externalId, txId: tx.id, walletId: wallet.id, amount: tx.amount,
      direction: alert.direction, occurredAt: alert.occurredAt, reportedBalance: alert.reportedBalance,
      balanceBefore: wallet.balance, balanceAfter,
    };
    const { [receipt.externalId]: _previouslyFailed, ...remainingFailed } = automation.failedMessageIds || {};
    const { [receipt.externalId]: _queued, ...remainingQueue } = automation.reconcileQueue || {};
    const { [receipt.externalId]: _dismissed, ...remainingDismissed } = automation.dismissedReconcileIds || {};
    const updated = withLog({
      ...automation,
      failedMessageIds: remainingFailed,
      reconcileQueue: remainingQueue,
      dismissedReconcileIds: remainingDismissed,
      ingestEvents: { ...automation.ingestEvents, [receipt.externalId]: event },
      processedMessageIds: { ...receipts, ...Object.fromEntries(receipt.keys.map(key => [key, tx.id])) },
    }, { ...log(status), txId: tx.id, reportedBalance: event.reportedBalance, balanceAfter });
    return {
      data: { ...current, ...merged, lastUpdated: new Date(Math.max(Date.now(), (Date.parse(current.lastUpdated || '') || 0) + 1)).toISOString(),
        updatedBy: source, bankAutomation: updated },
      result: { status, tx, wallet, balanceAfter },
    };
  });
}

// Xử lý lại các giao dịch Gmail đang chờ ở Hộp Chờ bằng đúng quy tắc hiện
// tại (quy tắc 4): khoản chi nhỏ, không rõ danh mục, nội dung thư không gợi
// ý chuyển nội bộ hay trả thẻ thì tự xác nhận "Chi tiêu khác". Chỉ đổi trạng
// thái/danh mục, không đổi số tiền hay số dư (khoản chờ vốn đã trừ vào số dư).
// Khoản gợi ý nội bộ, khoản lớn và khoản mua máy vẫn chờ người dùng quyết.
export async function reprocessPendingTriage(familyCode: string): Promise<number> {
  const otherExpense = (current: FamilyData) =>
    current.categories.find(row => row.id === 'cat-other-exp' && row.type === TransactionType.EXPENSE);
  const result = await CloudDbManager.updateFamilyData<{ confirmed: number }>(familyCode, current => {
    const fallback = otherExpense(current);
    if (!fallback) return { result: { confirmed: 0 } };
    const threshold = Math.min(current.bankAutomation?.triageThreshold ?? defaultTriageThreshold, 2_000_000);
    const now = new Date().toISOString();
    let confirmed = 0;
    const transactions: Transaction[] = current.transactions.map(tx => {
      if (tx.triageStatus !== 'PENDING_TRIAGE' || tx.source !== 'PARSER_EMAIL' || tx.type !== TransactionType.EXPENSE ||
        tx.phoneTradeId || tx.categoryId) return tx;
      const wallet = current.wallets.find(row => row.id === tx.walletId);
      if (!wallet || (wallet.currency || 'VND') !== 'VND' || tx.amount >= threshold) return tx;
      const note = tx.note || '';
      const internal = suggestsInternal(note) || ['chuyen khoan', 'chuyen tien', 'card payment', 'payment received', 'transfer', 'repayment']
        .some(phrase => containsPhrase(note, phrase));
      if (internal) return tx;
      confirmed++;
      const updated: Transaction = { ...tx, categoryId: fallback.id, isAutoCategorized: true, flowType: 'FAMILY', triageStatus: 'CONFIRMED', updatedAt: now };
      return updated;
    });
    if (!confirmed) return { result: { confirmed: 0 } };
    return { data: { ...current, transactions,
        lastUpdated: new Date(Math.max(Date.now(), (Date.parse(current.lastUpdated || '') || 0) + 1)).toISOString() },
      result: { confirmed } };
  });
  return result.confirmed;
}

export async function reconcileCardPayments(familyCode: string): Promise<{ matched: number; converted: number }> {
  return CloudDbManager.updateFamilyData<{ matched: number; converted: number }>(familyCode, current => {
    const queue = current.bankAutomation?.reconcileQueue || {};
    const items = Object.values(queue).filter(item => item.reason === 'card_payment' && item.walletId && item.amount);
    if (!items.length) return { result: { matched: 0, converted: 0 } };
    const now = new Date().toISOString();
    let working = current;
    let matched = 0;
    let converted = 0;
    for (const item of items) {
      const creditWallet = working.wallets.find(w => w.id === item.walletId && w.type === WalletType.CREDIT);
      if (!creditWallet || !item.amount) continue;
      const alertStub: BankAlert = {
        bankCode: item.bankCode || 'MB',
        last4: item.last4 || creditWallet.accountNumber?.replace(/\D/g, '').slice(-4) || '',
        walletType: WalletType.CREDIT,
        direction: 'CREDIT',
        amount: item.amount,
        currency: item.currency || 'VND',
        merchantOrNote: item.note,
        occurredAt: item.occurredAt,
      };
      const paired = tryPairCardPayment(
        working,
        creditWallet,
        item.amount,
        item.occurredAt,
        { externalId: item.externalId, keys: item.receiptKeys },
        now,
        'PARSER_EMAIL',
        alertStub,
      );
      if (paired) {
        working = paired.data;
        if (paired.kind === 'matched') matched++;
        else converted++;
      }
    }
    if (!matched && !converted) return { result: { matched: 0, converted: 0 } };
    return { data: working, result: { matched, converted } };
  });
}

export async function pushBankAlert(familyCode: string, result: IngestResult) {
  const { tx, wallet } = result;
  if (!tx || !wallet) return;
  // TRANSFER: dấu theo ví của thư — tiền đi khỏi ví này thì '-', tiền đến thì '+'.
  const signed = tx.type === TransactionType.TRANSFER ? (tx.walletId === wallet.id ? '-' : '+') :
    tx.type === TransactionType.EXPENSE ? '-' : '+';
  const masked = wallet.accountNumber?.replace(/\D/g, '').slice(-4);
  const amount = (wallet.currency || 'VND') === 'VND' ? formatVND(tx.amount) :
    new Intl.NumberFormat('vi-VN', {style: 'currency', currency: wallet.currency}).format(tx.amount);
  try {
    await PushNotificationManager.sendFamilyPush({
      familyCode,
      title: `💳 ${wallet.name}${masked ? ` (••••${masked})` : ''} ${signed}${amount}`,
      body: `${tx.note} · ${wallet.type === WalletType.CREDIT ? 'Đã cập nhật dư nợ thẻ.' : 'Đã cập nhật số dư.'}${result.status === 'pending' ? ' Chạm để phân loại.' : ''}`,
      tag: tx.id, data: { url: '/', txId: tx.id, bankIngest: true },
    });
  } catch {
    console.warn('Không gửi được Web Push cho giao dịch ngân hàng.');
  }
}

// --- Hộp Chờ đối chiếu (quét tay) ---

export async function listReconcileItems(familyCode: string): Promise<ReconcileItem[]> {
  const { bankAutomation } = await CloudDbManager.getFamilyData(familyCode);
  return Object.values(bankAutomation?.reconcileQueue || {}).sort((a, b) => b.at.localeCompare(a.at));
}

// Xử lý một khoản trong Hộp Chờ đối chiếu:
// - link: gắn thư vào giao dịch nhập tay đã chọn (giữ nguyên ghi chú/danh mục).
// - create: tạo giao dịch mới từ thư (người dùng đã xác nhận không dòng nhập
//   tay nào là dòng này). Bỏ qua bước đối chiếu để không đưa lại vào Hộp Chờ.
// - dismiss: bỏ qua khoản này; lần quét sau không đưa lại vào Hộp Chờ nữa,
//   nhưng thêm ví/thẻ rồi quét lại vẫn khớp được bình thường.
export async function resolveReconcileItem(familyCode: string, externalId: string,
  action: 'link' | 'create' | 'dismiss' | 'complete_card_payment', opts?: { txId?: string }): Promise<{ status: string; tx?: Transaction }> {
  const now = new Date().toISOString();
  if (action === 'complete_card_payment') {
    return CloudDbManager.updateFamilyData<{ status: string; tx?: Transaction }>(familyCode, current => {
      const automation = current.bankAutomation || {};
      const item = automation.reconcileQueue?.[externalId];
      if (!item) {
        if (opts?.txId && automation.processedMessageIds?.[externalId] === opts.txId) {
          return { result: { status: 'matched' } };
        }
        throw Error('Khoản đối chiếu đã thay đổi. Hãy tải lại Hộp chờ.');
      }
      // Chỉ xác nhận thư sau khi giao dịch tương ứng đã có trên cloud.
      // Không sửa số dư hoặc ghi trả sao kê lần nữa tại bước này.
      const payment = opts?.txId && current.transactions.find(tx => tx.id === opts.txId);
      if (!payment || item.reason !== 'card_payment' || !item.walletId ||
          payment.type !== TransactionType.TRANSFER || payment.toWalletId !== item.walletId ||
          payment.amount !== item.amount || payment.triageStatus === 'PENDING_TRIAGE') {
        throw Error('Chưa tìm thấy giao dịch trả đúng thẻ và số tiền trên cloud.');
      }
      const { [externalId]: _queued, ...remainingQueue } = automation.reconcileQueue || {};
      const { [externalId]: _failed, ...remainingFailed } = automation.failedMessageIds || {};
      const { [externalId]: _dismissed, ...remainingDismissed } = automation.dismissedReconcileIds || {};
      const marker = payment.id;
      const updated = withLog({
        ...automation,
        reconcileQueue: remainingQueue,
        failedMessageIds: remainingFailed,
        dismissedReconcileIds: remainingDismissed,
        processedMessageIds: {
          ...automation.processedMessageIds,
          ...Object.fromEntries(item.receiptKeys.map(key => [key, marker])),
        },
      }, { at: now, status: 'matched', ...(opts?.txId ? { txId: opts.txId } : {}) });
      return {
        data: { ...current, bankAutomation: updated },
        result: { status: 'matched' },
      };
    });
  }
  if (action === 'dismiss') {
    return CloudDbManager.updateFamilyData<{ status: string; tx?: Transaction }>(familyCode, current => {
      const automation = current.bankAutomation || {};
      if (!automation.reconcileQueue?.[externalId]) throw Error('Không tìm thấy khoản cần đối chiếu.');
      const { [externalId]: _removed, ...remaining } = automation.reconcileQueue || {};
      return {
        data: { ...current, bankAutomation: { ...automation, reconcileQueue: remaining,
          dismissedReconcileIds: { ...automation.dismissedReconcileIds, [externalId]: now } } },
        result: { status: 'dismissed' },
      };
    });
  }
  if (action === 'link') {
    const txId = opts?.txId;
    if (!txId) throw Error('Chọn giao dịch nhập tay để khớp.');
    return CloudDbManager.updateFamilyData<{ status: string; tx?: Transaction }>(familyCode, current => {
      const automation = current.bankAutomation || {};
      const item = automation.reconcileQueue?.[externalId];
      if (!item) throw Error('Không tìm thấy khoản cần đối chiếu.');
      if (!item.candidateTxIds.includes(txId)) throw Error('Giao dịch đã chọn không còn khớp với thư này.');
      const tx = current.transactions.find(row => row.id === txId);
      if (!tx || tx.source !== 'MANUAL' || tx.externalId) throw Error('Giao dịch đã chọn đã thay đổi.');
      const linked = linkManualTx(tx, externalId, now);
      const merged = mergeFullState(current, { transactions: [linked] });
      const wallet = merged.wallets.find(row => row.id === linked.walletId);
      const { [externalId]: _queued, ...remainingQueue } = automation.reconcileQueue || {};
      const { [externalId]: _dismissed, ...remainingDismissed } = automation.dismissedReconcileIds || {};
      const { [externalId]: _failed, ...remainingFailed } = automation.failedMessageIds || {};
      const event: IngestEvent = {
        at: now, status: 'matched', externalId, txId: linked.id, walletId: linked.walletId || '', amount: linked.amount,
        direction: linked.type === TransactionType.EXPENSE ? 'DEBIT' : 'CREDIT', occurredAt: item.occurredAt,
        balanceBefore: wallet?.balance ?? 0, balanceAfter: wallet?.balance ?? 0,
      };
      const updated = withLog({ ...automation, reconcileQueue: remainingQueue,
        dismissedReconcileIds: remainingDismissed, failedMessageIds: remainingFailed,
        ingestEvents: { ...automation.ingestEvents, [externalId]: event },
        processedMessageIds: { ...automation.processedMessageIds,
          ...Object.fromEntries(item.receiptKeys.map(key => [key, linked.id])) } },
        { at: now, status: 'matched', txId: linked.id });
      return {
        data: { ...current, ...merged, lastUpdated: new Date(Math.max(Date.now(), (Date.parse(current.lastUpdated || '') || 0) + 1)).toISOString(),
          updatedBy: 'PARSER_EMAIL', bankAutomation: updated },
        result: { status: 'matched', tx: linked },
      };
    });
  }
  const item = (await CloudDbManager.getFamilyData(familyCode)).bankAutomation?.reconcileQueue?.[externalId];
  if (!item) throw Error('Không tìm thấy khoản cần đối chiếu.');
  if (item.reason === 'card_payment') {
    throw Error('Thư trả sao kê thẻ cần ghi bằng giao dịch Chuyển / Trả thẻ (chọn tài khoản nguồn), không tạo thành thu nhập.');
  }
  if (!item.amount || !item.direction || !item.walletId) {
    throw Error('Thư này chưa đủ thông tin để tạo giao dịch, hãy nhập tay hoặc bấm Bỏ qua.');
  }
  // Gỡ dấu đã đưa vào Hộp Chờ trước để ingestBankAlert ghi được giao dịch mới.
  await CloudDbManager.updateFamilyData(familyCode, current => {
    const automation = current.bankAutomation || {};
    const receipts = { ...automation.processedMessageIds };
    for (const key of item.receiptKeys) if (receipts[key] === `reconcile:${externalId}`) delete receipts[key];
    const { [externalId]: _queued, ...remainingQueue } = automation.reconcileQueue || {};
    return { data: { ...current, bankAutomation: { ...automation, processedMessageIds: receipts, reconcileQueue: remainingQueue } },
      result: undefined };
  });
  const alert: BankAlert = {
    bankCode: item.bankCode || 'MB',
    last4: item.last4 || '',
    walletType: item.walletType,
    direction: item.direction,
    amount: item.amount,
    currency: item.currency || 'VND',
    merchantOrNote: item.note,
    occurredAt: item.occurredAt,
    counterLast4: item.counterLast4,
    isTransfer: item.isTransfer,
    isAtmWithdrawal: item.isAtmWithdrawal,
  };
  const created = await ingestBankAlert(familyCode, { receipt: { externalId, keys: item.receiptKeys },
    alert, source: 'PARSER_EMAIL', mode: 'manual', skipManualMatch: true });
  if (created.tx) return { status: created.status, tx: created.tx };
  if (created.status === 'duplicate') {
    const data = await CloudDbManager.getFamilyData(familyCode);
    const tx = data.transactions.find(row => row.externalId === externalId);
    if (tx) return { status: 'duplicate', tx };
  }
  throw Error('Chưa tạo được giao dịch từ thư này.');
}
