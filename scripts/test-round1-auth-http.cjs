const assert = require('node:assert/strict');
const url = new URL(process.argv[2] || 'http://127.0.0.1:3015');
if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1') throw Error('Use the isolated loopback test instance.');

const pin = '246813';
const webhook = 'round-one-local-test-webhook-key-only';
const family = 'ROUND1-AUTH-TEST';
const origin = url.origin;
const session = '/api/auth/session';
const protectedApis = ['/api/v1/sync', '/api/v1/push', '/api/notebook/profiles?family=' + family];
const request = (path, options = {}) => fetch(new URL(path, url), { ...options, signal: AbortSignal.timeout(30000) });
const login = (value, from = origin) => request(session, {
  method: 'POST', headers: { Origin: from, 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: value }),
});

(async () => {
  assert.equal((await request(session)).status, 401, 'PIN must be enabled on this instance');
  const page = await request('/');
  assert.match(await page.text(), /Mã PIN/);
  for (const api of protectedApis) assert.equal((await request(api)).status, 401, api);
  assert.equal((await request('/api/v1/sync', { method: 'POST' })).status, 401);
  assert.equal((await request('/api/v1/webhook/ingest', { method: 'POST' })).status, 401);
  assert.equal((await request('/api/v1/webhook/ingest?key=' + webhook, { method: 'POST' })).status, 401);
  assert.equal((await request('/api/cron/card-reminders')).status, 401);
  assert.equal((await login(pin, 'https://other.example')).status, 403);
  assert.equal((await login('111111')).status, 401);

  const opened = await login(pin);
  assert.equal(opened.status, 200);
  assert.deepEqual(await opened.json(), { familyCode: family });
  const setCookie = opened.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.match(setCookie, /Secure/i);
  assert.match(setCookie, /Max-Age=2592000\b/);
  const Cookie = setCookie.split(';')[0];
  assert.equal((await request(session, { headers: { Cookie } })).status, 200);
  assert.equal((await request(session, { headers: { Cookie: Cookie + '1' } })).status, 401);
  assert.equal((await request('/api/v1/sync', { headers: { Cookie } })).status, 200);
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
  console.log('PASS: PIN lock, HttpOnly 30-day cookie, session expiry budget, scoped APIs, same-origin writes and webhook credentials.');
})().catch(error => { console.error(error); process.exitCode = 1; });
