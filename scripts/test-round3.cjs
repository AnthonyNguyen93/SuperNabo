const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Pass the auditor's handoff revision to verify the dependency manifests for this round.
const dependencyBase = process.argv[2];
if (dependencyBase) {
  const { execFileSync } = require('node:child_process');
  const base = execFileSync('git', ['rev-parse', '--verify', '--end-of-options', `${dependencyBase}^{commit}`], { encoding: 'utf8' }).trim();
  execFileSync('git', ['diff', '--exit-code', base, '--', 'package.json', 'package-lock.json'], { stdio: 'inherit' });
}

const modules = new Map();
const storage = new Map();
const mockedProcess = { env: { NEXT_PUBLIC_DATA_SANDBOX: 'true' }, cwd: process.cwd };
let fetchSync;
function load(file, tsx = false) {
  const resolved = path.resolve(file);
  if (modules.has(resolved)) return modules.get(resolved);
  const exports = {};
  modules.set(resolved, exports);
  const requireLocal = name => {
    if (tsx && name.endsWith('DatePickerModal')) return { DatePickerModal: () => null };
    if (tsx && name === '@/components/ui/NaboLogo') return { NaboLogo: () => null };
    if (tsx && name === '@/lib/utils/soundAndHaptics') return { playTapSound() {} };
    if (name.startsWith('@/')) {
      const root = path.resolve('src', name.slice(2));
      return load(fs.existsSync(root + '.ts') ? root + '.ts' : path.join(root, 'index.ts'));
    }
    if (name.startsWith('.')) return load(path.resolve(path.dirname(resolved), name + '.ts'));
    return require(name);
  };
  const output = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(output, {
    exports, require: requireLocal, process: mockedProcess, console, AbortSignal,
    fetch: (...args) => fetchSync(...args),
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
  }, { filename: resolved });
  return exports;
}
const now = '2026-12-05T06:00:00Z';
const legacy = {
  id: 'w-cc-vpbank', name: 'Thẻ cũ', bankId: 'BIDV', accountNumber: '2450', owner: 'WIFE', type: 'CREDIT',
  balance: -2_500_000, statementDay: 20, dueDay: 5, cardHolder: '  nguyễn   gia an  ',
  isArchived: false, currency: 'VND', color: '#4f46e5', icon: 'CreditCard', createdAt: now, updatedAt: now,
};
const members = [
  { id: 'HUSBAND', name: 'Trần Gia Minh', avatar: '👋', color: '#123456' },
  { id: 'WIFE', name: 'Nguyễn Gia An', avatar: '💳', color: '#056732' },
  { id: 'MEMBER_3', name: 'Thành viên thứ ba', avatar: '🌷', color: '#551188' },
  { id: 'FAMILY', name: 'Cả nhà (Chung)', avatar: '🏡', color: '#328932', isDefault: true },
];
const salary = { id: 'cat-sal-wife', name: 'Lương Vợ Yêu', type: 'INCOME', isDefault: true, icon: 'Banknote', color: '#257a38', keywords: ['lương'] };
const tx = (id, type, amount, member, extra = {}) => ({
  id, type, amount, member, date: '2026-12-05', walletId: legacy.id, createdAt: now, updatedAt: now, source: 'MANUAL', ...extra,
});

const { getBankBranding, getWalletBranding } = load('src/lib/constants/bankBranding.ts');
assert.equal(getBankBranding(' vpb ').id, 'VPBANK');
assert.equal(getBankBranding('BIDV', 'Thẻ tín dụng VP Bank (2450)').id, 'VPBANK');
assert.equal(getWalletBranding(legacy).id, 'VPBANK');
assert.equal(getWalletBranding({ ...legacy, id: 'w-cc-bidv', name: 'Thẻ tín dụng BIDV' }).id, 'VPBANK');
assert.equal(getWalletBranding({ ...legacy, id: 'legacy', name: 'Thẻ 2450', bankId: undefined }).id, 'VPBANK');
assert.equal(getWalletBranding({ ...legacy, id: '2450', name: 'Thẻ cũ', accountNumber: undefined }).id, 'VPBANK');
assert.equal(getWalletBranding({ ...legacy, id: 'different', name: 'Thẻ BIDV', accountNumber: '2450' }).id, 'BIDV');
assert.equal(getBankBranding('toString').id, 'OTHER');
assert.ok(fs.readFileSync('public' + getWalletBranding(legacy).logoUrl).subarray(0, 2).equals(Buffer.from([0xff, 0xd8])));

