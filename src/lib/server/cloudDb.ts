import fs from 'fs';
import path from 'path';
import { DEFAULT_CATEGORIES, DEFAULT_CLEAN_WALLETS, DEFAULT_MEMBERS } from '@/lib/constants/seedData';
import { migrateCategories } from '@/lib/utils/categoryDefaults';
import type { BankAutomation } from '@/lib/server/bankIngest';
import { mergeFullState, migrateWalletBalances, SyncPayload } from '@/lib/sync/merger';

const isVercel = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const DATA_DIR = isVercel ? path.join('/tmp', 'familyfin') : path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'family-db.json');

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

  static async saveFamilyData(familyCode: string, incoming: Partial<SyncPayload>): Promise<FamilyData> {
    return this.updateFamilyData(familyCode, current => {
      const data = combine(current, incoming);
      return { data, result: data };
    });
  }

  static async updateFamilyData<T>(familyCode: string, update: (current: FamilyData) => {
    data?: FamilyData; result: T;
  }): Promise<T> {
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
          if (data) writeLocalFile({ ...all, [familyCode]: data });
          return result;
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
      if (!data) return result;
      const stored = await redis(connection, [
        'EVAL', "local current=redis.call('GET',KEYS[1]); if (current or '')~=ARGV[1] then return 0 end; redis.call('SET',KEYS[1],ARGV[2]); return 1",
        1, key, raw ?? '', JSON.stringify(data),
      ]);
      if (stored === 1) return result;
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
