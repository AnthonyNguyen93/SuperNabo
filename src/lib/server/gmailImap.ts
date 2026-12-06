import { ImapFlow } from 'imapflow';
import { simpleParser, type ParsedMail } from 'mailparser';
import { bankCodes, parseBankAlertWithReason, type BankCode } from '@/lib/email-parsers';
import { calendarDay } from '@/lib/utils/calendar';
import { acquireGmailSync, digest, finishGmailSync, gmailMailboxProgress, gmailReceipt,
  ingestBankAlert, pushBankAlert, recordGmailConnections, type BankAutomation, type GmailMailboxProgress } from './bankIngest';
import { CloudDbManager } from './cloudDb';
import { bankAutomationDisabled } from './bankAuth';

const day = 86_400_000;
const maximumSourceSize = 256 * 1024;
const defaults: Record<BankCode, string[]> = {
  MB: ['@mbbank.com.vn'],
  BIDV: ['@bidv.com.vn'],
  VPBANK: ['@vpbank.com.vn'],
  HSBC: ['@hsbc.com.vn', '@hsbc.com'],
};

type MailboxSlot = 1 | 2;
interface MailboxAccount {
  slot: MailboxSlot;
  key: string;
  user: string;
  password: string;
}
type MailboxConfig = { slot: MailboxSlot; state: 'empty' | 'invalid' } |
  { slot: MailboxSlot; state: 'ready'; account: MailboxAccount };

function mailboxConfig(slot: MailboxSlot, email?: string, appPassword?: string): MailboxConfig {
  const user = email?.trim() || '';
  const password = appPassword?.replace(/\s/g, '') || '';
  if (!user && !password) return { slot, state: 'empty' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user) || !/^[a-z0-9]{16}$/i.test(password)) return { slot, state: 'invalid' };
  return { slot, state: 'ready', account: { slot, key: digest(user.toLowerCase()), user, password } };
}

function gmailConfig() {
  if (bankAutomationDisabled()) return [];
  const env = process.env;
  const first = mailboxConfig(1, env.GMAIL_USER, env.GMAIL_APP_PASSWORD);
  const second = mailboxConfig(2, env.GMAIL_USER_2, env.GMAIL_APP_PASSWORD_2);
  if (second.state === 'empty') return [first];
  if (first.state === 'ready' && second.state === 'ready' && first.account.key === second.account.key) {
    return [first, { slot: 2, state: 'invalid' } as const];
  }
  return [first, second];
}

function gmailImportFrom(): number | null | undefined {
  const raw = process.env.GMAIL_IMPORT_FROM?.trim();
  if (!raw) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(raw)) return null;
  try { calendarDay(raw.slice(0, 10)); } catch { return null; }
  const timestamp = Date.parse(raw);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function gmailMailboxSettings(automation?: BankAutomation) {
  const cutoff = gmailImportFrom();
  const mailboxes = gmailConfig().map(config => {
    const progress = config.state === 'ready' ? gmailMailboxProgress(automation, config.account.key, config.slot === 1) : undefined;
    return { slot: config.slot, state: config.state, lastConnectedAt: progress?.lastConnectedAt,
      lastSyncedAt: progress?.completedAt, lastScanStatus: progress?.lastScanStatus, scanErrorStage: progress?.scanErrorStage,
      checked: progress?.checked, added: progress?.added };
  });
  return { configured: mailboxes.some(mailbox => mailbox.state === 'ready'), mailboxes,
    importFrom: cutoff == null ? undefined : new Date(cutoff).toISOString(), invalidImportFrom: cutoff === null };
}

export function gmailSenders(value = process.env.GMAIL_BANK_SENDERS) {
  if (!value?.trim()) return defaults;
  const rules: Record<BankCode, string[]> = { MB: [], BIDV: [], VPBANK: [], HSBC: [] };
  for (const item of value.split(/[;,]/)) {
    const [bank, from, extra] = item.trim().toLowerCase().split('=');
    const code = bank?.trim().toUpperCase() as BankCode;
    const address = from?.trim();
    if (extra || !bankCodes.includes(code) || !address || !/^[\w.+-]*@[\w-]+(?:\.[\w-]+)+$/.test(address)) {
      throw Error('Danh sách GMAIL_BANK_SENDERS không hợp lệ.');
    }
    rules[code].push(address);
  }
  return rules;
}

function trustedSender(mail: ParsedMail, rules: ReturnType<typeof gmailSenders>) {
  const sender = mail.from?.value.length === 1 ? mail.from.value[0].address?.toLowerCase() : undefined;
  if (!sender) return;
  const domain = sender.split('@')[1];
  const match = bankCodes.filter(code => rules[code].some(rule =>
    rule.startsWith('@') ? sender.endsWith(rule) : sender === rule));
  if (match.length !== 1) return;
  const result = mail.headerLines.filter(header => header.key === 'authentication-results')
    .map(header => header.line.replace(/\r?\n[ \t]*/g, ' ').toLowerCase())
    .find(line => /^authentication-results:\s*mx\.google\.com\s*;/.test(line));
  // Require Gmail's authentication verdict for the same visible From domain.
  const authenticated = result?.match(/;\s*dmarc=pass\b[^;]*\bheader\.from=([\w.-]+)/)?.[1];
  if (authenticated === domain) return match[0];
}

