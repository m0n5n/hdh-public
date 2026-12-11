// 새 버전 자동 반영(T-4, src/features/app/update.ts): 서버가 새 버전을 알려 주면 "새 버전이 있어요" 띠가 보이고,
// 누르지 않아도 다음 화면 이동 때 그 주소를 새로 연다. 같은 버전으로는 두 번 새로 열지 않는다.
// 서버의 /version 응답만 바꿔(page.route) 새 배포를 흉내 낸다.
import { test, expect, type Page } from '@playwright/test';
import { openFooterLink, openTop, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

const mark = (page: Page) => page.evaluate(() => ((window as unknown as { __old?: number }).__old = 1));
/** 예전 화면의 표시가 남아 있나(새로 여는 중이면 null) */
const marked = (page: Page) => page.evaluate(() => (window as unknown as { __old?: number }).__old === 1).catch(() => null);

test('새 버전: 띠를 누르지 않아도 다음 화면 이동 때 새로 열고, 같은 버전으로 다시 열지는 않는다', async ({ page }) => {
  test.setTimeout(90_000);
  await page.route('**/version', (route) => route.fulfill({ json: { build: 'next-deploy' } }));
  await page.goto('/#kim');
  await ready(page);
  const strip = page.locator('[data-update-strip]');
  await expect(strip).toHaveCount(0);

  // 첫 이동: 아직 새 버전을 모른다 → 그대로 옮기고 서버에 묻는다 → 띠
  await mark(page);
  await openTop(page, '로드맵');
  await expect(page).toHaveURL(/\/roadmap$/);
  await expect(strip).toContainText('새 버전이 있어요');
  expect(await marked(page), '첫 이동은 화면을 새로 열지 않는다').toBe(true);

  // 다음 이동: 띠를 누르지 않았어도 새로 연다(예전 화면의 표시가 사라진다)
  await openFooterLink(page, '기능 한눈에');
  await expect(page).toHaveURL(/\/help\/features$/);
  await expect.poll(() => marked(page), { timeout: 15_000 }).toBe(false);
  await ready(page);

  // 새로 연 뒤: 첫 이동은 서버에 다시 묻기만 하고(띠), 그다음 이동은 같은 버전으로 이미 한 번 새로 열었으니 더는 열지 않는다(무한 새로 고침 막기)
  await mark(page);
  await openTop(page, '로드맵');
  await expect(page).toHaveURL(/\/roadmap$/);
  await expect(strip).toContainText('새 버전이 있어요');
  await openFooterLink(page, '기능 한눈에');
  await expect(page).toHaveURL(/\/help\/features$/);
  await page.waitForTimeout(1500);
  expect(await marked(page)).toBe(true);
});

test('지금 배포와 같은 버전이면 띠도 새로 열기도 없다', async ({ page }) => {
  await page.goto('/#kim');
  await ready(page);
  await mark(page);
  await openTop(page, '로드맵');
  await expect(page).toHaveURL(/\/roadmap$/);
  await page.waitForTimeout(1500);
  await openFooterLink(page, '기능 한눈에');
  await expect(page).toHaveURL(/\/help\/features$/);
  await page.waitForTimeout(1500);
  expect(await marked(page)).toBe(true);
  await expect(page.locator('[data-update-strip]')).toHaveCount(0);
});
