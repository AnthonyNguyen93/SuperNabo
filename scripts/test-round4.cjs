const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { NextRequest } = require('next/server');
const ts = require('typescript');

const modules = new Map();
const saved = new Map();
const notifications = [];
const connections = [];
const mailRows = new Map();
const secondaryMailRows = new Map();
const receivedDates = new Map();
let failSecondaryConnection = false;
let searchDelay = 0;
let elapsed = 0;
class TestClock extends Date {
  static now() { return Date.now() + elapsed; }
}
const gmailInternalIds = new Map();
const oldScriptGmailId = 0xfedcba9876543210n;
const env = {
  APP_PASSCODE_HASH: 'a'.repeat(32) + ':' + 'b'.repeat(64),
  APP_SESSION_SECRET: 'round-four-offline-session-secret-123',
  APP_FAMILY_CODE: 'ROUND4-ISOLATED',
  CRON_SECRET: 'round-four-offline-cron-secret-123456',
  WEBHOOK_API_KEY: 'round-four-offline-webhook-key-123456',
  GMAIL_USER: 'test@example.test',
  GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
  UPSTASH_REDIS_REST_URL: 'https://round4-redis.invalid',
  UPSTASH_REDIS_REST_TOKEN: 'offline-only',
  DATA_SANDBOX: 'false',
};

class OfflineImap extends EventEmitter {
  constructor(options) {
    super();
    assert.equal(options.host, 'imap.gmail.com');
    assert.equal(options.port, 993);
    assert.equal(options.secure, true);
    this.secondary = options.auth.user === env.GMAIL_USER_2;
    assert.equal(options.auth.user, this.secondary ? env.GMAIL_USER_2 : env.GMAIL_USER);
    assert.equal(options.auth.pass, (this.secondary ? env.GMAIL_APP_PASSWORD_2 : env.GMAIL_APP_PASSWORD).replace(/\s/g, ''));
    this.rows = this.secondary ? secondaryMailRows : mailRows;
    connections.push(this);
    this.fetched = [];
  }

  async connect() {
    if (this.secondary && failSecondaryConnection) throw Error('Mock rejected Gmail 2 credentials');
    this.connected = true;
  }

  async mailboxOpen(name, options) {
    assert.ok(this.connected);
    assert.equal(name, 'INBOX');
    assert.equal(options.readOnly, true);
    return { uidValidity: 18n };
  }

  async search(criteria, options) {
    assert.ok(criteria.since instanceof Date);
    assert.equal(options.uid, true);
    this.criteria = criteria;
    elapsed += searchDelay;
    return Array.from(this.rows.keys());
  }

  async fetchOne(id, query, options) {
    assert.equal(options.uid, true);
    const internalDate = receivedDates.get(`${this.secondary}:${id}`) ?? new Date();
    if (!query.source) {
      assert.deepEqual({ ...query }, { internalDate: true });
      return { internalDate };
    }
    assert.equal(query.uid, true);
    assert.equal(query.emailId, true);
    assert.equal(query.source.start, 0);
    assert.ok(query.source.maxLength > 0);
    this.fetched.push(Number(id));
    const source = this.rows.get(Number(id));
    return { source, size: source.length, internalDate, emailId: this.secondary ? undefined : gmailInternalIds.get(Number(id)) };
  }

  close() { this.closed = true; }
}

async function fakeRedis(url, options) {
  assert.equal(url, env.UPSTASH_REDIS_REST_URL, 'unit tests must never use a live URL');
  const [command, ...args] = JSON.parse(options.body);
  let result;
  if (command === 'GET') result = saved.get(args[0]) ?? null;
  else if (command === 'EVAL') {
    // CAS 2 key: so hash SHA1 của bản cũ (không gửi kèm cả bản cũ), SET dữ
    // liệu + tăng/ghi revision nguyên tử. cloudDb dùng INCR và nhận revision
    // mới; notebook SET revision tường minh và nhận 1.
    const [script, keyCount, key, revKey, expectedHash, replacement, revValue] = args;
    assert.equal(keyCount, 2);
    assert.match(script, /SET/);
    const currentHash = require('node:crypto').createHash('sha1').update(saved.get(key) ?? '').digest('hex');
    if (currentHash !== expectedHash) result = 0;
    else {
      saved.set(key, replacement);
      if (/INCR/.test(script)) {
        result = (parseInt(saved.get(revKey), 10) || 0) + 1;
        saved.set(revKey, String(result));
      } else {
        saved.set(revKey, revValue);
        result = 1;
      }
    }
  } else assert.fail('Unexpected Redis command: ' + command);
  return { ok: true, json: async () => ({ result }) };
}

function load(filename) {
  const file = path.resolve(filename);
  if (modules.has(file)) return modules.get(file);
  const exports = {};
  modules.set(file, exports);
  const requireLocal = name => {
    if (name === 'imapflow') return { ImapFlow: OfflineImap };
    if (name.endsWith('/pushManager')) return { PushNotificationManager: {
      sendFamilyPush: async payload => { notifications.push(payload); },
    } };
    if (!name.startsWith('@/') && !name.startsWith('.')) return require(name);
    const root = name.startsWith('@/') ? path.resolve('src', name.slice(2)) : path.resolve(path.dirname(file), name);
    return load(fs.existsSync(root + '.ts') ? root + '.ts' : path.join(root, 'index.ts'));
  };
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  vm.runInNewContext(outputText, {
    exports, require: requireLocal, Date: TestClock, TextEncoder, URL, Buffer, crypto: globalThis.crypto,
    AbortSignal, setTimeout, clearTimeout, console, fetch: fakeRedis, process: { env, cwd: process.cwd },
  }, { filename: file });
  return exports;
}

const data = mod => load('src/' + mod + '.ts');
const { parseBankAlert, matchAlertWallet, VPBANK_ONLINE_SENDER } = load('src/lib/email-parsers/index.ts');
const { CloudDbManager, financeDataForClient } = data('lib/server/cloudDb');
const { familyStorageId, matchesStoredFamily } = data('lib/utils/familyStorage');
const { getResource, resourceKey } = data('lib/server/notebookCloud');
const { DEFAULT_CATEGORIES, DEFAULT_MEMBERS } = data('lib/constants/seedData');
const { digest, normalizeMessageId, gmailReceipt, acquireGmailSync, finishGmailSync, automationSettings } = data('lib/server/bankIngest');
const { issueSession, SESSION_COOKIE } = data('lib/server/session');
const { middleware } = data('middleware');
const gmailApi = data('app/api/sync/gmail/route');
const gmailCheck = data('app/api/sync/gmail/check/route');
const quickApi = data('app/api/ingest/quick/route');
const { planBankTriage, pairedBankAlerts, prefillPhoneTrade } = data('lib/utils/bankTriage');
const { inFinancialReport } = data('lib/utils/financeFlows');
const { planPhoneLedger } = data('lib/utils/phoneLedger');
const { totalCreditCapacity } = data('lib/utils/creditInsights');
const { balanceDifference, reconciliationTransaction } = data('lib/utils/balanceReconciliation');
const { mergeFullState, recalculateWalletBalances } = data('lib/sync/merger');
const now = '2026-12-05T10:00:00.000Z';
const date = now.slice(0, 10);
const origin = 'http://localhost:3015';
const gmailPath = '/api/sync/gmail';
const quickPath = '/api/ingest/quick';
const family = env.APP_FAMILY_CODE;
const ledger = () => CloudDbManager.getFamilyData(family);
const balance = (ledger, id) => ledger.wallets.find(wallet => wallet.id === id).balance;
const wallet = (id, type, bankId, accountNumber, balance) => ({
  id, name: id, type, bankId, accountNumber, currency: 'VND', owner: 'HUSBAND', balance,
  isArchived: false, createdAt: now, updatedAt: now, color: '#111111', icon: 'Banknote',
});
const wallets = [
  wallet('MB account', 'CHECKING', 'MB', '0123452668', 10_000_000),
  wallet('BIDV account', 'CHECKING', 'BIDV', '7213', 6_000_000),
  wallet('VPBank card', 'CREDIT', 'VPBANK', '2450', -2_000_000),
  wallet('HSBC card', 'CREDIT', 'HSBC', '9009', -1_000_000),
  wallet('Cash', 'CASH', undefined, undefined, 900_000),
];

const fixtures = [
  ['MB', '2668', 'DEBIT', 120000, 'Winmart', 9880000, 'MB Bank báo giao dịch',
    ['TK 0123452668', 'GD: -120.000 VND', 'SD: 9.880.000 VND', 'Nội dung: Winmart']],
  ['BIDV', '7213', 'CREDIT', 1800000, 'Lương tháng 12', 7800000, 'BIDV SmartBanking',
    ['STK: **7213', 'Biến động: +1,800,000 VND', 'Số dư khả dụng: 7,800,000 VND', 'Nội dung: Lương tháng 12']],
  ['VPBANK', '2450', 'DEBIT', 3000000, 'SHOPEE', 15000000, 'VPBank thông báo giao dịch',
    ['Thẻ tín dụng: ****2450', 'Giá trị giao dịch: -3.000.000 VNĐ', 'Số dư sau GD: 15.000.000 VNĐ', 'Đơn vị chấp nhận thẻ: SHOPEE']],
  ['HSBC', '9009', 'CREDIT', 250000, 'CARD PAYMENT', 5000000, 'HSBC Card Alert',
    ['Card ending in XXXX 9009', 'Transaction amount: VND 250,000.00', 'Transaction type: Credited', 'Available balance: VND 5,000,000.00', 'Merchant: CARD PAYMENT']],
];
const fixtureDate = '05/12/2026 08:09:10';
const toHtml = lines => '<html><table>' + [...lines, fixtureDate].map(line => '<tr><td>' + line.replace('Lương', 'L&#432;&#417;ng') + '</td></tr>').join('') + '</table></html>';
const alertText = fixture => [fixture[6], ...fixture[7], fixtureDate].join('\n');
const request = (url, method, headers = {}, body) => new NextRequest(origin + url, {
  method, headers: { Host: 'localhost:3015', ...headers }, body,
});
const bearer = key => ({ Authorization: 'Bearer ' + key });
const json = (url, method, auth, body) => request(url, method, { 'Content-Type': 'application/json', ...auth }, JSON.stringify(body));

