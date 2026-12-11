// 첫 화면(/) 성능 측정(AA): ① Lighthouse(휴대폰: 느린 4G·CPU 4배 느림 / PC) ② 맨 위에서 맨 아래까지 천천히 스크롤하며 긴 작업(50ms 초과) 세기.
// 계산과 상관없는 화면 점검이라 npm test·CI에는 넣지 않는다. 결과는 docs/measure/landing-*.json, 표는 docs/measure/landing-before.md·landing-after.md.
//
// 사람이 다시 돌릴 명령(배포 빌드를 새로 만들어 띄운 서버를 잰다. 예전에 띄운 서버를 재지 않게 주의: docs/judging-checklist.md):
//   npm run build && (npx next start -p 3100 &)
//   node --experimental-strip-types scripts/measure-landing.mts --base http://localhost:3100 --json docs/measure/landing-after.json
// Lighthouse는 저장소 의존성이 아니다. 없으면 스크롤 측정만 한다. 넣으려면 저장소 밖 폴더에 npm i lighthouse 뒤 --lighthouse <그 폴더>/node_modules/.bin/lighthouse
// 선택: --runs 3(Lighthouse 반복, 가운데 값), --chrome <크롬 실행 파일>(기본 Playwright Chromium)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { chromium } from '@playwright/test';

const arg = (name: string, fallback = ''): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
};
const BASE = arg('base', 'http://localhost:3100');
const OUT = arg('json');
const RUNS = Number(arg('runs', '3'));
const LIGHTHOUSE = arg('lighthouse');
const CHROME = arg('chrome', chromium.executablePath());

interface LighthouseResult {
  performance: number;
  accessibility: number;
  /** ms */
  tbt: number;
  cls: number;
  /** ms */
  lcp: number;
  /** 반복마다의 성능 점수(가운데 값을 고른 근거) */
  runs: number[];
}

interface ScrollResult {
  /** 50ms 넘는 작업 수 */
  over50: number;
  /** 100ms 넘는 작업 수 */
  over100: number;
  /** 가장 긴 작업(ms) */
  longest: number;
  /** 스크롤한 길이(px) */
  height: number;
  /** 스크롤에 걸린 시간(ms) */
  duration: number;
}

function lighthouse(form: 'mobile' | 'desktop'): LighthouseResult | null {
  if (!LIGHTHOUSE || !existsSync(LIGHTHOUSE)) return null;
  const dir = mkdtempSync(join(tmpdir(), 'hdh-lh-'));
  const results = [];
  for (let i = 0; i < RUNS; i++) {
    const file = join(dir, `${form}-${i}.json`);
    execFileSync(
      LIGHTHOUSE,
      [`${BASE}/`, '--quiet', '--output=json', `--output-path=${file}`, '--only-categories=performance,accessibility', '--chrome-flags=--headless=new --no-sandbox --disable-dev-shm-usage', ...(form === 'desktop' ? ['--preset=desktop'] : [])],
      { env: { ...process.env, CHROME_PATH: CHROME }, stdio: ['ignore', 'ignore', 'inherit'] },
    );
    const r = JSON.parse(readFileSync(file, 'utf8'));
    results.push({
      performance: Math.round(r.categories.performance.score * 100),
      accessibility: Math.round(r.categories.accessibility.score * 100),
      tbt: Math.round(r.audits['total-blocking-time'].numericValue),
      cls: Math.round(r.audits['cumulative-layout-shift'].numericValue * 1000) / 1000,
      lcp: Math.round(r.audits['largest-contentful-paint'].numericValue),
    });
  }
  const sorted = [...results].sort((a, b) => a.performance - b.performance);
  return { ...sorted[Math.floor(sorted.length / 2)], runs: results.map((r) => r.performance) };
}

/** 맨 위에서 맨 아래까지 천천히(한 번에 60px, 프레임마다) 스크롤하며 긴 작업을 센다. 휴대폰은 CPU 4배 느리게 */
async function scroll(form: 'mobile' | 'desktop'): Promise<ScrollResult> {
  const browser = await chromium.launch();
  const context = await browser.newContext(form === 'mobile' ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  // 재는 기계의 코어 수와 상관없이 같은 화면을 재게 한다: PC는 원근 복도(저사양 아님), 휴대폰은 저사양(위아래 카드 묶음)
  await context.addInitScript((cores) => {
    Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => cores });
    Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => cores });
  }, form === 'mobile' ? 4 : 8);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  if (form === 'mobile') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-landing]');
  await page.waitForTimeout(1500);
  const result = await page.evaluate(async () => {
    const tasks: number[] = [];
    const po = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) tasks.push(e.duration);
    });
    po.observe({ entryTypes: ['longtask'] });
    const start = performance.now();
    // 높이는 스크롤하는 동안 늘 수 있다(조각을 보일 때 불러온다): 매번 다시 읽는다
    await new Promise<void>((done) => {
      let stuck = 0;
      const step = () => {
        const before = window.scrollY;
        window.scrollBy(0, 60);
        const end = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
        stuck = window.scrollY === before ? stuck + 1 : 0;
        if (end && stuck > 30) return done();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    await new Promise((r) => setTimeout(r, 500));
    po.disconnect();
    return { tasks, height: document.documentElement.scrollHeight, duration: Math.round(performance.now() - start) };
  });
  await browser.close();
  return {
    over50: result.tasks.filter((t) => t > 50).length,
    over100: result.tasks.filter((t) => t > 100).length,
    longest: Math.round(Math.max(0, ...result.tasks)),
    height: result.height,
    duration: result.duration,
  };
}

const out = {
  base: BASE,
  how: 'Lighthouse 휴대폰(기본: 느린 4G·CPU 4배 느림 흉내)·PC(--preset=desktop), 반복 가운데 값. 스크롤: Playwright Chromium, 프레임마다 60px, longtask 관찰(휴대폰 375×812 CPU 4배 느림·코어 4개로 알림, PC 1440×900·코어 8개로 알림: 원근 복도). Lighthouse는 재는 기계의 코어 수를 그대로 쓴다(4개 이하면 PC도 저사양 화면)',
  lighthouse: { mobile: lighthouse('mobile'), desktop: lighthouse('desktop') },
  scroll: { mobile: await scroll('mobile'), desktop: await scroll('desktop') },
};
console.log(JSON.stringify(out, null, 2));
if (OUT) {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
}
