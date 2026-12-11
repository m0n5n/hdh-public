// 휴대폰 성능 측정(AF-1): 페이지마다 Lighthouse 휴대폰 기본 프리셋(느린 4G · CPU 4배 느리게)을 N번 돌려 가운데 값을 적는다.
// 로그인 전(처음 방문자)과 체험 학생 로그인 상태(브라우저 저장소에 세션을 넣고 --disable-storage-reset)를 함께 잰다.
// 계산과 상관없는 점검이라 npm test · CI에는 넣지 않는다. 결과 표는 docs/measure/mobile-perf-*.md.
//
// 사람이 다시 돌릴 명령(배포 빌드를 새로 만들어 띄운 서버를 잰다):
//   npm run build && (npx next start -p 3100 &)
//   node --experimental-strip-types scripts/measure-mobile.mts --base http://localhost:3100 --lighthouse <폴더>/node_modules/.bin/lighthouse --json docs/measure/mobile-perf-after.json
// Lighthouse는 저장소 의존성이 아니다(저장소 밖 폴더에 npm i lighthouse@12). 선택: --runs 3, --only /roadmap(쉼표로 여러 개)
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const arg = (name: string, fallback = ''): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
};
const BASE = arg('base', 'http://localhost:3100');
const OUT = arg('json');
const RUNS = Number(arg('runs', '3'));
const LIGHTHOUSE = arg('lighthouse');
const ONLY = arg('only')
  .split(',')
  .filter(Boolean);
/** 로그인 상태로 잴 체험 학생(첫 화면 체험 학생과 같은 사람) */
const STUDENT = arg('student', 'song');

interface Page {
  id: string;
  path: string;
  signedIn: boolean;
}
const PAGES: Page[] = [
  { id: '/ (처음 방문자)', path: '/', signedIn: false },
  { id: '/ (체험 학생)', path: '/', signedIn: true },
  { id: '/about', path: '/about', signedIn: false },
  { id: '/guide', path: '/guide', signedIn: false },
  { id: '/roadmap', path: '/roadmap', signedIn: true },
  { id: '/status?tab=requirements', path: '/status?tab=requirements', signedIn: true },
  { id: '/activities', path: '/activities', signedIn: true },
  { id: '/consult', path: '/consult', signedIn: true },
].filter((p) => ONLY.length === 0 || ONLY.includes(p.path) || ONLY.includes(p.id));

interface Run {
  performance: number;
  lcp: number;
  tbt: number;
  cls: number;
  /** 처음 받는 JS · CSS · 글꼴(전송 크기, gzip) 바이트 */
  js: number;
  css: number;
  font: number;
  requests: number;
}

async function withChrome<T>(fn: (port: number) => Promise<T>): Promise<T> {
  const port = 9300 + Math.floor(Math.random() * 500);
  const userDir = mkdtempSync(join(tmpdir(), 'hdh-mm-'));
  const proc = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, 'about:blank'], { stdio: 'ignore' });
  try {
    for (let i = 0; i < 50; i++) {
      try {
        await fetch(`http://127.0.0.1:${port}/json/version`);
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    return await fn(port);
  } finally {
    proc.kill();
  }
}

/** 로그인 상태: 같은 크롬에 붙어 저장소에 체험 세션을 넣는다 */
async function signIn(port: number) {
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  await page.goto(`${BASE}/version`);
  await page.evaluate((s) => {
    localStorage.setItem('hdh-demo-v1', JSON.stringify({ roadmaps: {}, events: [], session: { studentId: s, signedIn: true, role: 'student' }, seedVersion: 2 }));
    localStorage.setItem('hdh-intro-seen', '1');
  }, STUDENT);
  await page.close();
  await browser.close();
}

function lighthouseOnce(port: number, url: string, file: string): Run {
  execFileSync(LIGHTHOUSE, [url, `--port=${port}`, '--disable-storage-reset', '--quiet', '--output=json', `--output-path=${file}`, '--only-categories=performance'], { stdio: ['ignore', 'ignore', 'inherit'] });
  const r = JSON.parse(readFileSync(file, 'utf8'));
  const items: { resourceType: string; transferSize: number }[] = r.audits['network-requests'].details.items;
  const sum = (t: string) => items.filter((i) => i.resourceType === t).reduce((s, i) => s + (i.transferSize ?? 0), 0);
  return {
    performance: Math.round(r.categories.performance.score * 100),
    lcp: Math.round(r.audits['largest-contentful-paint'].numericValue),
    tbt: Math.round(r.audits['total-blocking-time'].numericValue),
    cls: Math.round(r.audits['cumulative-layout-shift'].numericValue * 1000) / 1000,
    js: sum('Script'),
    css: sum('Stylesheet'),
    font: sum('Font'),
    requests: items.length,
  };
}

async function measure(page: Page) {
  const dir = mkdtempSync(join(tmpdir(), 'hdh-lh-'));
  const runs: Run[] = [];
  for (let i = 0; i < RUNS; i++) {
    // 매번 새 크롬(캐시 없이 처음 방문)
    runs.push(
      await withChrome(async (port) => {
        if (page.signedIn) await signIn(port);
        return lighthouseOnce(port, `${BASE}${page.path}`, join(dir, `${i}.json`));
      }),
    );
  }
  const sorted = [...runs].sort((a, b) => a.performance - b.performance);
  return { ...sorted[Math.floor(sorted.length / 2)], runs: runs.map((r) => r.performance) };
}

if (!LIGHTHOUSE) {
  console.error('--lighthouse <lighthouse 실행 파일>이 필요해요');
  process.exit(1);
}
const out: Record<string, Awaited<ReturnType<typeof measure>>> = {};
for (const p of PAGES) {
  out[p.id] = await measure(p);
  const r = out[p.id];
  console.log(`${p.id}\t성능 ${r.performance} (${r.runs.join('·')})\tLCP ${r.lcp}\tTBT ${r.tbt}\tCLS ${r.cls}\tJS ${(r.js / 1024).toFixed(0)}KB\tCSS ${(r.css / 1024).toFixed(0)}KB\t글꼴 ${(r.font / 1024).toFixed(0)}KB\t요청 ${r.requests}`);
}
if (OUT) writeFileSync(OUT, JSON.stringify({ base: BASE, runs: RUNS, measuredAt: new Date().toISOString(), pages: out }, null, 2) + '\n');