function mime(uid, fixture, from, messageId, authentication = 'pass', inbox = mailRows) {
  const domain = from.split('@')[1];
  const source = [
    'From: ' + from,
    'Authentication-Results: mx.google.com; dmarc=' + authentication + ' header.from=' + domain,
    'Message-ID: ' + messageId,
    'Subject: Bank activity',
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=utf-8',
    '',
    toHtml(fixture[7]),
  ].join('\r\n');
  inbox.set(uid, Buffer.from(source));
}

async function checkTwoMailboxes(pin, cron) {
  env.GMAIL_USER_2 = 'wife@example.test';
  const settingsRequest = () => gmailApi.GET(request(gmailPath, 'GET', pin));
  let settings = await (await settingsRequest()).json();
  assert.equal(settings.configured, true);
  assert.equal(settings.mailboxes[1].state, 'invalid', 'an incomplete second pair stays visible');
  env.GMAIL_APP_PASSWORD_2 = 'qrst uvwx yzab cdef';
  const secondUser = env.GMAIL_USER_2;
  env.GMAIL_USER_2 = env.GMAIL_USER.toUpperCase();
  assert.equal((await (await settingsRequest()).json()).mailboxes[1].state, 'invalid', 'do not open the same mailbox twice');
  env.GMAIL_USER_2 = secondUser;

  const primaryKey = digest(env.GMAIL_USER.toLowerCase());
  const secondaryKey = digest(env.GMAIL_USER_2.toLowerCase());
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const scanStartedAt = new Date(Date.now() - 6 * 86_400_000).toISOString();
  const legacyCursor = { mailbox: primaryKey + ':18', since, uid: 10, startedAt: scanStartedAt };
  saved.set('familyfin_' + family, JSON.stringify({
    wallets: wallets.map(row => row.id === wallets[2].id ? { ...row, owner: 'WIFE' } : row),
    transactions: [], categories: DEFAULT_CATEGORIES, members: DEFAULT_MEMBERS,
    bankAutomation: { scanCursor: legacyCursor,
      processedMessageIds: { [gmailReceipt(env.GMAIL_USER, 18n, 1).externalId]: 'previously-processed' } },
  }));
  assert.equal((await gmailCheck.POST(request(gmailPath + '/check', 'POST', pin))).status, 200);
  const checked = (await ledger()).bankAutomation.gmailMailboxes;
  assert.deepEqual({ ...checked[primaryKey].cursor }, legacyCursor);
  assert.equal(checked[secondaryKey].cursor, undefined);

  mailRows.clear();
  gmailInternalIds.clear();
  // Identical UID 11 in both mailboxes is unrelated. The same RFC Message-ID
  // copied to the other mailbox (UID 12) still counts just once.
  mime(1, fixtures[0], 'alerts@mbbank.com.vn', '<before-old-cursor@mbbank.com.vn>');
  for (let uid = 11; uid <= 41; uid++) mime(uid, fixtures[0], 'alerts@mbbank.com.vn', '<from-nam@mbbank.com.vn>');
  mime(11, fixtures[2], 'alerts@vpbank.com.vn', '<from-ha@vpbank.com.vn>', 'pass', secondaryMailRows);
  mime(12, fixtures[0], 'alerts@mbbank.com.vn', '<from-nam@mbbank.com.vn>', 'pass', secondaryMailRows);
  const run = () => gmailApi.POST(request(gmailPath, 'POST', cron));
  const expireCooldown = async () => {
    const state = await ledger();
    saved.set('familyfin_' + family, JSON.stringify({
      ...state, bankAutomation: { ...state.bankAutomation, cooldownUntil: 0 },
    }));
  };
  const first = await (await run()).json();
  assert.equal(first.status, 'partial');
  assert.equal(first.added, 2);
  let state = await ledger();
  let progress = state.bankAutomation.gmailMailboxes;
  assert.equal(progress[primaryKey].cursor.uid, 40);
  assert.equal(progress[primaryKey].cursor.since, since);
  assert.equal(progress[secondaryKey].cursor, undefined);
  const secondaryCompletedAt = progress[secondaryKey].completedAt;
  assert.ok(secondaryCompletedAt);
  assert.equal(state.transactions.find(tx => tx.walletId === wallets[0].id).member, 'HUSBAND');
  assert.equal(state.transactions.find(tx => tx.walletId === wallets[2].id).member, 'WIFE');
  assert.equal(state.transactions.length, 2);

  failSecondaryConnection = true;
  mime(42, fixtures[0], 'alerts@mbbank.com.vn', '<another-from-nam@mbbank.com.vn>');
  await expireCooldown();
  const failed = await run();
  assert.equal(failed.status, 502);
  assert.deepEqual(await failed.json(), { status: 'error', success: false, added: 1, checked: 2, failedMailboxes: [2] });
  state = await ledger();
  progress = state.bankAutomation.gmailMailboxes;
  assert.equal(progress[primaryKey].completedAt, scanStartedAt);
  assert.equal(progress[primaryKey].cursor, undefined);
  assert.equal(progress[secondaryKey].lastScanStatus, 'error');
  assert.equal(progress[secondaryKey].completedAt, secondaryCompletedAt);
  assert.equal(state.transactions.length, 3);
  const failedCheck = await gmailCheck.POST(request(gmailPath + '/check', 'POST', pin));
  assert.equal(failedCheck.status, 502);
  assert.deepEqual((await failedCheck.json()).failedMailboxes, [2]);

  failSecondaryConnection = false;
  mime(13, fixtures[2], 'alerts@vpbank.com.vn', '<another-from-ha@vpbank.com.vn>', 'pass', secondaryMailRows);
  await expireCooldown();
  const recovered = await (await run()).json();
  assert.equal(recovered.status, 'complete');
  assert.equal(recovered.added, 1);
  state = await ledger();
  assert.equal(state.transactions.length, 4);
  assert.equal(state.transactions.filter(tx => tx.member === 'WIFE').length, 2);
  settings = await (await settingsRequest()).json();
  assert.deepEqual(settings.mailboxes.map(row => [row.slot, row.lastScanStatus]), [[1, 'complete'], [2, 'complete']]);
  assert.ok(settings.mailboxes.every(row => Number.isSafeInteger(row.checked)));
  assert.ok(JSON.stringify(settings.logs).includes('"stage":"connect"'), 'mailbox error details remain after a successful retry');
  const exposed = JSON.stringify(settings);
  for (const privateValue of [env.GMAIL_USER, env.GMAIL_USER_2, env.GMAIL_APP_PASSWORD_2, primaryKey, secondaryKey]) {
    assert.equal(exposed.includes(privateValue), false);
  }
  console.log('PASS: Two Gmail inboxes, independent legacy cursor migration, duplicate protection, ownership, partial failure and retry');
}

