const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { scryptSync, webcrypto } = require('node:crypto');

const modules = new Map();
const local = new Map();
const env = { NEXT_PUBLIC_DATA_SANDBOX: 'true' };
const storageName = 'familyfin-card-preview-v1';
const localStorage = {
  getItem: key => local.get(key) ?? null,
  setItem: (key, value) => local.set(key, value),
  removeItem: key => local.delete(key),
};
let fetch = async () => { throw Error('Offline test'); };

function load(file) {
  const target = path.resolve(file);
  if (modules.has(target)) return modules.get(target);
  const exports = {};
  modules.set(target, exports);
  const requireLocal = name => {
    if (name.startsWith('@/')) {
      const root = path.join('src', name.slice(2));
      return load(fs.existsSync(root + '.ts') ? root + '.ts' : path.join(root, 'index.ts'));
    }
    if (name.startsWith('.')) return load(path.resolve(path.dirname(target), name + '.ts'));
    return require(name);
  };
  const { outputText } = ts.transpileModule(fs.readFileSync(target, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  });
  vm.runInNewContext(outputText, {
    exports, require: requireLocal, process: { env, cwd: process.cwd }, crypto: webcrypto, TextEncoder, Buffer, URL, Date,
    Intl, console, AbortSignal, localStorage, fetch: (...args) => fetch(...args),
  }, { filename: target });
  return exports;
}

