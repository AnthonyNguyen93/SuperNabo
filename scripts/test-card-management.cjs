const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const code = ts.transpileModule(fs.readFileSync('src/lib/utils/cardManagement.ts', 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS}}).outputText;
vm.runInNewContext(code, {exports, Date, Number, Math, Error});
assert.equal(exports.remainingStatement(undefined), undefined);
assert.equal(exports.remainingStatement({amount: 1000000, paid: 200000}), 800000);
assert.equal(exports.remainingStatement({amount: 0, paid: 0}), 0);
assert.throws(() => exports.remainingStatement({amount: 100, paid: 200}));
assert.throws(() => exports.remainingStatement({amount: NaN, paid: 0}));
assert.throws(() => exports.remainingStatement({amount: -1, paid: 0}));
assert.equal(exports.isDataSandbox('preview', undefined), true);
assert.equal(exports.isDataSandbox('production', 'true'), false);
assert.equal(exports.isDataSandbox(undefined, 'true'), true);
assert.equal(exports.isDataSandbox(undefined, undefined), false);
console.log('Card statement and preview safety tests passed');
// Load the actual store with an isolated, memory-only persist adapter.
const path = require('node:path');
const modules = new Map();
const middleware = require('zustand/middleware');
function loadSource(file) {
  if (modules.has(file)) return modules.get(file);
  const moduleExports = {};
  modules.set(file, moduleExports);
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS}}).outputText;
  const localRequire = name => {
    if (name === 'zustand/middleware') return {...middleware, createJSONStorage: () => middleware.createJSONStorage(() => ({getItem: () => null, setItem: () => {}, removeItem: () => {}}))};
    if (name.startsWith('@/')) {
      const target = path.resolve('src', name.slice(2));
      return loadSource(fs.existsSync(target + '.ts') ? target + '.ts' : path.join(target, 'index.ts'));
    }
    return require(name);
  };
  vm.runInNewContext(output, {exports: moduleExports, require: localRequire, process: {env: {NEXT_PUBLIC_DATA_SANDBOX: 'true'}}, console, Date, Math, setTimeout, fetch: () => {throw Error('Cloud must not be called in preview');}});
  return moduleExports;
}
const store = loadSource(path.resolve('src/store/useFinanceStore.ts')).useFinanceStore;
const wallets = [
  {id: 'credit-test', name: 'Test credit', type: 'CREDIT', balance: -123456, initialBalance: -100000, currency: 'VND', color: '#fff', icon: 'CreditCard', isArchived: false, createdAt: '2026-01-01', updatedAt: '2026-01-01'},
  {id: 'cash-test', name: 'Cash', type: 'CASH', balance: 1000, initialBalance: 1000, currency: 'VND', color: '#fff', icon: 'Banknote', isArchived: false, createdAt: '2026-01-01', updatedAt: '2026-01-01'}
];
store.setState({wallets, transactions: [{id: 'tx-test', amount: 23456, type: 'EXPENSE', walletId: 'credit-test'}]});
const before = JSON.stringify({transactions: store.getState().transactions, balances: store.getState().wallets.map(w => [w.id, w.balance, w.initialBalance])});
store.getState().updateCreditDetails('credit-test', {statement: {period: '2026-10', dueDate: '2026-10-23', amount: 100, paid: 25}});
assert.equal(store.getState().wallets[0].creditDetails.statement.paid, 25);
assert.equal(JSON.stringify({transactions: store.getState().transactions, balances: store.getState().wallets.map(w => [w.id, w.balance, w.initialBalance])}), before);
store.getState().updateCreditDetails('cash-test', {cashbackTerms: 'must not attach'});
assert.equal(store.getState().wallets[1].creditDetails, undefined);
// Legacy ledger regression: spending, payment transfer, edit, deletion and merge.
store.setState({wallets: wallets.map(w => ({...w, balance: w.initialBalance})), transactions: [], deletedTxIds: {}});
const expense = store.getState().addTransaction({type: 'EXPENSE', walletId: 'credit-test', amount: 200, date: '2026-10-07', source: 'MANUAL'});
assert.equal(store.getState().wallets[0].balance, -100200);
const payment = store.getState().addTransaction({type: 'TRANSFER', walletId: 'cash-test', toWalletId: 'credit-test', amount: 100, date: '2026-10-07', source: 'MANUAL'});
assert.equal(store.getState().wallets[0].balance, -100100);
assert.equal(store.getState().wallets[1].balance, 900);
store.getState().updateTransaction(expense.id, {amount: 300});
assert.equal(store.getState().wallets[0].balance, -100200);
store.getState().deleteTransaction(payment.id);
assert.equal(store.getState().wallets[0].balance, -100300);
assert.equal(store.getState().wallets[1].balance, 1000);
assert.ok(store.getState().deletedTxIds[payment.id]);
const merger = loadSource(path.resolve('src/lib/sync/merger.ts'));
const oldWallet = {...wallets[0], updatedAt: '2026-10-07T00:00:00Z'};
const updatedWallet = {...oldWallet, creditDetails: {cashbackTerms: 'test terms'}, updatedAt: '2026-10-07T01:00:00Z'};
assert.equal(merger.mergeWallets([updatedWallet], [oldWallet])[0].creditDetails.cashbackTerms, 'test terms');
assert.equal(merger.mergeWallets([oldWallet], [updatedWallet])[0].creditDetails.cashbackTerms, 'test terms');
assert.equal(merger.mergeTransactions(store.getState().transactions, [payment], store.getState().deletedTxIds).length, 1);
console.log('Legacy spend/payment/edit/delete/merge regressions passed with isolated records');
Promise.all([store.getState().fetchFromCloud(true), store.getState().pushToCloud()]).then(values => {
  assert.deepEqual(values, [false, false]);
  console.log('Actual store: balances and transactions unchanged; preview cloud disabled');
});