async function checkManualButton(pin) {
  const key = 'familyfin_' + family;
  const original = saved.get(key);
  const clean = () => saved.set(key, JSON.stringify({
    wallets, transactions: [], categories: DEFAULT_CATEGORIES, members: DEFAULT_MEMBERS,
  }));
  const settings = async () => (await gmailApi.GET(request(gmailPath, 'GET', pin))).json();
  const manual = data('app/api/sync/gmail/manual/route');
  async function run(more = false) {
    const api = await manual.POST(request(gmailPath + '/manual' + (more ? '?continue=1' : ''), 'POST', pin));
    return api.json();
  }
  const resetCooldown = async () => {
    const state = await ledger();
    state.bankAutomation.cooldownUntil = 0;
    saved.set(key, JSON.stringify(state));
  };
  try {
    clean();
    mailRows.clear();
    secondaryMailRows.clear();
    mime(1, fixtures[0], 'alerts@mbbank.com.vn', '<one@mbbank.com.vn>');
    for (let uid = 1; uid <= 31; uid++) {
      mime(uid, fixtures[1], 'alert@bidv.com.vn', '<two@bidv.com.vn>', 'pass', secondaryMailRows);
    }
    const initial = await run();
    assert.equal(initial.status, 'partial');
    assert.deepEqual(initial.mailboxes.map(m => m.checked), [1, 30]);
    assert.equal(initial.added, 2);
    const continued = await run(true);
    assert.equal(continued.status, 'complete');
    assert.deepEqual(continued.mailboxes.map(m => [m.slot, m.checked]), [[2, 1]]);
    const done = await settings();
    assert.equal(done.manualChecked, 32);
    assert.equal(done.manualAdded, 2);
    assert.deepEqual(done.mailboxes.map(m => [m.manual.status, m.manual.checked, m.manual.added]),
      [['complete', 1, 1], ['complete', 31, 1]]);
    assert.ok(done.mailboxes.every(m => !m.lastSyncedAt && m.lastConnectedAt && !m.manual.cursor));
    for (const secret of [env.GMAIL_USER, env.GMAIL_USER_2, digest(env.GMAIL_USER_2)]) {
      assert.ok(!JSON.stringify(done).includes(secret));
    }
    assert.equal((await run()).status, 'cooldown');
    const after = await ledger();
    assert.equal(after.transactions.length, 2);
    await resetCooldown();
    const repeat = await run();
    assert.deepEqual(repeat.mailboxes.map(m => m.alreadyProcessed), [1, 31]);
    assert.equal(repeat.added, 0);
    assert.deepEqual((await ledger()).wallets, after.wallets);
    await resetCooldown();
    failSecondaryConnection = true;
    const failed = await run();
    assert.equal(failed.status, 'error');
    assert.equal((await settings()).mailboxes[1].manual.errorStage, 'connect');
    failSecondaryConnection = false;
    assert.equal((await run()).status, 'complete');
    assert.equal((await settings()).mailboxes[1].manual.errorStage, undefined);

    clean();
    secondaryMailRows.clear();
    searchDelay = 29000;
    const delayed = await run();
    assert.equal(delayed.status, 'partial', 'a slow search must not mark unread UIDs complete');
    assert.equal(delayed.added, 0);
    assert.equal((await ledger()).bankAutomation.manualGmailMailboxes[digest(env.GMAIL_USER)].cursor.uid, 0);
    searchDelay = 0;
    assert.equal((await run(true)).added, 1);
    assert.equal((await ledger()).transactions.length, 1);
    // One authenticated dual-column VPBank Online notice in mailbox 2.
    clean();
    mailRows.clear();
    const rules = data('lib/server/gmailImap').gmailSenders;
    assert.ok(rules().VPBANK.includes('vpbankonline@vpb.com.vn'));
    assert.ok(!rules().VPBANK.includes('@vpb.com.vn'));
    assert.ok(!rules('VPBANK=@vpbank.com.vn').VPBANK.includes(VPBANK_ONLINE_SENDER));
    const body = [
      'Ngày, giờ giao dịch: 18/12/2026 14:20:00',
      'Tài khoản trích nợ', '1234567788', 'Số tiền trích nợ: 1,200,000 VND',
      'Debit account', 'Debit amount',
      'Tài khoản ghi có: 999997213', 'Số tiền ghi có: 1,200,000 VND',
      'Credit account', 'Credit amount', 'Số tiền phí: 0 VND',
    ];
    const sample = { subject: 'Transfer Successful', sender: VPBANK_ONLINE_SENDER,
      bankCode: 'VPBANK', html: toHtml(body) };
    const alert = parseBankAlert(sample);
    assert.equal(alert.last4, '7788');
    assert.equal(alert.counterLast4, '7213');
    assert.equal(alert.direction, 'DEBIT');
    assert.equal(alert.amount, 1200000);
    assert.equal(alert.occurredAt, '2026-12-18T07:20:00.000Z');
    for (const html of [sample.html.replace('1,200,000','500'), sample.html.replace('phí: 0', 'phí: 100'),
      sample.html.replace('1234567788', 'x'), sample.html + sample.html]) {
      assert.equal(parseBankAlert({ ...sample, html }), undefined);
    }
    assert.equal(parseBankAlert({ ...sample, subject: 'Transfer failed' }), undefined);
    function sendVp(auth, from) {
      const fixture = [...fixtures[2]];
      fixture[7] = body;
      mime(42, fixture, from, '<online-transfer@example.test>', auth, secondaryMailRows);
      secondaryMailRows.set(42, Buffer.from(secondaryMailRows.get(42).toString().replace('Subject: Bank activity', 'Subject: Transfer Successful')));
    }
    for (const [auth, from] of [['fail', VPBANK_ONLINE_SENDER], ['pass', 'other@vpb.com.vn']]) {
      sendVp(auth, from);
      assert.equal((await run()).added, 0);
      assert.equal((await ledger()).transactions.length, 0);
      clean();
    }
    sendVp('pass', VPBANK_ONLINE_SENDER);
    const unknown = await run();
    assert.equal(unknown.needsReview, 1);
    const waiting = await ledger();
    assert.equal(waiting.transactions.length, 0, 'never infer a deposit from the credit column alone');
    assert.equal(Object.values(waiting.bankAutomation.reconcileQueue)[0].reason, 'unmatched');
    waiting.wallets.push(wallet('VP test', 'CHECKING', 'VPBANK', '7788', 2000000));
    waiting.bankAutomation.cooldownUntil = 0;
    saved.set(key, JSON.stringify(waiting));
    assert.equal((await run()).added, 1);
    const imported = await ledger();
    assert.equal(imported.transactions.length, 1);
    assert.equal(imported.transactions[0].type, 'TRANSFER');
    assert.equal(balance(imported, 'VP test'), 800000);
    assert.equal(balance(imported, 'BIDV account'), 7200000);
    await resetCooldown();
    assert.equal((await run()).added, 0);
    assert.equal((await ledger()).transactions.length, 1);
    console.log('PASS: VPBank Online exact sender, DMARC, debit/credit fields, unmatched, internal and retry');
    console.log('PASS: manual Gmail 1/2, pages, archived receipts, cooldown, failure, slow search and retry');
  } finally {
    saved.set(key, original);
    elapsed = 0;
    searchDelay = 0;
    failSecondaryConnection = false;
  }
}

async function checkImportStart(pin, cron) {
  const stateKey = 'familyfin_' + family;
  const existing = await ledger();
  const walletsBefore = JSON.stringify(existing.wallets);
  saved.set(stateKey, JSON.stringify({ ...existing, bankAutomation: undefined }));
  mailRows.clear();
  secondaryMailRows.clear();
  const run = () => gmailApi.POST(request(gmailPath, 'POST', cron));
  const settings = async () => (await gmailApi.GET(request(gmailPath, 'GET', pin))).json();

  // A bad date or missing offset must stop the scan before connecting to either inbox.
  const beforeInvalid = connections.length;
  for (const invalid of ['2026-02-30T08:00:00+07:00', '2026-12-05T08:00:00']) {
    env.GMAIL_IMPORT_FROM = invalid;
    assert.equal((await settings()).invalidImportFrom, true);
    assert.equal((await (await run()).json()).error, 'invalid_import_from');
  }
  assert.equal(connections.length, beforeInvalid);
  assert.equal(JSON.stringify((await ledger()).wallets), walletsBefore);

  env.GMAIL_IMPORT_FROM = '2026-12-05T08:00:00+07:00';
  const cutoff = Date.parse(env.GMAIL_IMPORT_FROM);
  const config = await settings();
  assert.equal(config.importFrom, '2026-12-05T01:00:00.000Z');
  assert.equal(config.invalidImportFrom, false);
  mime(1, fixtures[0], 'alerts@mbbank.com.vn', '<prior-launch-nam@mbbank.com.vn>');
  mime(2, fixtures[0], 'alerts@mbbank.com.vn', '<current-launch-nam@mbbank.com.vn>');
  mime(1, fixtures[2], 'alerts@vpbank.com.vn', '<prior-launch-ha@vpbank.com.vn>', 'pass', secondaryMailRows);
  mime(2, fixtures[2], 'alerts@vpbank.com.vn', '<current-launch-ha@vpbank.com.vn>', 'pass', secondaryMailRows);
  for (const secondary of [false, true]) {
    receivedDates.set(`${secondary}:1`, new Date(cutoff - 1000));
    receivedDates.set(`${secondary}:2`, new Date(cutoff + (secondary ? 1000 : 0)));
  }

  const beforeScan = connections.length;
  const result = await (await run()).json();
  assert.equal(result.added, 2);
  assert.equal(result.status, 'complete');
  for (const connection of connections.slice(beforeScan)) {
    assert.equal(connection.criteria.since.getTime(), cutoff - 86_400_000);
    assert.deepEqual(connection.fetched, [2], 'do not download messages received before launch');
  }
  const first = await ledger();
  assert.equal(first.transactions.length, existing.transactions.length + 2);
  assert.equal(balance(first, wallets[0].id), balance(existing, wallets[0].id) - fixtures[0][3]);
  assert.equal(balance(first, wallets[2].id), balance(existing, wallets[2].id) - fixtures[2][3]);
  assert.ok(existing.transactions.every(tx => first.transactions.some(savedTx => savedTx.id === tx.id)));

  saved.set(stateKey, JSON.stringify({ ...first, bankAutomation: { ...first.bankAutomation, cooldownUntil: 0 } }));
  const beforeRepeat = connections.length;
  assert.equal((await (await run()).json()).added, 0);
  for (const connection of connections.slice(beforeRepeat)) assert.deepEqual(connection.fetched, []);
  assert.equal(JSON.stringify((await ledger()).wallets), JSON.stringify(first.wallets));
  console.log('PASS: Gmail launch cutoff for both inboxes, exact boundary, invalid dates fail closed, older MIME unread, no duplicate balance changes');
}