const { categoryDisplayName, resolveDeviceMember, walletHolderName } = load('src/lib/utils/memberPresentation.ts');
assert.equal(categoryDisplayName(salary, members), 'Lương Nguyễn Gia An');
assert.equal(categoryDisplayName({ ...salary, isDefault: undefined }, members), 'Lương Nguyễn Gia An');
assert.equal(salary.name, 'Lương Vợ Yêu', 'legacy category names are only transformed for display');
assert.equal(walletHolderName(legacy.cardHolder, legacy.owner, members), 'Nguyễn Gia An');
assert.equal(walletHolderName(' trần   thị hương ', 'HUSBAND', members), 'TRẦN THỊ HƯƠNG');
assert.equal(resolveDeviceMember(members, 'MEMBER_3').name, 'Thành viên thứ ba');
assert.equal(resolveDeviceMember(members, 'removed').id, 'FAMILY');

const transactions = [
  tx('salary', 'INCOME', 5_000_000, 'WIFE', { categoryId: salary.id }),
  tx('purchase', 'EXPENSE', 150_000, 'MEMBER_3', { note: 'Mua phụ kiện' }),
  tx('ticket', 'EXPENSE', 20_000, 'Thành viên thứ ba', { note: 'Vé xe' }),
  tx('salary-third', 'INCOME', 500_000, 'MEMBER_3', { date: '2026-12-06' }),
  tx('internal', 'EXPENSE', 90_000, 'MEMBER_3', { flowType: 'INTERNAL' }),
  tx('transfer', 'TRANSFER', 20_000, 'MEMBER_3'),
  tx('resale', 'EXPENSE', 200_000, 'MEMBER_3', { flowType: 'RESALE' }),
  tx('missing-member', 'EXPENSE', 17_000, undefined),
  tx('old', 'INCOME', 10_000_000, 'MEMBER_3', { date: '2026-11-30' }),
];
const { filterHistory, historyTotals } = load('src/lib/utils/transactionHistory.ts');
const filters = { year: 2026, month: 12, includeResale: false, type: 'ALL', member: 'MEMBER_3', query: '' };
const rows = extra => filterHistory(transactions, [salary], members, { ...filters, ...extra });
const totals = extra => JSON.parse(JSON.stringify(historyTotals(rows(extra).map(row => row.tx), !!extra?.includeResale)));
assert.deepEqual(totals(), { income: 500_000, expense: 170_000, transfers: 20_000 });
assert.deepEqual(totals({ type: 'EXPENSE' }), { income: 0, expense: 170_000, transfers: 0 });
assert.deepEqual(totals({ type: 'TRANSFER' }), { income: 0, expense: 0, transfers: 20_000 });
assert.deepEqual(totals({ includeResale: true }), { income: 500_000, expense: 370_000, transfers: 20_000 });
assert.deepEqual(totals({ query: 'VE XE' }), { income: 0, expense: 20_000, transfers: 0 });
assert.equal(rows({ member: 'WIFE', query: 'luong nguyen gia an' })[0].tx.id, 'salary');
assert.equal(rows({ member: 'FAMILY' })[0].tx.id, 'missing-member');
assert.equal(historyTotals(rows().filter(row => row.day === 5).map(row => row.tx), false).income, 0);