async function withGmailMailbox<T>(account: MailboxAccount, read: (client: ImapFlow, uidValidity: bigint) => Promise<T>, budgetMs = 38_000) {
  const client = new ImapFlow({
    host: 'imap.gmail.com', port: 993, secure: true, tls: { minVersion: 'TLSv1.2' },
    auth: { user: account.user, pass: account.password },
    logger: false, disableAutoIdle: true, connectionTimeout: 8_000, greetingTimeout: 8_000, socketTimeout: 12_000,
  });
  client.on('error', () => {}); // IMAP operations report connection failures to their caller.
  const timer = setTimeout(() => client.close(), budgetMs);
  try {
    await client.connect();
    const mailbox = await client.mailboxOpen('INBOX', { readOnly: true });
    return await read(client, mailbox.uidValidity);
  } finally {
    clearTimeout(timer);
    client.close();
  }
}

export async function checkGmailMailboxes(familyCode: string) {
  const config = gmailConfig();
  const accounts = config.flatMap(slot => slot.state === 'ready' ? [slot.account] : []);
  const failedMailboxes = config.filter(slot => slot.state === 'invalid').map(slot => slot.slot);
  if (!accounts.length) return { success: false, status: 'unconfigured', failedMailboxes } as const;
  const results = await Promise.allSettled(accounts.map(account => withGmailMailbox(account, async () => undefined, 15_000)));
  const connected: { key: string; primary: boolean }[] = [];
  accounts.forEach((account, index) => {
    if (results[index].status === 'fulfilled') connected.push({ key: account.key, primary: account.slot === 1 });
    else failedMailboxes.push(account.slot);
  });
  await recordGmailConnections(familyCode, connected);
  return { success: !failedMailboxes.length, status: failedMailboxes.length ? 'error' : 'complete', failedMailboxes } as const;
}

async function scanMailbox(familyCode: string, account: MailboxAccount, automation: BankAutomation | undefined,
  filters: { from: string }[], rules: ReturnType<typeof gmailSenders>, lock: string, started: number, cutoff?: number) {
  const deliveries: Promise<void>[] = [];
  let added = 0;
  let checked = 0;
  const progress = gmailMailboxProgress(automation, account.key, account.slot === 1);
  let scanErrorStage: NonNullable<GmailMailboxProgress['scanErrorStage']> = 'connect';
  try {
    const scannedProgress = await withGmailMailbox(account, async (client, uidValidity): Promise<GmailMailboxProgress> => {
      const mailbox = `${account.key}:${uidValidity}`;
      const saved = progress.cursor?.mailbox === mailbox ? progress.cursor : undefined;
      const startedAt = saved?.startedAt || new Date(started).toISOString();
      // IMAP SINCE compares calendar dates. Include the previous date at the cutoff and check the exact receipt time below.
      const cutoffSearchStart = cutoff === undefined ? undefined : cutoff - day;
      const scanFrom = saved ? Date.parse(saved.since) : progress.completedAt ?
        Date.parse(progress.completedAt) - day : cutoffSearchStart ?? started - 3 * day;
      const since = new Date(Math.max(scanFrom, cutoffSearchStart ?? scanFrom)).toISOString();
      scanErrorStage = 'search';
      const found = await client.search({
        since: new Date(since), ...(filters.length === 1 ? filters[0] : { or: filters }),
      }, { uid: true });
      const uids = (found || []).filter(uid => uid > (saved?.uid ?? 0)).sort((a, b) => a - b);
      let lastUid = saved?.uid ?? 0;
      let scanned = 0;
      let loggedDuplicate = false;
      for (const uid of uids) {
        if (scanned >= 30 || Date.now() - started > 28_000) break;
        const uidReceipt = gmailReceipt(account.user, uidValidity, uid);
        if (automation?.processedMessageIds?.[uidReceipt.externalId]) {
          if (!loggedDuplicate) {
            scanErrorStage = 'save';
            const duplicate = await ingestBankAlert(familyCode, { receipt: uidReceipt, source: 'PARSER_EMAIL', gmailLock: lock });
            if (duplicate.status === 'lock_lost') throw Error('Phiên quét Gmail đã hết hạn.');
            loggedDuplicate = true;
          }
          lastUid = uid;
          continue;
        }
        scanned++;
        scanErrorStage = 'read';
        if (cutoff !== undefined) {
          const metadata = await client.fetchOne(String(uid), { internalDate: true }, { uid: true });
          if (!metadata) { lastUid = uid; continue; }
          const receivedAt = new Date(metadata.internalDate ?? '').getTime();
          if (!Number.isFinite(receivedAt)) throw Error('Gmail chưa trả về thời điểm nhận thư.');
          if (receivedAt < cutoff) { lastUid = uid; continue; }
        }
        // ImapFlow maps source to BODY.PEEK[]; the mailbox is also opened with EXAMINE.
        const row = await client.fetchOne(String(uid), {
          uid: true, emailId: true, size: true, source: { start: 0, maxLength: maximumSourceSize }, internalDate: true,
        }, { uid: true });
        if (row && row.source) checked++;
        let receipt = uidReceipt;
        let alert;
        let parseReason: string | undefined;
        if (row && row.source && row.size !== undefined && row.size <= maximumSourceSize) {
          try {
            const mail = await simpleParser(row.source, { skipImageLinks: true, skipTextToHtml: true });
            const bankCode = trustedSender(mail, rules);
            if (bankCode) {
              receipt = gmailReceipt(account.user, uidValidity, uid, mail.messageId, row.emailId);
              const parsed = parseBankAlertWithReason({
                bankCode, subject: mail.subject, plainText: mail.text, html: mail.html || undefined,
                receivedAt: row.internalDate ? new Date(row.internalDate) : mail.date,
              });
              alert = parsed.alert;
              parseReason = parsed.reason;
            } else {
              parseReason = 'người gửi không nằm trong danh sách ngân hàng tin cậy hoặc xác thực DMARC không đạt';
            }
          } catch { /* The unrecognized message is logged below. */ }
        } else if (row && row.size !== undefined && row.size > maximumSourceSize) {
          parseReason = 'thư quá lớn, không đọc được nội dung';
        }
        scanErrorStage = 'save';
        const result = await ingestBankAlert(familyCode, { receipt, alert, parseReason, source: 'PARSER_EMAIL', gmailLock: lock });
        if (result.status === 'lock_lost') throw Error('Phiên quét Gmail đã hết hạn.');
        if (result.tx) {
          added++;
          deliveries.push(pushBankAlert(familyCode, result));
        }
        lastUid = uid;
      }
      const lastConnectedAt = new Date().toISOString();
      return lastUid < (uids.at(-1) ?? lastUid) ?
        { ...progress, cursor: { mailbox, since, uid: lastUid, startedAt }, lastConnectedAt, lastScanStatus: 'partial', scanErrorStage: undefined, checked, added } :
        { completedAt: startedAt, lastConnectedAt, lastScanStatus: 'complete', checked, added };
    });
    return { progress: scannedProgress, added, deliveries };
  } catch {
    return { progress: { ...progress, lastScanStatus: 'error', scanErrorStage, checked, added } satisfies GmailMailboxProgress, added, deliveries };
  }
}

