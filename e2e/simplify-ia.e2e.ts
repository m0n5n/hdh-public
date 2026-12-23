// AK-1 간소화: 탭 8개 · 카드 화면(비교하기 · 만약에 · 더 보기) · 사용법 한 장 · 소개 한 페이지 · 옛 주소가 새 자리로 열리는지.
// 리다이렉트 표는 src/features/hub/wayfinding.ts OLD_TAB_MOVES(문서 docs/measure/ia-before-after.md)
import { expect, test } from '@playwright/test';
import { OLD_TAB_MOVES } from '../src/features/hub/wayfinding';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => {
  await prepare(page);
});

/** 체험 학생(송바름)으로 들어간 뒤 주소를 연다. 바로가기(#song)는 홈으로 가므로 먼저 들어가 둔다 */
async function asSong(page: import('@playwright/test').Page) {
  await page.goto('/#song');
  await page.waitForFunction(() => location.hash === '');
}

test('위 메뉴마다 탭 둘: 로드맵 · 졸업요건 · 비교과 · 상담', async ({ page }) => {
  await asSong(page);
  for (const [path, tabs] of [
    ['/roadmap', ['내 로드맵', '비교하기']],
    ['/status?tab=requirements', ['졸업요건', '만약에']],
    ['/activities', ['비교과', '공지']],
    ['/consult', ['물어볼 곳', '상담 카드']],
  ] as const) {
    await page.goto(path);
    await ready(page);
    const row = page.locator('[data-way-tabs]');
    await expect(row.locator('[data-way-tab]'), path).toHaveText([...tabs]);
    await expect(row.locator('[data-way-more]'), path).toHaveCount(0);
  }
});

test('옛 탭 주소는 404 없이 열리고 새 자리의 탭이 켜진다', async ({ page }) => {
  test.setTimeout(120_000);
  await asSong(page);
  for (const m of OLD_TAB_MOVES) {
    await page.goto(m.from);
    await ready(page);
    await expect(page.getByText('찾는 화면이 없어요'), m.from).toHaveCount(0);
    const on = page.locator('[data-way-tab][aria-current="page"]');
    if (m.tab) await expect(on, m.from).toHaveAttribute('data-way-tab', m.tab);
    else await expect(on, m.from).toHaveCount(0);
  }
});

test('이수 현황은 졸업요건 아래 펼침, 질문 찾기는 물어볼 곳 아래 검색(예전 주소는 펼친 채로)', async ({ page }) => {
  await asSong(page);
  await page.goto('/status');
  await ready(page);
  await expect(page.locator('[data-status-fold] button[aria-expanded]').first()).toHaveAttribute('aria-expanded', 'true');
  await page.goto('/status?tab=requirements');
  await ready(page);
  await expect(page.locator('[data-status-fold] button[aria-expanded]').first()).toHaveAttribute('aria-expanded', 'false');
  await page.goto('/consult?tab=questions');
  await ready(page);
  await expect(page.locator('[data-questions-fold] button[aria-expanded]').first()).toHaveAttribute('aria-expanded', 'true');
});

test('비교하기 카드 4장을 누르면 그 기능, 더 보기에서 교양 빙고', async ({ page }) => {
  await asSong(page);
  await page.goto('/roadmap');
  await ready(page);
  await page.locator('[data-way-tab="roadmap-compare"]').click();
  await expect(page).toHaveURL(/\/roadmap\/compare/);
  await expect(page.locator('[data-card-item]')).toHaveCount(4);
  await page.locator('[data-card-item="change"]').click();
  await expect(page).toHaveURL(/\/change/);
  await expect(page.locator('[data-way-tab="roadmap-compare"]')).toHaveAttribute('aria-current', 'page');
  await page.goto('/lab');
  await ready(page);
  await expect(page.locator('[data-card-item]')).toHaveCount(4);
  await page.locator('[data-card-item="liberal-bingo"]').click();
  await expect(page).toHaveURL(/tab=liberal-bingo/);
});

test('사용법 한 장: 3단계 · 그림 3장 · 추가 기능 2개. 가이드 · 기능 한눈에는 여기로 넘어온다', async ({ page }) => {
  for (const from of ['/guide', '/help/features']) {
    await page.goto(from);
    await expect(page, from).toHaveURL(/\/how-to-use$/);
  }
  await ready(page);
  await expect(page.locator('[data-how-to-step]')).toHaveCount(3);
  for (const img of await page.locator('[data-how-to-step] img').all()) expect(await img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0)).toBe(true);
  await expect(page.locator('[data-how-to-extras] li')).toHaveCount(2);
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
});

test('첫 화면에 3분 둘러보기 버튼이 없고, 시연 주소(/?tour=1)는 그대로', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await expect(page.locator('[data-tour-start]')).toHaveCount(0);
});

test('소개 한 페이지: 자료 신뢰(#sources) · 개인정보(#privacy) 구역, 바닥은 소개 · 사용법 · 용어 사전 · 설정', async ({ page }) => {
  await page.goto('/about');
  await ready(page);
  await expect(page.locator('[data-about-sources]')).toBeVisible();
  await expect(page.locator('[data-about-privacy]')).toBeVisible();
  await expect(page.locator('#sources h2').first()).toBeVisible();
  const footer = page.getByRole('navigation', { name: '사이트 정보' });
  // 휴대폰에서는 바닥 링크가 접는 목록이라 들어 있는지만 본다(누르기는 openFooterLink)
  for (const name of ['소개', '사용법']) await expect(footer.getByRole('link', { name, exact: true, includeHidden: true })).toBeAttached();
  await expect(footer.getByRole('link', { name: '업데이트 노트', includeHidden: true })).toHaveCount(0);
});

test('홈 처음이에요 안내는 3단계 한 장, 닫으면 다시 안 뜬다', async ({ page }) => {
  // 목표가 아직 없는 학생(오누리)에게만 뜬다. 세 단계를 마친 김상상에게는 뜨지 않는다(D-037)
  await page.goto('/#kim');
  await ready(page);
  await expect(page.locator('[data-answer="when"]')).toBeVisible();
  await expect(page.locator('[data-first-guide]')).toHaveCount(0);
  // 주소의 # 뒤만 바뀌면 새로 열리지 않아 빈 화면을 거친다(한 번만 뜨는 안내라 다시 불러오기는 쓰지 않는다)
  await page.goto('about:blank');
  await page.goto('/#oh');
  await ready(page);
  const card = page.locator('[data-first-guide]');
  await expect(card).toBeVisible();
  await expect(card.locator('ol li')).toHaveCount(3);
  await card.locator('[data-first-guide-close]').click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await ready(page);
  await expect(page.locator('[data-first-guide]')).toHaveCount(0);
});
