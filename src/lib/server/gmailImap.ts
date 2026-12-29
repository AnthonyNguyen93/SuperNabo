import { ImapFlow } from 'imapflow';
import { simpleParser, type ParsedMail } from 'mailparser';
import { bankCodes, parseBankAlertWithReason, VPBANK_ONLINE_SENDER, type BankCode } from '@/lib/email-parsers';
import { calendarDay } from '@/lib/utils/calendar';
import { acquireGmailSync, digest, finishGmailSync, finishManualGmailSync, gmailMailboxProgress, gmailReceipt,
  GMAIL_PARSER_VERSION, ingestBankAlert, pushBankAlert, reconcileCardPayments, recordGmailConnections, reprocessPendingTriage, type BankAutomation, type GmailMailboxProgress } from './bankIngest';
import { cronScanStart, manualScanWindow, type ManualMailboxProgress } from '@/lib/utils/manualGmailReconcile';
import { CloudDbManager } from './cloudDb';
import { bankAutomationDisabled } from './bankAuth';
import { parseBankAlertWithGemini } from './aiEmailParser';

const day = 86_400_000;
const maximumSourceSize = 256 * 1024;
const defaults: Record<BankCode, string[]> = {
  MB: ['@mbbank.com.vn'],
  BIDV: ['@bidv.com.vn'],
  VPBANK: ['@vpbank.com.vn', VPBANK_ONLINE_SENDER],
  HSBC: ['@hsbc.com.vn', '@hsbc.com'],
  VIB: ['@vib.com.vn', '@myvib.vib.com.vn', '@promotion.vib.com.vn'],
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
  const configured = gmailConfig();
  const mailboxes = configured.map(config => {
    const progress = config.state === 'ready' ? gmailMailboxProgress(automation, config.account.key, config.slot === 1) : undefined;
    const hand = config.state === 'ready' ? automation?.manualGmailMailboxes?.[config.account.key] : undefined;
    // Manual and scheduled cursors are independent. Never expose addresses, keys, UIDs or cursors.
    const manual = hand && {
      status: hand.lastScanStatus, attemptedAt: hand.attemptedAt ?? hand.lastManualAt,
      errorStage: hand.scanErrorStage, checked: hand.checked, added: hand.added,
      matched: hand.matched, needsReview: hand.needsReview, alreadyProcessed: hand.alreadyProcessed,
    };
    const connected = [progress?.lastConnectedAt, hand?.lastConnectedAt].flatMap(value => value || []).sort().at(-1);
    return { slot: config.slot, state: config.state, lastConnectedAt: connected, manual,
      lastSyncedAt: progress?.completedAt, lastScanStatus: progress?.lastScanStatus, scanErrorStage: progress?.scanErrorStage,
      checked: progress?.checked, added: progress?.added };
  });
  const active = configured.flatMap(c => c.state === 'ready' ? [c.account.key] : []);
  const saved = automation?.manualGmailMailboxes || {};
  const manual = active.length ? active.flatMap(key => saved[key] ? [saved[key]] : []) : Object.values(saved);
  const manualDone = manual.filter(progress => progress.lastManualAt);
  return { configured: mailboxes.some(mailbox => mailbox.state === 'ready'), mailboxes,
    importFrom: cutoff == null ? undefined : new Date(cutoff).toISOString(), invalidImportFrom: cutoff === null,
    manualLastAt: manualDone.flatMap(progress => progress.lastManualAt || []).sort().at(-1),
    manualChecked: manualDone.reduce((sum, progress) => sum + (progress.checked ?? 0), 0),
    manualAdded: manualDone.reduce((sum, progress) => sum + (progress.added ?? 0), 0),
    manualMatched: manualDone.reduce((sum, progress) => sum + (progress.matched ?? 0), 0),
    manualNeedsReview: manualDone.reduce((sum, progress) => sum + (progress.needsReview ?? 0), 0),
    manualPartial: manual.some(progress => progress.lastScanStatus === 'partial') };
}

export function manualGmailMailboxProgress(automation: BankAutomation | undefined, key: string): ManualMailboxProgress {
  return automation?.manualGmailMailboxes?.[key] || {};
}