(async () => {
  const { normalizeVi, matchCategory } = load('src/lib/utils/autoCategorize.ts');
  const { migrateCategories } = load('src/lib/utils/categoryDefaults.ts');
  const { DEFAULT_CATEGORIES, DEFAULT_CLEAN_WALLETS, DEFAULT_MEMBERS } = load('src/lib/constants/seedData.ts');
  const categories = migrateCategories(DEFAULT_CATEGORIES);
  assert.equal(normalizeVi('ĐỔ XĂNG – Gửi Xe'), 'do xang – gui xe');
  for (const [note, id] of [
    ['Gửi xe', 'cat-transport'], ['Đổ xăng', 'cat-transport'], ['Tiền điện', 'cat-bills'],
    ['Tiền mạng', 'cat-bills'], ['Tiền nhà', 'cat-housing'], ['Long Châu', 'cat-health'],
    ['Mua thuốc', 'cat-health'], ['Đi chợ', 'cat-market'], ['Mua áo', 'cat-shopping'],
    ['Xem phim', 'cat-entertainment'], ['Học phí', 'cat-education'],
  ]) assert.equal(matchCategory(note, 'EXPENSE', categories)?.id, id, note);
  assert.equal(matchCategory('Bên A', 'EXPENSE', categories), undefined);
  assert.equal(matchCategory('Cà phê', 'EXPENSE', [...categories, { id: 'custom', type: 'EXPENSE', keywords: ['Cà phê'] }])?.id, 'custom');
  assert.equal(matchCategory('Thưởng', 'INCOME', categories)?.id, 'cat-bonus');

  const { SmartMultiParser } = load('src/lib/parser/smartMultiParser.ts');
  const now = new Date('2026-12-04T16:59:59Z');
  const parse = (text, wallets = DEFAULT_CLEAN_WALLETS) => SmartMultiParser.parseAll(text, wallets, categories, 'FAMILY', now);
  const [electricity, cash, reward, unmarked, saving, card, sms, invalidDate] = parse([
    'Tiền điện 500k', 'gửi xe 5k tiền mặt', 'thưởng 2/9 700k MB', 'tiền nhà 9tr',
    'Gửi tiết kiệm 1tr5 từ MB', 'Trả nợ thẻ 1tr250k tín dụng MB',
    'MB: TK 99998888 GD: +32,000,000VND ND: Cong ty tra luong', 'tiền mạng 250k 31/02',
  ].join('\n'));
  assert.equal(electricity.categoryId, 'cat-bills');
  assert.notEqual(electricity.walletId, 'w-cash');
  assert.equal(cash.walletId, 'w-cash');
  assert.equal(cash.amount, 5000);
  assert.equal(reward.categoryId, 'cat-bonus');
  assert.equal(reward.amount, 700000);
  assert.equal(reward.member, 'HUSBAND');
  assert.equal(reward.date, '2026-09-02');
  assert.equal(unmarked.categoryId, 'cat-housing');
  assert.equal(unmarked.date, '2026-12-04');
  assert.notEqual(unmarked.walletId, 'w-saving');
  assert.equal(saving.type, 'TRANSFER');
  assert.equal(saving.toWalletId, 'w-saving');
  assert.equal(saving.amount, 1500000);
  assert.equal(card.walletId, 'w-mb-chong');
  assert.equal(card.toWalletId, 'w-cc-mb');
  assert.equal(card.amount, 1250000);
  assert.equal(sms.type, 'INCOME');
  assert.equal(sms.amount, 32000000);
  assert.equal(invalidDate.date, '2026-12-04');
  assert.equal(parse('Ghi chú 9/12').length, 0);
  const [transfer] = parse('Chuyển khoản từ MB sang BIDV 30k');
  assert.equal(transfer.walletId, 'w-mb-chong');
  assert.equal(transfer.toWalletId, 'w-bidv-vo');
  assert.equal(parse('Tiền điện 500k', DEFAULT_CLEAN_WALLETS.filter(w => w.type !== 'CHECKING'))[0].walletId, '');
  for (const phrase of ['tm', 'tien mat', 'cash']) assert.equal(parse('gửi xe 5k ' + phrase)[0].walletId, 'w-cash');

  const { calculateCreditCardCycle } = load('src/lib/utils/formatters.ts');
  const { dueCountdownLabel } = load('src/lib/utils/calendar.ts');
  const credit = { ...DEFAULT_CLEAN_WALLETS.find(w => w.type === 'CREDIT'), balance: -100, statementDay: 30, dueDay: 5 };
  assert.equal(calculateCreditCardCycle(credit, now).daysUntilDue, 1);
  assert.equal(calculateCreditCardCycle(credit, new Date('2026-12-04T17:00:00Z')).daysUntilDue, 0);
  assert.equal(dueCountdownLabel(0), 'Hôm nay đến hạn!');
  credit.creditDetails = { statement: { period: '2026-11', dueDate: '2026-12-03', amount: 100, paid: 10 } };
  assert.equal(dueCountdownLabel(calculateCreditCardCycle(credit, now).daysUntilDue), 'Quá hạn 1 ngày');
  assert.equal(calculateCreditCardCycle({ ...credit, creditDetails: undefined, dueDay: 31 }, new Date('2027-02-27T00:00:00Z')).dueDateFormatted, '28/02/2027');
  assert.equal(calculateCreditCardCycle({ ...credit, creditDetails: undefined, dueDay: 31 }, new Date('2028-02-28T00:00:00Z')).dueDateFormatted, '29/02/2028');

  const { cashflowTrend } = load('src/lib/utils/cashflowTrend.ts');
  assert.equal(cashflowTrend(0, 0).label, '0% (Đi ngang)');
  assert.equal(cashflowTrend(-37511000, 0).label, 'Mới phát sinh');
  assert.equal(cashflowTrend(-37511000, 0).direction, 'down');
  assert.equal(cashflowTrend(-50, -100).label, '+50% (Đi lên)');
  assert.equal(cashflowTrend(9999, 10000).label, '0% (Đi ngang)');
  assert.equal(cashflowTrend(1123, 1000).label, '+12.3% (Đi lên)');

  const tx = { id: 'legacy-tx', type: 'EXPENSE', amount: 400, walletId: 'legacy', date: '2026-10-02', updatedAt: '2026-10-02T00:00:00Z' };
  const wallet = { ...DEFAULT_CLEAN_WALLETS[0], id: 'legacy', balance: 600, initialBalance: undefined };
  const category = { ...categories.find(c => c.id === 'cat-bills'), keywords: ['tien dien', 'custom'], updatedAt: '2026-11-01T00:00:00Z' };
  const member = { ...DEFAULT_MEMBERS[0], id: 'legacy-member' };
  local.set(storageName, JSON.stringify({ state: { wallets: [wallet], transactions: [tx], members: [member],
    categories: [category], familySyncCode: 'TEST-ONLY' }, version: 0 }));
  const store = load('src/store/useFinanceStore.ts').useFinanceStore;
  assert.equal(store.getState().wallets[0].balance, 600);
  assert.equal(store.getState().wallets[0].initialBalance, 1000);
  assert.equal(store.getState().members[0].id, 'legacy-member');
  assert.equal(store.getState().clearAllDataToZero('no'), false);
  assert.equal(store.getState().transactions.length, 1);
  assert.equal(store.getState().importDataJSON('{"wallets":[{}],"transactions":[]}', 'XAC NHAN'), false);
  store.getState().updateCategory(category.id, { keywords: [] });
  assert.equal(migrateCategories(store.getState().categories).find(c => c.id === category.id).keywords.length, 0);
  assert.equal(store.getState().clearAllDataToZero('XAC NHAN'), true);
  assert.equal(store.getState().wallets[0].balance, 0);
  const snap = JSON.parse(local.get(storageName)).state.snapshots[0];
  assert.equal(snap.data.transactions[0].id, tx.id);
  assert.equal(snap.data.wallets[0].balance, 600);
  assert.equal(store.getState().restoreSnapshot(snap.id, 'XAC NHAN'), true);
  const { mergeFullState } = load('src/lib/sync/merger.ts');
  const after = mergeFullState({ wallets: [wallet], transactions: [tx], categories: [category] }, store.getState());
  assert.equal(after.wallets[0].balance, 600);
  assert.equal(after.transactions[0].id, tx.id);
  assert.equal(after.categories.find(c => c.id === category.id).keywords.length, 0);

  const backup = store.getState().exportDataJSON();
  assert.equal(store.getState().loadSampleDemoData(''), false);
  assert.equal(store.getState().loadSampleDemoData('XAC NHAN'), true);
  assert.equal(store.getState().snapshots[0].data.transactions[0].id, tx.id);
  assert.equal(store.getState().importDataJSON(backup, ''), false);
  assert.equal(store.getState().importDataJSON(backup, 'XAC NHAN'), true);
  assert.equal(store.getState().transactions[0].id, tx.id);
  assert.equal(store.getState().wallets[0].balance, 600);
  assert.ok(store.getState().snapshots[0].data.transactions.some(row => row.id.startsWith('tx-demo-')));

  const salt = Buffer.alloc(16, 3);
  env.APP_PASSCODE_HASH = salt.toString('hex') + ':' + scryptSync('246813', salt, 32).toString('hex');
  env.APP_SESSION_SECRET = 'unit-test-session-secret-only-0000';
  env.APP_FAMILY_CODE = 'TEST-ONLY';
  const { issueSession, validSession, familyScope, SESSION_SECONDS } = load('src/lib/server/session.ts');
  const { verifyPasscode, permitPasscodeAttempt } = load('src/lib/server/passcode.ts');
  assert.equal(await verifyPasscode('246813', env.APP_PASSCODE_HASH), true);
  assert.equal(await verifyPasscode('111111', env.APP_PASSCODE_HASH), false);
  assert.equal(familyScope('ANOTHER-FAMILY'), null);
  assert.equal(familyScope(), 'TEST-ONLY');
  const token = await issueSession(0);
  assert.equal(await validSession(token, SESSION_SECONDS * 1000 - 1), true);
  assert.equal(await validSession(token, SESSION_SECONDS * 1000), false);
  assert.equal(await validSession(token.slice(0, -1) + (token.endsWith('0') ? '1' : '0'), 0), false);
  env.APP_FAMILY_CODE = 'CHANGED';
  assert.equal(await validSession(token, 0), false);

  env.UPSTASH_REDIS_REST_URL = 'https://redis.test';
  env.UPSTASH_REDIS_REST_TOKEN = 'test-only';
  let attempts = 0;
  fetch = async (_, options) => {
    const args = JSON.parse(options.body);
    assert.equal(args[0], 'EVAL');
    return { ok: true, json: async () => ({ result: ++attempts }) };
  };
  for (let i = 0; i < 8; i++) assert.equal(await permitPasscodeAttempt(), true);
  assert.equal(await permitPasscodeAttempt(), false);

  const { CloudDbManager } = load('src/lib/server/cloudDb.ts');
  let raw = JSON.stringify({ wallets: [wallet], transactions: [tx], categories: [] });
  let casCount = 0;
  fetch = async (_, options) => {
    const args = JSON.parse(options.body);
    const [cmd] = args;
    if (cmd === 'GET') return { ok: true, json: async () => ({ result: raw }) };
    assert.equal(cmd, 'EVAL');
    assert.equal(args[3], 'familyfin_TEST-ONLY');
    if (++casCount === 1) {
      const concurrent = { ...tx, id: 'concurrent', amount: 50 };
      raw = JSON.stringify({ wallets: [{ ...wallet, initialBalance: 1000 }], transactions: [tx, concurrent], categories: [] });
      return { ok: true, json: async () => ({ result: 0 }) };
    }
    assert.equal(args[4], raw);
    raw = args[5];
    return { ok: true, json: async () => ({ result: 1 }) };
  };
  const saved = await CloudDbManager.saveFamilyData('TEST-ONLY', { categories: [category] });
  assert.equal(saved.transactions.length, 2);
  assert.equal(saved.wallets[0].balance, 550);
  fetch = async () => ({ ok: false });
  await assert.rejects(() => CloudDbManager.saveFamilyData('TEST-ONLY', {}));
  console.log('PASS: Round 1 categories, Smart Paste, dates, trend, legacy balance, guarded recovery, PIN/session and durable cloud merge.');
})().catch(error => { console.error(error); process.exitCode = 1; });
