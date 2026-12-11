// 첫 화면(/) 길이 재기(AD-1): 화면 크기마다 ① 페이지 전체 높이(px, 화면 몇 장) ② 학기 복도 구역이 차지하는 스크롤 길이 ③ 구역별 높이.
// 계산과 상관없는 화면 점검이라 npm test·CI에는 넣지 않는다. 결과 표는 docs/measure/landing-length-*.md.
//
// 사람이 다시 돌릴 명령(배포 빌드를 띄운 서버를 잰다):
//   npm run build && (npx next start -p 3100 &)
//   node --experimental-strip-types scripts/measure-landing-length.mts --base http://localhost:3100 --json docs/measure/landing-length-after.json
// PC는 코어 8개로 알려 저사양이 아닌 화면(움직임 허용)을 잰다. 휴대폰은 390×844.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from '@playwright/test';

const arg = (name: string, fallback = ''): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
};
const BASE = arg('base', 'http://localhost:3100');
const OUT = arg('json');

const SIZES = [
  { name: '1366×768', width: 1366, height: 768, mobile: false },
  { name: '1440×900', width: 1440, height: 900, mobile: false },
  { name: '1920×1080', width: 1920, height: 1080, mobile: false },
  { name: '390×844', width: 390, height: 844, mobile: true },
] as const;

interface Section {
  name: string;
  height: number;
}

async function measure(size: (typeof SIZES)[number]) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.mobile, hasTouch: size.mobile, deviceScaleFactor: 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => 8 });
    Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 8 });
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-landing]');
  // 아래 구역·조각을 모두 불러오게 맨 아래까지 천천히 내린다
  await page.evaluate(async () => {
    for (let i = 0; i < 400; i++) {
      window.scrollBy(0, 400);
      await new Promise((r) => setTimeout(r, 30));
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2 && i > 20) break;
    }
  });
  await page.waitForTimeout(1500);
  const result = await page.evaluate(() => {
    const name = (el: Element): string => {
      const labelled = el.getAttribute('aria-labelledby');
      if (labelled) return labelled.replace(/^landing-/, '');
      const scene = el.getAttribute('data-scene');
      if (scene) return scene;
      if (el.hasAttribute('data-landing-hero')) return 'hero';
      if (el.hasAttribute('data-trust-chips')) return 'trust-chips';
      const h = el.querySelector('h2, h3');
      const id = el.getAttribute('aria-labelledby') ?? h?.id;
      if (id) return id.replace(/^landing-/, '');
      return (el.textContent ?? '').trim().slice(0, 12) || el.tagName.toLowerCase();
    };
    const root = document.querySelector('[data-landing]')!;
    const sections: { name: string; height: number }[] = [];
    for (const el of [...root.children]) {
      const r = el.getBoundingClientRect();
      if (el.getAttribute('data-scene') === 'core') {
        for (const li of el.querySelectorAll('[data-core]')) sections.push({ name: `core:${li.getAttribute('data-core')}`, height: Math.round(li.getBoundingClientRect().height) });
        continue;
      }
      sections.push({ name: name(el), height: Math.round(r.height) });
    }
    const header = document.querySelector('header');
    const footer = document.querySelector('footer');
    if (header) sections.unshift({ name: 'header', height: Math.round(header.getBoundingClientRect().height) });
    if (footer) sections.push({ name: 'footer', height: Math.round(footer.getBoundingClientRect().height) });
    const corridor = document.querySelector('[data-scene="corridor"]');
    const total = document.documentElement.scrollHeight;
    return {
      total,
      screens: Math.round((total / window.innerHeight) * 100) / 100,
      corridor: corridor ? Math.round(corridor.getBoundingClientRect().height) : 0,
      sticky: [...document.querySelectorAll('[data-scene="corridor"] *')].some((e) => getComputedStyle(e).position === 'sticky'),
      sections,
    };
  });
  await browser.close();
  return { size: size.name, ...result } as { size: string; total: number; screens: number; corridor: number; sticky: boolean; sections: Section[] };
}

const out = [];
for (const s of SIZES) out.push(await measure(s));
console.log(JSON.stringify(out, null, 2));
if (OUT) {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify({ base: BASE, sizes: out }, null, 2)}\n`);
}