export async function syncGmail(familyCode: string) {
  const config = gmailConfig();
  const accounts = config.flatMap(slot => slot.state === 'ready' ? [slot.account] : []);
  const failedMailboxes = config.filter(slot => slot.state === 'invalid').map(slot => slot.slot);
  if (!accounts.length) return { status: 'unconfigured', added: 0, failedMailboxes };
  const cutoff = gmailImportFrom();
  if (cutoff === null) return { status: 'error', added: 0, error: 'invalid_import_from' };
  const lock = await acquireGmailSync(familyCode);
  if (!lock) return { status: 'cooldown', added: 0 };
  const started = Date.now();
  let added = 0;
  let deliveries: Promise<void>[] = [];
  let checked = 0;
  try {
    const rules = gmailSenders();
    const filters = Array.from(new Set(Object.values(rules).flat())).map(from => ({ from }));
    const { bankAutomation } = await CloudDbManager.getFamilyData(familyCode);
    const results = await Promise.all(accounts.map(account =>
      scanMailbox(familyCode, account, bankAutomation, filters, rules, lock, started, cutoff)));
    added = results.reduce((count, result) => count + result.added, 0);
    checked = results.reduce((count, result) => count + (result.progress.checked ?? 0), 0);
    deliveries = results.flatMap(result => result.deliveries);
    accounts.forEach((account, index) => {
      if (results[index].progress.lastScanStatus === 'error') failedMailboxes.push(account.slot);
    });
    await finishGmailSync(familyCode, lock, {
      mailboxes: Object.fromEntries(accounts.map((account, index) => [account.key, results[index].progress])),
      migratedPrimary: accounts.some(account => account.slot === 1),
      scanErrors: accounts.flatMap((account, index) => {
        const stage = results[index].progress.scanErrorStage;
        return stage ? [{slot: account.slot, stage}] : [];
      }),
    }, Boolean(failedMailboxes.length));
    await Promise.allSettled(deliveries);
    const status = failedMailboxes.length ? 'error' :
      results.some(result => result.progress.lastScanStatus === 'partial') ? 'partial' : 'complete';
    return { status, added, checked, failedMailboxes };
  } catch {
    await Promise.allSettled([finishGmailSync(familyCode, lock, undefined, true), ...deliveries]);
    return { status: 'error', added, checked };
  }
}
