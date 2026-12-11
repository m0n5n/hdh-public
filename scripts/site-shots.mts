// 홈페이지형 틀(D-017) 전·후 스크린숏: 학생 × 화면 × 폭마다 맨 위 한 화면(PC 높이 900, 휴대폰 812)을 찍는다.
// 계산과 상관없는 화면 점검이라 npm test에는 넣지 않는다. 브라우저는 설치된 Playwright Chromium(내려받지 않음).
//   npm run build && (npx next start -p 3300 &)
//   node --experimental-strip-types scripts/site-shots.mts --base http://localhost:3300 --out design/screens/D-017/R-1 --prefix after
// 선택: --students none,song,kim,park(none은 로그인 전 첫 화면)  --screens home,roadmap,status  --widths 1440,1024,375  --full(전체 길이)
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const base = arg('base', 'http://localhost:3300');
const out = arg('out', 'design/screens/D-017');
const prefix = arg('prefix', 'after');
const students = arg('students', 'song').split(',');
const screens = arg('screens', 'home,roadmap').split(',');
const widths = arg('widths', '1440,1024,375').split(',').map(Number);
const full = process.argv.includes('--full');

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const width of widths) {
  const phone = width < 768;
  const ctx = await browser.newContext({ viewport: { width, height: phone ? 812 : 900 }, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('hdh-intro-seen', '1');
      localStorage.setItem('hdh-install-hint', '1');
      // 로그인 뒤 처음이에요 안내(T-2)는 찍지 않는다(본문을 가림). 안내를 찍으려면 --guide
      if (!(window as unknown as { __guide?: boolean }).__guide) localStorage.setItem('hdh-guide-seen', '1');
    } catch {
      // 저장이 막힌 브라우저
    }
  });
  for (const s of students) {
    for (const screen of screens) {
      const page = await ctx.newPage();
      // none: 로그인 전 첫 화면(주소에 학생 없음)
      await page.goto(s === 'none' ? `${base}/${screen === 'home' ? '' : screen}` : `${base}/#${s}${screen === 'home' ? '' : `/${screen}`}`);
      await page.locator('main').first().waitFor();
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(800);
      const file = join(out, `${prefix}-${s}-${screen}-${width}.png`);
      await page.screenshot({ path: file, fullPage: full });
      console.log(file);
      await page.close();
    }
  }
  await ctx.close();
}
await browser.close();
