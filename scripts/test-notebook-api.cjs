const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://127.0.0.1:3015';
const origin = new URL(base).origin;
if (!['localhost','127.0.0.1'].includes(new URL(base).hostname)) throw Error('Local isolated preview only');
const family = '?family=PREVIEW-NOTEBOOK';
async function request(route,method='GET',body,cookie,requestOrigin=origin) {
  const response = await fetch(origin+route,{method,headers:{...(body ? {'Content-Type':'application/json',Origin:requestOrigin}:{}),...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
  return {status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie')};
}
(async()=>{
  // Prove isolation before any writes; never run this against production finance.
  const guard = await request('/api/v1/sync');assert.equal(guard.status,403);assert.match(guard.body.error,/Preview/);
  assert.equal((await request('/api/notebook/notebook'+family)).status,401);
  assert.equal((await request('/api/notebook/session','POST',{family:'PREVIEW-NOTEBOOK',password:'wrong-password'})).status,401);
  assert.equal((await request('/api/notebook/session','POST',{family:'PREVIEW-NOTEBOOK',password:'preview-only'},undefined,'https://evil.example')).status,403);
  const login = await request('/api/notebook/session','POST',{family:'PREVIEW-NOTEBOOK',password:'preview-only'});
  assert.equal(login.status,200);assert.match(login.cookie,/HttpOnly/i);assert.match(login.cookie,/SameSite=Strict/i);
  const cookie = login.cookie.split(';')[0];
  assert.equal((await request('/api/notebook/notebook?family=OTHER','GET',null,cookie)).status,401);
  const previous = await request('/api/notebook/notebook'+family,'GET',null,cookie);assert.equal(previous.status,200);
  const next = {...previous.body.data,quotes:[...previous.body.data.quotes,{id:'api-test-'+Date.now(),product:'Isolated test phone',buyer:'Test only',date:'2026-10-07',price:100}]};
  const write = {revision:previous.body.revision,data:next};
  const result = await request('/api/notebook/notebook'+family,'PUT',write,cookie);assert.equal(result.status,200);
  const replay = await request('/api/notebook/notebook'+family,'PUT',write,cookie);assert.equal(replay.status,200);assert.equal(replay.body.revision,result.body.revision);
  const stale = await request('/api/notebook/notebook'+family,'PUT',{...write,data:{...next,quotes:[...next.quotes,{...next.quotes.at(-1),id:'stale-test'}]}},cookie);assert.equal(stale.status,409);
  assert.equal((await request('/api/notebook/notebook'+family,'PUT',{revision:result.body.revision,data:{...next,wallets:[]}},cookie)).status,400);
  assert.equal((await request('/api/notebook/notebook'+family,'PUT',{revision:result.body.revision,data:next},cookie,'https://evil.example')).status,403);
  const otherDevice = await request('/api/notebook/session','POST',{family:'PREVIEW-NOTEBOOK',password:'preview-only'});assert.equal(otherDevice.status,200);
  const received = await request('/api/notebook/notebook'+family,'GET',null,otherDevice.cookie.split(';')[0]);assert.deepEqual(received.body,result.body);
  // Restore the preview snapshot; preserve all records present before the test.
  assert.equal((await request('/api/notebook/notebook'+family,'PUT',{revision:result.body.revision,data:previous.body.data},cookie)).status,200);
  console.log('PASS: real preview API login/cookie, authorization, origin, two clients, CAS/retry, strict fields; finance API blocked');
})().catch(error=>{console.error(error.message);process.exitCode=1;});

