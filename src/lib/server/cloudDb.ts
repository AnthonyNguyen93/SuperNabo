import fs from 'fs';
import path from 'path';
import { DEFAULT_CATEGORIES, DEFAULT_CLEAN_WALLETS, DEFAULT_MEMBERS } from '@/lib/constants/seedData';
import { migrateCategories } from '@/lib/utils/categoryDefaults';
import { mergeFullState, SyncPayload } from '@/lib/sync/merger';

const isVercel = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const DATA_DIR = isVercel ? path.join('/tmp', 'familyfin') : path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'family-db.json');

function getKvCredentials(): { url: string | undefined; token: string | undefined } {
  const url =
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    process.env.STORAGE_KV_REST_API_URL ||
    process.env.STORAGE_REST_API_URL ||
    process.env.STORAGE_URL;

  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    process.env.STORAGE_KV_REST_API_TOKEN ||
    process.env.STORAGE_REST_API_TOKEN ||
    process.env.STORAGE_TOKEN;

  return { url, token };
}

function getDefaultFamilyData(): SyncPayload {
  return {
    wallets: DEFAULT_CLEAN_WALLETS,
    transactions: [],
    categories: migrateCategories(DEFAULT_CATEGORIES),
    members: DEFAULT_MEMBERS,
    deletedTxIds: {},
    deletedWalletIds: {},
    deletedMemberIds: {},
    lastUpdated: '2026-08-01T00:00:00.000Z',
    updatedBy: 'SYSTEM_DEFAULT',
  };
}

// 1. Lưu trữ cục bộ trên file system (File-based)
function readLocalFile(): Record<string, SyncPayload> {
  if (!fs.existsSync(DB_FILE)) return {};
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
}

function writeLocalFile(allData: Record<string, SyncPayload>) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const temp = DB_FILE + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(allData, null, 2), 'utf-8');
  fs.renameSync(temp, DB_FILE);
}

function remoteConnection() {
  const { url, token } = getKvCredentials();
  if (url?.startsWith('https://') && token) return { url, token };
  if (url || token || process.env.VERCEL === '1') throw Error('Kho lưu trữ tài chính chưa được cấu hình.');
  return null;
}

async function redis(connection: NonNullable<ReturnType<typeof remoteConnection>>, args: (string | number)[]) {
  const response = await fetch(connection.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${connection.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw Error('Kho lưu trữ tài chính không phản hồi.');
  const data = await response.json();
  if (!data || data.error || !Object.hasOwn(data, 'result')) throw Error('Kho lưu trữ tài chính từ chối yêu cầu.');
  return data.result;
}

function decode(raw: unknown): SyncPayload {
  if (raw === null) return getDefaultFamilyData();
  if (typeof raw !== 'string') throw Error('Dữ liệu tài chính chưa hợp lệ.');
  const data = JSON.parse(raw);
  if (!Array.isArray(data?.wallets) || !Array.isArray(data.transactions)) throw Error('Dữ liệu tài chính chưa hợp lệ.');
  return { ...data, categories: migrateCategories(data.categories || []) };
}

function combine(current: SyncPayload, incoming: Partial<SyncPayload>) {
  return {
    ...mergeFullState(current, incoming),
    lastUpdated: new Date(Math.max(Date.now(), (Date.parse(current.lastUpdated || '') || 0) + 1)).toISOString(),
    updatedBy: incoming.updatedBy || 'DEVICE',
  };
}

export class CloudDbManager {
  static async getFamilyData(familyCode: string): Promise<SyncPayload> {
    const connection = remoteConnection();
    if (connection) return decode(await redis(connection, ['GET', `familyfin_${familyCode}`]));
    const data = readLocalFile();
    const existing = Object.hasOwn(data, familyCode) ? data[familyCode] : null;
    return existing ? { ...existing, categories: migrateCategories(existing.categories || []) } : getDefaultFamilyData();
  }

  static async saveFamilyData(familyCode: string, incoming: Partial<SyncPayload>): Promise<SyncPayload> {
    const connection = remoteConnection();
    if (!connection) {
      const data = readLocalFile();
      const existing = Object.hasOwn(data, familyCode) ? data[familyCode] : getDefaultFamilyData();
      const merged = combine(existing, incoming);
      writeLocalFile({ ...data, [familyCode]: merged });
      return merged;
    }

    const key = `familyfin_${familyCode}`;
    // Merge against the exact version we read. Retry if another device wrote first.
    for (let attempt = 0; attempt < 4; attempt++) {
      const raw = await redis(connection, ['GET', key]);
      const merged = combine(decode(raw), incoming);
      const stored = await redis(connection, [
        'EVAL', "local current=redis.call('GET',KEYS[1]); if (current or '')~=ARGV[1] then return 0 end; redis.call('SET',KEYS[1],ARGV[2]); return 1",
        1, key, raw ?? '', JSON.stringify(merged),
      ]);
      if (stored === 1) return merged;
      if (stored !== 0) throw Error('Không xác nhận được lưu dữ liệu tài chính.');
    }
    throw Error('Dữ liệu vừa cập nhật trên thiết bị khác. Hãy thử lại.');
  }
}
