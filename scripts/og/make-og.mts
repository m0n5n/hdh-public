// 공유 미리보기 그림(src/app/opengraph-image.png, 1200×630) 만들기(AF-4). 개인정보 · 학생 값 없이 서비스 이름과 한 줄만.
// 로고는 저장소의 HDH 아이콘(public/icons/icon.svg), 글꼴은 저장소의 Pretendard(public/fonts). 학교 로고는 쓰지 않는다.
// 실행: npm run build 뒤 next start(3100)가 떠 있을 때 node --experimental-strip-types scripts/og/make-og.mts (글꼴 파일을 그 서버에서 받는다)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const root = join(import.meta.dirname, '..', '..');
const icon = readFileSync(join(root, 'public/icons/icon.svg'), 'utf8');
const base = process.env.OG_BASE ?? 'http://localhost:3100';
// 앱과 같은 글꼴 조각(src/styles/fonts.css)의 주소를 그 서버 주소로
const fonts = readFileSync(join(root, 'src/styles/fonts.css'), 'utf8').replace(/url\((['"]?)\/fonts\//g, `url($1${base}/fonts/`);
const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${fonts}
body{margin:0;width:1200px;height:630px;background:#FFFFFF;font-family:"Pretendard Variable","Noto Sans KR",sans-serif;color:#121A2C;display:flex;flex-direction:column;justify-content:center;padding:0 96px;box-sizing:border-box}
.logo{display:flex;align-items:center;gap:20px}.logo svg{width:88px;height:88px}.name{font-size:56px;font-weight:800;letter-spacing:-0.02em}
h1{font-size:64px;line-height:1.2;font-weight:800;letter-spacing:-0.03em;margin:48px 0 20px}
p{font-size:30px;color:#4A5468;margin:0}.bar{position:absolute;left:0;right:0;bottom:0;height:16px;background:#2342A8}
</style></head><body><div class="logo">${icon}<span class="name">HDH</span></div>
<h1>졸업까지 남은 것과<br>지금 할 일을 한 장에</h1><p>트랙도, 비교과도, 졸업요건도 이 서비스 하나로 · 한성대 재학생용</p><div class="bar"></div></body></html>`;
{
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await p.setContent(html, { waitUntil: 'networkidle' });
  await p.screenshot({ path: join(root, 'src/app/opengraph-image.png') });
  await b.close();
}
