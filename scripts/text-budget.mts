// 글자 수 재기(AC-3): npm run text-budget
// 주요 화면 10개를 체험 학생 #song으로 PC(1440×900)·휴대폰(390×844)에서 열어 화면에 보이는 글을 센다.
//   ① 전체 글자 수(본문 main 안, 공백 빼고) ② 첫 화면 글자 수(스크롤하지 않고 보이는 것, 머리·탭 포함)
//   ③ 20자 넘는 문장 수(본문. 가운뎃점으로 이은 낱말 줄은 낱말마다 따로 센다) ④ 버튼·링크 수(본문)
// 화면 낭독기용 글자(sr-only)와 숨긴 것(접힌 내용·닫힌 시트)은 세지 않는다. 움직임 줄이기로 열어 스크롤해야 나타나는 구역도 처음부터 센다.
//
//   npm run build && npm run text-budget                       docs/measure/text-after.md(+ .json)를 다시 만든다
//   npm run text-budget -- --out docs/measure/text-before.md   다른 파일로
//   npm run text-budget -- --compare docs/measure/text-before.json   전·후 표를 함께 적는다
//   npm run text-budget -- --check                             목표의 120%를 넘는 화면을 경고로 찍는다(실패로 만들지 않는다, CI용)
// 선택: --base http://localhost:3300(이미 떠 있는 서버) --port 3300 --student song
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium, type Page } from '@playwright/test';

const args = process.argv.slice(2);
const take = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const flag = (name: string): boolean => args.includes(`--${name}`);

const port = take('port', '3300');
const base = take('base', `http://localhost:${port}`);
const student = take('student', 'song');
const out = take('out', 'docs/measure/text-after.md');
const comparePath = take('compare', '');
const check = flag('check');

/** 목표(AC-3): 첫 화면 PC 250자·휴대폰 150자, 20자 넘는 문장은 화면당 2개까지 */
export const TARGET = { first: { pc: 250, mobile: 150 }, long: 2, warnAt: 1.2 } as const;

interface Screen {
  id: string;
  name: string;
  path: string;
  /** 로그인하지 않고 여는 화면 */
  guest?: boolean;
  /** 다른 화면 안으로 합쳐진 화면은 그 구역만 센다(AK-1: 이수 현황 → 졸업요건 아래 펼침). 첫 화면 글자는 그대로 화면 전체 */
  scope?: string;
}
export const SCREENS: readonly Screen[] = [
  { id: 'home', name: '홈', path: '/' },
  { id: 'roadmap', name: '로드맵', path: '/roadmap' },
  { id: 'requirements', name: '졸업요건', path: '/status?tab=requirements' },
  { id: 'status', name: '이수 현황(졸업요건 아래 펼침)', path: '/status', scope: '[data-status-fold]' },
  { id: 'navigate', name: '졸업 내비', path: '/navigate' },
  { id: 'change', name: '트랙 바꾸면?', path: '/change' },
  { id: 'activities', name: '비교과', path: '/activities' },
  { id: 'consult', name: '상담', path: '/consult' },
  // AK-1: 사용 가이드(/guide)는 사용법 한 장으로 넘어간다. 전·후 비교를 위해 id는 그대로 둔다
  { id: 'guide', name: '사용법(옛 가이드 첫 화면)', path: '/how-to-use' },
  { id: 'landing', name: '로그인 전 첫 화면', path: '/', guest: true },
];
const VIEWS = [
  { id: 'pc', name: 'PC', width: 1440, height: 900 },
  { id: 'mobile', name: '휴대폰', width: 390, height: 844 },
] as const;
type ViewId = (typeof VIEWS)[number]['id'];

export interface Count {
  /** 본문 전체 글자 수 */
  total: number;
  /** 첫 화면(스크롤 전)에 보이는 글자 수 */
  first: number;
  /** 20자 넘는 문장 수 */
  long: number;
  /** 버튼·링크 수 */
  controls: number;
  /** 20자 넘는 문장(긴 순, 앞 8개) */
  longest: string[];
}
type Result = Record<string, Record<ViewId, Count>>;

