const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://127.0.0.1:3015';
const origin = new URL(base).origin;
if (!['localhost','127.0.0.1'].includes(new URL(base).hostname)) throw Error('Local isolated preview only');
const family = '?family=PREVIEW-NOTEBOOK';
async function request(route,method='GET',body,requestOrigin=origin) {
  const response = await fetch(origin+route,{method,headers:body?{'Content-Type':'application/json',Origin:requestOrigin}:{},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});
  return {status:response.status,body:await response.json()};
}
(async()=>{
  // Prove isolation before writes; never run against production finance.
  const guard = await request('/api/v1/sync');assert.equal(guard.status,403);assert.match(guard.body.error,/Preview/);
  const card = {name:'Isolated test card',bankId:'MB',last4:'0000',holder:'API TEST '+Date.now(),limit:1000000,limitNote:'Test only',statementDay:null,dueDay:3,cashback:'Unknown',autopay:'Unknown',annualFee:'Unknown'};
  const quote = {id:'api-test-'+Date.now(),product:'Isolated test phone',buyer:'Test only',date:'2026-10-08',price:100};
  for (const kind of ['notebook','profiles']) {
    const route = '/api/notebook/'+kind+family;
    assert.equal((await request('/api/notebook/'+kind+'?family=OTHER')).status,400);
    assert.equal((await request('/api/notebook/'+kind)).status,400);
    assert.equal((await request('/api/notebook/'+kind+'?family=bad%20family')).status,400);
    const previous = await request(route);assert.equal(previous.status,200);
    const next = kind==='profiles'?[...previous.body.data,card]:{...previous.body.data,quotes:[...previous.body.data.quotes,quote]};
    const write = {revision:previous.body.revision,data:next};
    const saved = await request(route,'PUT',write);assert.equal(saved.status,200);
    const replay = await request(route,'PUT',write);assert.deepEqual(replay,saved);
    // Second device has no cookie or login, and can read and edit the same data.
    const secondDevice = await request(route);assert.deepEqual(secondDevice.body,saved.body);
    const edited = kind==='profiles'?next.map(c=>c.holder===card.holder?{...c,dueDay:5}:c):{...next,quotes:next.quotes.map(q=>q.id===quote.id?{...q,price:200}:q)};
    const secondSave = await request(route,'PUT',{revision:secondDevice.body.revision,data:edited});assert.equal(secondSave.status,200);
    assert.deepEqual((await request(route)).body,secondSave.body);
    assert.equal((await request(route,'PUT',write)).status,409);
    assert.equal((await request(route,'PUT',{revision:secondSave.body.revision,data:edited},'https://evil.example')).status,403);
    const invalid = kind==='profiles'?[{...card,balance:0}]:{...edited,wallets:[]};
    assert.equal((await request(route,'PUT',{revision:secondSave.body.revision,data:invalid})).status,400);
    assert.deepEqual((await request(route)).body,secondSave.body,'Rejected writes must preserve data');
    assert.equal((await request(route,'PUT',{revision:secondSave.body.revision,data:previous.body.data})).status,200);
    console.log('PASS: '+kind+' sync without password/cookies on two devices, edits, CAS/retry, origin/field validation; snapshot restored');
  }
})().catch(error=>{console.error(error.message);process.exitCode=1;});
