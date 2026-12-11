import type { Metadata, Viewport } from 'next';
import { DemoShell } from '@/features/demo/Shell';
import { siteBasis } from '@/features/demo/siteBasis.server';
import tokens from '../../design/tokens.json';
import './globals.css';

export const metadata: Metadata = {
  title: 'HDH · Hansung Direction Helper',
  description: '트랙도, 비교과도, 졸업요건도 이 서비스 하나로',
  applicationName: 'HDH',
  appleWebApp: { capable: true, title: 'HDH', statusBarStyle: 'default' },
  // 공유 미리보기(AF-4): 그림은 src/app/opengraph-image.png(scripts/og/make-og.mts, 개인정보 없음). 화면마다 같은 그림 · 같은 글
  openGraph: { type: 'website', siteName: 'HDH', locale: 'ko_KR', title: 'HDH · Hansung Direction Helper', description: '트랙도, 비교과도, 졸업요건도 이 서비스 하나로' },
  twitter: { card: 'summary_large_image', title: 'HDH · Hansung Direction Helper', description: '트랙도, 비교과도, 졸업요건도 이 서비스 하나로' },
  icons: { icon: [{ url: '/favicon.ico', sizes: '48x48' }, { url: '/icons/icon.svg', type: 'image/svg+xml' }], apple: '/icons/icon-180.png' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: tokens.color.deep.value };

// 글꼴(Pretendard, Wanted Sans)은 저장소의 파일을 쓴다(src/styles/fonts.css, D-011). CDN을 부르지 않는다.
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body>
        <DemoShell basis={siteBasis()}>{children}</DemoShell>
      </body>
    </html>
  );
}