/** 화면 안에서 센다. 브라우저에서 돌므로 바깥 값을 쓰지 않는다 */
async function measure(page: Page, scope?: string): Promise<Count> {
  return page.evaluate((scope) => {
    const vh = window.innerHeight;
    const strip = (s: string) => s.replace(/\s+/g, '');
    const shown = (el: Element): boolean => {
      for (let e: Element | null = el; e && e !== document.documentElement; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
        if (e.hasAttribute('hidden') || e.getAttribute('aria-hidden') === 'true') return false;
        // 화면 낭독기용 글자(1px로 잘라 둔 것)
        const r = e.getBoundingClientRect();
        if (cs.position === 'absolute' && r.width <= 1 && r.height <= 1) return false;
      }
      return true;
    };
    const blockOf = (el: Element): Element => {
      let e: Element | null = el;
      while (e && getComputedStyle(e).display.startsWith('inline')) e = e.parentElement;
      return e ?? el;
    };
    const main = (scope && document.querySelector(scope)) || document.querySelector('main') || document.body;
    let total = 0;
    let first = 0;
    const blocks = new Map<Element, string>();
    const walk = (root: Element, inMain: boolean) => {
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const text = n.textContent ?? '';
        const len = strip(text).length;
        const parent = n.parentElement;
        // 닫힌 고르기 상자(select)의 선택지는 화면에 보이지 않는다
        if (!len || !parent || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'OPTION', 'OPTGROUP', 'SELECT'].includes(parent.tagName) || !shown(parent)) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        const r = range.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        const here = main.contains(n);
        if (inMain && here) {
          total += len;
          const b = blockOf(parent);
          blocks.set(b, `${blocks.get(b) ?? ''}${text}`);
        }
        if (!inMain && r.top < vh && r.bottom > 0 && r.left < window.innerWidth && r.right > 0) first += len;
      }
    };
    walk(main, true);
    walk(document.body, false);
    const sentences: string[] = [];
    for (const text of blocks.values())
      // 문장 = 마침표·물음표·줄바꿈으로 끊은 것. 가운뎃점으로 이은 낱말 줄("좋아요 4 · 살펴봐요 2")은 낱말마다 따로 본다
      for (const piece of text.split(/(?<=[.?!])\s+|\n+|\s+·\s+/)) {
        const s = piece.replace(/\s+/g, ' ').trim();
        if (strip(s).length > 20) sentences.push(s);
      }
    sentences.sort((a, b) => strip(b).length - strip(a).length);
    let controls = 0;
    for (const el of main.querySelectorAll('a[href], button, [role="button"], [role="switch"], [role="tab"], summary')) if (shown(el) && el.getBoundingClientRect().width > 0) controls++;
    return { total, first, long: sentences.length, controls, longest: sentences.slice(0, 8) };
  }, scope);
}

const up = async (): Promise<boolean> => {
  try {
    return (await fetch(base, { signal: AbortSignal.timeout(2000) })).ok;
  } catch {
    return false;
  }
};

