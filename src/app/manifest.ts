// 앱처럼 쓰기(M-6): 웹 앱 manifest. 이름 HDH, 아이콘은 저장소 로고(design/logo/hdh_symbol.svg)로 만든 여러 크기(public/icons),
// 색은 디자인 기준값(design/tokens.json)에서 읽는다.
import type { MetadataRoute } from 'next';
import tokens from '../../design/tokens.json';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'HDH · Hansung Direction Helper',
    short_name: 'HDH',
    description: '트랙도, 비교과도, 졸업요건도 이 서비스 하나로',
    lang: 'ko',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: tokens.color.page.value,
    theme_color: tokens.color.deep.value,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  };
}