async function checkMarketplacePurchase(cron) {
  const { marketplacePhone, emailPhonePurchase } = data('lib/utils/phonePurchases');
  const { phoneNetProfit } = data('lib/utils/phoneNotebook');
  assert.deepEqual({ ...marketplacePhone('Shopee mua 1 cái ip18prm 256') }, { model: 'iPhone 18 Pro Max', version: '256 GB' });
  assert.equal(marketplacePhone('Shopee mua 2 cái iPhone 18 Pro Max'), undefined);
  assert.equal(marketplacePhone('Shopee mua ốp iPhone 18 Pro Max'), undefined);
  assert.equal(marketplacePhone('Shopee hoàn tiền iPhone 18'), undefined);
  assert.equal(marketplacePhone('iPhone 18 Pro Max chuyển tiền nội bộ'), undefined);
  assert.equal(marketplacePhone('Lazada iPhone 18 Pro Max 256.000đ').version, '');

  const key = 'familyfin_' + family;
  const before = await ledger();
  saved.set(key, JSON.stringify({ ...before, bankAutomation: undefined }));
  delete env.GMAIL_IMPORT_FROM;
  mailRows.clear();
  secondaryMailRows.clear();
  gmailInternalIds.clear();
  receivedDates.clear();
  const named = fixtures[2].slice();
  named[7] = named[7].map(line => line.replace('3.000.000', '39.400.000').replace('SHOPEE', 'SHOPEE mua 1 cái ip18prm 256'));
  mime(60, named, 'alerts@vpbank.com.vn', '<phone-purchase@vpbank.com.vn>');
  mime(61, fixtures[2], 'alerts@vpbank.com.vn', '<unknown-marketplace@vpbank.com.vn>');
  const run = () => gmailApi.POST(request(gmailPath, 'POST', cron));
  const result = await (await run()).json();
  assert.equal(result.added, 2);
  const after = await ledger();
  const bought = after.transactions.find(tx => tx.note?.includes('ip18prm'));
  assert.ok(bought);
  assert.equal(bought.triageStatus, 'CONFIRMED');
  assert.equal(inFinancialReport(bought, false), false);
  assert.ok(after.transactions.filter(tx => tx.note === 'SHOPEE').some(tx => tx.triageStatus === 'PENDING_TRIAGE'));
  assert.equal(balance(after, wallets[2].id), balance(before, wallets[2].id) - 42_400_000);
  const phone = emailPhonePurchase(bought, after.wallets.find(wallet => wallet.id === bought.walletId));
  assert.equal(phone.model, 'iPhone 18 Pro Max');
  assert.equal(phone.version, '256 GB');
  assert.equal(phone.cost, 39_400_000);
  const receivingWallet = wallet('VietinBank', 'CHECKING', undefined, undefined, 500_000);
  const withReceivingWallet = mergeFullState(after, { wallets: [receivingWallet] });
  const sold = { ...phone, status: 'sold', sold: phone.purchased, sale: 39_400_000, saleWalletId: receivingWallet.id };
  const passRecordedAt = new Date(Date.parse(bought.updatedAt) + 1000).toISOString();
  const pass = planPhoneLedger(sold, withReceivingWallet.wallets, withReceivingWallet.transactions, passRecordedAt);
  assert.equal(pass.writes.length, 2);
  assert.equal(pass.writes.find(tx => tx.phoneTradeRole === 'purchase').id, bought.id);
  const deposited = mergeFullState(withReceivingWallet, { transactions: pass.writes });
  assert.equal(balance(deposited, receivingWallet.id), 39_900_000);
  assert.equal(balance(deposited, bought.walletId), balance(after, bought.walletId));
  assert.equal(planPhoneLedger(pass.phone, deposited.wallets, deposited.transactions, passRecordedAt).writes.length, 0);
  assert.equal(deposited.transactions.filter(tx => tx.phoneTradeRole === 'sale').length, 1);
  assert.equal(phoneNetProfit(pass.phone), 0);
  const recorded = { ...pass.writes.find(tx => tx.phoneTradeRole === 'sale'), id: 'existing-pass-deposit',
    flowType: undefined, phoneTradeId: undefined, phoneTradeRole: undefined };
  const existingDeposit = mergeFullState(withReceivingWallet, { transactions: [recorded] });
  const linked = planPhoneLedger({ ...sold, saleTransactionId: recorded.id }, existingDeposit.wallets, existingDeposit.transactions, passRecordedAt);
  const linkedLedger = mergeFullState(existingDeposit, { transactions: linked.writes });
  assert.equal(linked.phone.saleTransactionId, recorded.id);
  assert.equal(balance(linkedLedger, receivingWallet.id), 39_900_000);
  assert.equal(linkedLedger.transactions.filter(tx => tx.type === 'INCOME').length, 1);
  saved.set(key, JSON.stringify({ ...after, bankAutomation: { ...after.bankAutomation, cooldownUntil:0 } }));
  assert.equal((await (await run()).json()).added, 0);
  assert.equal(balance(await ledger(), wallets[2].id), balance(after, wallets[2].id));
  console.log('PASS: named Gmail purchase and pass deposit reuse existing ledger entries without double-counting');
}

async function checkNewCreditCard(cron) {
  const group = { sharedLimitGroupId: 'MB-CHUNG', sharedLimitAmount: 100_000_000 };
  const mbCards = ['8501', '8502', '8503'].map((last4, index) => ({ ...wallet('MB card ' + last4, 'CREDIT', 'MB', last4,
    -index * 10_000_000), initialBalance: -index * 10_000_000, creditLimit: 100_000_000, creditDetails: group }));
  const [newCard] = mbCards;
  const checking = { ...wallets[0], initialBalance: wallets[0].balance };
  const state = { wallets: [...mbCards, checking], transactions: [], categories: DEFAULT_CATEGORIES, members: DEFAULT_MEMBERS };
  saved.set('familyfin_' + family, JSON.stringify(state));
  mailRows.clear();
  secondaryMailRows.clear();
  receivedDates.clear();
  gmailInternalIds.clear();
  mime(70, { 7: ['Thẻ tín dụng: ****8501', 'GD: -120.000 VND', 'Nội dung: Winmart'] },
    'alerts@mbbank.com.vn', '<new-mb-card@mbbank.com.vn>');
  mime(71, { 7: ['TK 0123452668', 'GD: -50.000 VND', 'Nội dung: Chuyển tiền đi'] },
    'alerts@mbbank.com.vn', '<outgoing-mb-transfer@mbbank.com.vn>');
  assert.equal((await (await gmailApi.POST(request(gmailPath, 'POST', cron))).json()).added, 2);
  const after = await ledger();
  assert.equal(balance(after, checking.id), checking.balance - 50_000);
  assert.equal(balance(after, newCard.id), -120_000);
  assert.equal(balance(after, mbCards[1].id), -10_000_000);
  assert.equal(balance(after, mbCards[2].id), -20_000_000);
  assert.equal(totalCreditCapacity(after.wallets).limit, 100_000_000);
  assert.equal(totalCreditCapacity(after.wallets).available, 69_880_000);
  assert.equal(after.transactions.find(tx => tx.walletId === checking.id).triageStatus, 'PENDING_TRIAGE');
  console.log('PASS: outgoing MB transfer, new MB card charge and its shared credit limit');
}

