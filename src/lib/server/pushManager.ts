import fs from 'fs';
import path from 'path';
import webPush from 'web-push';

export const VAPID_PUBLIC_KEY =
  process.env.VAPID_PUBLIC_KEY ||
  'BKQr_xJOdNkYkdFBAlIhE5nuvNsXI-vssMdcZGY78PLhpOFqfAWt8w2CkJJmFDrKHPWSHSF3iki5QntdHclmBl8';

export const VAPID_PRIVATE_KEY =
  process.env.VAPID_PRIVATE_KEY || 'hTbpqLCjUvImpwmwEnpNh7kaUi63GQVop0ticZaE_44';

export const VAPID_SUBJECT =
  process.env.VAPID_SUBJECT || 'mailto:anthonynguyen93@users.noreply.github.com';

// Khởi tạo VAPID keys cho web-push
try {
  webPush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
} catch (err) {
  console.warn('VAPID setup warning:', err);
}

const isVercel = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const DATA_DIR = isVercel ? path.join('/tmp', 'familyfin') : path.join(process.cwd(), 'data');
const SUBSCRIPTIONS_FILE = path.join(DATA_DIR, 'push-subscriptions.json');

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

/**
 * Đọc danh sách đăng ký Push Subscription từ file lưu trữ riêng biệt
 * (Hoàn toàn cách ly với family-db.json để bảo vệ an toàn 100% dữ liệu tài chính gia đình)
 */
function readSubscriptions(): PushSubscriptionEntry[] {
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
    console.warn('Error reading push subscriptions file:', err);
    return [];
  }
}

/**
 * Ghi danh sách đăng ký Push Subscription vào file
 */
function writeSubscriptions(subs: PushSubscriptionEntry[]) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(SUBSCRIPTIONS_FILE, JSON.stringify(subs, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Error writing push subscriptions file:', err);
  }
}

export class PushNotificationManager {
  /**
   * Lưu hoặc cập nhật đăng ký Web Push từ thiết bị (iPhone / Android / Desktop)
   */
  static saveSubscription(data: {
    subscription: {
      endpoint: string;
      keys: { p256dh: string; auth: string };
    };
    familyCode: string;
    memberName?: string;
    deviceName?: string;
  }): boolean {
    if (!data.subscription?.endpoint || !data.subscription?.keys) {
      return false;
    }

    const current = readSubscriptions();
    const existingIndex = current.findIndex(
      (s) => s.endpoint === data.subscription.endpoint
    );

    const now = new Date().toISOString();
    const entry: PushSubscriptionEntry = {
      endpoint: data.subscription.endpoint,
      keys: data.subscription.keys,
      familyCode: data.familyCode || 'FAMILY-FIN-8888',
      memberName: data.memberName || 'Thành viên',
      deviceName: data.deviceName || 'Thiết bị',
      createdAt: existingIndex >= 0 ? current[existingIndex].createdAt : now,
      updatedAt: now,
    };

    if (existingIndex >= 0) {
      current[existingIndex] = entry;
    } else {
      current.push(entry);
    }

    writeSubscriptions(current);
    return true;
  }

  /**
   * Hủy đăng ký một thiết bị
   */
  static removeSubscription(endpoint: string) {
    const current = readSubscriptions();
    const filtered = current.filter((s) => s.endpoint !== endpoint);
    if (filtered.length !== current.length) {
      writeSubscriptions(filtered);
    }
  }

  /**
   * Lấy tất cả đăng ký của một mã gia đình
   */
  static getSubscriptions(familyCode: string = 'FAMILY-FIN-8888'): PushSubscriptionEntry[] {
    const all = readSubscriptions();
    return all.filter((s) => s.familyCode === familyCode);
  }

  /**
   * Gửi thông báo Push đến gia đình (Gửi cho vợ/chồng)
   * Có tùy chọn loại trừ người gửi (excludeSenderMember) để không báo ngược lại chính máy người vừa bấm lưu
   */
  static async sendFamilyPush({
    familyCode = 'FAMILY-FIN-8888',
    title,
    body,
    senderMember,
    excludeSender = true,
    data = { url: '/' },
  }: {
    familyCode?: string;
    title: string;
    body: string;
    senderMember?: string;
    excludeSender?: boolean;
    data?: any;
  }) {
    const targets = this.getSubscriptions(familyCode);
    if (targets.length === 0) {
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
      // Nếu bật excludeSender và tên người gửi khớp với đăng ký thiết bị này -> bỏ qua máy của chính họ
      if (
        excludeSender &&
        senderMember &&
        target.memberName &&
        target.memberName.trim().toLowerCase() === senderMember.trim().toLowerCase()
      ) {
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
        // HTTP 410 (Gone) hoặc 404 (Not Found): Token/đăng ký đã hết hạn hoặc người dùng đã xóa PWA
        if (err.statusCode === 410 || err.statusCode === 404) {
          expiredEndpoints.push(target.endpoint);
        } else {
          console.warn(`Web push error for ${target.memberName}:`, err?.message || err);
        }
      }
    });

    await Promise.allSettled(promises);

    // Dọn dẹp các endpoint đã hết hạn
    if (expiredEndpoints.length > 0) {
      const all = readSubscriptions();
      const updated = all.filter((s) => !expiredEndpoints.includes(s.endpoint));
      writeSubscriptions(updated);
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
