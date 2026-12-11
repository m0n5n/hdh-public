// 화면 자동 점검: src/app의 모든 화면(page.tsx)을 체험 학생 8명 × PC(1440)·휴대폰(375)으로 열어
// 콘솔 오류·페이지 오류, 빈 화면(오류 화면 포함), 요청한 화면에 닿지 못함, 깨진 링크, 가로 넘침을 보고 스크린숏을 남긴다.
// 화면 id가 있는 화면(src/features/demo/screens.ts SCREEN_IDS)은 바로가기(/#학생/화면)로, 없는 화면(예: /design-gallery)은 학생으로 들어간 뒤 주소로 연다.
// 계산과 상관없는 화면 점검이라 npm test에는 넣지 않는다. 스크린숏과 runs.json은 screen-check-output/(.gitignore, 커밋 안 함)에 둔다.
// test-results/는 Playwright가 실행할 때마다 비우므로 쓰지 않는다.
//   npm run build && (npx next start -p 3300 &)
//   node --experimental-strip-types scripts/screen-check.mts --base http://localhost:3300
// 선택: --students song,kim  --screens home,roadmap  --widths 1440,375  --out screen-check-output  --md docs/screen-check.md
//       --external(바깥 링크도 한 번씩 열어 봄, 기본은 안 함)  --reuse(브라우저 점검을 다시 하지 않고 out/runs.json으로 표만 다시 만듦.
//       고른 학생·폭·화면으로 저장 결과를 거르고, --external이 없으면 저장된 바깥 링크 결과를 쓴다. runs.json은 덮어쓰지 않는다)
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser } from '@playwright/test';

/** 화면 id 목록: src/features/demo/screens.ts의 SCREEN_IDS를 글자 그대로 읽는다(스크립트가 .ts를 가져오면 npm run typecheck가 막는다) */
const SCREEN_IDS: string[] = [...(readFileSync('src/features/demo/screens.ts', 'utf8').match(/SCREEN_IDS = \[([\s\S]*?)\] as const/)?.[1] ?? '').matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
type ScreenId = string;

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const base = arg('base', 'http://localhost:3300');
const out = arg('out', 'screen-check-output');
const md = arg('md', '');
const students = arg('students', 'lee,park,kim,han,choi,song,oh,lim').split(',');
const widths = arg('widths', '1440,375').split(',').map(Number);
const external = process.argv.includes('--external');
const reuse = process.argv.includes('--reuse');

/** 이만큼보다 본문 글자가 적으면 "내용 거의 없음" */
const THIN = 120;
/** 글자가 적은 것이 정상인 화면과 그 까닭(2026-11-30 스크린숏으로 확인). 판정은 그대로 "내용 거의 없음"이고 까닭만 붙인다 */
const EXPECTED_THIN: Record<string, string> = {
  plan: '묶음 허브(메뉴 목록 화면)',
  check: '묶음 허브(메뉴 목록 화면)',
  act: '묶음 허브(남은 비교과 + 메뉴 목록)',
  advisor: '지도교수 체험 화면: 받은 상담 카드가 없으면 빈 화면',
  'consult-view': '공유 링크(# 뒤 요약판)로 열어야 내용이 보임. 링크 없이 열면 빈 화면',
};
/** 오류 화면 문구를 견본으로 보여 주는 화면(문구만으로는 오류 화면 판정을 하지 않고 까닭을 적는다. 콘솔·페이지 오류 검사는 그대로) */
const ERROR_TEXT_SAMPLE: Record<string, string> = {
  'design-gallery': '디자인 갤러리의 "빈 화면 · 불러오는 중 · 오류" 견본(src/features/gallery/components/Gallery.tsx StateView)이 같은 문구를 보여 줌',
};
const NESTED: Partial<Record<string, string>> = { 'consult-card': '/consult/card', 'consult-view': '/consult/view', 'plan-quick': '/plan/quick', 'help-features': '/help/features' };
const pathOf = (s: string) => NESTED[s] ?? (s === 'home' ? '/' : `/${s}`);

/** src/app 아래 page.tsx가 있는 주소 = 살아 있는 내부 주소 */
function appRoutes(dir = 'src/app', prefix = ''): Set<string> {
  const set = new Set<string>();
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) for (const r of appRoutes(full, `${prefix}/${name}`)) set.add(r);
    else if (name === 'page.tsx') set.add(prefix || '/');
  }
  return set;
}
const ROUTES = appRoutes();

