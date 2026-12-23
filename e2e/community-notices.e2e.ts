// 조합별 커뮤니티(체험판: 가상 예시 · 이 브라우저에만 남는 글)와 오래된 공지 접기, 늦게 받는 "목표 준비" 숫자
import { test, expect } from '@playwright/test';
import { prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

test('커뮤니티: 가상 예시를 밝히고, 쓴 글은 새로고침해도 남고, 지울 수 있다', async ({ page }) => {
  await page.goto('/#song');
  await ready(page);
  await page.goto('/community');
  await ready(page);
  const main = page.locator('main').first();
  await expect(main.locator('[data-community-post="example"]').first()).toContainText('가상 예시');
  await expect(main).not.toContainText('63명');
  await main.getByLabel('글쓰기').fill('시연 전에 써 보는 글이에요');
  await main.getByRole('button', { name: '올리기' }).click();
  const mine = main.locator('[data-community-post="mine"]');
  await expect(mine).toContainText('시연 전에 써 보는 글이에요');
  await mine.getByLabel('댓글').fill('덧붙여요');
  await mine.getByRole('button', { name: '달기' }).click();
  await page.reload();
  await ready(page);
  await expect(mine).toContainText('시연 전에 써 보는 글이에요');
  await expect(mine).toContainText('덧붙여요');
  await mine.getByRole('button', { name: '지우기' }).click();
  await expect(mine).toHaveCount(0);
});

test('커뮤니티: 신고하면 내 화면에서 가려지고 다시 볼 수 있다', async ({ page }) => {
  await page.goto('/#song');
  await ready(page);
  await page.goto('/community');
  await ready(page);
  const posts = page.locator('[data-community-post="example"]');
  await expect(posts).toHaveCount(3);
  await posts.first().getByRole('button', { name: '신고' }).click();
  await expect(posts).toHaveCount(2);
  await page.getByRole('button', { name: '가린 글 1개 다시 보기' }).click();
  await expect(posts).toHaveCount(3);
});

test('공지: 발표일에는 오래된 공지를 3건만 보이고 학교 게시판으로 안내한다', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-11T10:00:00+09:00'));
  await page.goto('/#song');
  await ready(page);
  await page.goto('/notices');
  await ready(page);
  const old = page.locator('[data-notice-stale]');
  await expect(old).toHaveCount(3);
  await expect(page.locator('[data-notices-board]')).toContainText('학교 게시판');
  await page.locator('[data-notices-more]').click();
  expect(await old.count()).toBeGreaterThan(3);
  await expect(page.locator('[data-notices-more]')).toHaveCount(0);
});

test('홈과 로드맵: 목표 준비 숫자를 나중에 받아도 두 화면이 같다', async ({ page }) => {
  await page.goto('/#song');
  await ready(page);
  const brief = page.locator('[data-roadmap-brief]');
  await expect(brief).toContainText(/목표 준비 \d+개/);
  const line = (await brief.innerText()).match(/목표 준비 \d+개[^\n]*/)![0];
  await page.goto('/roadmap');
  await ready(page);
  // AM-2: 목표 준비 숫자는 머리의 목표를 누르면 열리는 시트 맨 위
  await page.locator('[data-goal-open]').click();
  await expect(page.locator('[data-goal-prep]').first()).toContainText(line);
});
