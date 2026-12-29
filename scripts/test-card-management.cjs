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

// Statement allocations must be reversible without changing cash or credit math.
const statement = { period: '2026-10', dueDate: '2026-10-27', amount: 3000000, paid: 0 };
const transfer = { type: 'TRANSFER', walletId: cash.id, toWalletId: card.id, amount: 1000000,
  date: '2026-10-07', source: 'MANUAL' };
const state = store.getState;
function resetPayments(paid = 0) {
  const rows = [cash, { ...card, creditDetails: { ...shared, statement: { ...statement, paid } } },
    { ...sibling, creditDetails: { ...shared, statement: { ...statement, paid: 50000 } } }];
  store.setState({ wallets: merger.recalculateWalletBalances(rows, []), transactions: [], deletedTxIds: {} });
}
const currentStatement = (id = card.id) => state().wallets.find(w => w.id === id).creditDetails.statement;
const snapshot = () => JSON.parse(JSON.stringify({
  wallets: state().wallets, transactions: state().transactions, deletedTxIds: state().deletedTxIds,
}));
function checkPayment(opening, total) {
  assert.equal(currentStatement().paid, Math.min(statement.amount, opening + total));
  assert.equal(state().wallets.find(w => w.id === cash.id).balance, cash.initialBalance - total);
  assert.equal(state().wallets.find(w => w.id === card.id).balance, card.initialBalance + total);
  assert.equal(currentStatement(sibling.id).paid, 50000);
}
let scenarios = 0;
for (const opening of [0, 250000, 2600000, 2999999, 3000000]) {
  for (const edited of [1, 200000, 400000, 600000, 1000000, 4500000]) {
    for (const other of [0, 300000, 1000000, 3000000]) {
      resetPayments(opening);
      const first = state().addTransaction(transfer);
      const second = other && state().addTransaction({ ...transfer, amount: other });
      checkPayment(opening, first.amount + other);
      const original = snapshot();
      store.setState(snapshot()); // reload, including a payment hidden by the cap
      state().updateTransaction(first.id, { amount: edited });
      checkPayment(opening, edited + other);
      for (const merged of [merger.mergeFullState(original, snapshot()), merger.mergeFullState(snapshot(), original)]) {
        assert.equal(merged.transactions.find(row => row.id === first.id).amount, edited);
        assert.equal(merged.wallets.find(w => w.id === card.id).creditDetails.statement.paid, Math.min(3000000, opening + edited + other));
      }
      state().updateTransaction(first.id, { note: 'unchanged payment' });
      checkPayment(opening, edited + other);
      const prior = snapshot();
      state().deleteTransaction(first.id);
      checkPayment(opening, other);
      for (const merged of [merger.mergeFullState(prior, snapshot()), merger.mergeFullState(snapshot(), prior)]) {
        assert.equal(merged.wallets.find(w => w.id === card.id).creditDetails.statement.paid, Math.min(3000000, opening + other));
        assert.ok(!merged.transactions.some(row => row.id === first.id));
      }
      if (second) state().deleteTransaction(second.id);
      state().deleteTransaction(first.id);
      checkPayment(opening, 0);
      scenarios++;
    }
  }
}
console.log('PASS:', scenarios, 'statement edit, cap, reload, delete and stale sync cases');

resetPayments(2600000);
const moved = state().addTransaction(transfer);
state().updateTransaction(moved.id, { toWalletId: sibling.id, amount: 200000 });
assert.equal(currentStatement().paid, 2600000);
assert.equal(currentStatement(sibling.id).paid, 250000);
state().updateTransaction(moved.id, { date: '2026-11-12' }); // due +16
assert.equal(currentStatement(sibling.id).paid, 50000);
state().updateTransaction(moved.id, { date: '2026-11-11' }); // due +15
assert.equal(currentStatement(sibling.id).paid, 250000);
state().updateTransaction(moved.id, { type: 'EXPENSE', toWalletId: undefined });
assert.equal(currentStatement(sibling.id).paid, 50000);
state().updateTransaction(moved.id, transfer);
checkPayment(2600000, 1000000);
state().updateCreditDetails(card.id, { ...shared, remindersEnabled: true, statement: { ...statement, paid: 3000000 } });
state().deleteTransaction(moved.id);
checkPayment(2600000, 0);

for (const override of [{ paid: 750000 }, { period: '2026-11', dueDate: '2026-11-22' }]) {
  resetPayments();
  const posted = state().addTransaction(transfer);
  const manual = { ...currentStatement(), ...override };
  state().updateCreditDetails(card.id, { statement: manual });
  assert.ok(exports.statementReviewNotice(state().wallets, posted));
  state().updateTransaction(posted.id, { amount: 600000 });
  state().deleteTransaction(posted.id);
  assert.equal(currentStatement().paid, manual.paid, 'preserve manual override or new period despite overlapping windows');
}
resetPayments(3000000);
const legacy = { ...transfer, id: 'legacy' };
store.setState({ transactions: [legacy] });
assert.ok(exports.statementReviewNotice(state().wallets, legacy));
state().updateTransaction(legacy.id, { amount: 600000 });
state().deleteTransaction(legacy.id);
checkPayment(3000000, 0);

resetPayments(2600000);
const pending = state().addTransaction({ ...transfer, type: 'EXPENSE', source: 'PARSER_EMAIL',
  triageStatus: 'PENDING_TRIAGE', toWalletId: undefined });
state().confirmBankTransaction(pending.id, { flow: 'INTERNAL', counterWalletId: card.id });
checkPayment(2600000, 1000000);
state().updateTransaction(pending.id, { amount: 100000 });
checkPayment(2600000, 100000);
state().deleteWallet(cash.id);
assert.equal(currentStatement().paid, 2600000);
console.log('PASS: card, date and type changes, reminders, manual overrides, legacy rows and source removal');