/** 점검할 화면: id(표의 이름), 주소, 바로가기로 열 수 있는지 */
interface Target {
  id: ScreenId;
  path: string;
  viaHash: boolean;
}
const screenTargets: Target[] = SCREEN_IDS.map((id) => ({ id, path: pathOf(id), viaHash: true }));
const covered = new Set(screenTargets.map((t) => t.path));
const routeTargets: Target[] = [...ROUTES].filter((r) => !covered.has(r)).sort().map((r) => ({ id: r.slice(1), path: r, viaHash: false }));
const pick = arg('screens', '');
const targets: Target[] = [...screenTargets, ...routeTargets].filter((t) => !pick || pick.split(',').includes(t.id));

export interface Run {
  student: string;
  screen: string;
  width: number;
  finalPath: string;
  textLength: number;
  errorScreen: boolean;
  consoleErrors: string[];
  pageErrors: string[];
  overflow: number;
  brokenLinks: string[];
  externalLinks: string[];
  shot: string;
  /** AC-1에서 더한 검사(옛 runs.json에는 없다) */
  clipped?: string[];
  mismatched?: string[];
  srLeak?: string[];
  noKeyboard?: string[];
  deadButtons?: string[];
}

/** 같은 이름의 숫자가 일부러 두 값으로 나오는 화면(바꾸기 전·후, 여러 안 견주기, 견본). 숫자 어긋남 검사에서 뺀다 */
const COMPARE_SCREENS = new Set(['change', 'compare', 'plan-quick', 'admin', 'design-gallery', 'guide', 'about', 'community', 'portfolio', 'help-features', 'changes', 'status', 'navigate', 'roadmap', 'advisor']);

const deadProbe = arg('dead-buttons', 'song@1440');

/**
 * 내용(main) 안에 보이는 버튼을 하나씩 눌러 보고, 눌러도 아무 변화(주소·DOM·포커스·내려받기·인쇄·복사)가 없는 버튼의 이름을 돌려준다.
 * 누를 때마다 화면이 달라질 수 있어 매번 순서(n번째)로 다시 찾고, 주소가 바뀌면 되돌아온다. 화면마다 많아야 40개
 */
async function probeButtons(page: import('@playwright/test').Page): Promise<string[]> {
  const dead: string[] = [];
  const url = page.url();
  await page.evaluate(() => {
    const w = window as unknown as { __acts: number };
    w.__acts = 0;
    window.print = () => { w.__acts++; };
    const clip = navigator.clipboard;
    if (clip) clip.writeText = async () => { w.__acts++; };
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) { if (this.download) w.__acts++; else click.call(this); };
    new MutationObserver((list) => { w.__acts += list.length; }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  const count = Math.min(40, await page.locator('main button:visible').count());
  for (let i = 0; i < count; i++) {
    const b = page.locator('main button:visible').nth(i);
    if (!(await b.isVisible().catch(() => false)) || !(await b.isEnabled().catch(() => false))) continue;
    const name = ((await b.innerText().catch(() => '')) || (await b.getAttribute('aria-label').catch(() => '')) || '').replace(/\s+/g, ' ').trim().slice(0, 30);
    await page.evaluate(() => { (window as unknown as { __acts: number }).__acts = 0; });
    const focusBefore = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80) ?? '');
    await b.click({ timeout: 2000, trial: false }).catch(() => undefined);
    await page.waitForTimeout(250);
    if (page.url() !== url) {
      await page.goto(url);
      await page.locator('main').first().waitFor({ timeout: 15_000 });
      await page.waitForTimeout(400);
      // 화면을 다시 열었으니 관찰도 다시 건다
      await page.evaluate(() => {
        const w = window as unknown as { __acts: number };
        w.__acts = 0;
        window.print = () => { w.__acts++; };
        new MutationObserver((list) => { w.__acts += list.length; }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
      });
      continue;
    }
    const acts = await page.evaluate(() => (window as unknown as { __acts: number }).__acts).catch(() => 1);
    const focusAfter = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80) ?? '').catch(() => '');
    if (acts === 0 && focusAfter === focusBefore) dead.push(name || `(이름 없는 버튼 ${i + 1})`);
    // 열린 시트·메뉴는 닫는다
    await page.keyboard.press('Escape').catch(() => undefined);
    await page.waitForTimeout(120);
  }
  return [...new Set(dead)];
}