// A partial payment, full payoff and positive credit balance must conserve
// household net worth. A pending expense posts to the wallet but stays out of
// the monthly report. Pure savings allocations only change spendable money.
const { householdMoney, commonSavingsFund } = loadSource(path.resolve('src/lib/utils/financeFlows.ts'));
const { totalCreditCapacity } = loadSource(path.resolve('src/lib/utils/creditInsights.ts'));
const shared = { sharedLimitGroupId: 'family', sharedLimitAmount: 8000000 };
const cash = { ...wallets[1], initialBalance: 10000000 };
const card = { ...wallets[0], creditDetails: shared, initialBalance: -3000000 };
const sibling = { ...card, id: 'sibling', initialBalance: -900000 };
let cases = 0;
for (const paid of [1, 500000, 2999999, 3000000, 3000001, 5500000]) {
  for (const pending of [false, true]) {
    for (const allocation of [-700000, 0, 1100000]) {
      const rows = [
        { type: 'INCOME', walletId: cash.id, amount: 2000000 },
        { type: 'EXPENSE', walletId: cash.id, amount: 320000,
          triageStatus: pending ? 'PENDING_TRIAGE' : 'CONFIRMED' },
        { type: 'EXPENSE', walletId: sibling.id, amount: 100000 },
        { type: 'TRANSFER', walletId: cash.id, toWalletId: card.id, amount: paid },
      ];
      if (allocation) rows.push({ type: 'TRANSFER', amount: Math.abs(allocation),
        fundOnly: true, fundFlow: allocation > 0 ? 'IN' : 'OUT' });
      const txs = rows.map((row, i) => ({ ...row, date: '2026-10-07', id: 'case-' + i, member: 'FAMILY' }));
      const next = merger.recalculateWalletBalances([cash, card, sibling], txs);
      const fund = commonSavingsFund(txs, 1000000);
      const money = householdMoney(next, fund);
      const debt = Math.max(0, 3000000 - paid) + 1000000;
      assert.equal(next[0].balance, 11680000 - paid);
      assert.equal(next[1].balance, paid - 3000000);
      assert.equal(money.cardDebt, debt);
      assert.equal(money.creditBalance, Math.max(0, paid - 3000000));
      assert.equal(money.netWorth, 7680000);
      assert.equal(money.spendable, 6680000 - allocation);
      assert.equal(totalCreditCapacity(next).limit, 8000000);
      assert.equal(totalCreditCapacity(next).available, 8000000 - debt);
      store.setState({wallets: next, transactions: txs});
      const summary = store.getState().getMonthlySummary(2026, 10);
      assert.equal(summary.totalIncome, 2000000);
      assert.equal(summary.totalExpense, pending ? 100000 : 420000);
      assert.equal(summary.netSavings, pending ? 1900000 : 1580000);
      assert.equal(summary.savingsContributions, allocation);
      cases++;
    }
  }
}
console.log('PASS:', cases, 'cash, shared debt, overpayment, pending, savings and monthly report cases');