async function checkAutoTransfer(cron) {
  // Chuyển tiền tự động (người dùng yêu cầu 07/12): thư VIB → MB có cả 2 ví
  // trong app thì ghi 1 lần TRANSFER, thư MB tiền đến của cùng lần chuyển
  // (gửi sau) thì bỏ qua không ghi trùng; chuyển ra tài khoản ngoài app thì
  // tính chi tiêu "Chi tiêu khác"; rút tiền ATM thì chuyển sang Ví Tiền Mặt.
  const vib = wallet('VIB account', 'CHECKING', 'VIB', '098795861', 5_000_000);
  const mb = wallet('MB account', 'CHECKING', 'MB', '0123452668', 10_000_000);
  const cash = wallet('Cash', 'CASH', undefined, undefined, 900_000);
  saved.set('familyfin_' + family, JSON.stringify({
    wallets: [vib, mb, cash], transactions: [], categories: DEFAULT_CATEGORIES, members: DEFAULT_MEMBERS,
  }));
  mailRows.clear();
  secondaryMailRows.clear();
  receivedDates.clear();
  gmailInternalIds.clear();
  mime(80, { 7: ['Từ tài khoản 098795861', 'Đến tài khoản 0123452668', 'Số tiền 1,000,000 ₫',
    'Diễn giải NGUYEN THANH NAM chuyen tien den NGUYEN THANH NAM - 0123452668', 'Ngân hàng điện tử VIB'] },
    'alerts@vib.com.vn', '<vib-out@mbbank.com.vn>');
  mime(81, { 7: ['Tài khoản ghi có NGUYEN THANH NAM - 0123452668', 'Người chuyển NGUYEN THANH NAM - 098795861',
    'Số tiền giao dịch (VND) 1,000,000.00', 'Nội dung chuyển tiền NGUYEN THANH NAM chuyen tien'] },
    'alerts@mbbank.com.vn', '<mb-in@mbbank.com.vn>');
  mime(82, { 7: ['Tài khoản trích nợ NGUYEN THANH NAM - 0123452668', 'Người thụ hưởng NGUYEN THANH NAM - 101006XX3685',
    'Số tiền giao dịch (VND) 1,253,648.00', 'Nội dung chuyển tiền NGUYEN THANH NAM chuyen tien'] },
    'alerts@mbbank.com.vn', '<mb-out@mbbank.com.vn>');
  mime(83, { 7: ['TK 0123452668', 'GD: -2.000.000 VND', 'Nội dung: Rut tien mat tai ATM MB', 'Số dư: 7.880.000 VND'] },
    'alerts@mbbank.com.vn', '<mb-atm@mbbank.com.vn>');
  assert.equal((await (await gmailApi.POST(request(gmailPath, 'POST', cron))).json()).added, 3,
    'thêm 3 giao dịch: TRANSFER VIB→MB, chi tiêu MB ra ngoài, TRANSFER MB→tiền mặt; thư MB tiền đến trùng thì bỏ qua');
  const after = await ledger();
  assert.equal(after.transactions.length, 3, 'thư tiền đến của cùng lần chuyển không tạo dòng thứ 4');
  const transfer = after.transactions.find(tx => tx.type === 'TRANSFER' && tx.walletId === vib.id);
  assert.ok(transfer, 'chuyển VIB→MB phải ghi 1 lần TRANSFER');
  assert.equal(transfer.toWalletId, mb.id, 'TRANSFER VIB→MB đúng ví đích');
  assert.equal(transfer.amount, 1_000_000);
  assert.equal(transfer.flowType, 'INTERNAL', 'chuyển nội bộ không tính thu/chi');
  assert.equal(transfer.triageStatus, 'CONFIRMED', 'chuyển nội bộ 2 ví trong app tự xác nhận, không chờ Hộp Chờ');
  assert.equal(transfer.categoryId, undefined);
  const external = after.transactions.find(tx => tx.type === 'EXPENSE' && tx.amount === 1_253_648);
  assert.ok(external, 'chuyển ra tài khoản ngoài app phải ghi chi tiêu');
  assert.equal(external.walletId, mb.id);
  assert.equal(external.categoryId, 'cat-other-exp', 'chuyển ra ngoài tính là chi tiêu (Chi tiêu khác)');
  assert.equal(external.triageStatus, 'CONFIRMED');
  const atm = after.transactions.find(tx => tx.type === 'TRANSFER' && tx.walletId === mb.id && tx.toWalletId === cash.id);
  assert.ok(atm, 'rút tiền ATM phải ghi TRANSFER sang Ví Tiền Mặt');
  assert.equal(atm.amount, 2_000_000);
  assert.equal(atm.triageStatus, 'CONFIRMED');
  assert.equal(balance(after, vib.id), 4_000_000, 'VIB trừ 1tr chuyển đi');
  assert.equal(balance(after, mb.id), 7_746_352, 'MB cộng 1tr chuyển đến, trừ 1.253.648đ chuyển ra ngoài, trừ 2tr rút ATM');
  assert.equal(balance(after, cash.id), 2_900_000, 'Ví Tiền Mặt cộng 2tr rút ATM');
  console.log('PASS: chuyển tiền tự động — VIB→MB thành 1 TRANSFER, thư đến sau không trùng, chuyển ra ngoài tính chi tiêu, rút ATM sang tiền mặt');
}

async function checkAutoOtherExpense(cron) {
  // Chi tiêu nhỏ không rõ danh mục thì tự ghi "Chi tiêu khác" (người dùng yêu
  // cầu 08/12): thư mới không có từ khóa danh mục, không gợi ý nội bộ, dưới
  // 2tr thì CONFIRMED luôn thay vì chờ Hộp Chờ; khoản gợi ý nội bộ, khoản
  // lớn và khoản đã khớp từ khóa vẫn giữ hành vi cũ. Các giao dịch chờ từ
  // trước (Hộp Chờ) cũng được xử lý lại theo cùng quy tắc trong lần quét.
  const mb = wallet('MB account', 'CHECKING', 'MB', '0123452668', 10_000_000);
  const pendingGeneric = { id: 'pending-generic', type: 'EXPENSE', source: 'PARSER_EMAIL', amount: 111_000,
    walletId: mb.id, date: '2026-12-07', note: 'NGUYEN VAN A', member: 'HUSBAND', categoryId: undefined,
    isAutoCategorized: false, flowType: undefined, triageStatus: 'PENDING_TRIAGE', createdAt: now, updatedAt: now };
  const pendingInternal = { id: 'pending-internal', type: 'EXPENSE', source: 'PARSER_EMAIL', amount: 1_253_648,
    walletId: mb.id, date: '2026-12-07', note: 'NGUYEN THANH NAM chuyen tien', member: 'HUSBAND',
    categoryId: undefined, isAutoCategorized: false, flowType: undefined, triageStatus: 'PENDING_TRIAGE',
    createdAt: now, updatedAt: now };
  saved.set('familyfin_' + family, JSON.stringify({
    wallets: [mb], transactions: [pendingGeneric, pendingInternal], categories: DEFAULT_CATEGORIES, members: DEFAULT_MEMBERS,
  }));
  mailRows.clear();
  secondaryMailRows.clear();
  receivedDates.clear();
  gmailInternalIds.clear();
  mime(90, { 7: ['Tài khoản trích nợ NGUYEN THANH NAM - 0123452668', 'Số tiền giao dịch (VND) 155,000.00',
    'Nội dung: NGUYEN VAN A'] }, 'alerts@mbbank.com.vn', '<mb-other-155k@mbbank.com.vn>');
  mime(91, { 7: ['Tài khoản trích nợ NGUYEN THANH NAM - 0123452668', 'Số tiền giao dịch (VND) 50,000.00',
    'Nội dung chuyển tiền NGUYEN THANH NAM chuyen tien'] }, 'alerts@mbbank.com.vn', '<mb-internal-50k@mbbank.com.vn>');
  mime(92, { 7: ['Tài khoản trích nợ NGUYEN THANH NAM - 0123452668', 'Số tiền giao dịch (VND) 2,500,000.00',
    'Nội dung: NGUYEN VAN B'] }, 'alerts@mbbank.com.vn', '<mb-big-25tr@mbbank.com.vn>');
  mime(93, { 7: ['Tài khoản trích nợ NGUYEN THANH NAM - 0123452668', 'Số tiền giao dịch (VND) 500,000.00',
    'Nội dung: Winmart'] }, 'alerts@mbbank.com.vn', '<mb-market-500k@mbbank.com.vn>');
  assert.equal((await (await gmailApi.POST(request(gmailPath, 'POST', cron))).json()).added, 4,
    '4 thư mới đều ghi giao dịch (2 tự xác nhận, 2 chờ Hộp Chờ)');
  const after = await ledger();
  const byAmount = amount => after.transactions.find(tx => tx.amount === amount && tx.walletId === mb.id);
  const other155 = byAmount(155_000);
  assert.ok(other155, 'chi tiêu nhỏ không rõ danh mục phải được ghi');
  assert.equal(other155.categoryId, 'cat-other-exp', 'chi tiêu nhỏ không rõ danh mục tự ghi Chi tiêu khác');
  assert.equal(other155.triageStatus, 'CONFIRMED', 'chi tiêu nhỏ không rõ danh mục tự xác nhận, không chờ Hộp Chờ');
  assert.equal(other155.flowType, 'FAMILY');
  const internal50 = byAmount(50_000);
  assert.ok(internal50, 'khoản gợi ý chuyển tiền phải được ghi');
  assert.equal(internal50.triageStatus, 'PENDING_TRIAGE', 'khoản gợi ý chuyển nội bộ vẫn chờ Hộp Chờ để người dùng quyết');
  assert.equal(internal50.categoryId, undefined);
  const big25 = byAmount(2_500_000);
  assert.ok(big25, 'khoản lớn không rõ danh mục phải được ghi');
  assert.equal(big25.triageStatus, 'PENDING_TRIAGE', 'khoản lớn (>= 2tr) vẫn chờ Hộp Chờ');
  const market500 = byAmount(500_000);
  assert.ok(market500, 'khoản khớp từ khóa phải được ghi');
  assert.equal(market500.categoryId, 'cat-market', 'từ khóa danh mục vẫn thắng, không bị ghi đè thành Chi tiêu khác');
  assert.equal(market500.triageStatus, 'CONFIRMED');
  const reprocessed = after.transactions.find(tx => tx.id === 'pending-generic');
  assert.equal(reprocessed.triageStatus, 'CONFIRMED', 'giao dịch chờ từ trước được xử lý lại thành Chi tiêu khác');
  assert.equal(reprocessed.categoryId, 'cat-other-exp');
  const kept = after.transactions.find(tx => tx.id === 'pending-internal');
  assert.equal(kept.triageStatus, 'PENDING_TRIAGE', 'giao dịch chờ gợi ý nội bộ không bị tự xác nhận');
  assert.equal(balance(after, mb.id), 6_795_000, 'MB trừ 4 khoản mới (155k + 50k + 2,5tr + 500k); 2 khoản chờ cũ vốn đã trừ');
  console.log('PASS: chi tiêu khác tự động — chi nhỏ không rõ danh mục tự xác nhận, khoản nội bộ/khoản lớn/khớp từ khóa giữ nguyên, Hộp Chờ cũ được xử lý lại');
}