async function check(browser: Browser, student: string, width: number): Promise<Run[]> {
  const phone = width < 768;
  const ctx = await browser.newContext({ viewport: { width, height: phone ? 812 : 900 }, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('hdh-intro-seen', '1');
      localStorage.setItem('hdh-install-hint', '1');
      localStorage.setItem('hdh-guide-seen', '1');
    } catch {
      // 저장이 막힌 브라우저
    }
  });
  const runs: Run[] = [];
  for (const target of targets) {
    const screen = target.id;
    const page = await ctx.newPage();
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300));
    });
    page.on('pageerror', (e) => pageErrors.push(String(e.message).slice(0, 300)));
    const want = target.path;
    try {
      if (target.viaHash) await page.goto(`${base}/#${student}${screen === 'home' ? '' : `/${screen}`}`);
      else {
        // 화면 id가 없는 화면: 학생으로 들어간 뒤(세션은 브라우저 저장소) 주소로 연다
        await page.goto(`${base}/#${student}`);
        await page.waitForURL((u) => u.pathname === '/', { timeout: 15_000 });
        await page.locator('main').first().waitFor({ timeout: 15_000 });
        await page.goto(`${base}${want}`);
      }
      // 닿지 못하면 아래 finalPath로 "문제"가 된다
      await page.waitForURL((u) => u.pathname === want, { timeout: 15_000 }).catch(() => undefined);
      await page.locator('main').first().waitFor({ timeout: 15_000 });
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(600);
    } catch (e) {
      pageErrors.push(`열기 실패: ${String((e as Error).message).split('\n')[0]}`);
    }
    const info = await page
      .evaluate(() => {
        const main = document.querySelector('main');
        const text = (main?.innerText ?? '').replace(/\s+/g, ' ').trim();
        const links = [...document.querySelectorAll('a[href]')].map((a) => (a as HTMLAnchorElement).href);
        // ---- AC-1에서 더한 검사 ----
        const shown = (el: Element) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none';
        };
        const label = (el: Element) => ((el as HTMLElement).innerText || el.getAttribute('aria-label') || el.tagName).replace(/\s+/g, ' ').trim().slice(0, 40);
        // ① 글자 잘림: 한 줄 말줄임·여러 줄 자르기로 글이 잘렸는데 전체 글을 볼 방법(title·aria-label·누를 수 있는 조상)이 없는 곳
        const clipped: string[] = [];
        for (const el of (main ?? document.body).querySelectorAll<HTMLElement>('*')) {
          if (el.children.length > 3 || !shown(el)) continue;
          const cs = getComputedStyle(el);
          const oneLine = cs.textOverflow === 'ellipsis' && cs.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1;
          const clamp = cs.webkitLineClamp !== 'none' && cs.webkitLineClamp !== '' && el.scrollHeight > el.clientHeight + 2;
          if (!oneLine && !clamp) continue;
          if (el.title || el.getAttribute('aria-label') || el.closest('[title], button, a, [role="button"], summary, [aria-hidden="true"]')) continue;
          clipped.push(label(el));
        }
        // ② 같은 이름의 숫자가 다른 값으로 두 번: "총학점 a / b", "전공 a / b", "교양 a / b", "비교과 a / b", "○년 ○월 졸업"
        const mismatched: string[] = [];
        const visible = (main as HTMLElement | null)?.innerText.replace(/\s+/g, ' ') ?? '';
        const pairs = new Map<string, Set<string>>();
        for (const m of visible.matchAll(/(총\s?학점|전공|교양|비교과)\s(\d+)\s\/\s(\d+)/g)) {
          // 비교과는 졸업 기준(800점)만 견준다: 역량 영역마다 "a / 250점"이 따로 있는 것은 서로 다른 숫자다
          if (m[1] === '비교과' && Number(m[3]) < 800) continue;
          const k = `${m[1].replace(/\s/g, '')} … / ${m[3]}`;
          pairs.set(k, new Set([...(pairs.get(k) ?? []), m[2]]));
        }
        for (const m of visible.matchAll(/(\d{4}년 \d{1,2}월)(?:에)? 졸업(?!하려면)/g)) pairs.set('졸업 연월', new Set([...(pairs.get('졸업 연월') ?? []), m[1]]));
        for (const [k, v] of pairs) if (v.size > 1) mismatched.push(`${k}: ${[...v].join(' · ')}`);
        // ③ 화면 낭독기용 글자(sr-only)가 보이는 글로 샘, 또는 보이는 글과 낭독기용 글이 나란히 있어 두 번 읽힘
        const srLeak: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>('.sr-only')) {
          // 폭에 따라 숨기는 낭독기 글(sr-only lg:hidden)은 그 폭에서 읽히지 않는다
          if (getComputedStyle(el).display === 'none') continue;
          const r = el.getBoundingClientRect();
          if (r.width > 2 && r.height > 2 && !el.matches(':focus, :focus-within')) srLeak.push(`보임: ${label(el)}`);
          const text = (el.textContent ?? '').trim();
          for (const sib of [el.previousElementSibling, el.nextElementSibling]) {
            if (!sib || sib.classList.contains('sr-only') || sib.closest('[aria-hidden="true"]') || !shown(sib)) continue;
            const other = (sib.textContent ?? '').trim();
            if (text && other && text.length <= 12 && other.length <= 12 && (text === other || text.includes(other) || other.includes(text))) srLeak.push(`두 번 읽힘: ${other} + ${text}`);
          }
        }
        // ④ 키보드로 갈 수 없는 누를 것: tabindex가 -1인 버튼·링크(한 묶음 안에서 화살표로 옮기는 부품은 제외), 누를 수 있게 생겼는데 버튼이 아닌 것
        const noKeyboard: string[] = [];
        const ROVING = '[role="tablist"], [role="radiogroup"], [role="menu"], [role="menubar"], [role="listbox"], [role="grid"], [role="toolbar"], [role="tree"], [role="dialog"], nav';
        for (const el of document.querySelectorAll<HTMLElement>('button, a[href], [role="button"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"]')) {
          if (!shown(el) || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[aria-hidden="true"], [inert]')) continue;
          // 시트 바탕막처럼 같은 이름의 버튼이 키보드로 닿는 자리에 따로 있으면 센 것으로 본다
          const twin = [...document.querySelectorAll<HTMLElement>('button, a[href]')].some((o) => o !== el && o.tabIndex >= 0 && label(o) === label(el));
          if (el.tabIndex < 0 && !el.closest(ROVING) && !twin) noKeyboard.push(label(el));
        }
        for (const el of (main ?? document.body).querySelectorAll<HTMLElement>('div, span, li, td, tr, p, section, article')) {
          if (getComputedStyle(el).cursor !== 'pointer' || !shown(el)) continue;
          if (el.closest('button, a, label, summary, [role], [tabindex], [aria-hidden="true"]') || el.querySelector('button, a, input, select, textarea, summary')) continue;
          noKeyboard.push(`버튼이 아님: ${label(el)}`);
        }
        return {
          clipped: [...new Set(clipped)].slice(0, 8),
          mismatched,
          srLeak: [...new Set(srLeak)].slice(0, 8),
          noKeyboard: [...new Set(noKeyboard)].slice(0, 8),
          path: location.pathname,
          textLength: text.length,
          errorScreen: text.includes('화면을 그리지 못했어요') || text.includes('찾는 화면이 없어요'),
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          links,
        };
      })
      .catch(() => ({ path: '?', textLength: 0, errorScreen: true, overflow: 0, links: [] as string[], clipped: [] as string[], mismatched: [] as string[], srLeak: [] as string[], noKeyboard: [] as string[] }));
    const brokenLinks: string[] = [];
    const externalLinks: string[] = [];
    for (const href of new Set(info.links)) {
      const u = new URL(href);
      if (u.origin !== new URL(base).origin) {
        if (u.protocol === 'http:' || u.protocol === 'https:') externalLinks.push(href);
        continue;
      }
      const p = u.pathname.replace(/\/+$/, '') || '/';
      if (p.startsWith('/_next') || /\.[a-z0-9]+$/i.test(p)) continue;
      if (!ROUTES.has(p)) brokenLinks.push(p);
    }
    const shot = join(out, `${student}-${screen}-${width}.png`);
    await page.screenshot({ path: shot }).catch((e: Error) => pageErrors.push(`스크린숏 저장 실패: ${String(e.message).split('\n')[0]}`));
    // ⑤ 눌러도 아무 일 없는 버튼: 한 학생·한 폭에서만(--dead-buttons 학생@폭, 기본 song@1440) 내용 안의 버튼을 하나씩 눌러 본다
    const deadButtons = `${student}@${width}` === deadProbe ? await probeButtons(page).catch(() => [] as string[]) : [];
    runs.push({ student, screen, width, finalPath: info.path, textLength: info.textLength, errorScreen: info.errorScreen, consoleErrors, pageErrors, overflow: info.overflow, brokenLinks, externalLinks, shot, clipped: info.clipped, mismatched: COMPARE_SCREENS.has(screen) ? [] : info.mismatched, srLeak: info.srLeak, noKeyboard: info.noKeyboard, deadButtons });
    process.stdout.write('.');
    await page.close();
  }
  await ctx.close();
  return runs;
}

