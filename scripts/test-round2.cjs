const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { webcrypto } = require('node:crypto');

const modules = new Map();
const storage = new Map();
const processMock = { env: { NEXT_PUBLIC_DATA_SANDBOX: 'true' } };

function load(file) {
  const absolute = path.resolve(file);
  if (modules.has(absolute)) return modules.get(absolute);
  const exports = {};
  modules.set(absolute, exports);
  const mocks = {
    'next/server': { NextResponse: { json(body, options) {
      const cookies = [];
      return { body, ...options, cookieWrites: cookies, cookies: { set: (...args) => cookies.push(args) } };
    } } },
  };
  const requireSource = name => {
    if (mocks[name]) return mocks[name];
    if (name.startsWith('@/')) {
      const root = path.join('src', name.slice(2));
      return load(fs.existsSync(root + '.ts') ? root + '.ts' : path.join(root, 'index.ts'));
    }
    if (name.startsWith('.')) return load(path.resolve(path.dirname(absolute), name + '.ts'));
    return require(name);
  };
  const output = ts.transpileModule(fs.readFileSync(absolute, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(output, {
    exports, require: requireSource, Date, URL, TextEncoder, Buffer, AbortSignal, crypto: webcrypto, process: processMock,
    localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) },
  }, { filename: absolute });
  return exports;
}

const now = '2026-12-04T15:00:00Z';
const clock = new Date(now);
const wallet = (id, type, balance, extra = {}) => ({
  id, type, name: id, balance, initialBalance: balance, isArchived: false, currency: 'VND',
  color: '#333333', icon: 'Wallet', createdAt: now, updatedAt: now, ...extra,
});
const tx = (id, walletId, type, amount, date, extra = {}) => ({
  id, walletId, type, amount, date, source: 'MANUAL', createdAt: now, updatedAt: now, ...extra,
});
const rule = (rewardUnit, capAmount, capPeriod = 'STATEMENT_CYCLE') => ({
  rewardUnit, capAmount, capPeriod, minCycleSpend: 2_000_000, ratePercent: 10, applicableTags: ['shopee'],
});