async function run(): Promise<Result> {
  const browser = await chromium.launch();
  const result: Result = {};
  try {
    for (const view of VIEWS) {
      for (const guest of [false, true]) {
        const context = await browser.newContext({ viewport: { width: view.width, height: view.height }, reducedMotion: 'reduce' });
        await context.addInitScript(() => {
          try {
            // 첫 방문 로고·"어디부터 볼까요?"·설치 안내는 재지 않는다(한 번만 뜨는 것)
            localStorage.setItem('hdh-intro-seen', '1');
            localStorage.setItem('hdh-where-first', '1');
            localStorage.setItem('hdh-install-hint', '1');
          } catch {
            // 저장이 막힌 브라우저
          }
        });
        const page = await context.newPage();
        if (!guest) {
          await page.goto(`${base}/#${student}`);
          await page.locator('main').first().waitFor();
          await page.waitForFunction(() => location.hash === '');
        }
        for (const s of SCREENS.filter((x) => !!x.guest === guest)) {
          await page.goto(`${base}${s.path}`);
          await page.locator('main').first().waitFor();
          await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
          // 주소로 열면 시트가 함께 열리는 화면은 닫고 잰다
          if ((await page.getByRole('dialog').count()) > 0) await page.keyboard.press('Escape');
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.waitForTimeout(600);
          (result[s.id] ??= {} as Record<ViewId, Count>)[view.id] = await measure(page, s.scope);
        }
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  return result;
}

const pct = (before: number, after: number): string => (before === 0 ? '-' : `${after <= before ? '−' : '+'}${Math.abs(Math.round(((after - before) / before) * 100))}%`);

function report(now: Result, before: Result | null): string {
  const lines: string[] = [];
  lines.push(`# 화면 글자 수${before ? ' 전·후' : ''}`);
  lines.push('');
  lines.push(`\`npm run text-budget\`(\`scripts/text-budget.mts\`)가 만든 표다. 체험 학생 #${student}, PC 1440×900 · 휴대폰 390×844, 배포 빌드. 손으로 고치지 않는다.`);
  lines.push('');
  lines.push('세는 법: 전체 = 본문(main)에 보이는 글자(공백 빼고) · 첫 화면 = 스크롤하지 않고 보이는 글자(머리·탭 포함) · 긴 문장 = 본문에서 20자 넘는 문장(가운뎃점으로 이은 줄은 낱말마다 따로) · 버튼·링크 = 본문의 누를 것. 화면 낭독기용 글자와 접힌 내용은 세지 않는다.');
  lines.push('');
  lines.push(`목표: 첫 화면 PC ${TARGET.first.pc}자 · 휴대폰 ${TARGET.first.mobile}자 안, 긴 문장 화면당 ${TARGET.long}개 안${before ? ', 전체 40% 넘게 줄이기' : ''}.`);
  for (const view of VIEWS) {
    lines.push('');
    lines.push(`## ${view.name}(${view.width}×${view.height})`);
    lines.push('');
    if (before) {
      lines.push('| 화면 | 전체 전 | 전체 후 | 줄어든 비율 | 첫 화면 전 | 첫 화면 후 | 긴 문장 전 | 긴 문장 후 | 버튼·링크 전 | 버튼·링크 후 |');
      lines.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
    } else {
      lines.push('| 화면 | 전체 | 첫 화면 | 긴 문장 | 버튼·링크 |');
      lines.push('|---|---:|---:|---:|---:|');
    }
    for (const s of SCREENS) {
      const a = now[s.id]?.[view.id];
      if (!a) continue;
      const b = before?.[s.id]?.[view.id];
      if (before && b) lines.push(`| ${s.name} | ${b.total} | ${a.total} | ${pct(b.total, a.total)} | ${b.first} | ${a.first} | ${b.long} | ${a.long} | ${b.controls} | ${a.controls} |`);
      else lines.push(`| ${s.name} | ${a.total} | ${a.first} | ${a.long} | ${a.controls} |`);
    }
  }
  lines.push('');
  lines.push('## 남은 긴 문장(PC, 화면마다 긴 순 3개)');
  lines.push('');
  for (const s of SCREENS) {
    const a = now[s.id]?.pc;
    if (!a || a.longest.length === 0) continue;
    lines.push(`- ${s.name}: ${a.longest.slice(0, 3).map((x) => `"${x.length > 60 ? `${x.slice(0, 60)}…` : x}"`).join(' · ')}`);
  }
  lines.push('');
  return lines.join('\n');
}

/** 목표의 120%를 넘는 곳(경고) */
export function overBudget(now: Result): string[] {
  const warn: string[] = [];
  for (const s of SCREENS)
    for (const view of VIEWS) {
      const a = now[s.id]?.[view.id];
      if (!a) continue;
      const limit = Math.round(TARGET.first[view.id] * TARGET.warnAt);
      if (a.first > limit) warn.push(`${s.name}(${view.name}): 첫 화면 ${a.first}자 > ${limit}자(목표 ${TARGET.first[view.id]}자의 120%)`);
      const longLimit = Math.ceil(TARGET.long * TARGET.warnAt);
      if (a.long > longLimit) warn.push(`${s.name}(${view.name}): 20자 넘는 문장 ${a.long}개 > ${longLimit}개`);
    }
  return warn;
}

let server: ChildProcess | null = null;
if (!(await up())) {
  if (!existsSync('.next/BUILD_ID')) {
    console.error('배포 빌드가 없어요. 먼저 npm run build를 돌려 주세요.');
    process.exit(1);
  }
  server = spawn('npx', ['next', 'start', '-p', new URL(base).port || port], { stdio: 'ignore' });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 1000));
}
try {
  const now = await run();
  const before = comparePath && existsSync(comparePath) ? (JSON.parse(readFileSync(comparePath, 'utf8')) as Result) : null;
  if (check) {
    const warn = overBudget(now);
    // GitHub Actions에서는 경고 줄로 보인다. 실패로 만들지 않는다(글은 사람이 보고 줄인다)
    for (const w of warn) console.log(`::warning title=text-budget::${w}`);
    console.log(warn.length ? `글자 수 목표의 120%를 넘는 곳 ${warn.length}개` : '글자 수: 모든 화면이 목표의 120% 안이에요');
  } else {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, report(now, before));
    writeFileSync(out.replace(/\.md$/, '.json'), `${JSON.stringify(now, null, 2)}\n`);
    console.log(`${out} 을 만들었어요`);
  }
} finally {
  server?.kill();
}
