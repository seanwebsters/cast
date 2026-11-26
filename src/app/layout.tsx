import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'CAST', template: '%s · CAST' },
  description: 'CAST: the operating system for imagination. Creative intelligence and production infrastructure for entertainment companies.',
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: '#090A0D', width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get('cast_theme')?.value === 'light' ? 'light' : 'dark';
  return (
    <html lang="en-GB" className={`${theme} ${GeistSans.variable} ${GeistMono.variable}`} style={{ ['--font-sans' as any]: 'var(--font-geist-sans)', ['--font-mono' as any]: 'var(--font-geist-mono)' }}>
      <body>{children}</body>
    </html>
  );
}