(async () => {
  const auth = load('src/app/api/auth/session/route.ts');
  const requestFrom = origin => ({ headers: { get: key => ({ origin, host: 'app.test' })[key] || null } });
  assert.equal((await auth.DELETE(requestFrom('https://other.test'))).status, 403);
  const logout = await auth.DELETE(requestFrom('https://app.test'));
  assert.equal(logout.status, 200);
  assert.equal(logout.cookieWrites[0][0], 'supernabo_session');
  assert.equal(logout.cookieWrites[0][1], '');
  assert.equal(logout.cookieWrites[0][2].maxAge, 0);
  assert.equal(logout.cookieWrites[0][2].secure, true);
  assert.equal(logout.headers['Cache-Control'], 'no-store');

  const { BankParserEngine } = load('src/lib/parser/bankParser.ts');
  const home = wallet('bank', 'CHECKING', 20_000_000, { name: 'Tài khoản MB', cardPaymentReserve: 2_000_000 });
  const cash = wallet('cash', 'CASH', 1_500_000);
  const savings = wallet('saving', 'SAVINGS', 3_000_000);
  const jcb = wallet('jcb', 'CREDIT', -20_000_000, { name: 'MB JCB', bankId: 'MB', accountNumber: '9009',
    cardHolder: 'TEST', creditLimit: 100_000_000, statementDay: 25, dueDay: 5,
    creditDetails: { sharedLimitGroupId: 'MB chung', sharedLimitAmount: 100_000_000,
      statement: { amount: 12_000_000, paid: 2_000_000, dueDate: '2026-12-05', period: '2026-11' },
      cashbackRules: [rule('VND', 300_000), rule('SHOPEE_XU', 150_000, 'CALENDAR_MONTH')] },
  });
  const visa = wallet('visa', 'CREDIT', -8_000_000, { name: 'MB Priority Visa', bankId: 'MB', accountNumber: '1374',
    creditLimit: 100_000_000, statementDay: 26, dueDay: 5, creditDetails: {
      sharedLimitGroupId: 'MB chung', sharedLimitAmount: 100_000_000,
    },
  });
  const wallets = [home, cash, savings, jcb, visa];
  for (const [input, amount, target] of [
    ['mua iphone thẻ MB JCB 9009 27tr990', 27_990_000, 'jcb'],
    ['Shopee MB 9009 15tr', 15_000_000, 'jcb'],
    ['MB Priority Visa Signature 1374 16.500.000', 16_500_000, 'visa'],
    ['mua hàng MB 55000', 55_000, 'bank'],
  ]) {
    const parsed = BankParserEngine.parse(input, wallets, [], clock);
    assert.equal(parsed.amount, amount, input);
    assert.equal(parsed.walletId, target, input);
  }

  const { creditCapacity, totalCreditCapacity, creditProgress } = load('src/lib/utils/creditInsights.ts');
  assert.equal(creditCapacity(jcb, wallets).available, 72_000_000);
  assert.equal(creditCapacity(visa, wallets).available, 72_000_000);
  assert.equal(totalCreditCapacity(wallets).limit, 100_000_000);
  assert.equal(totalCreditCapacity(wallets).available, 72_000_000);
  const archived = { ...visa, isArchived: true };
  assert.equal(creditCapacity(jcb, [jcb, archived]).available, 80_000_000);

  const { activateCardProfile } = load('src/lib/utils/cardActivation.ts');
  const draft = { name: 'Thẻ MB', bankId: 'MB', last4: '9009', holder: 'TEST', limit: 100_000_000,
    limitNote: 'Dùng chung', statementDay: 25, dueDay: 5, cashback: 'Shopee', autopay: 'Thủ công', annualFee: 'Ghi chú phí' };
  const original = activateCardProfile(draft, wallets, [], undefined, now);
  assert.equal(original.id, jcb.id);
  assert.equal(original.balance, -20_000_000);
  assert.equal(original.creditDetails.annualFeeNote, draft.annualFee);
  assert.strictEqual(activateCardProfile(draft, [original], [], undefined, now), original);
  assert.throws(() => activateCardProfile(draft, [], [], undefined, now), /dư nợ/);
  const created = activateCardProfile(draft, [], [], 500, now);
  assert.equal(created.balance, -500);
  assert.equal(activateCardProfile(draft, [], [], 500, now).id, created.id);
  const { mergeFullState, recalculateWalletBalances } = load('src/lib/sync/merger.ts');
  const parallel = mergeFullState({ wallets: [original] }, {
    wallets: [created], transactions: [tx('offline', created.id, 'EXPENSE', 100, '2026-12-04')],
  });
  assert.equal(parallel.wallets.length, 1);
  assert.equal(parallel.transactions[0].walletId, original.id);
  assert.equal(parallel.wallets[0].balance, -20_000_100);

  const purchases = [
    tx('previous', jcb.id, 'EXPENSE', 4_000_000, '2026-11-24', { note: 'Shopee' }),
    tx('cycle-one', jcb.id, 'EXPENSE', 2_000_000, '2026-11-26', { flowType: 'RESALE', cashbackTags: ['shopee'] }),
    tx('cycle-two', jcb.id, 'EXPENSE', 2_000_000, '2026-12-03', { note: 'Shopee' }),
    tx('wrong-tag', jcb.id, 'EXPENSE', 1_000_000, '2026-12-03', { note: 'Nhà hàng' }),
    tx('transfer', jcb.id, 'TRANSFER', 9_000_000, '2026-12-04'),
    tx('future', jcb.id, 'EXPENSE', 9_000_000, '2026-12-05', { note: 'Shopee' }),
  ];
  const progress = creditProgress(jcb, purchases, clock);
  assert.equal(progress.cycle.from, '2026-11-25');
  assert.equal(progress.spend, 5_000_000);
  assert.equal(progress.rewards[0].rule.rewardUnit, 'VND');
  assert.equal(progress.rewards[0].reward, 300_000);
  assert.equal(progress.rewards[1].rule.rewardUnit, 'SHOPEE_XU');
  assert.equal(progress.rewards[1].qualifyingSpend, 2_000_000);
  assert.equal(progress.rewards[1].reward, 150_000);
  assert.equal(progress.unbilledBalance, 10_000_000);
  assert.equal(creditProgress(jcb, purchases.slice(0, 1), clock).rewards[0].reward, 0);
  assert.equal(creditProgress(jcb, purchases.slice(0, 1), clock).rewards[0].remainingSpend, 2_000_000);
  const { getBestCreditCardForToday } = load('src/lib/utils/formatters.ts');
  const full = { ...jcb, balance: -100_000_000 };
  assert.equal(getBestCreditCardForToday([full, visa], clock, purchases), null);
  const independent = { ...visa, creditDetails: undefined };
  assert.equal(getBestCreditCardForToday([full, independent], clock, purchases).bestCard.id, independent.id);

  const { freeCash, householdMoney, transactionFlow } = load('src/lib/utils/financeFlows.ts');
  assert.equal(freeCash(wallets).free, -8_500_000);
  const daily = wallet('daily', 'CHECKING', 4_000_000);
  const reserve = wallet('lai-ngay', 'SAVINGS', 55_000_000, { reserveForCardPayments: true, cardPaymentReserve: 2_000_000 });
  const debt = wallet('card-due', 'CREDIT', -20_000_000);
  const opening = [daily, reserve, debt];
  // Mô hình tiền đã chốt 09/12/2026: Tiền được phép tiêu = Tài sản ròng
  // (Tổng tài sản − nợ thẻ) − Quỹ tiết kiệm chung. Tiền để riêng trả thẻ
  // (forCards) và khoản giữ riêng khác (otherReserved) chỉ còn là thông tin
  // tham chiếu, không trừ khỏi Tiền được phép tiêu nữa — nợ thẻ đã trừ một
  // lần trong Tài sản ròng, trừ thêm là tính trùng.
  const beforePayment = householdMoney(opening);
  assert.deepEqual({ ...beforePayment }, { total: 59_000_000, forCards: 55_000_000, otherReserved: 0, creditBalance: 0, cardDebt: 20_000_000, netWorth: 39_000_000, spendable: 39_000_000 });
  const sentForPayment = recalculateWalletBalances(opening, [tx('reserve-top-up', daily.id, 'TRANSFER', 1_000_000, '2026-12-05', { toWalletId: reserve.id })]);
  assert.deepEqual({ ...householdMoney(sentForPayment) }, { total: 59_000_000, forCards: 56_000_000, otherReserved: 0, creditBalance: 0, cardDebt: 20_000_000, netWorth: 39_000_000, spendable: 39_000_000 });
  const afterPayment = recalculateWalletBalances(opening, [tx('card-payment', reserve.id, 'TRANSFER', 20_000_000, '2026-12-05', { toWalletId: debt.id })]);
  assert.equal(afterPayment.find(entry => entry.id === debt.id).balance, 0);
  assert.deepEqual({ ...householdMoney(afterPayment) }, { total: 39_000_000, forCards: 35_000_000, otherReserved: 0, creditBalance: 0, cardDebt: 0, netWorth: 39_000_000, spendable: 39_000_000 });
  const legacyMoney = householdMoney([...wallets, wallet('retired', 'SAVINGS', 9_000_000, { isArchived: true }), wallet('usd', 'CHECKING', 100, { currency: 'USD' })]);
  assert.deepEqual({ ...legacyMoney }, { total: 24_500_000, forCards: 0, otherReserved: 5_000_000, creditBalance: 0, cardDebt: 28_000_000, netWorth: -3_500_000, spendable: -3_500_000 });
  assert.equal(householdMoney([{ ...daily, reserveForCardPayments: true }, reserve]).spendable, 59_000_000);
  assert.equal(householdMoney([{ ...daily, reserveForCardPayments: true }, reserve], 5_000_000).spendable, 54_000_000);
  assert.equal(transactionFlow(tx('legacy', home.id, 'EXPENSE', 123, '2026-12-04')), 'FAMILY');
  const legacyTransfer = tx('saving-transfer', home.id, 'TRANSFER', 500_000, '2026-12-04', { toWalletId: savings.id });
  assert.equal(transactionFlow(legacyTransfer), 'INTERNAL');

  const { phoneNetProfit, summarizeTrades, readNotebook } = load('src/lib/utils/phoneNotebook.ts');
  const { validateResource } = load('src/lib/utils/notebookSync.ts');
  const { planPhoneLedger, phoneEntryId, planPhoneDeletion } = load('src/lib/utils/phoneLedger.ts');
  const phone = { id: 'case1', model: 'Phone test', brand: '', version: '', condition: '', activated: '',
    purchased: '2026-11-28', cost: 3_000_000, fees: 50_000, card: '', status: 'sold', sold: '2026-12-03',
    sale: 4_000_000, cashback: 150_000, shopeeXu: 300_000, purchaseTag: 'shopee', notes: '',
    purchaseWalletId: jcb.id, saleWalletId: home.id };
  assert.equal(phoneNetProfit(phone), 1_100_000);
  assert.equal(summarizeTrades([phone], '').shopeeXu, 300_000);
  assert.equal(summarizeTrades([phone], '').netProfit, 1_100_000);
  assert.equal(readNotebook(JSON.stringify({version:1,quotes:[],trades:[phone]})).trades[0].shopeeXu, 300_000);

  const plan = planPhoneLedger(phone, wallets, [], now);
  assert.equal(plan.writes.length, 2);
  assert.equal(plan.writes[0].cashbackTags[0], 'shopee');
  assert.equal(planPhoneLedger(plan.phone, wallets, plan.writes, now).writes.length, 0);
  assert.equal(planPhoneLedger({ ...phone, id: 'identical-separate-unit' }, wallets, plan.writes, now).writes.length, 2);
  const balances = recalculateWalletBalances(wallets, plan.writes);
  assert.equal(balances.find(w => w.id === jcb.id).balance, -23_000_000);
  assert.equal(balances.find(w => w.id === home.id).balance, 24_000_000);
  const existing = tx('already-bought', jcb.id, 'EXPENSE', phone.cost, phone.purchased);
  assert.throws(() => planPhoneLedger(phone, wallets, [existing], now), /tránh ghi trùng/);
  const attaching = planPhoneLedger({ ...phone, linkedTransactionId: existing.id }, wallets, [existing], now);
  assert.equal(attaching.writes[0].id, existing.id);
  assert.equal(attaching.writes[0].flowType, 'RESALE');
  const reconciled = mergeFullState({ wallets, transactions: plan.writes }, { wallets, transactions: attaching.writes });
  assert.equal(reconciled.transactions.length, 2);
  const repaired = planPhoneLedger(plan.phone, wallets, reconciled.transactions, now);
  assert.equal(repaired.phone.linkedTransactionId, existing.id);
  assert.equal(repaired.writes.length, 0);
  assert.equal(validateResource('notebook', {version:1,quotes:[],trades:[plan.phone]}).trades[0].saleTransactionId, plan.phone.saleTransactionId);

  const recognizedPhone = { ...plan.phone, profitTransactionId: phoneEntryId(phone, 'profit') };
  const posted = planPhoneLedger(recognizedPhone, wallets, plan.writes, now);
  assert.equal(posted.writes.length, 1);
  assert.equal(posted.writes[0].amount, 1_100_000);
  assert.equal(posted.writes[0].flowType, 'FAMILY');
  assert.equal(posted.writes[0].phoneTradeRole, 'profit');
  assert.equal(posted.writes[0].walletId, home.id);
  assert.throws(() => planPhoneLedger({ ...phone, saleWalletId: undefined, profitTransactionId: phoneEntryId(phone, 'profit') }, wallets, [], now), /ví trước khi chốt lãi/);
  const allRows = [...plan.writes, ...posted.writes, legacyTransfer,
    tx('income', home.id, 'INCOME', 1000, '2026-12-04'),
    tx('expense', home.id, 'EXPENSE', 200, '2026-12-04')];
  assert.equal(recalculateWalletBalances(wallets, allRows).find(w => w.id === home.id).balance, 23_500_800);
  assert.equal(planPhoneLedger(recognizedPhone, wallets, allRows, now).writes.length, 0);

  const store = load('src/store/useFinanceStore.ts').useFinanceStore;
  store.setState({ wallets, transactions: allRows });
  let result = store.getState().getMonthlySummary(2026, 12);
  assert.equal(result.totalIncome, 1_101_000);
  assert.equal(result.totalExpense, 200);
  assert.equal(result.savingsContributions, 0);
  store.getState().setIncludeResale(true);
  result = store.getState().getMonthlySummary(2026, 12);
  assert.equal(result.totalIncome, 4_001_000);
  assert.equal(result.totalExpense, 200);
  assert.equal(result.savingsContributions, 0);
  assert.equal(store.getState().getMonthlySummary(2026, 11).totalExpense, 3_000_000);
  // Archived rows are still counted, but no screen or store action can post or unlink an entry.
  assert.equal(store.getState().savePhoneLedger, undefined);
  assert.equal(store.getState().deletePhoneEntries, undefined);
  const idOnly = { ...plan.writes[0], id: 'legacy-id-only', phoneTradeRole: undefined };
  const archivedRows = [...allRows, idOnly];
  store.setState({ transactions: archivedRows });
  for (const row of [...plan.writes, ...posted.writes, idOnly]) {
    store.getState().updateTransaction(row.id, { amount: 123 });
    store.getState().deleteTransaction(row.id);
    assert.equal(store.getState().transactions.find(tx => tx.id === row.id), row);
    assert.throws(() => store.getState().deleteWallet(row.walletId), /liên kết cũ/);
  }
  assert.equal(store.getState().transactions, archivedRows);
  assert.equal(store.getState().wallets, wallets);
  const linkedSaleDeletion = planPhoneDeletion(recognizedPhone, allRows, plan.writes.find(tx => tx.phoneTradeRole === 'sale'));
  assert.equal(linkedSaleDeletion.ids.size, 2);
  assert.equal(linkedSaleDeletion.phone.saleTransactionId, undefined);
  assert.equal(linkedSaleDeletion.phone.profitTransactionId, undefined);
  assert.equal(linkedSaleDeletion.phone.linkedTransactionId, plan.phone.linkedTransactionId);
  const fullDeletion = planPhoneDeletion(recognizedPhone, allRows);
  assert.equal(fullDeletion.ids.size, 3);
  // A deletion from a previous app version still wins against an older device.
  const mergedAfterDelete = mergeFullState({
    ...store.getState(),
    transactions: allRows.filter(row => !fullDeletion.ids.has(row.id)),
    deletedTxIds: Object.fromEntries([...fullDeletion.ids].map(id => [id, '2027-01-01T00:00:00Z'])),
  }, { wallets, transactions: allRows });
  assert.equal(mergedAfterDelete.transactions.length, allRows.length - 3, 'stale copy cannot resurrect a deleted phone movement');
  console.log('PASS: Round 2 logout, parser, profile activation, shared limits, cashback, free cash, report scopes and idempotent phone ledger.');
})().catch(error => { console.error(error); process.exitCode = 1; });
