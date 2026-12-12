// Test tự động: revision marker cho poll đồng bộ (chống đốt băng thông).
// Client poll gửi revision đang giữ; không đổi thì server trả gọn
// {unchanged:true} mà không đọc cả cục dữ liệu. Mọi đường ghi đều tăng
// revision. Chạy bằng `node scripts/test-sync-revision.cjs`, dữ liệu giả
// trong thư mục tạm + sandbox sổ máy, không chạm production/Redis thật.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Cô lập file dữ liệu local của cloudDb vào thư mục tạm (DATA_DIR tính theo
// process.cwd() lúc nạp module) và tắt mọi biến Redis/Vercel.
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'supernabo-rev-test-'));
process.chdir(scratch);
for (const key of ['VERCEL', 'VERCEL_ENV', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN',
  'KV_REST_API_URL', 'KV_REST_API_TOKEN', 'STORAGE_KV_REST_API_URL', 'STORAGE_KV_REST_API_TOKEN',
  'STORAGE_REST_API_URL', 'STORAGE_REST_API_TOKEN', 'STORAGE_URL', 'STORAGE_TOKEN']) delete process.env[key];
process.env.DATA_SANDBOX = 'true';
const repoRoot = path.resolve(__dirname, '..');

const modules = new Map();
function load(filename) {
  const file = path.resolve(repoRoot, filename);
  if (modules.has(file)) return modules.get(file);
  const exports = {};
  modules.set(file, exports);
  const requireLocal = name => {
    if (!name.startsWith('@/') && !name.startsWith('.')) return require(name);
    const root = name.startsWith('@/') ? path.resolve(repoRoot, 'src', name.slice(2)) : path.resolve(path.dirname(file), name);
    const resolved = fs.existsSync(root + '.ts') ? root + '.ts' : path.join(root, 'index.ts');
    return load(path.relative(repoRoot, resolved));
  };
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  vm.runInNewContext(outputText, {
    exports, require: requireLocal, Date, TextEncoder, URL, Buffer,
    setTimeout, clearTimeout, console, process,
  }, { filename: file });
  return exports;
}

const { CloudDbManager } = load('src/lib/server/cloudDb.ts');
const notebookCloud = load('src/lib/server/notebookCloud.ts');
const { emptyResource } = load('src/lib/utils/notebookSync.ts');

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log(`ok - ${name}`);
}

(async () => {
  const family = 'REV-TEST-FAMILY';

  await check('ghi lần đầu trả revision 1, poll đúng revision thì unchanged', async () => {
    const saved = await CloudDbManager.saveFamilyDataWithRevision(family, { updatedBy: 'TEST' });
    assert.equal(saved.revision, '1');
    const poll = await CloudDbManager.getFamilyDataWithRevision(family, '1');
    assert.equal(poll.unchanged, true); assert.equal(poll.revision, '1'); assert.equal(poll.data, undefined);
  });

  await check('ghi qua updateFamilyData (đường quét Gmail) tăng revision', async () => {
    await CloudDbManager.updateFamilyData(family, current => ({
      data: { ...current, bankAutomation: { ...(current.bankAutomation || {}), lastSyncedAt: '2026-12-12T00:00:00.000Z' } },
      result: null,
    }));
    const stale = await CloudDbManager.getFamilyDataWithRevision(family, '1');
    assert.equal(stale.unchanged, false, 'revision cũ phải nhận đủ dữ liệu');
    assert.equal(stale.revision, '2');
    assert.equal(stale.data.bankAutomation.lastSyncedAt, '2026-12-12T00:00:00.000Z');
    const fresh = await CloudDbManager.getFamilyDataWithRevision(family, '2');
    assert.equal(fresh.unchanged, true); assert.equal(fresh.revision, '2');
  });

  await check('client cũ không gửi revision vẫn nhận đủ dữ liệu + revision', async () => {
    const full = await CloudDbManager.getFamilyDataWithRevision(family);
    assert.equal(full.unchanged, false);
    assert.equal(full.revision, '2');
    assert.ok(Array.isArray(full.data.wallets));
  });

  await check('gia đình chưa có revision thì không bao giờ trả unchanged oan', async () => {
    const result = await CloudDbManager.getFamilyDataWithRevision('REV-UNKNOWN-FAMILY', '2');
    assert.equal(result.unchanged, false);
    assert.equal(result.revision, null);
  });

  await check('sổ máy: poll đúng revision thì unchanged, ghi mới thì đọc đủ', async () => {
    const empty = emptyResource('notebook');
    const data = { ...empty, quotes: [{ id: 'q1', product: 'Test', buyer: 'Test', date: '2026-12-12', price: 100 }] };
    const first = await notebookCloud.putResource('REV-TEST', 'notebook', 0, data);
    assert.equal(first.revision, 1);
    const nbPoll = await notebookCloud.getResource('REV-TEST', 'notebook', 1); assert.equal(nbPoll.unchanged, true); assert.equal(nbPoll.revision, 1); assert.equal(nbPoll.data, undefined);
    const stale = await notebookCloud.getResource('REV-TEST', 'notebook', 0);
    assert.equal(stale.revision, 1);
    assert.equal(stale.data.quotes.length, 1);
    const second = await notebookCloud.putResource('REV-TEST', 'notebook', 1, empty);
    assert.equal(second.revision, 2);
    const afterWrite = await notebookCloud.getResource('REV-TEST', 'notebook', 1);
    assert.equal(afterWrite.revision, 2, 'sau khi ghi, revision cũ phải đọc đủ dữ liệu mới');
    const nbPoll2 = await notebookCloud.getResource('REV-TEST', 'notebook', 2); assert.equal(nbPoll2.unchanged, true); assert.equal(nbPoll2.revision, 2);
  });

  console.log(`\n${passed} checks passed`);
})().catch(error => {
  console.error(error);
  process.exit(1);
}).finally(() => {
  fs.rmSync(scratch, { recursive: true, force: true });
});