/**
 * 바깥 링크는 주소마다 한 번 연다(동시에 2개). 학교 사이트는 한꺼번에 많이 열면 연결을 끊어서, 실패하면 1초 뒤 두 번 더 열어 본다.
 * 그래도 연결이 안 되면 "연결 실패"(사이트 문제일 수 있어 확인 필요), 4xx·5xx는 응답 코드를 남긴다.
 */
async function checkExternal(urls: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const queue = [...urls];
  const once = async (u: string): Promise<string> => {
    try {
      const r = await fetch(u, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(15_000), headers: { 'user-agent': 'HDH link check' } });
      return r.ok ? 'ok' : String(r.status);
    } catch {
      return '연결 실패';
    }
  };
  const worker = async () => {
    for (let u = queue.shift(); u; u = queue.shift()) {
      let status = await once(u);
      for (let i = 0; i < 2 && status !== 'ok' && !/^4\d\d$/.test(status); i++) {
        await new Promise((r) => setTimeout(r, 1000));
        status = await once(u);
      }
      result.set(u, status);
    }
  };
  await Promise.all(Array.from({ length: 2 }, worker));
  return result;
}

mkdirSync(out, { recursive: true });
const runs: Run[] = [];
let savedExternal: Record<string, string> = {};
if (reuse) {
  const saved = JSON.parse(readFileSync(join(out, 'runs.json'), 'utf8')) as { runs: Run[]; external?: Record<string, string> };
  // 이번에 고른 학생·폭·화면만 남긴다(다른 학생의 결과가 표에 섞이지 않게)
  const ids = new Set(targets.map((t) => t.id));
  runs.push(...saved.runs.filter((r) => students.includes(r.student) && widths.includes(r.width) && ids.has(r.screen)));
  savedExternal = saved.external ?? {};
} else {
  const browser = await chromium.launch();
  const pool = widths.flatMap((w) => students.map((s) => ({ s, w })));
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let j = pool.shift(); j; j = pool.shift()) runs.push(...(await check(browser, j.s, j.w)));
    }),
  );
  await browser.close();
}
console.log(`\n${runs.length}번 열었어요`);