async function checkReconcileReprocess(cron) {
  // Thư kẹt trong Hộp Chờ đối chiếu ("Cần đối chiếu") phải được quét lại bằng
  // parser mới (người dùng báo 08/12: VIB chuyển 1tr về MB mà số dư VIB vẫn
  // thừa 1tr): thư từng lỗi parser cũ được đánh dấu reconcile:<id> nên các
  // lần quét sau bỏ qua trước cả bước thử lại. Thư chuyển tiền đọc được thì
  // ghi 1 TRANSFER nội bộ và rời hàng đợi; thư không khớp ví nào và thư
  // không phải biến động (không có số tiền) thì vẫn ở lại hàng đợi, không
  // bị ép thành giao dịch.
  const vib = wallet('VIB account', 'CHECKING', 'VIB', '098795861', 5_000_000);
  const mb = wallet('MB account', 'CHECKING', 'MB', '0123452668', 10_000_000);
  const cash = wallet('Cash', 'CASH', undefined, undefined, 900_000);
  const stuckReceipt = gmailReceipt(env.GMAIL_USER, 18n, 90, '<vib-stuck-1tr@vib.com.vn>');
  const stuckId = stuckReceipt.externalId;
  const noWalletReceipt = gmailReceipt(env.GMAIL_USER, 18n, 91, '<vib-stuck-0448@vib.com.vn>');
  const noWalletId = noWalletReceipt.externalId;
  const noAmountReceipt = gmailReceipt(env.GMAIL_USER, 18n, 92, '<vib-stuck-reg@vib.com.vn>');
  const noAmountId = noAmountReceipt.externalId;
  const queueItem = (externalId, receipt, reason, note) => ({ externalId, receiptKeys: receipt.keys,
    bankCode: 'VIB', occurredAt: '2026-12-07T13:54:00.000Z', note, candidateTxIds: [], reason, at: now });
  saved.set('familyfin_' + family, JSON.stringify({
    wallets: [vib, mb, cash], transactions: [], categories: DEFAULT_CATEGORIES, members: DEFAULT_MEMBERS,
    bankAutomation: {
      reconcileQueue: {
        [stuckId]: queueItem(stuckId, stuckReceipt, 'parse_error', 'không tìm thấy 4 số cuối tài khoản/thẻ trong thư'),
        [noWalletId]: queueItem(noWalletId, noWalletReceipt, 'unmatched', 'không tìm thấy 4 số cuối tài khoản/thẻ trong thư'),
        [noAmountId]: queueItem(noAmountId, noAmountReceipt, 'parse_error', 'không đọc được nội dung thư hoặc thư không phải biến động ngân hàng'),
      },
      failedMessageIds: {
        [stuckId]: { status: 'parse_error', reason: 'không tìm thấy 4 số cuối tài khoản/thẻ trong thư', at: now, parser: 2 },
        [noWalletId]: { status: 'unmatched', reason: 'không tìm thấy 4 số cuối tài khoản/thẻ trong thư', at: now, parser: 2 },
        [noAmountId]: { status: 'parse_error', reason: 'không đọc được nội dung thư hoặc thư không phải biến động ngân hàng', at: now, parser: 2 },
      },
      processedMessageIds: {
        ...Object.fromEntries(stuckReceipt.keys.map(key => [key, `reconcile:${stuckId}`])),
        ...Object.fromEntries(noWalletReceipt.keys.map(key => [key, `reconcile:${noWalletId}`])),
        ...Object.fromEntries(noAmountReceipt.keys.map(key => [key, `reconcile:${noAmountId}`])),
      },
    },
  }));
  mailRows.clear();
  secondaryMailRows.clear();
  receivedDates.clear();
  gmailInternalIds.clear();
  mime(90, { 7: ['Từ tài khoản 098795861', 'Đến tài khoản 0123452668', 'Số tiền 1,000,000 ₫',
    'Diễn giải NGUYEN THANH NAM chuyen tien den NGUYEN THANH NAM - 0123452668', 'Ngân hàng điện tử VIB'] },
    'alerts@vib.com.vn', '<vib-stuck-1tr@vib.com.vn>');
  mime(91, { 7: ['Từ tài khoản 098790448', 'Đến tài khoản 0123452668', 'Số tiền 4 ₫',
    'Diễn giải NGUYEN THANH NAM chuyen tien', 'Ngân hàng điện tử VIB'] },
    'alerts@vib.com.vn', '<vib-stuck-0448@vib.com.vn>');
  mime(92, { 7: ['Tài khoản 098795861', 'Thông báo kết quả đăng ký tính năng Siêu tài khoản', 'Ngân hàng điện tử VIB'] },
    'alerts@vib.com.vn', '<vib-stuck-reg@vib.com.vn>');
  assert.equal((await (await gmailApi.POST(request(gmailPath, 'POST', cron))).json()).added, 1,
    'chỉ thư chuyển tiền kẹt tạo giao dịch mới; 2 thư còn lại không tạo giao dịch');
  const after = await ledger();
  assert.equal(after.transactions.length, 1, 'không ghi trùng thư đã kẹt');
  const transfer = after.transactions[0];
  assert.equal(transfer.type, 'TRANSFER');
  assert.equal(transfer.walletId, vib.id, 'TRANSFER VIB→MB: VIB là ví nguồn');
  assert.equal(transfer.toWalletId, mb.id);
  assert.equal(transfer.amount, 1_000_000);
  assert.equal(transfer.flowType, 'INTERNAL');
  assert.equal(transfer.triageStatus, 'CONFIRMED');
  assert.equal(after.bankAutomation.reconcileQueue?.[stuckId], undefined, 'thư chuyển tiền đã ghi thì rời hàng đợi đối chiếu');
  assert.ok(after.bankAutomation.reconcileQueue?.[noWalletId], 'thư không khớp ví nào vẫn ở lại hàng đợi, không bị ép thành giao dịch');
  assert.ok(after.bankAutomation.reconcileQueue?.[noAmountId], 'thư không phải biến động vẫn ở lại hàng đợi, không bị ép thành giao dịch');
  assert.equal(after.bankAutomation.failedMessageIds?.[stuckId], undefined, 'thư đã ghi thì xóa lỗi cũ');
  assert.equal(balance(after, vib.id), 4_000_000, 'VIB trừ 1tr chuyển đi');
  assert.equal(balance(after, mb.id), 11_000_000, 'MB cộng 1tr chuyển đến');
  console.log('PASS: xử lý lại hàng đợi đối chiếu — thư chuyển tiền kẹt thành 1 TRANSFER, thư không khớp ví và thư không có số tiền vẫn ở lại hàng đợi');
}

