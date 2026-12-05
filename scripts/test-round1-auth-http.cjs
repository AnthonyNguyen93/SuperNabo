const assert = require('node:assert/strict');
const url = new URL(process.argv[2] || 'http://127.0.0.1:3015');
if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1') throw Error('Use the isolated loopback test instance.');

const pin = '246813';
const webhook = 'round-one-local-test-webhook-key-only';
const family = 'ROUND1-AUTH-TEST';
const cron = 'standalone-local-gmail-cron-test-key-only';
const origin = url.origin;
const session = '/api/auth/session';
const protectedApis = ['/api/v1/sync', '/api/v1/push', '/api/notebook/profiles', '/api/sync/gmail'];
const request = (path, options = {}) => fetch(new URL(path, url), { ...options, signal: AbortSignal.timeout(30000) });
const login = (value, from = origin) => request(session, {
  method: 'POST', headers: { Origin: from, 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: value }),
});

(async () => {
  if (process.argv.includes('--open')) {
    const opened = await request(session);
    assert.equal(opened.status, 200);
    assert.equal(opened.headers.get('set-cookie'), null);
    const sessionData = await opened.json();
    assert.equal(sessionData.openAccess, true);
    assert.match(sessionData.familyId, /^scope-v1-[a-f0-9]{64}$/);
    assert.doesNotMatch(JSON.stringify(sessionData), new RegExp(family));
    assert.doesNotMatch(await (await request('/')).text(), /name="pin"|Mã PIN/);
    for (const api of ['/api/v1/sync', '/api/sync/gmail']) {
      assert.equal((await request(api)).status, 200, api);
    }
    const profiles = await request('/api/notebook/profiles');
    assert.equal(profiles.status, 503, 'the notebook route is reached, but this instance has no Redis');
    assert.equal((await profiles.json()).error.code, 'UNAVAILABLE');
    for (const api of ['/api/v1/sync?familyCode=OTHER', '/api/notebook/profiles?family=OTHER']) {
      assert.equal((await request(api)).status, 403, api);
    }
    assert.equal((await request('/api/v1/sync', { method: 'POST', headers: { Origin: 'https://other.example' } })).status, 403);
    assert.equal((await request('/api/v1/sync', {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{"familyCode":"OTHER"}',
    })).status, 403);
    assert.equal((await login(pin)).status, 405);
    assert.equal((await request(session, { method: 'DELETE', headers: { Origin: origin } })).status, 405);
    assert.equal((await request('/api/ingest/quick', { method: 'POST', headers: { Origin: origin } })).status, 401);
    assert.equal((await request('/api/v1/webhook/ingest', { method: 'POST' })).status, 401);
    assert.equal((await request('/api/cron/card-reminders')).status, 401);
    assert.equal((await request('/api/sync/gmail', { method: 'POST' })).status, 403);
    assert.equal((await request('/api/sync/gmail', { method: 'POST', headers: { Origin: origin } })).status, 200);
    assert.equal((await request('/api/sync/gmail', { method: 'POST', headers: { Authorization: 'Bearer ' + cron } })).status, 200);
    console.log('PASS: direct app access without PIN, same ledger namespace, cross-origin and automation key checks.');
    return;
  }
  assert.equal((await request(session)).status, 401, 'PIN must be enabled on this instance');
  const page = await request('/');
  assert.match(await page.text(), /Đang kiểm tra/);
  for (const api of protectedApis) assert.equal((await request(api)).status, 401, api);
  assert.equal((await request('/api/v1/sync', { method: 'POST' })).status, 401);
  assert.equal((await request('/api/v1/webhook/ingest', { method: 'POST' })).status, 401);
  assert.equal((await request('/api/v1/webhook/ingest?key=' + webhook, { method: 'POST' })).status, 401);
  assert.equal((await request('/api/cron/card-reminders')).status, 401);
  assert.equal((await request('/api/sync/gmail', { method: 'POST' })).status, 401);
  assert.equal((await request('/api/ingest/quick', { method: 'POST' })).status, 401);
  const skipped = await request('/api/sync/gmail', { method: 'POST', headers: { Authorization: 'Bearer ' + cron } });
  assert.equal(skipped.status, 200);
  assert.equal(skipped.headers.get('cache-control'), 'no-store');
  assert.equal((await skipped.json()).status, 'unconfigured');
  assert.equal((await login(pin, 'https://other.example')).status, 403);
  assert.equal((await login('111111')).status, 401);

  const opened = await login(pin);
  assert.equal(opened.status, 200);
  const openedBody = await opened.json();
  assert.deepEqual(Object.keys(openedBody), ['familyId']);
  assert.match(openedBody.familyId, /^scope-v1-[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify(openedBody), new RegExp(family));
  const setCookie = opened.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.match(setCookie, /Secure/i);
  assert.match(setCookie, /Max-Age=2592000\b/);
  const Cookie = setCookie.split(';')[0];
  const reopened = await request(session, { headers: { Cookie } });
  assert.equal(reopened.status, 200);
  assert.deepEqual(await reopened.json(), openedBody);
  assert.equal((await request(session, { headers: { Cookie: Cookie + '1' } })).status, 401);
  assert.equal((await request('/api/v1/sync', { headers: { Cookie } })).status, 200);
  assert.equal((await request('/api/sync/gmail', { method: 'POST', headers: { Cookie, Origin: 'https://other.example' } })).status, 403);
  assert.equal((await request('/api/ingest/quick', {
    method: 'POST', headers: { Authorization: 'Bearer ' + webhook, 'Content-Type': 'application/json' }, body: '{}',
  })).status, 400);
  assert.equal((await request('/api/v1/sync?familyCode=OTHER', { headers: { Cookie } })).status, 403);
  assert.equal((await request('/api/notebook/profiles?family=OTHER', { headers: { Cookie } })).status, 403);
  assert.equal((await request('/api/v1/sync', {
    method: 'POST', headers: { Cookie, Origin: 'https://other.example', 'Content-Type': 'application/json' }, body: '{}',
  })).status, 403);
  assert.equal((await request('/api/v1/webhook/ingest', {
    method: 'POST', headers: { Authorization: 'Bearer ' + webhook }, body: '',
  })).status, 400, 'authorized empty webhook reaches validation without writing');
  assert.equal((await request(session, { method: 'DELETE', headers: { Cookie, Origin: 'https://other.example' } })).status, 403);
  const locked = await request(session, { method: 'DELETE', headers: { Cookie, Origin: origin } });
  assert.equal(locked.status, 200);
  const cleared = locked.headers.get('set-cookie');
  assert.match(cleared, /^supernabo_session=;/);
  assert.match(cleared, /Max-Age=0\b/);
  assert.equal((await request(session, { headers: { Cookie: cleared.split(';')[0] } })).status, 401);
  for (let attempt = 0; attempt < 6; attempt++) assert.equal((await login('111111')).status, 401);
  assert.equal((await login(pin)).status, 429);
  console.log('PASS: PIN lock, opaque family ID, HttpOnly 30-day cookie, scoped APIs, same-origin writes, Gmail disabled and webhook credentials.');
})().catch(error => { console.error(error); process.exitCode = 1; });