// 학생 × 폭 × 화면마다 결과가 정확히 하나인지(빠지거나 겹치면 표를 만들지 않는다)
const key = (r: Pick<Run, 'student' | 'width' | 'screen'>) => `${r.student}|${r.width}|${r.screen}`;
const seen = new Map<string, number>();
for (const r of runs) seen.set(key(r), (seen.get(key(r)) ?? 0) + 1);
const missing = students.flatMap((st) => widths.flatMap((w) => targets.map((t) => key({ student: st, width: w, screen: t.id })))).filter((k) => seen.get(k) !== 1);
if (missing.length > 0) {
  console.error(`결과가 없거나 겹친 조합 ${missing.length}개: ${missing.slice(0, 10).join(', ')}`);
  process.exit(1);
}

// 바깥 링크: --external이면 새로 열고, 아니면 --reuse일 때 저장된 결과를 쓴다
const links = [...new Set(runs.flatMap((r) => r.externalLinks))];
const ext = external ? await checkExternal(links) : new Map<string, string>(links.flatMap((u) => (savedExternal[u] ? [[u, savedExternal[u]] as [string, string]] : [])));
// 표만 다시 만드는 실행(--reuse)은 원본 runs.json을 덮어쓰지 않는다
if (!reuse) writeFileSync(join(out, 'runs.json'), JSON.stringify({ runs, external: Object.fromEntries(ext) }, null, 1));

