const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const path = require('node:path');
const cache = {};
let fakeFetch = async () => {throw Error('Network deliberately disabled');};
function load(file) {
  file = path.resolve(file);
  if (cache[file]) return cache[file];
  const exports = {};
  const requireLocal = name => name.startsWith('@/') ? load('src/'+name.slice(2)+'.ts') : require(name);
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports,require:requireLocal,Buffer,process,URL,console,AbortSignal,fetch:(...args)=>fakeFetch(...args)});
  return cache[file] = exports;
}
const sync = load('src/lib/utils/notebookSync.ts');
const quote = id => ({id,product:'Test phone',buyer:'Test buyer',date:'2026-10-07',price:100});
const empty = sync.emptyResource('notebook');
const a = {...empty,quotes:[quote('a')]};
const b = {...empty,quotes:[quote('b')]};
assert.equal(sync.mergeResource('notebook',empty,a,b).data.quotes.length,2);
assert.equal(sync.mergeResource('notebook',a,{...a,quotes:[{...quote('a'),price:200}]},{...a,quotes:[{...quote('a'),price:300}]}).conflicts.length,1);
assert.equal(sync.mergeResource('notebook',a,a,b).data.quotes[0].id,'b');
const ordered = {...empty,quotes:[quote('a'),quote('b')]};
const reversed = {...empty,quotes:[quote('b'),quote('a')]};
assert.equal(sync.sameData(sync.mergeResource('notebook',ordered,ordered,reversed).data,reversed),true);
assert.equal(sync.sameData({a:1,b:2},{b:2,a:1}),true);
assert.throws(()=>sync.validateResource('notebook',{...a,wallets:[]}));
assert.throws(()=>sync.validateResource('notebook',{...a,quotes:[{...quote('a'),balance:0}]}));
assert.throws(()=>sync.validateResource('profiles',[{balance:0}]));
const acknowledgedCache = {version:1,base:{revision:4,data:a},data:a};
assert.throws(()=>sync.reconcileSnapshot('notebook',acknowledgedCache,{revision:0,data:empty},false));
assert.equal(sync.reconcileSnapshot('notebook',acknowledgedCache,{revision:0,data:empty},true).data.quotes.length,1);
assert.throws(()=>sync.reconcileSnapshot('notebook',acknowledgedCache,{revision:4,data:b},false));
const auth = load('src/lib/server/notebookAuth.ts');
assert.equal(auth.validOrigin('http://127.0.0.1:3015','127.0.0.1:3015','http:'),true);
assert.equal(auth.validOrigin('https://app.example','app.example','https:'),true);
assert.equal(auth.validOrigin('https://evil.example','app.example','https:'),false);
assert.equal(auth.validOrigin(null,'app.example','https:'),false);
assert.equal(auth.validOrigin('http://app.example','app.example','https:'),false);
const crypto = require('node:crypto');
const salt = 'ab'.repeat(16), secret = 'cd'.repeat(32);
const config = {family:'TEST-FAMILY',salt,passwordHash:crypto.scryptSync('test-password',salt,64).toString('hex'),secret};
assert.equal(auth.verifyPassword('test-password',config),true);
assert.equal(auth.verifyPassword('wrong-password',config),false);
const cookie = auth.signSession(config,1000);
assert.equal(auth.verifySession(cookie,config,'TEST-FAMILY',1001),true);
assert.equal(auth.verifySession(cookie,config,'OTHER-FAMILY',1001),false);
assert.equal(auth.verifySession(cookie+'x',config,'TEST-FAMILY',1001),false);
assert.equal(auth.verifySession(cookie,config,'TEST-FAMILY',1000+31*86400),false);
assert.equal(auth.verifySession(cookie,{...config,secret:'ef'.repeat(32)},'TEST-FAMILY',1001),false);
console.log('PASS: independent edits merge; same-record conflicts preserve both sides; strict metadata boundary; signed family-scoped expiring sessions');
async function persistenceTests() {
  const original = {...process.env};
  try {
    process.env.DATA_SANDBOX='true';delete process.env.VERCEL_ENV;
    const cloud = load('src/lib/server/notebookCloud.ts');
    assert.notEqual(cloud.resourceKey('TEST','notebook'),'familyfin_TEST');
    const first = await cloud.putResource('TEST','notebook',0,a);
    assert.equal(first.revision,1);
    assert.equal((await cloud.putResource('TEST','notebook',0,a)).revision,1); // Lost-response retry.
    await assert.rejects(()=>cloud.putResource('TEST','notebook',0,b),error=>error instanceof cloud.RevisionConflict);
    const race = await Promise.allSettled([
      cloud.putResource('RACE','notebook',0,a),cloud.putResource('RACE','notebook',0,b)
    ]);
    assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
    assert.equal((await cloud.getResource('TEST','profiles')).revision,0);
    assert.equal((await cloud.getResource('OTHER','notebook')).revision,0);
    process.env.VERCEL_ENV='production';
    process.env.UPSTASH_REDIS_REST_URL='https://example.invalid';process.env.UPSTASH_REDIS_REST_TOKEN='test-only';
    fakeFetch = async () => ({ok:false});
    await assert.rejects(()=>cloud.getResource('TEST','notebook')); // No local fallback in production.
    const commands = [];
    fakeFetch = async (_url,request) => {
      const args = JSON.parse(request.body);commands.push(args);
      return {ok:true,json:async()=>({result:args[0]==='GET'?null:0})};
    };
    await assert.rejects(()=>cloud.putResource('TEST','notebook',0,a),error=>error instanceof cloud.RevisionConflict);
    assert.equal(commands[1][0],'EVAL');
    assert.equal(commands[1][3],cloud.resourceKey('TEST','notebook'));
    assert.equal(commands.some(args=>args.includes('familyfin_TEST')),false);
    fakeFetch = async () => ({ok:true,json:async()=>({result:'corrupt JSON'})});
    await assert.rejects(()=>cloud.getResource('TEST','notebook'));
    console.log('PASS: isolated storage, concurrent CAS, idempotent retry, fail-closed persistence and corrupt data');
  } finally {process.env = original;}
}
persistenceTests().catch(error=>{console.error(error);process.exitCode=1;});

