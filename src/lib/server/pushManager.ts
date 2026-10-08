import fs from 'fs';
import path from 'path';
import webPush from 'web-push';

export const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
export const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';
export const VAPID_SUBJECT = process.env.VAPID_SUBJECT || '';

export function assertPushConfigured() {
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) {
    throw new Error('Push chưa được cấu hình trên máy chủ.');
  }
  webPush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

const isVercel = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const DATA_DIR = isVercel ? path.join('/tmp', 'familyfin') : path.join(process.cwd(), 'data');
const SUBSCRIPTIONS_FILE = path.join(DATA_DIR, 'push-subscriptions.json');

// In-memory cache cho subscriptions
const memorySubsCache: Record<string, { subs: PushSubscriptionEntry[]; cachedAt: number }> = {};
const SUBS_CACHE_TTL_MS = 2000;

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

async function fetchRemoteKvSubs(familyCode: string): Promise<PushSubscriptionEntry[] | null> {
  const { url, token } = getKvCredentials();
  if (url && token) {
    try {
      const res = await fetch(`${url}/get/familyfin_push_${encodeURIComponent(familyCode)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (!json.error && json.result === null) return [];
        if (json.result) {
          const parsed = typeof json.result === 'string' ? JSON.parse(json.result) : json.result;
          if (Array.isArray(parsed)) return parsed;
        }
      }
    } catch (err) {
      console.warn('Upstash KV push subs fetch error:', err);
    }
  }
  return null;
}

async function saveRemoteKvSubs(familyCode: string, subs: PushSubscriptionEntry[]): Promise<boolean> {
  const { url, token } = getKvCredentials();
  if (url && token) {
    try {
      const res = await fetch(`${url}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(['SET', `familyfin_push_${familyCode}`, JSON.stringify(subs)]),
      });
      if (!res.ok) return false;
      const result = await res.json();
      return !result.error && result.result === 'OK';
    } catch (err) {
      console.warn('Upstash KV push subs save error:', err);
    }
  }
  return false;
}

export interface PushSubscriptionEntry {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  familyCode: string;
  memberName?: string;
  deviceName?: string;
  createdAt: string;
  updatedAt: string;
}

function readLocalSubscriptions(): PushSubscriptionEntry[] {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(SUBSCRIPTIONS_FILE)) {
      return [];
    }
    const content = fs.readFileSync(SUBSCRIPTIONS_FILE, 'utf-8');
    const parsed = JSON.parse(content);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function writeLocalSubscriptions(subs: PushSubscriptionEntry[]) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(SUBSCRIPTIONS_FILE, JSON.stringify(subs, null, 2), 'utf-8');
  } catch (err) {}
}

export class PushNotificationManager {
  /**
   * Lấy danh sách đăng ký Push (hỗ trợ cả Upstash Cloud KV và Local File)
   */
  static async getSubscriptions(familyCode: string = 'FAMILY-FIN-8888'): Promise<PushSubscriptionEntry[]> {
    const now = Date.now();
    const cached = memorySubsCache[familyCode];
    if (cached && now - cached.cachedAt < SUBS_CACHE_TTL_MS) {
      return cached.subs;
    }

    // 1. Thử lấy từ Cloud KV (Upstash / Vercel KV)
    const remoteSubs = await fetchRemoteKvSubs(familyCode);
    if (remoteSubs) {
      memorySubsCache[familyCode] = { subs: remoteSubs, cachedAt: now };
      return remoteSubs;
    }

    if (isVercel) throw new Error('Không thể đọc đăng ký thông báo từ bộ nhớ bền vững.');

    // 2. Lấy từ Local file
    const local = readLocalSubscriptions().filter((s) => s.familyCode === familyCode);
    memorySubsCache[familyCode] = { subs: local, cachedAt: now };
    return local;
  }

  /**
   * Lưu hoặc cập nhật đăng ký Web Push từ thiết bị (lưu cả Cloud KV lẫn Local File)
   */
  static async saveSubscription(data: {
    subscription: {
      endpoint: string;
      keys: { p256dh: string; auth: string };
    };
    familyCode: string;
    memberName?: string;
    deviceName?: string;
  }): Promise<boolean> {
    if (!data.subscription?.endpoint || !data.subscription?.keys) {
      return false;
    }

    const familyCode = data.familyCode || 'FAMILY-FIN-8888';
    const current = [...await this.getSubscriptions(familyCode)];
    const existingIndex = current.findIndex(
      (s) => s.endpoint === data.subscription.endpoint
    );

    const now = new Date().toISOString();
    const entry: PushSubscriptionEntry = {
      endpoint: data.subscription.endpoint,
      keys: data.subscription.keys,
      familyCode,
      memberName: data.memberName || 'Thành viên',
      deviceName: data.deviceName || 'iPhone',
      createdAt: existingIndex >= 0 ? current[existingIndex].createdAt : now,
      updatedAt: now,
    };

    if (existingIndex >= 0) {
      current[existingIndex] = entry;
    } else {
      current.push(entry);
    }

    // Serverless storage is temporary: never acknowledge a registration lost by cron.
    const remoteSaved = await saveRemoteKvSubs(familyCode, current);
    if (isVercel && !remoteSaved) return false;

    // Cập nhật memory cache chỉ sau khi lưu thành công
    memorySubsCache[familyCode] = { subs: current, cachedAt: Date.now() };

    // Lưu local file
    const allLocal = readLocalSubscriptions();
    const localIdx = allLocal.findIndex((s) => s.endpoint === data.subscription.endpoint);
    if (localIdx >= 0) allLocal[localIdx] = entry;
    else allLocal.push(entry);
    writeLocalSubscriptions(allLocal);

    return true;
  }

