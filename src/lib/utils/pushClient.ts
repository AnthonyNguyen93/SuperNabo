import type { MemberProfile } from '@/types';
import { DEVICE_MEMBER_KEY, resolveDeviceMember } from '@/lib/utils/memberPresentation';

// Frontend Web Push Notification Client for iOS & Modern Browsers

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function subscriptionUsesKey(subscription: PushSubscription, key: Uint8Array): boolean {
  const current = subscription.options?.applicationServerKey;
  if (!current) return false;
  const bytes = new Uint8Array(current);
  return bytes.length === key.length && bytes.every((value, index) => value === key[index]);
}

export function isPushSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isIosDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as any).standalone === true
  );
}

export async function getExistingSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch (err) {
    console.warn('Get existing subscription error:', err);
    return null;
  }
}

export async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', {
      scope: '/',
    });
    await navigator.serviceWorker.ready;
    return reg;
  } catch (err) {
    console.error('Service worker registration failed:', err);
    return null;
  }
}

export async function subscribeUserToPush({
  familyCode,
  memberName,
}: {
  familyCode: string;
  memberName: string;
}): Promise<{ success: boolean; message: string }> {
  if (!isPushSupported()) {
    if (isIosDevice() && !isStandaloneMode()) {
      return {
        success: false,
        message:
          'Trên iPhone, bạn cần bấm nút Chia sẻ (biểu tượng mũi tên hướng lên) ở Safari và chọn "Thêm vào Màn hình chính" (Add to Home Screen) trước khi có thể bật thông báo!',
      };
    }
    return {
      success: false,
      message: 'Trình duyệt này chưa hỗ trợ nhận thông báo Web Push.',
    };
  }

  try {
    // 1. Xin quyền hiển thị thông báo
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        success: false,
        message:
          'Bạn đã từ chối cấp quyền thông báo. Hãy vào Cài đặt của iPhone > SuperNaBo để cho phép thông báo.',
      };
    }

    // 2. Đăng ký Service Worker
    const registration = await registerPushServiceWorker();
    if (!registration) {
      return {
        success: false,
        message: 'Không thể khởi động Service Worker trên thiết bị.',
      };
    }

    // 3. Lấy VAPID public key từ máy chủ
    const keyRes = await fetch('/api/v1/push');
    const keyData = await keyRes.json();
    if (!keyRes.ok || !keyData.success || !keyData.publicKey) {
      return { success: false, message: 'Push chưa được cấu hình trên máy chủ. Thử lại sau.' };
    }
    const vapidKey = keyData.publicKey;
    // 4. Đăng ký Push Subscription qua Apple Push Notification service (APNs) / Web Push
    const applicationServerKey = urlBase64ToUint8Array(vapidKey);
    let subscription = await registration.pushManager.getSubscription();

    if (subscription && !subscriptionUsesKey(subscription, applicationServerKey)) {
      if (!await subscription.unsubscribe()) {
        return { success: false, message: 'Không thể đổi đăng ký thông báo cũ. Hãy thử lại.' };
      }
      subscription = null;
    }

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey as any,
      });
    }

    // 5. Gửi thông tin subscription lên máy chủ
    const deviceName = isIosDevice() ? 'iPhone' : 'Web Device';
    const subRes = await fetch('/api/v1/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'subscribe',
        subscription: subscription.toJSON(),
        familyCode,
        memberName,
        deviceName,
      }),
    });

    const subJson = await subRes.json();
    if (subJson.success) {
      return {
        success: true,
        message: 'Bật chuông & thông báo tức thì trên iPhone thành công!',
      };
    } else {
      return {
        success: false,
        message: subJson.error || 'Lỗi khi lưu đăng ký trên máy chủ.',
      };
    }
  } catch (error: any) {
    console.error('Subscription error:', error);
    return {
      success: false,
      message: error?.message || 'Có lỗi xảy ra khi bật thông báo.',
    };
  }
}

export async function unsubscribeUserFromPush(familyCode: string): Promise<{ success: boolean; message: string }> {
  try {
    const subscription = await getExistingSubscription();
    if (subscription) {
      const res = await fetch('/api/v1/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'unsubscribe',
          subscription: subscription.toJSON(),
          familyCode,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) return {success: false, message: data.error || 'Không thể tắt thông báo trên máy chủ. Hãy thử lại.'};
      if (!await subscription.unsubscribe()) return {success: false, message: 'Không thể tắt đăng ký trên thiết bị. Hãy thử lại.'};
    }
    return {
      success: true,
      message: 'Đã tắt nhận thông báo trên thiết bị này.',
    };
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || 'Không thể hủy đăng ký thông báo.',
    };
  }
}

export async function sendTestNotification(): Promise<{ success: boolean; message: string }> {
  try {
    const subscription = await getExistingSubscription();
    if (!subscription) {
      return {
        success: false,
        message: 'Chưa có đăng ký thông báo trên máy này. Hãy bấm "Bật thông báo" trước!',
      };
    }

    const res = await fetch('/api/v1/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'test',
        subscription: subscription.toJSON(),
      }),
    });

    const data = await res.json();
    if (data.success) {
      return {
        success: true,
        message: 'Đã gửi thông báo thử nghiệm! Hãy kiểm tra màn hình iPhone.',
      };
    } else {
      return {
        success: false,
        message: data.error || 'Lỗi khi gửi thông báo thử nghiệm.',
      };
    }
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || 'Lỗi kết nối khi gửi thử nghiệm.',
    };
  }
}

/**
 * Tự động đồng bộ lại subscription lên Cloud khi mở app nếu người dùng đã cấp quyền
 */
export async function autoSyncSubscriptionIfNeeded(familyCode: string, members: MemberProfile[] = [], selectedId?: string) {
  if (typeof window === 'undefined' || !isPushSupported()) return;
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const sub = await getExistingSubscription();
    if (!sub) return;

    // Only a user-triggered registration may replace a subscription after key rotation.
    const keyRes = await fetch('/api/v1/push');
    const keyData = await keyRes.json();
    if (!keyRes.ok || !keyData.success || !keyData.publicKey ||
        !subscriptionUsesKey(sub, urlBase64ToUint8Array(keyData.publicKey))) return;

    const member = resolveDeviceMember(members, selectedId ?? localStorage.getItem(DEVICE_MEMBER_KEY));

    await fetch('/api/v1/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'subscribe',
        subscription: sub.toJSON(),
        familyCode,
        memberName: member?.name || 'Thành viên',
        deviceName: isIosDevice() ? 'iPhone' : 'Web Device',
      }),
    });
  } catch (e) {
    // silent
  }
}

