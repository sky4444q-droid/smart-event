import './globals.css';
import type { Metadata, Viewport } from 'next';
import { SessionProvider } from '@/lib/session';

export const metadata: Metadata = { title: 'ระบบจัดการโครงการ งบประมาณ และสถานที่' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#10353c' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Anuphan:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body><SessionProvider>{children}</SessionProvider></body>
    </html>
  );
}
