import { createHash, randomUUID } from 'node:crypto';
import { describeAlertWalletMismatch, matchAlertWallet, type BankAlert } from '@/lib/email-parsers';
import { mergeFullState } from '@/lib/sync/merger';
import { containsPhrase, matchCategory, suggestsInternal } from '@/lib/utils/autoCategorize';
import { vietnamDate } from '@/lib/utils/calendar';
import { formatVND } from '@/lib/utils/formatters';
import { appendGmailLog } from '@/lib/utils/gmailLogs';
import { isVndPurchaseWallet, marketplacePhone } from '@/lib/utils/phonePurchases';
import { Member, TransactionType, WalletType, type Transaction, type Wallet } from '@/types';
import { CloudDbManager, type FamilyData } from './cloudDb';
import { PushNotificationManager } from './pushManager';

export const defaultTriageThreshold = 3_000_000;
const cooldown = 20_000;
const leaseDuration = 90_000;
const maxGmailMessageId = BigInt('0xffffffffffffffff');

export type GmailScanStage = 'connect' | 'search' | 'read' | 'save';

type EventStatus = 'success' | 'duplicate' | 'pending' | 'parse_error' | 'unmatched' | 'sync_error' | 'scan_complete';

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
  lock?: { token: string; until: number };
  cooldownUntil?: number;
}

export const digest = (text: string) => createHash('sha256').update(text).digest('hex');

// Tăng số này mỗi khi sửa parser/ghép ví Gmail: thư từng lỗi sẽ được thử lại
// một lần với parser mới, thay vì bị bỏ qua vĩnh viễn.
export const GMAIL_PARSER_VERSION = 2;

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
  return { ...automation, logs: appendGmailLog(automation.logs || [], log) };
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
    if ((automation.lock?.until ?? 0) > now || (automation.cooldownUntil ?? 0) > now) return { result: null };
    return {
      data: { ...current, bankAutomation: { ...automation, lock: { token, until: now + leaseDuration }, lastAttemptAt: new Date(now).toISOString() } },
      result: token,
    };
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
    const updated = { ...automation, lock: undefined, cooldownUntil: now + cooldown,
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

type IngestResult = { status: EventStatus | 'lock_lost'; tx?: Transaction; wallet?: Wallet; balanceAfter?: number };
export async function ingestBankAlert(familyCode: string, options: {
  receipt: Receipt;
  alert?: BankAlert;
  // Lý do đọc thư lỗi do bên gọi (gmailImap) xác định; không có thì dùng lý do chung.
  parseReason?: string;
  source: 'PARSER_EMAIL' | 'WEBHOOK';
  gmailLock?: string;
}): Promise<IngestResult> {
  const { receipt, alert, parseReason, source, gmailLock } = options;
  return CloudDbManager.updateFamilyData<IngestResult>(familyCode, current => {
    const automation = current.bankAutomation || {};
    const now = new Date().toISOString();
    if (gmailLock && (automation.lock?.token !== gmailLock || automation.lock.until <= Date.now())) {
      return { result: { status: 'lock_lost' } };
    }
    const log = (status: EventStatus, reason?: string) => ({ at: now, status, bankCode: alert?.bankCode, ...(reason ? { reason } : {}) });
    const record = (status: EventStatus, state = automation, reason?: string) => ({
      data: { ...current, bankAutomation: withLog(state, log(status, reason)) }, result: { status },
    });
    const recordFailure = (status: 'parse_error' | 'unmatched', reason: string) => record(status, {
      ...automation,
      failedMessageIds: { ...automation.failedMessageIds, [receipt.externalId]: { status, reason, at: now, parser: GMAIL_PARSER_VERSION } },
    }, reason);
    const id = `bank:${digest(receipt.externalId)}`;
    const receipts = automation.processedMessageIds || {};
    const existing = receipt.keys.map(key => receipts[key]).find(Boolean) ||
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
    // Thư từng lỗi với parser hiện tại thì bỏ qua, không ghi log trùng mỗi lần quét.
    // Parser mới (tăng GMAIL_PARSER_VERSION) sẽ thử lại thư này một lần.
    const failed = automation.failedMessageIds?.[receipt.externalId];
    if (failed && failed.parser === GMAIL_PARSER_VERSION) return { result: { status: failed.status } };
    if (!alert) return recordFailure('parse_error', parseReason || 'không đọc được nội dung thư hoặc thư không phải biến động ngân hàng');
    const wallet = matchAlertWallet(alert, current.wallets);
    if (!wallet) return recordFailure('unmatched', describeAlertWalletMismatch(alert, current.wallets));
    const type = alert.direction === 'DEBIT' ? TransactionType.EXPENSE : TransactionType.INCOME;
    const phonePurchase = source === 'PARSER_EMAIL' && type === TransactionType.EXPENSE && alert.currency === 'VND' &&
      isVndPurchaseWallet(wallet) && marketplacePhone(alert.merchantOrNote);
    const category = phonePurchase ? undefined : familyCategory(current, wallet, alert, type, automation.triageThreshold ?? defaultTriageThreshold);
    const status = phonePurchase || category ? 'success' : 'pending';
    const tx: Transaction = {
      id, externalId: receipt.externalId, type, source, amount: alert.amount, walletId: wallet.id,
      date: vietnamDate(new Date(alert.occurredAt)), note: alert.merchantOrNote, member: wallet.owner || Member.FAMILY,
      categoryId: category?.id, isAutoCategorized: Boolean(category),
      flowType: phonePurchase ? 'RESALE' : category ? 'FAMILY' : undefined, triageStatus: status === 'success' ? 'CONFIRMED' : 'PENDING_TRIAGE',
      createdAt: now, updatedAt: now,
    };
    const merged = mergeFullState(current, { transactions: [tx] });
    const balanceAfter = merged.wallets.find(row => row.id === wallet.id)!.balance;
    const event: IngestEvent = {
      ...log(status), externalId: receipt.externalId, txId: tx.id, walletId: wallet.id, amount: tx.amount,
      direction: alert.direction, occurredAt: alert.occurredAt, reportedBalance: alert.reportedBalance,
      balanceBefore: wallet.balance, balanceAfter,
    };
    const { [receipt.externalId]: _previouslyFailed, ...remainingFailed } = automation.failedMessageIds || {};
    const updated = withLog({
      ...automation,
      failedMessageIds: remainingFailed,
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

export async function pushBankAlert(familyCode: string, result: IngestResult) {
  const { tx, wallet } = result;
  if (!tx || !wallet) return;
  const signed = tx.type === TransactionType.EXPENSE ? '-' : '+';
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
