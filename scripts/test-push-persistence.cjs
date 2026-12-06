const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
function load(file, dependencies = {}, globals = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, esModuleInterop: true}}).outputText;
  vm.runInNewContext(code, {exports, require: name => dependencies[name] || require(name), Date, console: {warn() {}, error() {}}, ...globals});
  return exports;
}
(async () => {
  let writes = 0, stored = [], fail = false, failRead = false;
  const fakeFs = {existsSync: () => true, readFileSync: () => '[]', writeFileSync: () => {writes++;}};
  const manager = load('src/lib/server/pushManager.ts', {fs: fakeFs, 'web-push': {}}, {
    process: {env: {VERCEL: '1', UPSTASH_REDIS_REST_URL: 'https://redis.test', UPSTASH_REDIS_REST_TOKEN: 'fake'}, cwd: () => '.'},
    fetch: async (_, options) => {
      if (!options.method) return {ok: !failRead, json: async () => ({result: stored.length ? JSON.stringify(stored) : null})};
      if (fail) return {ok: true, json: async () => ({error: 'write denied'})};
      stored = JSON.parse(JSON.parse(options.body)[2]);
      return {ok: true, json: async () => ({result: 'OK'})};
    },
  }).PushNotificationManager;
  const entry = {familyCode: 'TEST', subscription: {endpoint: 'https://web.push.apple.com/fake', keys: {p256dh: 'fake', auth: 'fake'}}};
  fail = true;
  assert.equal(await manager.saveSubscription(entry), false);
  assert.equal(writes, 0, 'no temporary success when Redis rejects SET');
  assert.equal((await manager.getSubscriptions('TEST')).length, 0, 'failed writes must not change cache');
  fail = false;
  assert.equal(await manager.saveSubscription(entry), true);
  assert.equal(stored.length, 1);
  fail = true;
  await assert.rejects(manager.removeSubscription(entry.subscription.endpoint, 'TEST'));
  assert.equal((await manager.getSubscriptions('TEST')).length, 1);
  fail = false;
  await manager.removeSubscription(entry.subscription.endpoint, 'TEST');
  assert.equal(stored.length, 0);
  failRead = true;
  await assert.rejects(manager.getSubscriptions('OTHER'), /bền vững/);
  let currentFamily = 'TEST';
  const route = load('src/app/api/v1/push/route.ts', {
    '@/lib/server/session': {familyScope: requested => requested === undefined || requested === currentFamily ? currentFamily : null},
    'next/server': {NextResponse: {json: (body, options) => ({body, status: options?.status || 200})}},
    '@/lib/server/pushManager': {assertPushConfigured() {}, PushNotificationManager: {
      saveSubscription: async () => false,
      removeSubscription: async (_, family) => assert.equal(family, 'CUSTOM'),
      getSubscriptions: async family => {
        assert.equal(family, 'CUSTOM');
        return [{...entry.subscription, familyCode: family, memberName: 'Test member', deviceName: 'Test phone', updatedAt: '2026-12-06'}];
      },
      sendTestPush: async subscription => assert.equal(subscription.keys.auth, 'fake'),
    }},
  });
  assert.equal((await route.POST({json: async () => ({action: 'subscribe', ...entry})})).status, 503);
  assert.equal((await route.POST({json: async () => ({action: 'unsubscribe', subscription: entry.subscription, familyCode: 'OTHER'})})).status, 403);
  currentFamily = 'CUSTOM';
  assert.equal((await route.POST({json: async () => ({action: 'unsubscribe', subscription: entry.subscription, familyCode: 'CUSTOM'})})).status, 200);
  const list = await route.GET({nextUrl: new URL('http://localhost/api/v1/push?view=devices')});
  assert.equal(list.status, 200);
  assert.equal(list.body.devices[0].deviceName, 'Test phone');
  assert.ok(!['endpoint','keys','familyCode'].some(key => Object.hasOwn(list.body.devices[0], key)));
  assert.equal((await route.POST({json: async () => ({action: 'test', subscription: {...entry.subscription, endpoint: 'unregistered'}})})).status, 404);
  assert.equal((await route.POST({json: async () => ({action: 'test', subscription: {...entry.subscription, keys: {auth: 'changed'}}})})).status, 200);
  console.log('Push durable storage, failure handling and family-scoped unsubscribe passed');
})().catch(error => {console.error(error); process.exitCode = 1;});
