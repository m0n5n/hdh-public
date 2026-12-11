// 사용 가이드로 들어오는 길(G-3): 체험 학생을 고른 직후 한 번 "어디부터 볼까요?", 화면 ⓘ의 설명 한 줄과 "1분 가이드 보기",
// 홈 바로 가기 맨 앞, 도움 맨 위 가이드 카드 3장, 첫 화면 기능 소개의 "1분 가이드".
import { test, expect, type Page } from '@playwright/test';
import { noHorizontalScroll, openMenuItem, prepare, ready } from './helpers';

/** 첫 방문 로고만 건너뛴다("어디부터 볼까요?"는 본다) */
async function fresh(page: Page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('hdh-intro-seen', '1');
      localStorage.setItem('hdh-install-hint', '1');
    } catch {
      // 저장이 막힌 브라우저
    }
  });
}

test('체험 학생을 고른 직후 한 번 "어디부터 볼까요?"가 뜨고, 카드를 누르면 그 재생 목록을 바로 재생한다. 다시 고르면 안 뜬다', async ({ page }) => {
  test.setTimeout(120_000);
  await fresh(page);
  await page.goto('/login');
  await ready(page);
  await page.locator('main').getByRole('button', { name: /송바름/ }).click();
  const sheet = page.getByRole('dialog', { name: '어디부터 볼까요?' });
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  await expect(sheet.getByRole('link')).toHaveCount(3);
  await sheet.getByRole('link', { name: /졸업까지 뭐 남았는지 보고 싶어요/ }).click();
  await expect(page).toHaveURL(/\/guide\?list=left$/);
  // 그 목록의 첫 장(이수 현황·졸업요건)을 포스터 없이 바로 재생
  await expect(page.locator('[data-guide-player="status"]')).toHaveAttribute('data-status', /playing|done/, { timeout: 20_000 });
  await expect(page.locator('[data-guide-playlist="left"]')).toHaveAttribute('aria-pressed', 'true');
  // 한 번 본 뒤에는 다시 뜨지 않는다
  await page.goto('/login');
  await ready(page);
  await page.locator('main').getByRole('button', { name: /송바름/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await ready(page);
  await page.waitForTimeout(800);
  await expect(sheet).toHaveCount(0);
});

test('"그냥 둘러볼게요"로 닫으면 홈에 그대로 있고 다시 뜨지 않는다. 바로가기 주소(#song)로 들어오면 뜨지 않는다', async ({ page }) => {
  await fresh(page);
  await page.goto('/#song');
  await ready(page);
  await page.waitForTimeout(800);
  await expect(page.getByRole('dialog', { name: '어디부터 볼까요?' })).toHaveCount(0);
  await page.goto('/login');
  await ready(page);
  await page.locator('main').getByRole('button', { name: /송바름/ }).click();
  const sheet = page.getByRole('dialog', { name: '어디부터 볼까요?' });
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  await sheet.getByRole('button', { name: '그냥 둘러볼게요' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
});

test.describe('가이드 링크', () => {
  test.beforeEach(async ({ page }) => prepare(page));

  test('화면 ⓘ: 이 화면이 무엇을 해 주는지 한 줄 + "1분 가이드 보기" → 그 화면의 가이드 장', async ({ page }) => {
    const CASES = [
      ['change', '트랙 바꾸면?', 'change', '6장 트랙 바꾸면?'],
      ['status', '이수 현황', 'status', '7장 이수 현황·졸업요건'],
      ['activities', '비교과·자격증', 'activities', '8장 비교과·마감'],
    ] as const;
    for (const [path, name, chapter, title] of CASES) {
      await page.goto(`/#song/${path}`);
      await ready(page);
      await page.locator('main [data-info-button]:visible').first().click();
      const sheet = page.getByRole('dialog', { name: '기준·출처' });
      await expect(sheet.locator('[data-page-feature]'), path).toContainText(name);
      const link = sheet.getByRole('link', { name: '1분 가이드 보기' });
      await expect(link, path).toHaveAttribute('href', `/guide?c=${chapter}`);
      await link.click();
      await expect(page, path).toHaveURL(new RegExp(`/guide\\?c=${chapter}$`));
      await expect(page.locator('[data-guide-chapter-title]'), path).toHaveText(title);
    }
  });

  test('사용 가이드로 가는 길: PC는 머리의 "?", 휴대폰은 ☰ 전체 메뉴', async ({ page, viewport }) => {
    await page.goto('/#song');
    await ready(page);
    if ((viewport?.width ?? 0) >= 640) await page.getByRole('banner').getByRole('link', { name: '사용 가이드', exact: true }).click();
    else await openMenuItem(page, '사용 가이드');
    await expect(page).toHaveURL(/\/guide$/);
  });

  test('도움 맨 위에 가이드 카드 3장: 누르면 그 재생 목록으로', async ({ page }) => {
    await page.goto('/#song/help');
    await ready(page);
    const cards = page.locator('[data-help-guides] a');
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(0)).toContainText('처음이에요');
    await cards.nth(2).click();
    await expect(page).toHaveURL(/\/guide\?list=change$/);
    await expect(page.locator('[data-guide-chapter-title]')).toHaveText('6장 트랙 바꾸면?');
    await noHorizontalScroll(page);
  });

  test('첫 화면 기능 소개 카드마다 "1분 가이드"', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const links = page.locator('[data-scene="core"] [data-guide-link]');
    await expect(links).toHaveCount(5);
    for (const l of await links.all()) await expect(l).toHaveAttribute('href', /^\/guide\?c=[a-z]+$/);
    await links.first().click();
    await expect(page).toHaveURL(/\/guide\?c=/);
    await expect(page.getByRole('heading', { level: 1, name: 'HDH, 이렇게 쓰세요' })).toBeVisible();
  });
});