const data = { wallets: [legacy], transactions: [transactions[0]], categories: [salary], members };
storage.set('familyfin-card-preview-v1', JSON.stringify({ state: data, version: 0 }));
const { useFinanceStore } = load('src/store/useFinanceStore.ts');
const hydrated = useFinanceStore.getState();
assert.equal(hydrated.wallets[0].balance, legacy.balance);
assert.equal(hydrated.wallets[0].bankId, 'BIDV');
assert.equal(hydrated.transactions[0].categoryId, salary.id);
assert.equal(hydrated.categories.find(category => category.id === salary.id).name, salary.name);
assert.equal(hydrated.members.length, members.length);
const { BankParserEngine } = load('src/lib/parser/bankParser.ts');
assert.equal(BankParserEngine.parse('Lương Thành viên thứ ba 5tr', [], [salary], new Date(now), 'FAMILY', members).member, 'MEMBER_3');

const { readCardDrafts } = load('src/lib/utils/cardIntake.ts');
const { readNotebook } = load('src/lib/utils/phoneNotebook.ts');
const oldProfile = { name: 'VPBank cũ', bankId: 'VPBANK', last4: '2450', holder: 'Nguyễn Gia An', limit: 50_000_000,
  limitNote: 'Chung', statementDay: 20, dueDay: 5, cashback: 'Điều khoản', autopay: 'Thủ công', annualFee: 'Theo kỳ' };
const oldBook = { version: 1, quotes: [{ id: 'quote', date: '2026-12-01', product: 'Máy cũ', buyer: 'Thợ', price: 300_000 }], trades: [] };
assert.equal(JSON.stringify(readCardDrafts([oldProfile])), JSON.stringify([oldProfile]));
assert.equal(JSON.stringify(readNotebook(JSON.stringify(oldBook))), JSON.stringify(oldBook));