// 화면별 묶음
type Verdict = '정상' | '문제' | '내용 거의 없음';
const rows = targets.map(({ id: screen, path }) => {
  const mine = runs.filter((r) => r.screen === screen);
  const notes: string[] = [];
  const who = (list: Run[]) => [...new Set(list.map((r) => `${r.student}@${r.width}`))].join(', ');
  const errs = mine.filter((r) => r.consoleErrors.length + r.pageErrors.length > 0);
  if (errs.length) notes.push(`콘솔·페이지 오류 ${errs.length}건(${who(errs)}): ${[...new Set(errs.flatMap((r) => [...r.pageErrors, ...r.consoleErrors].map((e) => e.split('\n')[0])))].slice(0, 2).join(' / ')}`);
  const sample = ERROR_TEXT_SAMPLE[screen];
  const errScreen = sample ? [] : mine.filter((r) => r.errorScreen);
  if (errScreen.length) notes.push(`오류 화면 ${errScreen.length}건(${who(errScreen)})`);
  if (sample && mine.some((r) => r.errorScreen)) notes.push(`오류 문구 판정 제외: ${sample}`);
  const over = mine.filter((r) => r.overflow > 0);
  if (over.length) notes.push(`가로 넘침 ${over.length}건(최대 ${Math.max(...over.map((r) => r.overflow))}px, ${who(over)})`);
  const broken = [...new Set(mine.flatMap((r) => r.brokenLinks))];
  if (broken.length) notes.push(`깨진 내부 링크: ${broken.join(', ')}`);
  const badExt = [...new Set(mine.flatMap((r) => r.externalLinks))].filter((u) => ext.has(u) && ext.get(u) !== 'ok');
  if (badExt.length) notes.push(`바깥 링크 응답 확인 필요 ${badExt.length}개: ${badExt.slice(0, 3).map((u) => `${u} (${ext.get(u)})`).join(', ')}`);
  // AC-1에서 더한 검사: 잘림·숫자 어긋남·낭독기 글자 샘·키보드로 못 감·눌러도 아무 일 없음
  const extra = (name: string, pickOf: (r: Run) => string[] | undefined) => {
    const hit = mine.filter((r) => (pickOf(r) ?? []).length > 0);
    if (hit.length) notes.push(`${name} ${hit.length}건(${who(hit)}): ${[...new Set(hit.flatMap((r) => pickOf(r) ?? []))].slice(0, 3).join(' / ')}`);
    return hit.length;
  };
  const extraCount = extra('글자 잘림', (r) => r.clipped) + extra('같은 숫자가 다른 값', (r) => r.mismatched) + extra('낭독기 글자', (r) => r.srLeak) + extra('키보드로 못 감', (r) => r.noKeyboard) + extra('눌러도 아무 일 없는 버튼', (r) => r.deadButtons);
  // 의도해서 옮기는 화면: 진로 목표(/career)는 진로 로드맵의 목표 시트로 열린다(RM-1)
  const EXPECTED_MOVE: Record<string, string> = { career: '/roadmap' };
  const moved = mine.filter((r) => r.finalPath !== path && r.finalPath !== EXPECTED_MOVE[screen]);
  if (EXPECTED_MOVE[screen] && mine.some((r) => r.finalPath === EXPECTED_MOVE[screen])) notes.push(`의도된 모습: ${EXPECTED_MOVE[screen]}의 시트로 열림`);
  if (moved.length) notes.push(`요청한 화면에 닿지 못하고 다른 주소로 옮겨짐(${[...new Set(moved.map((r) => r.finalPath))].join(', ')}, ${who(moved)})`);
  const minText = Math.min(...mine.map((r) => r.textLength));
  const thin = mine.filter((r) => r.textLength < THIN);
  // 바깥 링크는 404·410(없는 주소)만 깨진 링크로 본다. 연결 실패·403 등은 사이트 사정일 수 있어 "확인 필요"로만 적는다
  const deadExt = badExt.filter((u) => /^(404|410)$/.test(ext.get(u) ?? ''));
  const problem = errs.length + errScreen.length + over.length + broken.length + deadExt.length + moved.length + extraCount > 0;
  const verdict: Verdict = problem ? '문제' : thin.length ? '내용 거의 없음' : '정상';
  if (!problem && thin.length) notes.push(`본문 ${THIN}자 미만 ${thin.length}건${thin.length === mine.length ? '(모든 학생·폭)' : `(${who(thin)})`}${EXPECTED_THIN[screen] ? ` · 의도된 모습: ${EXPECTED_THIN[screen]}` : ''}`);
  return { screen, path, verdict, minText, notes, runs: mine.length };
});

