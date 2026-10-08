const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
(async () => {
  const listeners = {}; let visible, opened;
  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), {
    self: {addEventListener: (name, handler) => {listeners[name] = handler;}, location: {origin: 'https://app.test'}, registration: {showNotification: async (title, options) => {visible = {title, options};}}},
    clients: {matchAll: async () => [], openWindow: async url => {opened = url;}},
  });
  let pending;
  listeners.push({data: {json: () => ({title: 'Reminder', body: 'Due today', data: {url: '/'}})}, waitUntil: promise => {pending = promise;}});
  await pending;
  assert.equal(visible.title, 'Reminder', 'worker displays notification with no app window');
  listeners.notificationclick({notification: {close() {}, data: {url: '/'}}, waitUntil: promise => {pending = promise;}});
  await pending;
  assert.equal(opened, '/', 'click opens a closed app');
  const env = {CRON_SECRET: 'fake-secret-long-enough', VERCEL_ENV: 'production', CARD_REMINDERS_ENABLED: 'true', CARD_REMINDER_FAMILY_CODE: 'TEST', UPSTASH_REDIS_REST_URL: 'https://redis.test', UPSTASH_REDIS_REST_TOKEN: 'fake', VAPID_PUBLIC_KEY: 'fake', VAPID_PRIVATE_KEY: 'fake', VAPID_SUBJECT: 'mailto:test@example.test'};
  const data = {wallets: [{id: 'fake'}], transactions: [{id: 'keep'}]};
  const before = JSON.stringify(data), commands = [], receiptKeys = new Set(); let sent = 0;
  function load(file, deps) {
    const exports = {};
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, esModuleInterop: true}}).outputText, {
      exports, require: name => deps[name] || require(name), Buffer, URL, console: {info() {}, error() {}}, process: {env}, AbortSignal,
      fetch: async (_, options) => {
        const args = JSON.parse(options.body); commands.push(args);
        let result;
        if (args[0] === 'GET') result = JSON.stringify(args[1] === 'familyfin_TEST' ? data : [{familyCode: 'TEST', endpoint: 'https://web.push.apple.com/fake', keys: {p256dh: 'fake', auth: 'fake'}}]);
        else if (args[0] === 'SET') {result = receiptKeys.has(args[1]) ? null : 'OK'; receiptKeys.add(args[1]);}
        else throw Error('unexpected command');
        return {ok: true, json: async () => ({result})};
      },
    });
    return exports;
  }
  const runner = load('src/lib/server/cardReminderRunner.ts', {});
  const route = load('src/app/api/cron/card-reminders/route.ts', {
    'next/server': {NextResponse: {json: (body, options) => ({body, status: options?.status || 200})}},
    'web-push': {sendNotification: async () => {sent++;}},
    '@/lib/server/cardReminderRunner': runner,
    '@/lib/utils/cardReminders': {planCardReminders: () => [{walletId: 'fake', period: '2026-10', dueDate: '2026-10-23', days: 5}]},
  });
  const request = {headers: {get: () => 'Bearer ' + env.CRON_SECRET}};
  assert.equal((await route.GET(request)).body.sent, 1);
  assert.equal((await route.GET(request)).body.skipped, 1);
  assert.equal(sent, 1);
  assert.equal(JSON.stringify(data), before);
  assert(commands.every(args => args[0] === 'GET' || (args[0] === 'SET' && args[1].startsWith('familyfin_card_reminder_v1_'))), 'cron never writes family data or subscriptions');
  env.CARD_REMINDERS_ENABLED = 'false';
  const count = commands.length;
  assert.equal((await route.GET(request)).status, 503);
  assert.equal(commands.length, count, 'kill switch prevents storage access');
  assert.equal(JSON.parse(fs.readFileSync('vercel.json', 'utf8')).crons[0].schedule, '0 2 * * *');
  console.log('Closed-app worker, cron route, persistent deduplication and finance data safety passed (mocked infrastructure)');
})().catch(error => {console.error(error); process.exitCode = 1;});
