const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync('src/components/settings/useManualGmailScan.ts', 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
} }).outputText;

async function scan(results, sandbox = false) {
  const states = [];
  const continuations = [];
  let pulls = 0, requests = 0, events = 0;
  const mocks = {
    react: { useState(initial) {
      const slot = states.push(initial) - 1;
      return [initial, value => { states[slot] = value; }];
    } },
    '@/store/useFinanceStore': { useFinanceStore: select => select({
      fetchFromCloud: async () => { pulls++; return true; },
    }) },
    '@/lib/utils/manualGmailReconcile': { MANUAL_SCAN_MAX_ROUNDS: 4 },
    '@/lib/utils/gmailClient': {
      manualGmailSummary: counts => String(counts.addedConfirmed),
      requestManualGmailSync: async more => { continuations.push(more); return results[requests++]; },
    },
  };
  const api = {};
  vm.runInNewContext(compiled, { exports: api, Event, window: { dispatchEvent() { events++; } },
    require: key => mocks[key], process: { env: { NEXT_PUBLIC_DATA_SANDBOX: String(sandbox) } } });
  await api.useManualGmailScan().runManual();
  const [scanning, message, progress, result] = states;
  assert.equal(scanning, false);
  assert.equal(progress, '');
  return { result, message, requests, pulls, events, continuations };
}

(async () => {
  const failed = { httpStatus: 502, status: 'error', success: false, added: 2, addedConfirmed: 1,
    matched: 1, needsReview: 1, checked: 6, mailboxes: [{ slot: 2, status: 'error', errorStage: 'read' }] };
  const mixed = await scan([failed]);
  assert.equal(mixed.pulls, 1);
  assert.equal(mixed.events, 1);
  assert.equal(mixed.result.summary, '1');
  assert.match(mixed.result.errors[0], /Gmail 2.*đọc thư/);
  const ok = { httpStatus: 200, status: 'complete', success: true, added: 1, addedConfirmed: 1,
    matched: 0, needsReview: 0, checked: 1, partial: false };
  const first = { slot: 1, status: 'complete', checked: 1, added: 1, matched: 0, needsReview: 0 };
  const second = { slot: 2, status: 'partial', checked: 30, added: 10, matched: 2, needsReview: 5 };
  const continued = await scan([
    { ...ok, status: 'partial', partial: true, checked: 31, added: 11, addedConfirmed: 11, matched: 2,
      needsReview: 5, mailboxes: [first, second] },
    { ...ok, mailboxes: [{ ...first, slot: 2, alreadyProcessed: 3 }] },
  ]);
  assert.deepEqual(continued.continuations, [false, true]);
  assert.equal(continued.result.mailboxes[0].checked, 1);
  assert.equal(continued.result.mailboxes[1].checked, 31);
  assert.equal(continued.result.mailboxes[1].added, 11);
  assert.equal(continued.result.mailboxes[1].status, 'complete');
  assert.equal(continued.result.mailboxes[1].alreadyProcessed, 3);
  assert.equal(continued.result.summary, '12');
  const invalidSlot = await scan([{ ...failed, mailboxes: [first], failedMailboxes: [2] }]);
  assert.match(invalidSlot.result.errors[0], /Gmail 2.*cấu hình/);
  const broken = await scan([{ httpStatus: 503 }]);
  assert.equal(broken.result, null);
  assert.match(broken.message, /Chưa nhận/);
  const invalid = await scan([{ ...failed, error: 'invalid_import_from' }]);
  assert.match(invalid.message, /GMAIL_IMPORT_FROM/);
  const paused = await scan([{ ...failed, status: 'partial', partial: true, success: true, mailboxes: [] }, { status: 'cooldown' }]);
  assert.equal(paused.pulls, 1);
  assert.equal(paused.result.summary, '1');
  assert.match(paused.message, /Đợi/);
  assert.equal((await scan([], true)).requests, 0);
  console.log('PASS: Gmail partial failure, unavailable service, cutoff, cooldown and sandbox isolation');
})().catch(error => { console.error(error); process.exitCode = 1; });
