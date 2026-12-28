import type { Metadata, Viewport } from 'next';
import './globals.css';
import { VisualViewportSync } from '@/components/ui/VisualViewportSync';

export const metadata: Metadata = {
  title: 'SuperNaBo - Tài Chính & Tiết Kiệm Thông Minh',
  description:
    'Hệ thống quản lý tài chính và tích lũy tiết kiệm thông minh SuperNaBo, tối ưu dòng tiền và bóc tách tự động giao dịch.',
  manifest: '/manifest.json?v=neon2',
  icons: {
    icon: [
      { url: '/icon-192.png?v=neon2', sizes: '192x192', type: 'image/png' },
      { url: '/favicon.png?v=neon2', sizes: '48x48', type: 'image/png' },
      { url: '/logo.svg?v=neon2', type: 'image/svg+xml' },
    ],
    apple: [
      { url: '/apple-touch-icon.png?v=neon2', sizes: '180x180', type: 'image/png' },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'SuperNaBo',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: '#172554',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <body className="antialiased min-h-screen bg-[#f1f5f9] dark:bg-[#080c14] text-slate-900 dark:text-slate-100">
        <VisualViewportSync />
        {children}
      </body>
    </html>
  );
}
