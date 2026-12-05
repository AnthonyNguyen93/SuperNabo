import { ImapFlow } from 'imapflow';
import { simpleParser, type ParsedMail } from 'mailparser';
import { bankCodes, parseBankAlert, type BankCode } from '@/lib/email-parsers';
import { acquireGmailSync, digest, finishGmailSync, gmailReceipt, ingestBankAlert, pushBankAlert } from './bankIngest';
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

export function gmailConfigured() {
  return !bankAutomationDisabled() && Boolean(process.env.GMAIL_USER?.trim() &&
    /^[a-z0-9]{16}$/i.test(process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '') || ''));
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

export async function withGmailMailbox<T>(read: (client: ImapFlow, user: string, uidValidity: bigint) => Promise<T>, budgetMs = 38_000) {
  if (!gmailConfigured()) throw Error('Chưa cấu hình biến môi trường Gmail.');
  const user = process.env.GMAIL_USER!.trim();
  const client = new ImapFlow({
    host: 'imap.gmail.com', port: 993, secure: true, tls: { minVersion: 'TLSv1.2' },
    auth: { user, pass: process.env.GMAIL_APP_PASSWORD!.replace(/\s/g, '') },
    logger: false, disableAutoIdle: true, connectionTimeout: 8_000, greetingTimeout: 8_000, socketTimeout: 12_000,
  });
  client.on('error', () => {}); // IMAP operations report connection failures to their caller.
  const timer = setTimeout(() => client.close(), budgetMs);
  try {
    await client.connect();
    const mailbox = await client.mailboxOpen('INBOX', { readOnly: true });
    return await read(client, user, mailbox.uidValidity);
  } finally {
    clearTimeout(timer);
    client.close();
  }
}

export async function syncGmail(familyCode: string) {
  const lock = await acquireGmailSync(familyCode);
  if (!lock) return { status: 'cooldown', added: 0 };
  const started = Date.now();
  const deliveries: Promise<void>[] = [];
  let added = 0;
  try {
    const rules = gmailSenders();
    const automation = (await CloudDbManager.getFamilyData(familyCode)).bankAutomation;
    const status = await withGmailMailbox(async (client, user, uidValidity) => {
      const mailbox = `${digest(user.toLowerCase())}:${uidValidity}`;
      const saved = automation?.scanCursor?.mailbox === mailbox ? automation.scanCursor : undefined;
      const startedAt = saved?.startedAt || new Date(started).toISOString();
      const since = saved?.since || new Date(automation?.lastSyncedAt ?
        Date.parse(automation.lastSyncedAt) - day : started - 3 * day).toISOString();
      const filters = Array.from(new Set(Object.values(rules).flat())).map(from => ({ from }));
      const found = await client.search({
        since: new Date(since), ...(filters.length === 1 ? filters[0] : { or: filters }),
      }, { uid: true });
      const uids = (found || []).filter(uid => uid > (saved?.uid ?? 0)).sort((a, b) => a - b);
      let lastUid = saved?.uid ?? 0;
      let scanned = 0;
      let loggedDuplicate = false;
      for (const uid of uids) {
        if (scanned >= 30 || Date.now() - started > 28_000) break;
        const uidReceipt = gmailReceipt(user, uidValidity, uid);
        if (automation?.processedMessageIds?.[uidReceipt.externalId]) {
          if (!loggedDuplicate) {
            await ingestBankAlert(familyCode, { receipt: uidReceipt, source: 'PARSER_EMAIL', gmailLock: lock });
            loggedDuplicate = true;
          }
          lastUid = uid;
          continue;
        }
        scanned++;
        // ImapFlow maps source to BODY.PEEK[]; the mailbox is also opened with EXAMINE.
        const row = await client.fetchOne(String(uid), {
          uid: true, emailId: true, size: true, source: { start: 0, maxLength: maximumSourceSize }, internalDate: true,
        }, { uid: true });
        let receipt = uidReceipt;
        let alert;
        if (row && row.source && row.size !== undefined && row.size <= maximumSourceSize) {
          try {
            const mail = await simpleParser(row.source, { skipImageLinks: true, skipTextToHtml: true });
            const bankCode = trustedSender(mail, rules);
            if (bankCode) {
              receipt = gmailReceipt(user, uidValidity, uid, mail.messageId, row.emailId);
              alert = parseBankAlert({
                bankCode, subject: mail.subject, plainText: mail.text, html: mail.html || undefined,
                receivedAt: row.internalDate ? new Date(row.internalDate) : mail.date,
              });
            }
          } catch { /* The unrecognized message is logged below. */ }
        }
        const result = await ingestBankAlert(familyCode, { receipt, alert, source: 'PARSER_EMAIL', gmailLock: lock });
        if (result.status === 'lock_lost') throw Error('Phiên quét Gmail đã hết hạn.');
        if (result.tx) {
          added++;
          deliveries.push(pushBankAlert(familyCode, result));
        }
        lastUid = uid;
      }
      return lastUid < (uids.at(-1) ?? lastUid) ?
        { cursor: { mailbox, since, uid: lastUid, startedAt } } : { completedAt: startedAt };
    });
    await finishGmailSync(familyCode, lock, status);
    await Promise.allSettled(deliveries);
    return { status: status.cursor ? 'partial' : 'complete', added };
  } catch {
    await Promise.allSettled([finishGmailSync(familyCode, lock, undefined, true), ...deliveries]);
    return { status: 'error', added };
  }
}
