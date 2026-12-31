// AF-2 휴대폰 전용 배치(768px 미만, 결정 49): 휴대폰 흐름 한 번과 주요 화면 점검(가로 넘침 · 잘림 · 누르는 자리 44px · axe).
// 휴대폰 프로젝트(375×812)에서만 돈다. 360 · 412 폭은 같은 점검을 뷰포트만 바꿔 한 번 더 본다.
import { test, expect, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, openTab, openTop, pickStudent, prepare, ready } from './helpers';

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', '휴대폰 전용 배치');
  await prepare(page);
});

/** 보이는 누를 것(button · a · [role=button]) 가운데 44×44px보다 작은 것. 글 안의 링크(문장 속 a)와 화면 낭독기용은 뺀다 */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('main button, main a[href], main [role="button"], [data-mini-bar] button, [data-layout-fab]')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || el.closest('[aria-hidden="true"], .sr-only, details:not([open]) > :not(summary)')) continue;
      // 문장 속 링크(줄 높이를 따르는 글자 링크)는 WCAG 2.5.8의 예외
      if (el.tagName === 'A' && style.display === 'inline') continue;
      if (r.height < 44 && r.width < 44) out.push(`${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 24)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    return out;
  });
}

/** 글자가 칸 밖으로 잘리는 것(가로로 넘치는데 줄임표나 스크롤이 아닌 것) */
async function clipped(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('main h1, main h2, main h3, main p, main button, main li')) {
      const s = getComputedStyle(el);
      // 접힌 내용(높이 0인 조상 안)과 보이지 않는 것은 세지 않는다
      if (el.closest('.sr-only') || !el.checkVisibility() || el.getBoundingClientRect().height < 1) continue;
      let hiddenParent = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (p.getBoundingClientRect().height < 1) hiddenParent = true;
      if (hiddenParent) continue;
      if (el.scrollWidth > el.clientWidth + 1 && s.overflowX === 'hidden' && s.textOverflow !== 'ellipsis' && !el.closest('.hdh-m-rail, .hdh-m-chips, [data-map-narrow]')) out.push((el.textContent ?? '').trim().slice(0, 30));
    }
    return out;
  });
}

/**
 * 한 줄 줄임표(…)나 줄 수 제한으로 뒤가 잘린 글과, 칸보다 긴 값이 든 입력칸(AF-5: 문선 2026-12-04 "복학 학기: 수강 중 21학점(…" 잘림).
 * 과목 이름 줄([data-course-name])은 누르면 시트에 다 보여 뺀다
 */
async function ellipsized(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('main *, [data-mini-bar] *')) {
      if (el.closest('[data-course-name], .sr-only') || !el.checkVisibility() || el.getBoundingClientRect().height < 1) continue;
      const s = getComputedStyle(el);
      const field = el instanceof HTMLInputElement && (el.type === 'text' || el.type === 'search' || el.type === '') && el.value !== '';
      const cut =
        (s.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) ||
        (s.webkitLineClamp !== '' && s.webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 1) ||
        ((field || el instanceof HTMLTextAreaElement) && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1));
      if (cut) out.push((field || el instanceof HTMLTextAreaElement ? (el as HTMLInputElement).value : (el.textContent ?? '')).trim().slice(0, 30));
    }
    return out;
  });
}

async function check(page: Page, where: string) {
  await noHorizontalScroll(page);
  expect(await clipped(page), `${where}: 잘린 글자`).toEqual([]);
  if (page.viewportSize()!.width <= 360) expect(await ellipsized(page), `${where}: 줄임표로 잘린 안내`).toEqual([]);
  expect(await smallTargets(page), `${where}: 44px보다 작은 누를 것`).toEqual([]);
  const v = await axe(page);
  expect(v.map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(' ')).join(', ')}`), `${where}: axe`).toEqual([]);
}

