// 길 안내는 두 겹(AC-2): 처음 온 학생이 자주 하는 과제 다섯 개를 홈에서 시작해 누른 횟수로 센다. 모두 3번 안에 닿아야 한다.
// 예전 구조(묶음 펼침 메뉴)의 횟수는 docs/feature-audit.md의 표에 있다(PC 2 · 4 · 2 · 2 · 4번, 휴대폰 3 · 5 · 3 · 3 · 5번).
import { test, expect, type Locator, type Page } from '@playwright/test';
import { boardCells, noHorizontalScroll, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

const LIMIT = 3;

/** 누른 횟수를 세는 도우미: 위 메뉴(PC 머리 · 휴대폰 아래 탭), 화면 안 탭, 그 밖의 단추 */
function counter(page: Page) {
  let n = 0;
  const width = page.viewportSize()?.width ?? 1440;
  const press = async (target: Locator) => {
    n++;
    await target.click();
  };
  return {
    count: () => n,
    press,
    top: (name: string) => press(page.getByRole('navigation', { name: width >= 1024 ? '주요 메뉴' : '주요 메뉴(아래)', exact: true }).getByRole('link', { name, exact: true })),
    tab: (name: string) => press(page.getByRole('navigation', { name: '이 화면의 탭' }).getByRole('link', { name, exact: true })),
  };
}

async function home(page: Page) {
  await page.goto('/#song');
  await ready(page);
  await page.waitForFunction(() => location.pathname === '/' && location.hash === '');
}

test('과제 1 · 졸업까지 남은 학점 보기: 1번(홈에서는 0번, 결론 카드에 이미 있다)', async ({ page }) => {
  await home(page);
  // 홈 결론 카드가 남은 학점을 이미 말한다
  await expect(page.locator('[data-plan-summary]')).toContainText(/학점/);
  const c = counter(page);
  await c.top('졸업요건');
  await expect(page).toHaveURL(/\/status\?tab=requirements$/);
  await expect(page.locator('main')).toContainText(/\d+\s*\/\s*130/);
  expect(c.count()).toBeLessThanOrEqual(LIMIT);
  expect(c.count()).toBe(1);
  await noHorizontalScroll(page);
});

test('과제 2 · 다음 학기 과목 넣기: 3번(로드맵 → 학기 ⋯ → 과목)', async ({ page }) => {
  await home(page);
  const c = counter(page);
  await c.top('로드맵');
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  const picks = boardCells(page);
  await expect(page.locator('[data-roadmap-board]')).toBeVisible();
  const before = await picks.count();
  // AM-2: 학기 칸의 ⋯에 과목 넣기가 펼쳐져 있다. PC는 다음 학기(7번째), 휴대폰은 처음 보이는 이번 학년의 학기
  await c.press(page.locator(`[data-term-menu="${page.viewportSize()!.width >= 1024 ? 7 : 6}"]`));
  await c.press(page.getByTestId('course-option').first());
  await expect(picks).toHaveCount(before + 1);
  expect(c.count()).toBeLessThanOrEqual(LIMIT);
});

test('과제 3 · 트랙 바꾸면 졸업 시기 보기: 2번(로드맵 → 트랙 바꾸면?, AN-4에서 카드 화면 하나를 뺐다)', async ({ page }) => {
  await home(page);
  const c = counter(page);
  await c.top('로드맵');
  await c.tab('트랙 바꾸면?');
  await expect(page).toHaveURL(/\/change$/);
  await ready(page);
  await expect(page.locator('main')).toContainText(/\d{4}년 \d{1,2}월/);
  expect(c.count()).toBeLessThanOrEqual(LIMIT);
  expect(c.count()).toBe(2);
});

test('과제 4 · 비교과 남은 점수 보기: 1번', async ({ page }) => {
  await home(page);
  const c = counter(page);
  await c.top('비교과');
  await expect(page).toHaveURL(/\/activities$/);
  // AL-5: 다 채운 학생(815점)에게는 남은 점수 대신 "800점을 다 채웠어요 · 815점"이 답이다
  await expect(page.locator('main')).toContainText(/남은 비교과\s*\d+점|\d+점을 다 채웠어요 · \d+점/);
  expect(c.count()).toBeLessThanOrEqual(LIMIT);
  expect(c.count()).toBe(1);
});

test('과제 5 · 상담 카드 만들기: 2번(상담 → 상담 카드). 링크는 접힌 칸을 편 뒤 만든다', async ({ page }) => {
  await home(page);
  const c = counter(page);
  await c.top('상담');
  await c.tab('상담 카드');
  await expect(page).toHaveURL(/\/consult\?tab=consult-card$/);
  await ready(page);
  await expect(page.locator('main').getByRole('article')).toContainText('졸업까지 남은 것');
  expect(c.count()).toBeLessThanOrEqual(LIMIT);
  // 공유는 카드를 본 다음 일: 칸 펴기 → 링크 만들기
  await page.getByRole('button', { name: /읽기 전용 링크·QR 만들기/ }).click();
  await page.getByRole('button', { name: '링크 만들기', exact: true }).click();
  await expect(page.getByRole('textbox', { name: '링크 복사' })).toHaveValue(/\/consult\/view#/);
});

test('못 찾을 때: 검색 결과에 위치가 보이고, 옛 이름으로도 찾아지며, 결과가 없으면 가이드·전체 메뉴로', async ({ page }) => {
  await home(page);
  await page.getByRole('banner').getByRole('button', { name: /검색/ }).first().click();
  const sheet = page.getByRole('dialog', { name: '통합 검색' });
  const box = sheet.getByRole('searchbox').or(sheet.getByRole('combobox')).or(sheet.getByRole('textbox')).first();
  await box.fill('휴학');
  await expect(sheet).toContainText('휴학 타임머신');
  await expect(sheet).toContainText('졸업요건 > 더 보기');
  await box.fill('학점');
  await expect(sheet).toContainText('이수 현황');
  await box.fill('zzqqxx');
  const none = sheet.locator('[data-search-none]');
  await expect(none).toBeVisible();
  await none.getByRole('button', { name: '전체 메뉴' }).click();
  await expect(page.getByRole('dialog', { name: '전체 메뉴' })).toBeVisible();
});

test('옛 주소는 그대로 열린다: 묶음 허브(/plan · /check · /act · /help)와 합친 화면', async ({ page }) => {
  for (const [path, re] of [
    ['plan', /\/plan$/],
    ['check', /\/check$/],
    ['act', /\/act$/],
    ['help', /\/help$/],
    ['status', /\/status$/],
    ['navigate', /\/navigate$/],
    // AN-4: 내린 화면은 대신 여는 곳으로 옮겨 간다
    ['compare', /\/change$/],
  ] as const) {
    await page.goto(`/${path}#kim/${path}`);
    await ready(page);
    await expect(page, path).toHaveURL(re);
    await expect(page.getByText('찾는 화면이 없어요'), path).toHaveCount(0);
    await expect(page.locator('main h1').first(), path).toBeVisible();
  }
});
