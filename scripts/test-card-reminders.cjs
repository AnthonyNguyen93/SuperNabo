const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
function source(file, dependencies = {}, globals = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, esModuleInterop: true}}).outputText;
  vm.runInNewContext(code, {exports, require: name => dependencies[name] || require(name), Date, Intl, URL, Buffer, Number, Math, Error, JSON, console, ...globals});
  return exports;
}
const helpers = source('src/lib/utils/cardManagement.ts');
const planner = source('src/lib/utils/cardReminders.ts', {'./cardManagement': helpers, './calendar': source('src/lib/utils/calendar.ts')});
const wallet = {id: 'test-card', type: 'CREDIT', isArchived: false, creditDetails: {remindersEnabled: true, statement: {period: '2026-10', dueDate: '2026-10-23', amount: 100, paid: 25}}};
for (const days of [5, 3, 1, 0]) {
  const before = JSON.stringify(wallet);
  assert.equal(planner.planCardReminders([wallet], new Date(`2026-10-${23-days}T02:00:00Z`))[0].days, days);
  assert.equal(JSON.stringify(wallet), before, 'planning must never modify finance records');
}
assert.equal(planner.planCardReminders([wallet], new Date('2026-10-19T02:00:00Z')).length, 0);
assert.equal(planner.planCardReminders([wallet], new Date('2026-10-24T02:00:00Z')).length, 0);
assert.equal(planner.planCardReminders([wallet], new Date('2026-10-17T17:00:00Z'))[0].days, 5, 'Vietnam midnight');
for (const patch of [{remindersEnabled: false}, {statement: undefined}, {statement: {...wallet.creditDetails.statement, paid: 100}}, {statement: {...wallet.creditDetails.statement, paid: 101}}, {statement: {...wallet.creditDetails.statement, dueDate: '2026-02-30'}}, {statement: {...wallet.creditDetails.statement, period: '2026-13'}}]) {
  assert.equal(planner.planCardReminders([{...wallet, creditDetails: {...wallet.creditDetails, ...patch}}], new Date('2026-10-18T02:00:00Z')).length, 0);
}
for (const patch of [{type: 'CASH'}, {isArchived: true}]) assert.equal(planner.planCardReminders([{...wallet, ...patch}], new Date('2026-10-18T02:00:00Z')).length, 0);
assert.throws(() => planner.validateStatementDate({...wallet.creditDetails.statement, dueDate: '2026-02-29'}));
planner.validateStatementDate({...wallet.creditDetails.statement, dueDate: '2028-02-29'});
const review = {...wallet, dueDay: 5, creditDetails: {reviewScheduleEnabled: true}};
assert.equal(planner.nextScheduledDueDate(5, new Date('2026-12-06T02:00:00Z')), '2027-01-05');
const reviewPlan = planner.planCardReminders([review], new Date('2026-12-31T02:00:00Z'))[0];
assert.equal(reviewPlan.dueDate, '2027-01-05');
assert.equal(reviewPlan.days, 5);
assert.equal(reviewPlan.kind, 'review');
assert.equal(helpers.remainingStatement({amount: 3_000_000, paid: 1_000_000}), 2_000_000);
const runner = source('src/lib/server/cardReminderRunner.ts');
assert.equal(runner.authorizeCron('Bearer abc', 'abc'), false);
assert.equal(runner.authorizeCron('Bearer ' + 'x'.repeat(32), 'x'.repeat(32)), true);
assert.equal(runner.authorizeCron('Bearer ' + 'y'.repeat(32), 'x'.repeat(32)), false);
(async () => {
  const claims = new Map(); let delivered = 0;
  const deps = {claim: async (key, token) => {if (claims.has(key)) return false; claims.set(key, token); return true;}, release: async (key, token) => {if (claims.get(key) === token) claims.delete(key);}, send: async (_, payload) => {const message = JSON.parse(payload); assert.equal(payload.includes('test-card'), false); assert.equal(message.body, 'Có kỳ sao kê đến hạn sau 5 ngày. Mở app để kiểm tra.'); assert.equal(message.data.url, '/'); delivered++;}};
  const subscription = {endpoint: 'https://web.push.apple.com/test', keys: {p256dh: 'test', auth: 'test'}};
  const plans = planner.planCardReminders([wallet], new Date('2026-10-18T02:00:00Z'));
  await Promise.all([runner.deliverCardReminders('TEST', plans, [subscription], deps), runner.deliverCardReminders('TEST', plans, [subscription], deps)]);
  assert.equal(delivered, 1, 'concurrent runs must not double-send');
  await runner.deliverCardReminders('TEST', plans, [subscription], deps);
  assert.equal(delivered, 1, 'retries must skip accepted delivery');
  assert.equal((await runner.deliverCardReminders('TEST', plans, [{...subscription, endpoint: 'https://127.0.0.1/private'}], deps)).sent, 0);
  const failures = {...deps, send: async () => {throw Error('delivery failed');}};
  assert.equal((await runner.deliverCardReminders('OTHER', plans, [subscription], failures)).failed, 1);
  await runner.deliverCardReminders('OTHER', plans, [subscription], deps);
  assert.equal(delivered, 2, 'failed deliveries must be retryable');
  const environment = {CRON_SECRET: 'test-secret-is-long-enough', VERCEL_ENV: 'production', CARD_REMINDERS_ENABLED: 'true'};
  const route = source('src/app/api/cron/card-reminders/route.ts', {
    'next/server': {NextResponse: {json: (body, options) => ({body, status: options?.status ?? 200})}},
    'web-push': {sendNotification: () => {throw Error('must not send without configuration');}},
    '@/lib/server/cardReminderRunner': runner,
    '@/lib/utils/cardReminders': planner,
  }, {process: {env: environment}, fetch: () => {throw Error('must not access finance storage without configuration');}});
  const request = header => ({headers: {get: () => header}});
  assert.equal((await route.GET(request(null))).status, 401);
  assert.equal((await route.GET(request('Bearer invalid'))).status, 401);
  assert.equal((await route.GET(request('Bearer ' + environment.CRON_SECRET))).status, 503);
  environment.VERCEL_ENV = 'preview';
  assert.equal((await route.GET(request('Bearer ' + environment.CRON_SECRET))).status, 503);
  console.log('Reminder dates, opt-in, privacy, authorization and retry/deduplication passed');
})().catch(error => {console.error(error); process.exitCode = 1;});