if (md) {
  const count = (v: Verdict) => rows.filter((r) => r.verdict === v).length;
  // 사람이 적은 "찾은 것과 고친 것" 표는 다시 만들어도 남긴다(<!-- found:start --> ~ <!-- found:end -->)
  let found = '';
  try {
    found = readFileSync(md, 'utf8').match(/<!-- found:start -->[\s\S]*?<!-- found:end -->/)?.[0] ?? '';
  } catch {}
  const lines = [
    '# 화면 자동 점검',
    '',
    ...(found ? [found, ''] : []),
    '사용법: `npm run build && npm run screen-check` 한 줄. 이 표(모든 화면 × 체험 학생 × 두 폭)를 다시 만들고, 이어서 심사 전 점검(`e2e/judging/sweep.judging.ts`: 빈 값·잘린 글자·죽은 링크·화면끼리 다른 졸업 시기)을 돌려 표를 화면에 찍는다. 서버는 스스로 띄웠다 내린다(`scripts/run-screen-check.mts`). 바깥 링크까지 보려면 `npm run screen-check -- --external`, 자료 신뢰 화면의 바깥 주소만 빨리 보려면 `npm run check-links`.',
    '',
    `\`scripts/screen-check.mts\`로 src/app의 화면 ${targets.length}개(화면 id ${targets.filter((t) => t.viaHash).length}개는 바로가기, ${targets.filter((t) => !t.viaHash).map((t) => t.path).join('·') || '없음'}은 주소로)를 체험 학생 ${students.length}명 × 폭 ${widths.join('·')}px(${runs.length}번)로 열어 본 결과다. 배포 빌드(\`npm run build\` → \`next start\`)에서 돌렸다. 스크린숏은 \`${out}/\`(커밋하지 않음).`,
    '',
    '검사: ① 콘솔 오류·페이지 오류 ② 오류 화면("화면을 그리지 못했어요"·"찾는 화면이 없어요") ③ 요청한 주소에 닿지 못함 ④ 가로 넘침(scrollWidth > clientWidth) ⑤ 깨진 내부 링크(src/app에 없는 주소)' + (external ? ' ⑥ 바깥 링크 응답(주소마다 한 번, 404·410만 문제)' : '') + `. 본문(main) 글자가 ${THIN}자 미만인 경우가 있으면 "내용 거의 없음".`,
    '',
    'AC-1에서 더한 검사: ⑦ 글자 잘림(말줄임·여러 줄 자르기로 잘렸는데 전체 글을 볼 방법이 없는 곳) ⑧ 같은 화면에 같은 이름의 숫자(총학점·전공·교양·비교과 "a / b", 졸업 연월)가 다른 값으로 두 번(바꾸기 전·후를 나란히 보이는 화면은 제외) ⑨ 화면 낭독기용 글자(sr-only)가 보이거나, 보이는 글과 나란히 있어 두 번 읽히는 곳 ⑩ 키보드로 갈 수 없는 누를 것 ⑪ 눌러도 아무 일 없는 버튼(한 학생·한 폭에서 내용 안 버튼을 하나씩 눌러 봄, `--dead-buttons song@1440`).',
    '',
    `결과: 정상 ${count('정상')} · 문제 ${count('문제')} · 내용 거의 없음 ${count('내용 거의 없음')}`,
    '',
    '| 화면 | 주소 | 판정 | 가장 짧은 본문(자) | 내용 |',
    '|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.screen} | \`${r.path}\` | ${r.verdict} | ${r.minText} | ${r.notes.join('<br>').replace(/\|/g, '\\|') || '-'} |`),
    '',
  ];
  writeFileSync(md, lines.join('\n'));
  console.log(md);
}
for (const r of rows.filter((x) => x.verdict !== '정상')) console.log(`${r.verdict}\t${r.screen}\t${r.notes.join(' | ')}`);
