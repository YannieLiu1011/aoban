import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '澳伴 · 懂你的澳门旅行搭子',
  description: '知乎黑客松 S3 · 城市伴游：用知乎真实游客经验排澳门行程，旅途中告诉你下一站去哪，晚上提醒你走主街。',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [{ url: '/icons/logo.svg', type: 'image/svg+xml' }, { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
  appleWebApp: { capable: true, title: '澳伴', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#1B4FA0',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
