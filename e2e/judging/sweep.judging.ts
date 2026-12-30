// 심사 전 전체 점검(T-4, docs/judging-checklist.md): 화면마다 열어 아래를 자동으로 본다. PC 1440·휴대폰 375(playwright.judging.config.ts).
// - 깨짐: 화면 오류 경계("화면을 그리지 못했어요")·찾는 화면이 없어요·브라우저 오류(pageerror), 화면 오른쪽 밖으로 나간 요소
// - 가로 스크롤: 문서 너비 > 화면 너비
// - 빈 값: 본문에 undefined·NaN·null·[object Object]·Infinity, 빈 괄호·연달은 구분점, 글자 없는 제목(h1~h3)
// - 잘린 글자: 넘친 글자를 말줄임 없이 숨긴 상자
// - 죽은 링크: 화면 안 같은 사이트 링크(a[href])를 모아 주소마다 한 번 열어 200인지
// - 서로 다른 숫자: 체험 학생 8명마다 홈 "언제 졸업"·이수 현황·졸업 내비의 예상 졸업 시기가 같은지
// 결과는 test-results/judging/<프로젝트>-<묶음>.json. 표: node --experimental-strip-types scripts/judging-table.mts
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { DESTINATIONS, isRetired, type Destination } from '../../src/features/demo/screens';

const STUDENTS = ['kim', 'park', 'lee', 'han', 'choi', 'song', 'oh', 'lim'] as const;
/** 학생이 아니어도 여는 화면(로그인 전) */
const GUEST: Destination[] = ['home', 'input', 'login', 'privacy', 'changes', 'glossary', 'sources', 'help', 'help-features'];
/** 역할이 다른 화면: 관리자·지도교수는 주소 끝 #admin·#advisor로 연다. 공유받은 카드 보기는 받은 주소가 있어야 해서 빈 안내만 본다 */
const ROLE_PATH: Partial<Record<Destination, string>> = { admin: '/admin#admin', advisor: '/advisor#advisor' };
/** 나머지 학생은 주요 화면만(모든 화면 × 8명은 시간이 너무 든다). 합친 화면(V-2)은 옛 이름 바로가기로 품은 화면의 탭을 연다 */
const KEY_SCREENS: Destination[] = ['home', 'status', 'requirements', 'roadmap', 'navigate', 'change', 'explore', 'consult-card', 'activities', 'todo', 'timetable'];

interface Row {
  student: string;
  screen: string;
  problems: string[];
}

const NESTED: Partial<Record<Destination, string>> = { 'consult-view': '/consult/view', 'plan-quick': '/plan/quick', 'help-features': '/help/features' };
const pathOf = (s: Destination) => NESTED[s] ?? (s === 'home' ? '/' : `/${s}`);

async function prepare(page: Page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('hdh-view', 'full');
      localStorage.setItem('hdh-intro-seen', '1');
      localStorage.setItem('hdh-install-hint', '1');
      localStorage.setItem('hdh-guide-seen', '1');
    } catch {
      // 저장이 막힌 브라우저
    }
  });
}

/** 지금 화면을 본다. 링크는 links에 모은다 */
async function inspect(page: Page, links: Set<string>): Promise<string[]> {
  const found = await page.evaluate(() => {
    const out: string[] = [];
    const vw = document.documentElement.clientWidth;
    const over = document.documentElement.scrollWidth - vw;
    if (over > 0) out.push(`가로 스크롤 ${over}px`);
    const main = document.querySelector('main');
    const text = (main?.innerText ?? '').replace(/\s+/g, ' ');
    if (!main) out.push('main 없음');
    if (/화면을 그리지 못했어요/.test(text)) out.push('오류 화면');
    if (/찾는 화면이 없어요/.test(text)) out.push('없는 화면');
    const empty = text.match(/(^|[^A-Za-z])(undefined|NaN|null|\[object Object\]|Infinity)(?![A-Za-z])/);
    if (empty) out.push(`빈 값 "${empty[2]}": …${text.slice(Math.max(0, (empty.index ?? 0) - 30), (empty.index ?? 0) + 30)}…`);
    // 빈 자리 흔적: 빈 괄호 "()", 연달아 나온 구분점 "· ·", 값 없는 쌍점 "학점:"으로 끝남
    const hole = text.match(/(?<![A-Za-z_])\(\s*\)|·\s*·|:\s*(?=·|$)/);
    if (hole) out.push(`빈 자리 "${hole[0]}": …${text.slice(Math.max(0, (hole.index ?? 0) - 30), (hole.index ?? 0) + 30)}…`);
    // 잘린 글자: 넘친 글자를 숨기는데(overflow hidden) 말줄임(…)도 줄 수 제한도 없는 상자
    const clipped: string[] = [];
    for (const el of Array.from(document.querySelectorAll('main *'))) {
      const he = el as HTMLElement;
      // 화면 읽기 프로그램용 숨김 글자(sr-only, 1px 상자)는 일부러 숨긴 것이라 뺀다
      if (!he.childNodes.length || he.scrollWidth <= he.clientWidth + 1 || he.clientWidth <= 2 || he.clientHeight <= 2) continue;
      const cs = getComputedStyle(he);
      if (!['hidden', 'clip'].includes(cs.overflowX) || cs.textOverflow === 'ellipsis' || cs.webkitLineClamp !== 'none') continue;
      if (!Array.from(he.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? '').trim())) continue;
      clipped.push(`${he.tagName.toLowerCase()} "${(he.innerText ?? '').slice(0, 20)}"`);
    }
    if (clipped.length) out.push(`잘린 글자 ${clipped.length}개: ${clipped.slice(0, 3).join(', ')}`);
    // 글자 없는 제목(보이는 것만)
    for (const h of Array.from(document.querySelectorAll('h1, h2, h3'))) {
      const el = h as HTMLElement;
      // 접힌 구역 안(visibility: hidden)은 보이지 않으니 뺀다
      if (el.offsetParent === null || !el.checkVisibility({ visibilityProperty: true })) continue;
      // 화면 밖 구역(content-visibility: auto, 첫 화면)은 그리기를 미뤄 innerText가 빈다 → 글자 내용(textContent)으로 본다
      if (!(el.textContent ?? '').trim() && !el.getAttribute('aria-label')) out.push(`빈 제목 <${el.tagName.toLowerCase()}>`);
    }
    // 화면 오른쪽 밖으로 나간 요소(가로로 넘기는 상자 안은 뺀다)
    const scrollsX = (el: Element | null): boolean => {
      for (let p = el?.parentElement ?? null; p; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return true;
      }
      return false;
    };
    const wide: string[] = [];
    for (const el of Array.from(document.querySelectorAll('main *'))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right > vw + 1 && !scrollsX(el)) {
        const he = el as HTMLElement;
        wide.push(`${el.tagName.toLowerCase()}${he.className && typeof he.className === 'string' ? '.' + he.className.split(' ').slice(0, 2).join('.') : ''}(${Math.round(r.right - vw)}px)`);
      }
    }
    if (wide.length) out.push(`화면 밖 요소 ${wide.length}개: ${wide.slice(0, 3).join(', ')}`);
    const hrefs = Array.from(document.querySelectorAll('a[href]'))
      .map((a) => (a as HTMLAnchorElement).href)
      .filter((h) => h.startsWith(location.origin));
    return { out, hrefs };
  });
  for (const h of found.hrefs) {
    const u = new URL(h);
    links.add(u.pathname);
  }
  return found.out;
}

