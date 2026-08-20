import fs from 'fs';
import path from 'path';
import { DEFAULT_CATEGORIES, DEFAULT_CLEAN_WALLETS, DEFAULT_MEMBERS } from '@/lib/constants/seedData';
import { mergeFullState, SyncPayload } from '@/lib/sync/merger';

const isVercel = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const DATA_DIR = isVercel ? path.join('/tmp', 'familyfin') : path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'family-db.json');

// In-memory cache để phản hồi siêu tốc trên cùng runtime instance
const memoryDbCache: Record<string, { data: SyncPayload; cachedAt: number }> = {};
const CACHE_TTL_MS = 1000; // 1 giây cache memory

function getDefaultFamilyData(): SyncPayload {
  return {
    wallets: DEFAULT_CLEAN_WALLETS,
    transactions: [],
    categories: DEFAULT_CATEGORIES,
    members: DEFAULT_MEMBERS,
    deletedTxIds: {},
    deletedWalletIds: {},
    deletedMemberIds: {},
    lastUpdated: new Date().toISOString(),
    updatedBy: 'SYSTEM',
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
  // A. Upstash Redis / Vercel KV REST (Khuyên dùng trên Vercel)
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

  if (upstashUrl && upstashToken) {
    try {
      const res = await fetch(`${upstashUrl}/get/familyfin_${encodeURIComponent(familyCode)}`, {
        headers: { Authorization: `Bearer ${upstashToken}` },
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

  // B. Persistent Global Cloud KV Fallback
  try {
    const cloudUrl = `https://kv.val.run/familyfin_${encodeURIComponent(familyCode)}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const res = await fetch(cloudUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      if (data && (Array.isArray(data.wallets) || Array.isArray(data.transactions))) {
        return data;
      }
    }
  } catch (e) {
    // Fallback to local
  }

  return null;
}

async function saveRemoteKv(familyCode: string, payload: SyncPayload): Promise<boolean> {
  let success = false;

  // A. Upstash Redis / Vercel KV
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

  if (upstashUrl && upstashToken) {
    try {
      const res = await fetch(`${upstashUrl}/set/familyfin_${encodeURIComponent(familyCode)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${upstashToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        success = true;
      }
    } catch (err) {
      console.warn('Upstash KV save error:', err);
    }
  }

  // B. Persistent Global Cloud KV
  try {
    const cloudUrl = `https://kv.val.run/familyfin_${encodeURIComponent(familyCode)}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const res = await fetch(cloudUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    clearTimeout(timeoutId);
    if (res.ok) {
      success = true;
    }
  } catch (e) {
    // Non-fatal
  }

  return success;
}

export class CloudDbManager {
  /**
   * Lấy dữ liệu mới nhất của gia đình từ bộ nhớ / file / remote cloud
   */
  static async getFamilyData(familyCode: string = 'FAMILY-FIN-8888'): Promise<SyncPayload> {
    const now = Date.now();
    const cached = memoryDbCache[familyCode];

    // Trả về memory cache nếu còn mới (< 1s)
    if (cached && now - cached.cachedAt < CACHE_TTL_MS) {
      return cached.data;
    }

    // Đọc từ Local File trước
    const localDb = readLocalFile();
    const localData = localDb[familyCode] || getDefaultFamilyData();

    // Thử lấy từ Remote Cloud KV
    try {
      const remoteData = await fetchRemoteKv(familyCode);
      if (remoteData) {
        // Hợp nhất an toàn dữ liệu Remote và Local
        const merged = mergeFullState(localData, remoteData);
        memoryDbCache[familyCode] = { data: merged, cachedAt: now };

        // Lưu ngược lại local
        localDb[familyCode] = merged;
        writeLocalFile(localDb);

        return merged;
      }
    } catch (e) {
      // Ignore remote error
    }

    memoryDbCache[familyCode] = { data: localData, cachedAt: now };
    return localData;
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
