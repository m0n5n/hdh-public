// 글자 크기 단계를 바꾸기 전·후(D-023) "한 화면에 보이는 줄 수" 재기. 계산과 상관없는 화면 점검이라 npm test·CI에는 넣지 않는다.
// 줄 수: 스크롤 전 첫 화면에서 main 안에 보이는 글 줄(글자 상자의 세로 가운데가 4px 안에 있으면 같은 줄로 센다. 옆 칸의 글은 같은 줄).
// 함께 적는 것: 화면 전체 높이(px), main 첫 제목(h1)의 글자 크기.
//   npm run build && (npx next start -p 3100 &)
//   node --experimental-strip-types scripts/measure-type.mts --base http://localhost:3100 --json docs/measure/type-after.json [--shots <폴더>]
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { chromium } from '@playwright/test';

const arg = (name: string, fallback = ''): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
};
const BASE = arg('base', 'http://localhost:3100');
const OUT = arg('json');
const SHOTS = arg('shots');

const SCREENS = [
  { id: 'landing', name: '첫 화면', path: '/' },
  { id: 'home', name: '홈', path: '/#song' },
  { id: 'roadmap', name: '진로 로드맵', path: '/#song/roadmap' },
  { id: 'requirements', name: '졸업요건', path: '/#song/requirements' },
  { id: 'change', name: '트랙 바꾸면?', path: '/#song/change' },
] as const;
const SIZES = [
  { id: 'pc', viewport: { width: 1440, height: 900 }, isMobile: false },
  { id: 'mobile', viewport: { width: 375, height: 812 }, isMobile: true },
] as const;

const browser = await chromium.launch();
const rows: { screen: string; name: string; size: string; lines: number; height: number; h1: string }[] = [];
for (const size of SIZES) {
  for (const screen of SCREENS) {
    // 화면마다 새 방문(저장한 세션이 다음 화면에 남지 않게)
    const context = await browser.newContext({ viewport: size.viewport, isMobile: size.isMobile, hasTouch: size.isMobile, deviceScaleFactor: 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul', reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`${BASE}${screen.path}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('main');
    await page.waitForTimeout(2500);
    const r = await page.evaluate(() => {
      const main = document.querySelector('main')!;
      const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
      const ys: number[] = [];
      const range = document.createRange();
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.textContent?.trim()) continue;
        const el = n.parentElement!;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.opacity === '0' || el.closest('[aria-hidden="true"], .sr-only')) continue;
        range.selectNodeContents(n);
        for (const rect of range.getClientRects()) {
          if (rect.width < 1 || rect.height < 1) continue;
          const y = rect.top + rect.height / 2;
          if (y < 0 || y > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) continue;
          ys.push(y);
        }
      }
      ys.sort((a, b) => a - b);
      let lines = 0;
      let last = -100;
      for (const y of ys) {
        if (y - last > 4) lines++;
        last = y;
      }
      const h1 = main.querySelector('h1');
      return { lines, height: document.documentElement.scrollHeight, h1: h1 ? getComputedStyle(h1).fontSize : '' };
    });
    rows.push({ screen: screen.id, name: screen.name, size: size.id, ...r });
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, `${screen.id}-${size.id}.png`) });
    }
    await context.close();
  }
}
await browser.close();
console.table(rows);
if (OUT) {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify({ base: BASE, how: '스크롤 전 첫 화면에서 main 안에 보이는 글 줄 수(세로 가운데가 4px 안이면 같은 줄), 화면 전체 높이, 첫 h1 글자 크기. PC 1440×900 · 휴대폰 375×812, 체험 학생 송바름', rows }, null, 2)}\n`);
}