async function main() {
  for (const [index, [bankCode, last4, direction, amount, merchantOrNote, reportedBalance, subject, lines]] of fixtures.entries()) {
    for (const representation of [{ plainText: [...lines, fixtureDate].join('\n') }, { html: toHtml(lines) }]) {
      const parsed = parseBankAlert({ subject, ...representation });
      assert.ok(parsed, bankCode + ' ' + Object.keys(representation));
      assert.deepEqual({ ...parsed, walletType: undefined }, {
        bankCode, last4, direction, amount, merchantOrNote, reportedBalance, currency: 'VND',
        occurredAt: '2026-12-05T01:09:10.000Z', walletType: undefined,
        counterLast4: undefined, isTransfer: false, isAtmWithdrawal: false,
      });
      assert.equal(matchAlertWallet(parsed, wallets)?.id, wallets[index].id);
      assert.equal(matchAlertWallet(parsed, wallets.filter(row => row !== wallets[index])), undefined);
      assert.equal(matchAlertWallet(parsed, [...wallets, { ...wallets[index], id: 'duplicate account' }]), undefined);
    }
  }
  assert.equal(parseBankAlert({ plainText: 'MB Bank TK 2668\nSố dư: -1.000 VND' }), undefined);
  const compact = parseBankAlert({ plainText: 'MB Bank TK 2668 -50.000 VND; ND: Cafe' });
  assert.equal(compact?.last4, '2668');
  assert.equal(compact?.merchantOrNote, 'Cafe');
  assert.equal(parseBankAlert({ subject: 'HSBC Credit Card Alert',
    plainText: 'Card: XXXX9009\nAmount: 80,000 VND\nTransaction type: Purchase\nMerchant: Café' })?.direction, 'DEBIT');
  console.log('PASS 1/5: Four bank parsers, plain text and HTML, full fields and unique wallet matching');

  const legacyFamily = 'ISOLATED-RELEASE-MIGRATION';
  const legacyBalances = Array.from({ length: 7 }, (_, index) => ({
    ...wallets[index % wallets.length], id: 'migration-wallet-' + index, balance: (index - 2) * 2_400_000,
  }));
  const legacyTransactions = Array.from({ length: 22 }, (_, index) => ({
    id: 'migration-row-' + index, walletId: legacyBalances[index % legacyBalances.length].id,
    type: index % 2 === 0 ? 'EXPENSE' : 'INCOME', amount: (index + 1) * 15_000,
    date: '2026-10-' + String(index + 1).padStart(2, '0'), source: 'MANUAL',
    note: 'Fixture ' + index, createdAt: now, updatedAt: now,
  }));
  const legacyEncoded = JSON.stringify({
    wallets: legacyBalances, transactions: legacyTransactions, categories: DEFAULT_CATEGORIES,
    members: DEFAULT_MEMBERS, familyCode: legacyFamily, legacyExtension: { untouched: true },
  });
  const storageKey = 'familyfin_' + legacyFamily;
  saved.set(storageKey, legacyEncoded);
  const before = await CloudDbManager.getFamilyData(legacyFamily);
  assert.equal(saved.get(storageKey), legacyEncoded, 'loading the old ledger must be read-only');
  assert.equal(financeDataForClient(before).familyCode, undefined);
  const upgraded = await CloudDbManager.saveFamilyData(legacyFamily, {
    wallets: before.wallets, transactions: before.transactions, categories: before.categories, members: before.members,
  });
  assert.deepEqual(Array.from(upgraded.wallets, wallet => [wallet.id, wallet.balance]).sort(),
    legacyBalances.map(wallet => [wallet.id, wallet.balance]));
  assert.deepEqual(Array.from(upgraded.transactions).reverse().map(row => ({ ...row })), legacyTransactions);
  assert.equal(upgraded.legacyExtension.untouched, true);
  const profiles = ['4481', '5276', '8210'].map((last4, index) => ({
    name: 'Fixture card ' + index, bankId: 'MB', last4, holder: 'Fixture',
    limit: 50_000_000, limitNote: 'Riêng', statementDay: 20, dueDay: 5, cashback: 'Theo thẻ',
    autopay: 'Thủ công', annualFee: 'Hằng năm',
  }));
  const oldProfiles = JSON.stringify({ revision: 4, data: profiles });
  saved.set(resourceKey(legacyFamily, 'profiles'), oldProfiles);
  assert.equal(JSON.stringify(await getResource(legacyFamily, 'profiles')), oldProfiles);
  const publicId = await familyStorageId(legacyFamily);
  assert.notEqual(publicId, legacyFamily);
  assert.equal(await matchesStoredFamily(legacyFamily, publicId), true);
  assert.equal(await matchesStoredFamily('DIFFERENT-LEGACY-HOUSEHOLD', publicId), false);
  assert.equal(saved.get(resourceKey(legacyFamily, 'profiles')), oldProfiles);
  console.log('PASS: isolated Redis upgrade preserves seven wallets, 22 October transactions and three legacy card profiles');

  // Simulate pre-Round 4 data that has balances but lacks initialBalance and all new fields.
  const historical = { id: 'legacy-entry', type: 'EXPENSE', amount: fixtures[0][3], walletId: wallets[0].id,
    date, categoryId: 'cat-other-exp', source: 'WEBHOOK', note: 'Giữ nguyên', createdAt: now, updatedAt: now,
    rawMessage: 'ID: ' + oldScriptGmailId.toString(16) + '\nNội dung được ghi bằng script cũ' };
  const original = { wallets, transactions: [historical], categories: DEFAULT_CATEGORIES, members: DEFAULT_MEMBERS,
    deletedTxIds: { 'legacy-deleted': now }, deletedWalletIds: { 'old-wallet': now }, lastUpdated: now,
    updatedBy: 'LEGACY_DEVICE', legacyExtension: { savings: [25] } };
  saved.set('familyfin_' + family, JSON.stringify(original));

  const pin = { Cookie: SESSION_COOKIE + '=' + await issueSession(), Origin: origin };
  const cron = bearer(env.CRON_SECRET);
  assert.equal((await middleware(request(gmailPath, 'POST'))).status, 401);
  assert.equal((await middleware(request(gmailPath, 'POST', { ...pin, Origin: 'https://untrusted.invalid' }))).status, 403);
  assert.equal((await middleware(request(gmailPath, 'POST', { Cookie: pin.Cookie }))).status, 403);
  assert.equal((await middleware(request(gmailPath, 'POST', pin))).status, 200);
  assert.equal((await middleware(request(gmailPath, 'POST', cron))).status, 200);
  assert.equal((await gmailApi.GET(request(gmailPath, 'GET', cron))).status, 401);
  assert.equal((await gmailCheck.POST(request(gmailPath + '/check', 'POST', cron))).status, 401);
  assert.equal((await gmailApi.GET(request(gmailPath, 'GET', pin))).status, 200);
  assert.equal((await gmailApi.PATCH(json(gmailPath, 'PATCH', pin, { triageThreshold: 0 }))).status, 400);
  assert.equal((await gmailApi.PATCH(json(gmailPath, 'PATCH', pin, { triageThreshold: 3_000_000 }))).status, 200);
  assert.equal((await gmailCheck.POST(request(gmailPath + '/check', 'POST', pin))).status, 200);
  assert.equal(connections[0].criteria, undefined, 'connection check should only open the mailbox');
  assert.equal(connections[0].closed, true);

  const attempts = await Promise.all([acquireGmailSync('LOCK', 100_000), acquireGmailSync('LOCK', 100_000)]);
  assert.equal(attempts.filter(Boolean).length, 1);
  const token = attempts.find(Boolean);
  await finishGmailSync('LOCK', 'stale-token', undefined, false, 100_001);
  assert.equal(await acquireGmailSync('LOCK', 105_000), null);
  await finishGmailSync('LOCK', token, undefined, false, 106_000);
  assert.equal(await acquireGmailSync('LOCK', 125_999), null);
  assert.ok(await acquireGmailSync('LOCK', 126_000));
  assert.ok(await acquireGmailSync('LOCK', 216_001), 'lease recovers after a terminated worker');

  assert.equal(normalizeMessageId(' < Alert-1@EXAMPLE.TEST > '), 'alert-1@example.test');
  assert.equal(gmailReceipt(env.GMAIL_USER, 18n, 1, '<alert-1@EXAMPLE.TEST>').externalId,
    gmailReceipt(env.GMAIL_USER, 19n, 2, '<ALERT-1@example.test>').externalId);
  assert.notEqual(gmailReceipt(env.GMAIL_USER, 18n, 1).externalId, gmailReceipt(env.GMAIL_USER, 19n, 1).externalId);
  assert.equal(gmailReceipt(env.GMAIL_USER, 18n, 1, undefined, oldScriptGmailId.toString()).legacyGmailId, oldScriptGmailId.toString(16));
  assert.equal(gmailReceipt(env.GMAIL_USER, 18n, 1, undefined, (1n << 64n).toString()).legacyGmailId, undefined);
  assert.equal(gmailReceipt(env.GMAIL_USER, 18n, 1, undefined, 'provider-opaque-id').legacyGmailId, undefined);
  const imapRoot = path.dirname(require.resolve('imapflow'));
  const fetchCommand = fs.readFileSync(path.join(imapRoot, 'commands/fetch.js'), 'utf8');
  assert.match(fetchCommand, /\.PEEK/);
  assert.match(fetchCommand, /query\.source[\s\S]{0,550}setBodyPeek/);

  mime(1, fixtures[0], 'alerts@mbbank.com.vn', '<alert-1@mbbank.com.vn>');
  mime(2, fixtures[0], 'alerts@mbbank.com.vn', '<ALERT-1@MBBANK.COM.VN>');
  mime(3, fixtures[2], 'alerts@vpbank.com.vn', '<alert-2@vpbank.com.vn>');
  mime(4, fixtures[0], 'spoof@mbbank.com.vn', '<spoof@mbbank.com.vn>', 'fail');
  mime(5, fixtures[0], 'alerts@untrusted.invalid', '<other@untrusted.invalid>');
  // The contents match fixture 1, but only UID 6 is the historical message.
  // This protects two genuine purchases with the same amount from being combined.
  mime(6, fixtures[0], 'alerts@mbbank.com.vn', '<already-booked@mbbank.com.vn>');
  gmailInternalIds.set(6, oldScriptGmailId.toString());
  gmailInternalIds.set(1, (oldScriptGmailId + 1n).toString());
  const gmailResponses = await Promise.all([gmailApi.POST(request(gmailPath, 'POST', cron)), gmailApi.POST(request(gmailPath, 'POST', pin))]);
  const results = await Promise.all(gmailResponses.map(response => response.json()));
  assert.deepEqual(results.map(result => result.status).sort(), ['complete', 'cooldown']);
  assert.equal(results.find(result => result.status === 'complete').added, 2);
  assert.deepEqual(connections[1].fetched, [1, 2, 3, 4, 5, 6]);
  assert.equal(connections[1].closed, true);
  assert.ok(connections[1].criteria.or.some(entry => entry.from === '@hsbc.com.vn'));
  assert.equal((await (await gmailApi.POST(request(gmailPath, 'POST', cron))).json()).status, 'cooldown');
  const state = await ledger();
  const gmailReceipts = state.bankAutomation.processedMessageIds;
  assert.equal(gmailReceipts[gmailReceipt(env.GMAIL_USER, 18n, 1).externalId], gmailReceipts[gmailReceipt(env.GMAIL_USER, 18n, 2).externalId]);
  assert.equal(gmailReceipts[gmailReceipt(env.GMAIL_USER, 18n, 6).externalId], historical.id);
  assert.deepEqual({ ...state.transactions.find(tx => tx.id === historical.id) }, historical);
  assert.equal(Object.keys(state.bankAutomation.ingestEvents).length, 2);
  assert.equal(notifications.length, 2);
  assert.ok(notifications.every(item => item.data.url === '/' && item.data.bankIngest));
  const settings = automationSettings(state);
  assert.ok(settings.lastSyncedAt && settings.lastConnectedAt);
  assert.ok(settings.logs.some(log => log.status === 'duplicate'));
  assert.ok(settings.logs.some(log => log.status === 'scan_complete'));
  assert.ok(settings.logs.some(log => log.status === 'parse_error'));
  assert.equal(financeDataForClient(state).bankAutomation, undefined);
  env.VERCEL_ENV = 'preview';
  assert.equal((await gmailApi.POST(request(gmailPath, 'POST', cron))).status, 403);
  assert.equal((await quickApi.POST(request(quickPath, 'POST', bearer(env.WEBHOOK_API_KEY)))).status, 403);
  env.VERCEL_ENV = 'production';
  env.DATA_SANDBOX = 'true';
  assert.equal((await gmailApi.POST(request(gmailPath, 'POST', cron))).status, 403);
  assert.equal(connections.length, 2);
  delete env.VERCEL_ENV;
  env.DATA_SANDBOX = 'false';
  console.log('PASS 2/5: Gmail authentication, read-only PEEK, Redis locking, legacy script and IMAP deduplication, Preview isolation');

  const regular = state.transactions.find(tx => tx.walletId === wallets[0].id && tx.externalId);
  const pending = state.transactions.find(tx => tx.walletId === wallets[2].id);
  assert.equal(regular.triageStatus, 'CONFIRMED');
  assert.equal(pending.triageStatus, 'PENDING_TRIAGE');
  assert.equal(balance(state, wallets[0].id), 9_880_000);
  assert.equal(balance(state, wallets[2].id), -5_000_000);
  assert.equal(inFinancialReport(pending, false), false);
  assert.equal(inFinancialReport(pending, true), false);
  assert.equal(inFinancialReport(regular, false), true);
  assert.equal(inFinancialReport(historical, false), true);

  const choose = (choice, extra = []) => planBankTriage(pending, choice, state.wallets, state.categories, [...state.transactions, ...extra], now);
  const familyTx = choose({ flow: 'FAMILY', categoryId: 'cat-other-exp' }).confirmed;
  assert.equal(familyTx.triageStatus, 'CONFIRMED');
  assert.equal(inFinancialReport(familyTx, false), true);
  const resale = choose({ flow: 'RESALE' }).confirmed;
  assert.equal(resale.triageStatus, 'CONFIRMED');
  assert.equal(inFinancialReport(resale, false), false);
  assert.equal(inFinancialReport(resale, true), true);
  const prefill = prefillPhoneTrade(resale, wallets[2]);
  assert.equal(prefill.cost, resale.amount);
  assert.equal(prefill.purchased, resale.date);
  assert.equal(prefill.purchaseWalletId, wallets[2].id);
  const plan = planPhoneLedger({
    ...prefill, id: 'phone-r4', brand: 'Apple', model: 'iPhone test', version: '', condition: '', activated: '',
    status: 'arriving', sold: '', sale: 0, fees: 0, cashback: 0, notes: '',
  }, state.wallets, [resale], now);
  assert.equal(plan.writes.length, 1);
  assert.equal(plan.writes[0].id, resale.id, 'link the already posted purchase');
  assert.equal(plan.writes[0].phoneTradeRole, 'purchase');
  assert.equal(plan.phone.linkedTransactionId, pending.id);
  assert.equal(recalculateWalletBalances(state.wallets, [plan.writes[0]]).find(row => row.id === wallets[2].id).balance, -5_000_000);

  const internal = choose({ flow: 'INTERNAL', counterWalletId: wallets[1].id }).confirmed;
  assert.equal(internal.type, 'TRANSFER');
  assert.equal(internal.toWalletId, wallets[1].id);
  assert.equal(inFinancialReport(internal, true), false);
  const withInternal = recalculateWalletBalances(state.wallets, state.transactions.map(tx => tx.id === pending.id ? internal : tx));
  assert.equal(withInternal.find(row => row.id === wallets[2].id).balance, -5_000_000);
  assert.equal(withInternal.find(row => row.id === wallets[1].id).balance, 9_000_000);
  const opposite = { ...pending, id: 'other-leg', walletId: wallets[1].id, type: 'INCOME' };
  assert.equal(pairedBankAlerts(pending, wallets[1].id, [opposite])[0].id, opposite.id);
  assert.equal(choose({ flow: 'INTERNAL', counterWalletId: wallets[1].id, matchingTransactionId: opposite.id }, [opposite]).pairedId, opposite.id);
  console.log('PASS 3/5: Posted balances and report exclusion, Family, Resale with notebook link, Internal and matching opposite leg');

  const cash = wallets[4];
  assert.equal(balanceDifference(950000, cash.balance), 50000);
  assert.equal(balanceDifference(800000, cash.balance), -100000);
  assert.equal(balanceDifference(cash.balance, cash.balance), 0);
  assert.equal(reconciliationTransaction(cash, 950000, 'salary', date).type, 'INCOME');
  assert.equal(reconciliationTransaction(cash, 950000, 'sale', date).flowType, 'RESALE');
  assert.equal(reconciliationTransaction(cash, 950000, 'bonus', date).categoryId, 'cat-bonus');
  assert.equal(reconciliationTransaction(cash, 800000, 'expense', date).amount, 100000);
  assert.equal(reconciliationTransaction(cash, 950000, 'transfer', date, wallets[0]).walletId, wallets[0].id);
  assert.equal(reconciliationTransaction(cash, 850000, 'transfer', date, wallets[0]).toWalletId, wallets[0].id);
  assert.throws(() => reconciliationTransaction(cash, cash.balance, 'expense', date), /Số dư đã khớp/);

  const quick = bearer(env.WEBHOOK_API_KEY);
  const text = alertText(fixtures[1]);
  assert.equal((await middleware(json(quickPath, 'POST', cron, { text }))).status, 401);
  assert.equal((await quickApi.POST(json(quickPath, 'POST', {}, { text }))).status, 401);
  assert.equal((await quickApi.POST(json(quickPath, 'POST', { ...pin, Origin: 'https://invalid.example' }, { text }))).status, 403);
  assert.equal((await quickApi.POST(json(quickPath, 'POST', quick, { text: 'unrecognized' }))).status, 422);
  const addIncome = () => quickApi.POST(json(quickPath, 'POST', quick, { text, eventId: 'stable-income-event' }));
  const quickResponses = await Promise.all([addIncome(), addIncome()]);
  assert.deepEqual(quickResponses.map(response => response.status).sort(), [200, 201]);
  const incoming = await quickResponses.find(response => response.status === 201).json();
  assert.equal(incoming.transaction.type, 'INCOME');
  assert.equal(balance(await ledger(), wallets[1].id), 7_800_000);
  const debitText = alertText(fixtures[0]).replaceAll('120.000', '25.000').replaceAll('9.880.000', '9.855.000');
  const outgoing = await quickApi.POST(request(quickPath, 'POST', { 'x-api-key': env.WEBHOOK_API_KEY }, debitText));
  assert.equal(outgoing.status, 201);
  assert.equal((await outgoing.json()).transaction.type, 'EXPENSE');
  const repeat = await quickApi.POST(json(quickPath, 'POST', pin, { text: debitText.replaceAll('\n', '  \n') }));
  assert.equal((await repeat.json()).status, 'duplicate');
  assert.equal(balance(await ledger(), wallets[0].id), 9_855_000);
  assert.equal(notifications.length, 4);
  console.log('PASS 4/5: Reconciliation positive/negative/equal, authenticated Quick Ingest, income/debit and concurrent retry');

  const docs = fs.readFileSync('docs/GMAIL_IMAP_SETUP.md', 'utf8');
  assert.match(docs, /## 1\..*App Password/);
  assert.match(docs, /## 2\..*Vercel/);
  assert.match(docs, /## 3\..*cron-job\.org/);
  assert.match(docs, /## 4\..*iOS.*Chạm hai lần/);
  const mergedLegacy = mergeFullState(original, {});
  assert.equal(balance(mergedLegacy, wallets[0].id), wallets[0].balance);
  assert.equal(balance(mergeFullState(mergedLegacy, {}), wallets[0].id), wallets[0].balance);
  const after = await ledger();
  assert.equal(after.transactions.find(tx => tx.id === historical.id).note, 'Giữ nguyên');
  assert.deepEqual({ ...after.deletedTxIds }, original.deletedTxIds);
  assert.deepEqual({ ...after.deletedWalletIds }, original.deletedWalletIds);
  assert.equal(after.legacyExtension.savings[0], 25);
  assert.equal(after.members.length, original.members.length);
  assert.equal(after.categories.length, original.categories.length);
  const receiptCount = Object.keys(after.bankAutomation.processedMessageIds).length;
  await CloudDbManager.saveFamilyData(family, { transactions: [historical], updatedBy: 'OLDER_DEVICE' });
  assert.equal(Object.keys((await ledger()).bankAutomation.processedMessageIds).length, receiptCount);
  await CloudDbManager.saveFamilyData(family, { deletedTxIds: { [incoming.transaction.id]: '2099-01-01T00:00:00.000Z' } });
  assert.equal((await (await addIncome()).json()).status, 'duplicate', 'deletion does not allow replay');
  assert.equal(balance(await ledger(), wallets[1].id), wallets[1].balance);
  console.log('PASS 5/5: Four setup sections and backward compatibility for balances, history, metadata and tombstones');
  await checkTwoMailboxes(pin, cron);
  await checkManualButton(pin);
  await checkImportStart(pin, cron);
  await checkMarketplacePurchase(cron);
  await checkNewCreditCard(cron);
  await checkAutoTransfer(cron);
  await checkAutoOtherExpense(cron);
  await checkReconcileReprocess(cron);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
