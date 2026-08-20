import fs from 'fs';
import path from 'path';
import { DEFAULT_CATEGORIES, DEFAULT_CLEAN_WALLETS, DEFAULT_MEMBERS } from '@/lib/constants/seedData';
import { mergeFullState, SyncPayload } from '@/lib/sync/merger';

const isVercel = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const DATA_DIR = isVercel ? path.join('/tmp', 'familyfin') : path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'family-db.json');

// In-memory cache để phản hồi siêu tốc
const memoryDbCache: Record<string, { data: SyncPayload; cachedAt: number }> = {};
const CACHE_TTL_MS = 2000;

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
    categories: DEFAULT_CATEGORIES,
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
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      const init: Record<string, SyncPayload> = {
        'FAMILY-FIN-8888': getDefaultFamilyData(),
      };
      try {
        fs.writeFileSync(DB_FILE, JSON.stringify(init, null, 2), 'utf-8');
      } catch (e) {}
      return init;
    }
    const content = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(content);
  } catch (e) {
    return { 'FAMILY-FIN-8888': getDefaultFamilyData() };
  }
}

function writeLocalFile(allData: Record<string, SyncPayload>) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(allData, null, 2), 'utf-8');
  } catch (e) {
    // Non-fatal on serverless
  }
}

// 2. Tương tác với Remote Global KV / Upstash / Cloud KV
async function fetchRemoteKv(familyCode: string): Promise<SyncPayload | null> {
  const { url, token } = getKvCredentials();

  if (url && token) {
    try {
      const res = await fetch(`${url}/get/familyfin_${encodeURIComponent(familyCode)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (json.result) {
          const parsed = typeof json.result === 'string' ? JSON.parse(json.result) : json.result;
          if (parsed && (Array.isArray(parsed.wallets) || Array.isArray(parsed.transactions))) {
            return parsed;
          }
        }
      }
    } catch (err) {
      console.warn('Upstash KV fetch error:', err);
    }
  }

  return null;
}

async function saveRemoteKv(familyCode: string, payload: SyncPayload): Promise<boolean> {
  const { url, token } = getKvCredentials();

  if (url && token) {
    try {
      const res = await fetch(`${url}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(['SET', `familyfin_${familyCode}`, JSON.stringify(payload)]),
      });
      if (res.ok) {
        return true;
      }
    } catch (err) {
      console.warn('Upstash KV save error:', err);
    }
  }

  return false;
}

/**
 * Quản lý CSDL Đám Mây Gia Đình (Hybrid In-Memory + File + Persistent Cloud KV)
 */
export class CloudDbManager {
  /**
   * Lấy dữ liệu mới nhất của gia đình
   */
  static async getFamilyData(familyCode: string = 'FAMILY-FIN-8888'): Promise<SyncPayload> {
    const now = Date.now();

    // 1. Kiểm tra Memory Cache
    const cached = memoryDbCache[familyCode];
    if (cached && now - cached.cachedAt < CACHE_TTL_MS) {
      return cached.data;
    }

    // 2. Thử lấy từ Remote Cloud KV (Upstash / Vercel KV)
    const remoteData = await fetchRemoteKv(familyCode);
    if (remoteData) {
      memoryDbCache[familyCode] = {
        data: remoteData,
        cachedAt: now,
      };
      return remoteData;
    }

    // 3. Lấy từ Local File System
    const localDb = readLocalFile();
    const current = localDb[familyCode] || getDefaultFamilyData();

    memoryDbCache[familyCode] = {
      data: current,
      cachedAt: now,
    };

    return current;
  }

  /**
   * Hợp nhất và Lưu dữ liệu mới của gia đình (Smart Merge)
   */
  static async saveFamilyData(
    familyCode: string = 'FAMILY-FIN-8888',
    incomingData: Partial<SyncPayload>
  ): Promise<SyncPayload> {
    // 1. Lấy dữ liệu hiện tại trên Server/Cloud
    const current = await this.getFamilyData(familyCode);

    // 2. Smart Merge không bao giờ làm mất dữ liệu của 2 bên
    const merged = mergeFullState(current, incomingData);
    merged.lastUpdated = new Date().toISOString();
    merged.updatedBy = incomingData.updatedBy || 'DEVICE';

    // 3. Cập nhật Memory Cache
    memoryDbCache[familyCode] = {
      data: merged,
      cachedAt: Date.now(),
    };

    // 4. Lưu Local File
    const localDb = readLocalFile();
    localDb[familyCode] = merged;
    writeLocalFile(localDb);

    // 5. Lưu lên Remote Cloud KV bất đồng bộ
    saveRemoteKv(familyCode, merged).catch((err) => {
      console.warn('Background Cloud KV save failed:', err);
    });

    return merged;
  }
}
