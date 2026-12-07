import './globals.css';
import './premium.css';
import type { Metadata, Viewport } from 'next';
import { SessionProvider } from '@/lib/session';

export const metadata: Metadata = { title: 'ระบบจัดการโครงการ งบประมาณ และสถานที่' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#f5f5f7' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <head><link rel="preload" href="/fonts/noto-sans-thai-thai.woff2" as="font" type="font/woff2" crossOrigin="" /></head>
      <body><SessionProvider>{children}</SessionProvider></body>
    </html>
  );
}