const walletFile = ts.createSourceFile('WalletList.tsx', fs.readFileSync('src/components/wallets/WalletList.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let buttonCount = 0;
function visit(node, insideButton = false) {
  const opening = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : undefined;
  const clickable = !!opening && (opening.tagName.getText(walletFile) === 'button' ||
    opening.attributes.properties.some(attr => attr.getText(walletFile) === 'role="button"'));
  if (clickable) {
    buttonCount += 1;
    assert.equal(insideButton, false, 'wallet actions must not be descendants of a button');
  }
  ts.forEachChild(node, child => visit(child, insideButton || clickable));
}
visit(walletFile);
assert.ok(buttonCount > 10);

const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { Header } = load('src/components/navigation/Header.tsx', true);
const header = renderToStaticMarkup(React.createElement(Header, {onOpenSmartPaste() {}}));
assert.match(header, /<span class="whitespace-nowrap[^"]*">SuperNaBo<\/span>/);
assert.match(header, /<button[^>]+title="Làm mới dữ liệu đồng bộ"[^>]*>.*?Đồng bộ.*?<\/button>/);
assert.match(header, /title="Nhập nhanh \(Smart Paste ⚡\)"/);
assert.doesNotMatch(fs.readFileSync('src/components/navigation/Header.tsx', 'utf8'), /className="hidden sm:block"/);

async function checkSyncResults() {
  mockedProcess.env.NEXT_PUBLIC_DATA_SANDBOX = 'false';
  storage.set('familyfin-storage-v7', JSON.stringify({ state: { ...data, familySyncCode: 'ROUND3-FIXTURE' }, version: 0 }));
  modules.delete(path.resolve('src/store/useFinanceStore.ts'));
  const { useFinanceStore: live } = load('src/store/useFinanceStore.ts');
  const { fetchFromCloud, pushToCloud } = live.getState();

  fetchSync = async url => {
    assert.equal(url, '/api/v1/sync');
    return { ok: true, json: async () => ({ success: false }) };
  };
  assert.equal(await fetchFromCloud(true), false);
  assert.equal(live.getState().syncStatus, 'offline');

  fetchSync = async () => ({ ok: true, json: async () => ({ success: true, data }) });
  assert.equal(await fetchFromCloud(true), true);
  assert.equal(live.getState().syncStatus, 'synced');
  assert.equal(live.getState().wallets[0].balance, legacy.balance);

  fetchSync = async (_url, options) => {
    assert.equal(options.method, 'POST');
    assert.equal(Object.hasOwn(JSON.parse(options.body), 'familyCode'), false);
    throw Error('No connection');
  };
  assert.equal(await pushToCloud(), false);
  assert.equal(JSON.parse(storage.get('familyfin-storage-v7')).state.pendingCloudWrite, true);
  const fromOtherDevice = tx('other-device', 'INCOME', 200_000, 'WIFE');
  fetchSync = async (_url, options) => {
    const payload = options.method === 'POST' ? { ...data, transactions: [...data.transactions, fromOtherDevice] } : data;
    return { ok: true, json: async () => ({ success: true, data: { ...payload, lastUpdated: now } }) };
  };
  assert.equal(await fetchFromCloud(), true);
  assert.equal(live.getState().pendingCloudWrite, false);
  assert.ok(live.getState().transactions.some(row => row.id === 'other-device'), 'merge rows from the write acknowledgement');
  const revisionRow = tx('new-revision', 'EXPENSE', 55000, 'WIFE');
  fetchSync = async () => ({ ok: true, json: async () => ({
    success: true, rev: '47', data: { ...data, lastUpdated: now, transactions: [...data.transactions, revisionRow] },
  }) });
  assert.equal(await fetchFromCloud(), true);
  assert.ok(live.getState().transactions.some(row => row.id === revisionRow.id), 'a new revision wins over an identical timestamp');
}

checkSyncResults().then(() => {
  console.log('PASS: VPBank branding, dynamic members and categories, filtered history, old data, wallet buttons, mobile header and sync results.');
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});

const { mergeFullState } = load('src/lib/sync/merger.ts');
const runtimeStore = useFinanceStore.getState();
const qaCategory = runtimeStore.addCategory({name:'QA temporary category', type:'EXPENSE', icon:'', color:'#000000', isDefault:false});
useFinanceStore.getState().deleteCategory(qaCategory.id);
const current = useFinanceStore.getState();
assert.ok(current.deletedCategoryIds[qaCategory.id]);
assert.ok(!mergeFullState(current, {categories:[qaCategory]}).categories.some(category => category.id === qaCategory.id));
assert.ok(JSON.parse(current.exportDataJSON()).deletedCategoryIds[qaCategory.id]);
const { parseWholeVnd, maxManualTransactionVnd, validVndExpression } = load('src/lib/utils/vndInput.ts');
assert.equal(parseWholeVnd('1.000.000'), 1_000_000);
assert.ok(Number.isNaN(parseWholeVnd('1,5')));
assert.equal(validVndExpression('1,5+100'), false);
assert.equal(validVndExpression('1.500+100'), true);
assert.ok(maxManualTransactionVnd < 999_999_999);
const { walletAssetValue } = load('src/lib/utils/financeFlows.ts');
assert.equal(walletAssetValue({...legacy, type:'CREDIT', balance:500_000}), 500_000);
assert.equal(walletAssetValue({...legacy, type:'CREDIT', balance:-500_000}), 0);
const profit = {...transactions[0], walletId:'qa', phoneTradeRole:'profit', flowType:'FAMILY', triageStatus:'CONFIRMED'};
assert.equal(filterHistory([profit], [salary], members, {...filters, member:'ALL', includeResale:true, walletId:'qa'}).length, 1);
assert.equal(filterHistory([profit], [salary], members, {...filters, member:'ALL', walletId:'other'}).length, 0);
assert.equal(historyTotals([profit], true).income, 0);
console.log('PASS: QA regression for category deletion, whole VND, card credit, and ledger history filters.');