async function open(page: Page, url: string, errors: string[]) {
  errors.length = 0;
  await page.goto(url);
  await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 });
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(300);
}

function save(name: string, project: string, data: unknown) {
  const dir = join(process.cwd(), 'test-results', 'judging');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${project}-${name}.json`), JSON.stringify(data, null, 2));
}

async function sweep(page: Page, student: string, screens: readonly Destination[]): Promise<{ rows: Row[]; links: string[] }> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`브라우저 오류: ${e.message.slice(0, 120)}`));
  const links = new Set<string>();
  const rows: Row[] = [];
  for (const screen of screens) {
    const url = student === 'none' ? pathOf(screen) : (ROLE_PATH[screen] ?? `/#${student}${screen === 'home' ? '' : `/${screen}`}`);
    let problems: string[];
    try {
      await open(page, url, errors);
      problems = [...(await inspect(page, links)), ...errors];
    } catch (e) {
      problems = [`열지 못함: ${(e as Error).message.split('\n')[0].slice(0, 120)}`];
    }
    rows.push({ student, screen, problems });
  }
  return { rows, links: [...links] };
}

for (const group of ['none', 'song', 'kim', 'park', 'others'] as const) {
  test(`전체 점검 — ${group}`, async ({ page, request }, info) => {
    await prepare(page);
    // 시연 학생 셋은 모든 화면과 합친 화면의 탭 전부(DESTINATIONS)
    const plan: [string, readonly Destination[]][] =
      group === 'none' ? [['none', GUEST]] : group === 'others' ? STUDENTS.filter((s) => !['song', 'kim', 'park'].includes(s)).map((s) => [s, KEY_SCREENS]) : [[group, DESTINATIONS.filter((d) => !isRetired(d))]];
    const rows: Row[] = [];
    const links = new Set<string>();
    for (const [student, screens] of plan) {
      const r = await sweep(page, student, screens);
      rows.push(...r.rows);
      r.links.forEach((l) => links.add(l));
    }
    // 죽은 링크: 주소마다 한 번
    const dead: string[] = [];
    for (const l of [...links].sort()) {
      const res = await request.get(l, { maxRedirects: 3 });
      if (res.status() >= 400) dead.push(`${l} (${res.status()})`);
    }
    save(group, info.project.name, { rows, links: [...links].sort(), dead });
    const bad = rows.filter((r) => r.problems.length);
    info.annotations.push({ type: 'summary', description: `${rows.length}화면, 문제 ${bad.length}, 링크 ${links.size}, 죽은 링크 ${dead.length}` });
  });
}

/** 홈·이수 현황·졸업 내비의 예상 졸업 시기(체험 학생 8명) */
test('서로 다른 숫자: 예상 졸업 시기(홈 · 이수 현황 · 졸업 내비)', async ({ page }, info) => {
  await prepare(page);
  const term = /(\d{4})년 (\d{1,2})월/;
  const result: { student: string; home: string | null; status: string | null; navigate: string | null; same: boolean }[] = [];
  for (const s of STUDENTS) {
    const errors: string[] = [];
    await open(page, `/#${s}`, errors);
    const home = (await page.locator('[data-answer="when"]').first().innerText()).match(term)?.[0] ?? null;
    await open(page, `/status#${s}/status`, errors);
    const statusText = (await page.locator('[data-main-content]').innerText()).replace(/\s+/g, ' ');
    const status = statusText.match(/(\d{4}년 \d{1,2}월) 졸업/)?.[1] ?? null;
    await open(page, `/navigate#${s}/navigate`, errors);
    const navText = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    const navigate = navText.match(/(\d{4}년 \d{1,2}월)에 졸업/)?.[1] ?? null;
    result.push({ student: s, home, status, navigate, same: !!home && home === status && home === navigate });
  }
  save('numbers', info.project.name, result);
  info.annotations.push({ type: 'numbers', description: JSON.stringify(result) });
});