export function gmailSenders(value = process.env.GMAIL_BANK_SENDERS) {
  if (!value?.trim()) return defaults;
  const rules: Record<BankCode, string[]> = { MB: [], BIDV: [], VPBANK: [], HSBC: [], VIB: [] };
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
  filters: { from: string }[], rules: ReturnType<typeof gmailSenders>, lock: string, started: number,
  cutoff?: number, mode: 'cron' | 'manual' = 'cron') {
  const deliveries: Promise<void>[] = [];
  let added = 0;
  let addedPending = 0;
  let matched = 0;
  let queued = 0;
  let alreadyProcessed = 0;
  let checked = 0;
  const cronProgress = gmailMailboxProgress(automation, account.key, account.slot === 1);
  const manualProgress = manualGmailMailboxProgress(automation, account.key);
  const progress = mode === 'manual' ? manualProgress : cronProgress;
  let scanErrorStage: NonNullable<GmailMailboxProgress['scanErrorStage']> = 'connect';
  try {
    const scannedProgress = await withGmailMailbox(account, async (client, uidValidity): Promise<GmailMailboxProgress | ManualMailboxProgress> => {
      const mailbox = `${account.key}:${uidValidity}`;
      const saved = progress.cursor?.mailbox === mailbox ? progress.cursor : undefined;
      const startedAt = saved?.startedAt || new Date(started).toISOString();
      // Lịch tự động quét từ mốc thành công riêng của từng Gmail (trừ 1 ngày)
      // để quét bù sau khi gián đoạn. Quét tay quét cửa sổ 15 ngày gần nhất
      // tính theo thời điểm thư đến, không dùng và không đẩy mốc của lịch tự động.
      // IMAP SINCE so sánh theo ngày nên lùi thêm 1 ngày rồi kiểm tra chính xác
      // thời điểm nhận thư ở dưới.
      const since = mode === 'manual'
        ? (saved?.since ?? manualScanWindow(started, cutoff).searchSince)
        : cronScanStart({ cursorSince: saved?.since, completedAt: cronProgress.completedAt, importFrom: cutoff, started });
      // Lượt quét tay tiếp theo dùng lại đúng mốc của lượt đầu (suy ra từ chỗ
      // dừng đã lưu) để cửa sổ 15 ngày không trôi theo giờ bắt đầu mỗi lượt.
      const effectiveCutoff = mode === 'manual' && saved ? Date.parse(saved.since) + day : cutoff;
      scanErrorStage = 'search';
      const found = await client.search({
        since: new Date(since), ...(filters.length === 1 ? filters[0] : { or: filters }),
      }, { uid: true });
      const uids = (found || []).filter(uid => uid > (saved?.uid ?? 0)).sort((a, b) => a - b);
      let lastUid = saved?.uid ?? 0;
      let loggedDuplicate = false;
      const batchLimit = 30;
      const pendingUids: number[] = [];
      let hitTimeLimit = false;

      // Tách nhanh các thư đã xử lý mà không tốn lượt gọi IMAP.
      for (const uid of uids) {
        if (pendingUids.length >= batchLimit) break;
        if (Date.now() - started > 28_000) {
          // Do not advance the cursor past any UID we have not inspected.
          hitTimeLimit = true;
          break;
        }
        const uidReceipt = gmailReceipt(account.user, uidValidity, uid);
        const processedValue = automation?.processedMessageIds?.[uidReceipt.externalId];
        // Thư từng vào Hộp Chờ đối chiếu ("reconcile:<id>") chưa phải đã ghi
        // xong: cho quét lại bằng parser mới khi lý do kẹt là lỗi đọc thư
        // hoặc chưa khớp ví (parser mới có thể đọc được), để thư chuyển tiền
        // kẹt không bị bỏ qua mãi. Dấu reconcile mang sẵn id thư trong giá
        // trị, vì hàng đợi ghi theo id thư sau khi đọc (gmail:<hash>) còn
        // lúc chưa đọc thư chỉ có khóa uid. Thư chờ người dùng chọn (nhiều
        // ứng viên, lệch số tiền, thiếu thông tin) thì vẫn bỏ qua như cũ.
        // Lịch tự động chỉ thử lại khi parser đã đổi bản; quét tay thử lại luôn.
        const queuedExternalId = typeof processedValue === 'string' && processedValue.startsWith('reconcile:') ?
          processedValue.slice('reconcile:'.length) : undefined;
        const queuedItem = queuedExternalId ? automation?.reconcileQueue?.[queuedExternalId] : undefined;
        const retryableQueue = queuedItem?.reason === 'parse_error' || queuedItem?.reason === 'unmatched';
        const failedParser = queuedExternalId ? automation?.failedMessageIds?.[queuedExternalId]?.parser : undefined;
        const shouldReattempt = Boolean(queuedExternalId && retryableQueue &&
          (mode === 'manual' || failedParser === undefined || failedParser !== GMAIL_PARSER_VERSION));
        if (processedValue && !shouldReattempt) {
          alreadyProcessed++;
          // Thư đang nằm trong hàng đợi đối chiếu ("reconcile:<id>") không phải
          // giao dịch trùng; nếu gọi ingestBankAlert không có alert sẽ rơi xuống
          // nhánh lỗi đọc thư (parse_error) giả. Bỏ qua lặng lẽ để chờ người dùng.
          if (!queuedExternalId && !loggedDuplicate) {
            scanErrorStage = 'save';
            const duplicate = await ingestBankAlert(familyCode, { receipt: uidReceipt, source: 'PARSER_EMAIL', gmailLock: lock });
            if (duplicate.status === 'lock_lost') throw Error('Phiên quét Gmail đã hết hạn.');
            loggedDuplicate = true;
          }
          if (pendingUids.length === 0) lastUid = uid;
          continue;
        }
        pendingUids.push(uid);
      }

      type FetchedRow = { uid?: number; emailId?: string; size?: number; source?: Buffer; internalDate?: Date | string };
      const prefetchedRows = new Map<number, FetchedRow | null>();
      const oversizedUids = new Set<number>();
      const skippedCutoffUids = new Set<number>();
      const canBatchFetch = pendingUids.length > 1 && typeof client.fetchAll === 'function';

      if (canBatchFetch) {
        scanErrorStage = 'read';
        // Lượt 1: tải hàng loạt metadata (ngày nhận & kích thước) trong 1 round-trip IMAP.
        const metas = await client.fetchAll(pendingUids.join(','), { uid: true, internalDate: true, size: true }, { uid: true });
        const metaByUid = new Map<number, FetchedRow>();
        for (const meta of metas) {
          if (typeof meta.uid === 'number') metaByUid.set(meta.uid, meta);
        }
        const toDownload: number[] = [];
        for (const uid of pendingUids) {
          const meta = metaByUid.get(uid);
          if (!meta) {
            prefetchedRows.set(uid, null);
            continue;
          }
          if (effectiveCutoff !== undefined) {
            const receivedAt = new Date(meta.internalDate ?? '').getTime();
            if (!Number.isFinite(receivedAt)) throw Error('Gmail chưa trả về thời điểm nhận thư.');
            if (receivedAt < effectiveCutoff) {
              skippedCutoffUids.add(uid);
              continue;
            }
          }
          if (meta.size !== undefined && meta.size > maximumSourceSize) {
            oversizedUids.add(uid);
            prefetchedRows.set(uid, meta);
            continue;
          }
          toDownload.push(uid);
        }
        // Lượt 2: chỉ tải nội dung (BODY.PEEK[]) hàng loạt cho các thư hợp lệ.
        if (toDownload.length > 0) {
          const rows = await client.fetchAll(toDownload.join(','), {
            uid: true, emailId: true, size: true, source: { start: 0, maxLength: maximumSourceSize }, internalDate: true,
          }, { uid: true });
          for (const row of rows) {
            if (typeof row.uid === 'number') prefetchedRows.set(row.uid, row);
          }
        }
      }

      // Giải mã MIME song song cho các thư đã tải hàng loạt để giảm thời gian CPU.
      const parsedMailCache = new Map<number, ParsedMail | null>();
      if (canBatchFetch && prefetchedRows.size > 0) {
        await Promise.all(Array.from(prefetchedRows.entries()).map(async ([uid, row]) => {
          if (!row?.source || oversizedUids.has(uid)) return;
          try {
            const mail = await simpleParser(row.source, { skipImageLinks: true, skipTextToHtml: true });
            parsedMailCache.set(uid, mail);
          } catch {
            parsedMailCache.set(uid, null);
          }
        }));
      }

      let aiFallbackCalls = 0;
      for (const uid of pendingUids) {
        if (Date.now() - started > 28_000) {
          hitTimeLimit = true;
          break;
        }
        const uidReceipt = gmailReceipt(account.user, uidValidity, uid);
        if (skippedCutoffUids.has(uid)) {
          lastUid = uid;
          continue;
        }
        scanErrorStage = 'read';
        let row: FetchedRow | false | null | undefined;
        if (canBatchFetch) {
          row = prefetchedRows.get(uid) ?? null;
        } else {
          if (effectiveCutoff !== undefined) {
            const metadata = await client.fetchOne(String(uid), { internalDate: true }, { uid: true });
            if (!metadata) { lastUid = uid; continue; }
            const receivedAt = new Date(metadata.internalDate ?? '').getTime();
            if (!Number.isFinite(receivedAt)) throw Error('Gmail chưa trả về thời điểm nhận thư.');
            if (receivedAt < effectiveCutoff) { lastUid = uid; continue; }
          }
          // ImapFlow maps source to BODY.PEEK[]; the mailbox is also opened with EXAMINE.
          row = await client.fetchOne(String(uid), {
            uid: true, emailId: true, size: true, source: { start: 0, maxLength: maximumSourceSize }, internalDate: true,
          }, { uid: true });
        }

        if (row && row.source) checked++;
        let receipt = uidReceipt;
        let alert;
        let parseReason: string | undefined;
        let skip: boolean | undefined;
        let skipKind: 'statement' | 'mb-card-mail-cutoff' | undefined;
        let bankCode: ReturnType<typeof trustedSender>;
        if (row && row.source && row.size !== undefined && row.size <= maximumSourceSize) {
          try {
            const mail = parsedMailCache.has(uid)
              ? parsedMailCache.get(uid)
              : await simpleParser(row.source, { skipImageLinks: true, skipTextToHtml: true });
            if (mail) {
              bankCode = trustedSender(mail, rules);
              if (bankCode) {
                receipt = gmailReceipt(account.user, uidValidity, uid, mail.messageId, row.emailId);
                const receivedDate = row.internalDate ? new Date(row.internalDate) : mail.date;
                const parsed = parseBankAlertWithReason({
                  bankCode, subject: mail.subject, plainText: mail.text, html: mail.html || undefined,
                  receivedAt: receivedDate,
                  sender: mail.from?.value.length === 1 ? mail.from.value[0].address : undefined,
                });
                alert = parsed.alert;
                parseReason = parsed.reason;
                skip = parsed.skip;
                skipKind = parsed.skipKind;

                // Nếu regex chưa nhận diện được mẫu thư mới của ngân hàng tin cậy
                // (không phải thư sao kê) và còn ngân sách thời gian, nhờ Gemini AI hỗ trợ bóc tách.
                // Never send this dual-account receipt to AI or let it guess a debit or credit.
                const vpOnline = mail.from?.value[0]?.address?.toLowerCase() === VPBANK_ONLINE_SENDER;
                if (!alert && !skip && !vpOnline && aiFallbackCalls < 5 && Date.now() - started < 24_000) {
                  aiFallbackCalls++;
                  const aiAlert = await parseBankAlertWithGemini({
                    bankCode,
                    subject: mail.subject,
                    plainText: mail.text,
                    html: mail.html || undefined,
                    receivedAt: receivedDate,
                  });
                  if (aiAlert) {
                    alert = aiAlert;
                    parseReason = undefined;
                  }
                }
              } else {
                parseReason = 'người gửi không nằm trong danh sách ngân hàng tin cậy hoặc xác thực DMARC không đạt';
              }
            }
          } catch { /* The unrecognized message is logged below. */ }
        } else if (row && row.size !== undefined && row.size > maximumSourceSize) {
          parseReason = 'thư quá lớn, không đọc được nội dung';
        }
        scanErrorStage = 'save';
        const result = await ingestBankAlert(familyCode, { receipt, alert, parseReason, source: 'PARSER_EMAIL',
          gmailLock: lock, mode, bankCode, skip, skipKind,
          receivedAt: row && row.internalDate ? new Date(row.internalDate).toISOString() : undefined });
        if (result.status === 'lock_lost') throw Error('Phiên quét Gmail đã hết hạn.');
        if (result.status === 'matched') {
          matched++;
        } else if (result.tx) {
          added++;
          if (result.status === 'pending') addedPending++;
          deliveries.push(pushBankAlert(familyCode, result));
        }
        if (result.queued) queued++;
        lastUid = uid;
      }
      if (!hitTimeLimit && pendingUids.length < batchLimit) {
        lastUid = uids.at(-1) ?? lastUid;
      }
      const lastConnectedAt = new Date().toISOString();
      const counts = { checked, added, matched, needsReview: addedPending + queued, alreadyProcessed,
        attemptedAt: lastConnectedAt, scanStartedAt: startedAt };
      if (mode === 'manual') {
        return lastUid < (uids.at(-1) ?? lastUid) ?
          { ...manualProgress, cursor: { mailbox, since, uid: lastUid, startedAt }, lastConnectedAt,
            lastScanStatus: 'partial', scanErrorStage: undefined, ...counts } :
          { cursor: undefined, lastManualAt: lastConnectedAt, lastConnectedAt,
            lastScanStatus: 'complete', ...counts };
      }
      return lastUid < (uids.at(-1) ?? lastUid) ?
        { ...cronProgress, cursor: { mailbox, since, uid: lastUid, startedAt }, lastConnectedAt, lastScanStatus: 'partial', scanErrorStage: undefined, checked, added } :
        { completedAt: startedAt, lastConnectedAt, lastScanStatus: 'complete', checked, added };
    });
    return { progress: scannedProgress, alreadyProcessed, added, matched, needsReview: addedPending + queued,
      addedConfirmed: added - addedPending, deliveries };
  } catch {
    return { alreadyProcessed, progress: { ...progress, lastScanStatus: 'error', scanErrorStage, checked, added,
      ...(mode === 'manual' ? { attemptedAt: new Date().toISOString(), alreadyProcessed } : {}),
      matched, needsReview: addedPending + queued } satisfies GmailMailboxProgress | ManualMailboxProgress,
      added, matched, needsReview: addedPending + queued, addedConfirmed: added - addedPending, deliveries };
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
    // Xử lý lại các giao dịch Gmail đang chờ ở Hộp Chờ bằng quy tắc hiện tại
    // (chi tiêu nhỏ không rõ danh mục → "Chi tiêu khác" tự xác nhận).
    await reprocessPendingTriage(familyCode);
    await reconcileCardPayments(familyCode);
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

// Quét tay ("Cập nhật giao dịch"): quét cả hai Gmail trong 15 ngày gần nhất
// tính theo thời điểm thư đến, mốc sớm nhất vẫn theo GMAIL_IMPORT_FROM.
// Dùng chung khóa quét với lịch tự động (bấm lại, hai người bấm cùng lúc hoặc
// trùng lúc cron chạy đều không chạy chồng nhau) và chung cơ chế chống trùng
// theo mã thư. Tiến độ quét tay lưu riêng từng Gmail, không đẩy mốc thành
// công của lịch tự động lên nên cron vẫn quét bù được sau khi gián đoạn dài.
export async function syncGmailManual(familyCode: string, continuation = false) {
  const config = gmailConfig();
  const accounts = config.flatMap(slot => slot.state === 'ready' ? [slot.account] : []);
  const failedMailboxes = config.filter(slot => slot.state === 'invalid').map(slot => slot.slot);
  const empty = { status: 'unconfigured', added: 0, addedConfirmed: 0, matched: 0, needsReview: 0,
    checked: 0, partial: false, mailboxes: [] as { slot: number; status: string; checked: number;
    added: number; matched: number; needsReview: number; errorStage?: string }[], failedMailboxes };
  if (!accounts.length) return { ...empty, failedMailboxes };
  const importFrom = gmailImportFrom();
  if (importFrom === null) return { ...empty, status: 'error', error: 'invalid_import_from' };
  const lock = await acquireGmailSync(familyCode);
  if (!lock) return { ...empty, status: 'cooldown' };
  const started = Date.now();
  const window = manualScanWindow(started, importFrom);
  let added = 0;
  let addedConfirmed = 0;
  let matched = 0;
  let needsReview = 0;
  let checked = 0;
  let deliveries: Promise<void>[] = [];
  try {
    const rules = gmailSenders();
    const filters = Array.from(new Set(Object.values(rules).flat())).map(from => ({ from }));
    const { bankAutomation } = await CloudDbManager.getFamilyData(familyCode);
    // A continuation is another round of the same button press. Do not repeatedly
    // scan an already completed inbox or overwrite its counts with zero.
    const previous = (key: string) => manualGmailMailboxProgress(bankAutomation, key);
    const running = new Set(accounts.flatMap(({ key }) => previous(key).cursor?.startedAt || []));
    const pending = accounts.filter(({ key }) => {
      const last = previous(key);
      return !continuation || last.lastScanStatus !== 'complete' ||
        !last.scanStartedAt || !running.has(last.scanStartedAt);
    });
    const results = await Promise.all(pending.map(account =>
      scanMailbox(familyCode, account, bankAutomation, filters, rules, lock, started, window.arrivalCutoff, 'manual')));
    added = results.reduce((count, result) => count + result.added, 0);
    addedConfirmed = results.reduce((count, result) => count + result.addedConfirmed, 0);
    matched = results.reduce((count, result) => count + result.matched, 0);
    needsReview = results.reduce((count, result) => count + result.needsReview, 0);
    checked = results.reduce((count, result) => count + (result.progress.checked ?? 0), 0);
    deliveries = results.flatMap(result => result.deliveries);
    const mailboxes = pending.map((account, index) => ({
      slot: account.slot,
      status: results[index].progress.lastScanStatus ?? 'error',
      checked: results[index].progress.checked ?? 0,
      alreadyProcessed: results[index].alreadyProcessed,
      added: results[index].added,
      matched: results[index].matched,
      needsReview: results[index].needsReview,
      errorStage: results[index].progress.scanErrorStage,
    }));
    const partial = results.some(result => result.progress.lastScanStatus === 'partial');
    const hasError = failedMailboxes.length > 0 || results.some(result => result.progress.lastScanStatus === 'error');
    if (hasError) mailboxes.forEach(mailbox => { if (mailbox.status === 'error') failedMailboxes.push(mailbox.slot); });
    // Xử lý lại các giao dịch Gmail đang chờ ở Hộp Chờ bằng quy tắc hiện tại
    // (chi tiêu nhỏ không rõ danh mục → "Chi tiêu khác" tự xác nhận).
    await reprocessPendingTriage(familyCode);
    const cardPaired = await reconcileCardPayments(familyCode);
    matched += cardPaired.matched + cardPaired.converted;
    // The response contains deltas for the UI loop. Settings retain the total
    // across contiguous pages of the same mailbox, including after a reload.
    const saved = Object.fromEntries(pending.map(({ key }, index) => {
      const before = previous(key);
      const next: ManualMailboxProgress = { ...results[index].progress };
      if (before.cursor && before.lastScanStatus === 'partial' && next.lastScanStatus !== 'error'
          && before.cursor.startedAt === next.scanStartedAt) {
        for (const field of ['checked', 'added', 'matched', 'needsReview', 'alreadyProcessed'] as const) {
          next[field] = (before[field] ?? 0) + (next[field] ?? 0);
        }
      }
      return [key, next];
    }));
    await finishManualGmailSync(familyCode, lock, saved, hasError, partial);
    await Promise.allSettled(deliveries);
    const status = hasError ? 'error' : partial ? 'partial' : 'complete';
    return { status, added, addedConfirmed, matched, needsReview, checked, partial, mailboxes, failedMailboxes };
  } catch {
    await Promise.allSettled([finishManualGmailSync(familyCode, lock, {}, true, false), ...deliveries]);
    return { ...empty, status: 'error', added, addedConfirmed, matched, needsReview, checked };
  }
}