test('휴대폰 흐름: 체험 시작 → 홈 → 이번에 할 일 → 로드맵 학기 옮기기 → 졸업요건 → 상담 카드 공유', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // 체험 시작
  await page.goto('/');
  await ready(page);
  await page.getByRole('link', { name: '체험 학생으로 둘러보기' }).click();
  await expect(page).toHaveURL(/\/login$/);
  // 다 짠 예시의 송바름(빈 로드맵에서 시작하는 카드는 e2e/blank-start.e2e.ts)
  await pickStudent(page, 'song');
  await expect(page).toHaveURL(/\/$/);
  const when = page.locator('[data-answer="when"]').getByRole('heading', { level: 1 });
  await expect(when).toBeVisible({ timeout: 20_000 });
  // 홈: 졸업 카드가 위로 지나가면 머리 아래 한 줄(같은 졸업 시기)
  const degree = (await when.innerText()).match(/\d{4}년 \d{1,2}월/)?.[0];
  expect(degree).toBeTruthy();
  // AN-4: 홈이 짧아져 처음에는 바닥이 바로 보인다. 다음 학기 과목을 전체 보기로 펴서 길게 한 뒤 본다
  await page.locator('[data-home-card="next"]').getByRole('button', { name: '전체 보기' }).first().click();
  // 목록이 다 펴진 뒤에 내린다(펴지기 전에 내리면 바닥에 걸려 카드가 다 지나가지 않는다)
  await expect(page.locator('[data-home-card="next"] [data-answer="next"] section').nth(1)).toBeVisible();
  // 카드 바로 아래까지만 내린다: 바닥이 보이면 띠를 숨기기 때문에 끝까지 내리면 안 된다
  const mini = page.locator('[data-mini-bar]');
  // 목표 준비를 받는 동안 카드 높이가 바뀔 수 있어, 카드가 다 지나갈 때까지 내린다
  await expect(async () => {
    await page.locator('[data-plan-summary]').evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().bottom + window.scrollY));
    await expect(mini).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await expect(mini).toContainText(`${degree} 졸업`);
  // 큰 단추는 옆 문장과 같은 일로 간다(D-058): 송바름은 트랙변경 신청이라 신청 조건
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('[data-answer="now"]').getByRole('button').last().click();
  await expect(page).toHaveURL(/\/change/);
  // 로드맵(AM-2): 학년 탭 네 개(이번 학년이 처음), 고른 학년의 두 학기가 위아래로
  await openTop(page, '로드맵');
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  const board = page.locator('[data-roadmap-board]');
  await expect(board.getByRole('tab', { selected: true })).toHaveCount(1);
  await expect(board.locator('[data-board-term]:visible')).toHaveCount(2);
  // 학기 옮기기: 과목을 누르고 갈 수 있는 학기 단추를 누르면(두 번) 옮겨지고, 탭도 그 학년으로 따라간다
  await board.getByRole('tab', { name: '4학년' }).click();
  const cells = board.locator('button[data-pick]:visible');
  await expect(cells.first()).toBeVisible();
  let moved = false;
  for (let i = 0; i < (await cells.count()) && !moved; i++) {
    const from = await cells.nth(i).evaluate((el) => el.closest('[data-board-term]')!.getAttribute('data-board-term'));
    await cells.nth(i).click();
    const sheet = page.getByRole('dialog');
    const to = sheet.locator('[data-move-state="ok"], [data-move-state="swap"]').first();
    if ((await to.count()) > 0) {
      const target = await to.getAttribute('data-move-to');
      expect(target).not.toBe(from);
      await to.click();
      await expect(sheet).toHaveCount(0);
      await expect(page.locator(`[data-board-term="${target}"]`)).toBeVisible();
      moved = true;
    } else {
      await page.keyboard.press('Escape');
      await expect(sheet).toHaveCount(0);
    }
  }
  expect(moved, '4학년에 옮길 수 있는 과목이 하나는 있다').toBe(true);
  await noHorizontalScroll(page);
  // 졸업요건: 요건마다 한 줄 + 막대
  await openTop(page, '졸업');
  await ready(page);
  await expect(page.locator('[data-small-reqs] [data-mobile-bar]').first()).toBeVisible();
  // 상담 카드 공유
  await openTop(page, '상담');
  await openTab(page, '상담 카드');
  await ready(page);
  await page.getByRole('button', { name: /읽기 전용 링크·QR 만들기/ }).click();
  await page.getByRole('button', { name: '링크 만들기', exact: true }).click();
  await expect(page.getByRole('textbox', { name: '링크 복사' })).toHaveValue(/\/consult\/view#/);
  await noHorizontalScroll(page);
  expect(errors).toEqual([]);
});

const SCREENS = [
  { path: '/', student: null },
  { path: '/', student: 'song' },
  { path: '/roadmap', student: 'song' },
  { path: '/status?tab=requirements', student: 'song' },
  { path: '/activities', student: 'song' },
  { path: '/consult', student: 'song' },
  // AF-6 시간표 짜 보기
  { path: '/timetable', student: 'song' },
] as const;

for (const width of [360, 412]) {
  for (const s of SCREENS) {
    test(`${width}px ${s.path}${s.student ? '(체험 학생)' : '(처음 방문자)'}: 가로 넘침 · 잘림 · 누르는 자리 44px · axe`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 360 ? 740 : 915 });
      if (s.student) {
        await page.goto(`/#${s.student}`);
        await ready(page);
      }
      await page.goto(s.path);
      await ready(page);
      if (s.path === '/' && !s.student) await page.locator('[data-landing]').waitFor();
      if (s.path === '/timetable') await page.locator('[data-tt-grid]').waitFor();
      await check(page, `${width} ${s.path}`);
    });
  }
}

test('첫 화면(처음 방문자) 길이: 휴대폰 390×844에서 바닥까지 다섯 장 안(D-086)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await ready(page);
  for (let i = 0; i < 20; i++) await page.mouse.wheel(0, 900);
  await expect(page.locator('[data-landing-hero] a')).toHaveCount(2);
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(h).toBeLessThanOrEqual(844 * 5);
});

// D-089: 옆 칸에 밀려 한두 글자씩 세로로 꺾이는 표시가 없다(비교과 "로드맵에 있어요", 로드맵 "정규 학기만으로는 …")
for (const path of ['activities', 'roadmap'])
  test(`세로로 꺾인 글자가 없다 /#song/${path} (360)`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(`/#song/${path}`);
    await ready(page);
    const label = page.locator('main').getByText(path === 'activities' ? '로드맵에 있어요' : /정규 학기만으로는/).first();
    await expect(label).toBeVisible();
    const lines = await label.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return new Set([...range.getClientRects()].filter((r) => r.width > 2 && r.height > 2).map((r) => Math.round(r.top))).size;
    });
    expect(lines).toBeLessThanOrEqual(2);
  });