  /**
   * Hủy đăng ký một thiết bị
   */
  static async removeSubscription(endpoint: string, familyCode: string = 'FAMILY-FIN-8888') {
    const current = await this.getSubscriptions(familyCode);
    const filtered = current.filter((s) => s.endpoint !== endpoint);
    const remoteSaved = await saveRemoteKvSubs(familyCode, filtered);
    if (isVercel && !remoteSaved) throw new Error('Không thể lưu thao tác tắt thông báo. Hãy thử lại.');
    memorySubsCache[familyCode] = { subs: filtered, cachedAt: Date.now() };

    const allLocal = readLocalSubscriptions().filter((s) => s.endpoint !== endpoint);
    writeLocalSubscriptions(allLocal);

  }

  /**
   * Gửi thông báo Push đến gia đình (Gửi cho vợ/chồng)
   */
  static async sendFamilyPush({
    familyCode = 'FAMILY-FIN-8888',
    title,
    body,
    senderMember,
    excludeSender = false,
    excludeEndpoint,
    data = { url: '/' },
  }: {
    familyCode?: string;
    title: string;
    body: string;
    senderMember?: string;
    excludeSender?: boolean;
    excludeEndpoint?: string;
    data?: any;
  }) {
    assertPushConfigured();
    const targets = await this.getSubscriptions(familyCode);
    if (targets.length === 0) {
      console.log(`[PushManager] No subscribers found for family ${familyCode}`);
      return { sent: 0, total: 0 };
    }

    const payload = JSON.stringify({
      title,
      body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: `familyfin-${Date.now()}`,
      data,
    });

    let sentCount = 0;
    const expiredEndpoints: string[] = [];

    const promises = targets.map(async (target) => {
      // Gửi thông báo đến TẤT CẢ các thiết bị đăng ký trong gia đình (máy tính, điện thoại chồng, điện thoại vợ)
      // Người dùng yêu cầu máy nào cũng phải nhận được thông báo để nắm rõ biến động tiền nong
      if (excludeSender && excludeEndpoint && target.endpoint === excludeEndpoint) {
        return;
      }

      try {
        await webPush.sendNotification(
          {
            endpoint: target.endpoint,
            keys: target.keys,
          },
          payload,
          {
            vapidDetails: {
              subject: VAPID_SUBJECT,
              publicKey: VAPID_PUBLIC_KEY,
              privateKey: VAPID_PRIVATE_KEY,
            },
            TTL: 60 * 60 * 24, // 24 hours
            urgency: 'high',
          }
        );
        sentCount++;
      } catch (err: any) {
        if (err.statusCode === 410 || err.statusCode === 404) {
          expiredEndpoints.push(target.endpoint);
        } else {
          console.warn('Web push delivery failed', { status: err?.statusCode || 500 });
        }
      }
    });

    await Promise.allSettled(promises);

    if (expiredEndpoints.length > 0) {
      const remaining = targets.filter((s) => !expiredEndpoints.includes(s.endpoint));
      memorySubsCache[familyCode] = { subs: remaining, cachedAt: Date.now() };
      saveRemoteKvSubs(familyCode, remaining).catch(() => {});
    }

    return { sent: sentCount, total: targets.length };
  }

  /**
   * Gửi thông báo thử nghiệm trực tiếp đến 1 thiết bị
   */
  static async sendTestPush(subscription: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  }) {
    assertPushConfigured();
    const payload = JSON.stringify({
      title: '🔔 FamilyFin - Thử Nghiệm Chuông Báo',
      body: 'iPhone của bạn đã sẵn sàng nhận thông báo tức thì từ vợ/chồng!',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: 'familyfin-test',
      data: { url: '/' },
    });

    return webPush.sendNotification(subscription, payload, {
      vapidDetails: {
        subject: VAPID_SUBJECT,
        publicKey: VAPID_PUBLIC_KEY,
        privateKey: VAPID_PRIVATE_KEY,
      },
      urgency: 'high',
      TTL: 60 * 60 * 24,
    });
  }
}

