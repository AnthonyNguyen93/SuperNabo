import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';
import { DEFAULT_CATEGORIES, DEFAULT_CLEAN_WALLETS, DEFAULT_MEMBERS } from '@/lib/constants/seedData';
import { migrateCategories } from '@/lib/utils/categoryDefaults';
import type { BankAutomation } from '@/lib/server/bankIngest';
import { mergeFullState, migrateWalletBalances, SyncPayload } from '@/lib/sync/merger';

const isVercel = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const DATA_DIR = isVercel ? path.join('/tmp', 'familyfin') : path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'family-db.json');
// Số hiệu bản dữ liệu (revision) lưu riêng từng gia đình: client poll chỉ
// cần hỏi số này (vài byte) thay vì tải cả cục JSON mỗi lần. Mọi đường ghi
// qua updateFamilyData đều tăng revision trong cùng thao tác ghi nguyên tử.
const REV_FILE = path.join(DATA_DIR, 'family-db.rev.json');
const revisionKey = (familyCode: string) => `familyfin_rev_${familyCode}`;

export interface FamilyData extends SyncPayload {
  bankAutomation?: BankAutomation;
}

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
function readLocalFile(): Record<string, FamilyData> {
  if (!fs.existsSync(DB_FILE)) return {};
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
}

function writeLocalFile(allData: Record<string, FamilyData>) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const temp = DB_FILE + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(allData, null, 2), 'utf-8');
  fs.renameSync(temp, DB_FILE);
}

