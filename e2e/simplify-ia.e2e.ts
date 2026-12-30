// AK-1 간소화: 탭 8개 · 카드 화면(비교하기 · 만약에 · 더 보기) · 사용법 한 장 · 소개 한 페이지 · 옛 주소가 새 자리로 열리는지.
// 리다이렉트 표는 src/features/hub/wayfinding.ts OLD_TAB_MOVES(문서 docs/measure/ia-before-after.md)
import { expect, test } from '@playwright/test';
import { isMerged, MERGED, ownPathOf, RETIRED, type Destination } from '../src/features/demo/screens';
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

test('위 메뉴의 탭: 로드맵 넷 · 졸업요건 · 비교과 없음 · 상담 둘(AN-4)', async ({ page }) => {
  await asSong(page);
  for (const [path, tabs] of [
    ['/roadmap', ['내 로드맵', '트랙 조합', '트랙 바꾸면?', '선배 로드맵']],
    ['/status?tab=requirements', []],
    ['/navigate', ['졸업요건', '졸업 내비', '재수강']],
    ['/activities', []],
    ['/consult', ['물어보기', '상담 카드']],
  ] as const) {
    await page.goto(path);
    await ready(page);
    const row = page.locator('[data-way-tabs]');
    await expect(row.locator('[data-way-tab]'), path).toHaveText([...tabs]);
  }
});

test('옛 탭 주소는 404 없이 열리고 새 자리의 탭이 켜진다', async ({ page }) => {
  test.setTimeout(120_000);
  await asSong(page);
  for (const m of OLD_TAB_MOVES) {
    await page.goto(m.from);
    await ready(page);
    await expect(page.getByText('찾는 화면이 없어요'), m.from).toHaveCount(0);
    // 졸업요건 첫 화면에는 탭 줄이 없다
    if (m.tab === 'requirements') {
      await expect(page.locator('[data-way-tabs]'), m.from).toHaveCount(0);
      continue;
    }
    // 더 보기 안의 화면(휴학하면? · 선배 로드맵)은 접힌 목록의 줄이 켜진다
    const on = page.locator(`[data-way-tab="${m.tab}"][aria-current="page"], [data-way-more-item="${m.tab}"][aria-current="page"]`);
    await expect(on, m.from).toHaveCount(1);
  }
});

test('이수 현황은 졸업요건 아래 펼침, 예전 질문 찾기 주소는 물어보기로(AN-5)', async ({ page }) => {
  await asSong(page);
  await page.goto('/status');
  await ready(page);
  await expect(page.locator('[data-status-fold] button[aria-expanded]').first()).toHaveAttribute('aria-expanded', 'true');
  await page.goto('/status?tab=requirements');
  await ready(page);
  await expect(page.locator('[data-status-fold] button[aria-expanded]').first()).toHaveAttribute('aria-expanded', 'false');
  await page.goto('/consult?tab=questions');
  await ready(page);
  // AN-5: 접힌 검색 대신 물어보기가 화면 맨 위에 있다
  await expect(page.locator('#ask-input')).toBeVisible();
});

test('내린 화면(AN-4)의 옛 주소는 대신 여는 곳으로, 어디에도 단추가 없다', async ({ page }) => {
  test.setTimeout(120_000);
  await asSong(page);
  for (const [id, to] of Object.entries(RETIRED) as [Destination, Destination][]) {
    await page.goto(isMerged(id) ? MERGED[id].oldPath : ownPathOf(id));
    await expect.poll(() => new URL(page.url()).pathname, { message: id }).toBe(new URL(ownPathOf(to), 'http://x').pathname);
    await ready(page);
    await expect(page.locator('main h1').first(), id).toBeVisible();
  }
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
  // 세 단계와 추가 기능 두 줄이 전부다: 기능 소개(화면 조각) · 기능 목록은 없다(지도교수 의견, 2026-12-29)
  for (const gone of ['[data-core]', '[data-fragment-slot]', '[data-more-group]', '[data-more-toggle]', '[data-guide-link]']) await expect(page.locator('main').locator(gone), gone).toHaveCount(0);
  await expect(page.locator('main').getByRole('heading', { level: 2 })).toHaveText(['목표 고르기', '내 상태 넣기', '로드맵에 과목 넣기', '추가 기능']);
  await expect(page.locator('main').getByRole('link')).toHaveCount(5);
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
