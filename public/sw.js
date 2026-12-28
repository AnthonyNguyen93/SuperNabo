// SuperNaBo PWA Service Worker - Web Push & Background Sync for iOS / Android / Desktop
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(clients.claim());
});

// Nhận thông báo Push từ máy chủ (Hỗ trợ iOS 16.4+ PWA & Web Standards)
self.addEventListener('push', (event) => {
  let data = {
    title: 'SuperNaBo - Tài Chính Gia Đình',
    body: 'Có cập nhật tài chính mới từ gia đình!',
    icon: '/icon-192.png?v=neon2',
    badge: '/icon-192.png?v=neon2',
    tag: 'familyfin-tx',
    data: { url: '/' },
  };

  if (event.data) {
    try {
      const json = event.data.json();
      data = { ...data, ...json };
    } catch (e) {
      data.body = event.data.text() || data.body;
    }
  }

  const options = {
    body: data.body,
    icon: data.icon || '/icon-192.png?v=neon2',
    badge: data.badge || '/icon-192.png?v=neon2',
    vibrate: [200, 100, 200],
    tag: data.tag || `familyfin-${Date.now()}`,
    renotify: true,
    data: data.data || { url: '/' },
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

// Khi người dùng bấm vào thông báo trên màn hình khóa hoặc Notification Center
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientList) => {
      // Nếu đã có tab/app đang mở, focus vào đó
      for (const client of clientList) {
        if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
          if (event.notification.data?.bankIngest && 'navigate' in client) {
            const app = await client.navigate('/').catch(() => null);
            if (app) return app.focus();
          }
          return client.focus();
        }
      }
      // Nếu chưa mở, mở cửa sổ PWA mới
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