function readLocalRevisions(): Record<string, number> {
  if (!fs.existsSync(REV_FILE)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(REV_FILE, 'utf-8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch { return {}; }
}

function bumpLocalRevision(familyCode: string): string {
  const revisions = readLocalRevisions();
  const next = (Number.isSafeInteger(revisions[familyCode]) ? revisions[familyCode] : 0) + 1;
  revisions[familyCode] = next;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const temp = REV_FILE + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(revisions), 'utf-8');
  fs.renameSync(temp, REV_FILE);
  return String(next);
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

function decode(raw: unknown): FamilyData {
  if (raw === null) return getDefaultFamilyData();
  if (typeof raw !== 'string') throw Error('Dữ liệu tài chính chưa hợp lệ.');
  const data = JSON.parse(raw);
  if (!Array.isArray(data?.wallets) || !Array.isArray(data.transactions)) throw Error('Dữ liệu tài chính chưa hợp lệ.');
  return prepareLegacyData(data);
}

function prepareLegacyData(data: FamilyData): FamilyData {
  return {
    ...data,
    wallets: migrateWalletBalances(data.wallets, data.transactions),
    categories: migrateCategories(data.categories || [], data.deletedCategoryIds),
  };
}

function combine(current: FamilyData, incoming: Partial<SyncPayload>): FamilyData {
  return {
    ...current,
    ...mergeFullState(current, incoming),
    lastUpdated: new Date(Math.max(Date.now(), (Date.parse(current.lastUpdated || '') || 0) + 1)).toISOString(),
    updatedBy: incoming.updatedBy || 'DEVICE',
  };
}

export class CloudDbManager {
  static async getFamilyData(familyCode: string): Promise<FamilyData> {
    const connection = remoteConnection();
    if (connection) return decode(await redis(connection, ['GET', `familyfin_${familyCode}`]));
    const data = readLocalFile();
    const existing = Object.hasOwn(data, familyCode) ? data[familyCode] : null;
    return existing ? prepareLegacyData(existing) : getDefaultFamilyData();
  }

  // Đọc dữ liệu kèm revision cho client poll: client gửi revision nó đang
  // giữ, nếu khớp thì chỉ trả {unchanged:true} mà không đọc cục JSON từ
  // Redis (tiết kiệm gần như toàn bộ băng thông poll khi không có gì mới).
  // Client cũ không gửi revision vẫn nhận đủ dữ liệu như trước. Revision
  // đọc TRƯỚC cục dữ liệu: nếu có ghi chen giữa hai lần đọc, revision trả về
  // cũ hơn dữ liệu nên lần poll sau client sẽ kéo lại, không bị sót cập nhật.
  static async getFamilyDataWithRevision(familyCode: string, knownRevision?: string | null): Promise<
    { unchanged: true; revision: string } | { unchanged: false; data: FamilyData; revision: string | null }
  > {
    const connection = remoteConnection();
    if (connection) {
      const rawRevision = await redis(connection, ['GET', revisionKey(familyCode)]);
      const revision = typeof rawRevision === 'string' && rawRevision ? rawRevision : null;
      if (knownRevision && revision !== null && revision === knownRevision) {
        return { unchanged: true, revision };
      }
      const data = decode(await redis(connection, ['GET', `familyfin_${familyCode}`]));
      return { unchanged: false, data, revision };
    }
    const revisions = readLocalRevisions();
    const revision = Number.isSafeInteger(revisions[familyCode]) ? String(revisions[familyCode]) : null;
    if (knownRevision && revision !== null && revision === knownRevision) {
      return { unchanged: true, revision };
    }
    return { unchanged: false, data: await this.getFamilyData(familyCode), revision };
  }

  static async saveFamilyData(familyCode: string, incoming: Partial<SyncPayload>): Promise<FamilyData> {
    const { result } = await this.saveFamilyDataWithRevision(familyCode, incoming);
    return result;
  }

  // Như saveFamilyData nhưng trả thêm revision mới để client cập nhật mốc
  // poll ngay, và cho phép bên gọi xem dữ liệu trước khi merge (khỏi đọc
  // thêm một lần cả cục JSON chỉ để so sánh gửi thông báo).
  static async saveFamilyDataWithRevision(familyCode: string, incoming: Partial<SyncPayload>,
    onCurrent?: (current: FamilyData) => void): Promise<{ result: FamilyData; revision: string | null }> {
    return this.updateFamilyDataWithRevision(familyCode, current => {
      onCurrent?.(current);
      const data = combine(current, incoming);
      return { data, result: data };
    });
  }

  static async updateFamilyData<T>(familyCode: string, update: (current: FamilyData) => {
    data?: FamilyData; result: T;
  }): Promise<T> {
    const { result } = await this.updateFamilyDataWithRevision(familyCode, update);
    return result;
  }

  // Mọi đường ghi dữ liệu gia đình (đồng bộ client, quét Gmail, khôi phục
  // sao lưu qua push, webhook) đều qua đây nên revision luôn được tăng
  // trong cùng thao tác ghi nguyên tử với dữ liệu.
  static async updateFamilyDataWithRevision<T>(familyCode: string, update: (current: FamilyData) => {
    data?: FamilyData; result: T;
  }): Promise<{ result: T; revision: string | null }> {
    const connection = remoteConnection();
    if (!connection) {
      // All local writes run under the same OS-backed directory lock.
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const lock = DB_FILE + '.lock';
      for (let attempt = 0; attempt < 40; attempt++) {
        try {
          fs.mkdirSync(lock);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
          await new Promise(resolve => setTimeout(resolve, 50));
          continue;
        }
        try {
          const all = readLocalFile();
          const current = Object.hasOwn(all, familyCode) ? prepareLegacyData(all[familyCode]) : getDefaultFamilyData();
          const { data, result } = update(current);
          if (!data) return { result, revision: null };
          writeLocalFile({ ...all, [familyCode]: data });
          return { result, revision: bumpLocalRevision(familyCode) };
        } finally {
          fs.rmdirSync(lock);
        }
      }
      throw Error('Dữ liệu đang được cập nhật. Hãy thử lại.');
    }

    const key = `familyfin_${familyCode}`;
    for (let attempt = 0; attempt < 6; attempt++) {
      const raw = await redis(connection, ['GET', key]);
      const { data, result } = update(decode(raw));
      if (!data) return { result, revision: null };
      // CAS so hash SHA1 của bản cũ thay vì gửi kèm cả bản cũ (tiết kiệm
      // ~1/3 băng thông mỗi lần ghi); SET dữ liệu + INCR revision nguyên tử
      // trong cùng script. redis.sha1hex có sẵn trong Lua của Redis/Upstash.
      const oldHash = createHash('sha1').update(typeof raw === 'string' ? raw : '').digest('hex');
      const stored = await redis(connection, [
        'EVAL', "local current=redis.call('GET',KEYS[1]); if redis.sha1hex(current or '')~=ARGV[1] then return 0 end; redis.call('SET',KEYS[1],ARGV[2]); return redis.call('INCR',KEYS[2])",
        2, key, revisionKey(familyCode), oldHash, JSON.stringify(data),
      ]);
      if (typeof stored === 'number' && stored > 0) return { result, revision: String(stored) };
      if (stored !== 0) throw Error('Không xác nhận được lưu dữ liệu tài chính.');
    }
    throw Error('Dữ liệu vừa cập nhật trên thiết bị khác. Hãy thử lại.');
  }
}

export function financeDataForClient(data: FamilyData): SyncPayload {
  const { wallets, transactions, categories, members, deletedTxIds, deletedWalletIds, deletedCategoryIds,
    deletedMemberIds, commonFundInitial, commonFundInitialUpdatedAt, lastUpdated, updatedBy } = data;
  return { wallets, transactions, categories, members, deletedTxIds, deletedWalletIds, deletedCategoryIds,
    deletedMemberIds, commonFundInitial, commonFundInitialUpdatedAt, lastUpdated, updatedBy };
}
