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
Promise.all([store.getState().fetchFromCloud(true), store.getState().pushToCloud()]).then(values => {
  assert.deepEqual(values, [false, false]);
  console.log('Actual store: balances and transactions unchanged; preview cloud disabled');
});
