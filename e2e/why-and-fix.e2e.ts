// "졸업까지 할 일"(AL-3): 송바름 졸업요건 → 과목 넣기 → 로드맵에 보임 → 되돌리기. 고르기 후보와 상담 질문 더하기.
import { expect, test, type Page } from '@playwright/test';
import { axe, boardCells, noHorizontalScroll, prepare, ready, showTerm } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

async function open(page: Page, who: string, path: string) {
  await page.goto(`/#${who}`);
  await page.waitForFunction(() => location.hash === '');
  await page.goto(path);
  await ready(page);
}
const gaps = (page: Page) => page.locator('[data-gap-list]');
const course = (page: Page) => boardCells(page).filter({ hasText: '국제금융론' });

test('송바름: 로드맵에서 뺀 필수 과목을 졸업요건에서 넣으면 로드맵에 보이고, 되돌릴 수 있다', async ({ page }) => {
  await open(page, 'song', '/roadmap');
  await showTerm(page, 7);
  await course(page).click();
  await page.getByRole('dialog').locator('[data-item-remove]').click();
  await expect(course(page)).toHaveCount(0);

  await page.goto('/status?tab=requirements');
  await ready(page);
  const row = gaps(page).locator('[data-gap]').first();
  await expect(row).toContainText('제1트랙 전공필수 3학점');
  await expect(row).toContainText('국제금융론은 1학기에만 열려요');
  await row.getByRole('button', { name: '국제금융론 2027-1에 넣기' }).click();
  await expect(page.locator('[data-gap-done]')).toContainText('국제금융론을 2027-1에 넣었어요');
  await expect(page.locator('[data-gap-effect]')).toContainText('계획 뒤 모자란 학점 3 → 0');
  await expect(row).toHaveAttribute('data-gap-kind', 'view');

  await page.goto('/roadmap');
  await ready(page);
  await showTerm(page, 7);
  await expect(course(page)).toHaveCount(1);
});

test('박세종: 일반선택은 넣을 수 있는 과목에서 이름으로 찾아 고르고, 되돌리면 그대로. 졸업시험은 상담 질문에 더한다', async ({ page }) => {
  await open(page, 'park', '/status?tab=requirements');
  await gaps(page).locator('[data-gap-more]').click();
  const free = gaps(page).locator('[data-gap="free"]');
  await free.getByRole('button', { name: '과목 고르기' }).click();
  const picks = free.locator('[data-gap-picks] li');
  // 천 과목이 넘으면 200개까지만 그리고 이름으로 찾는다
  await expect(picks).toHaveCount(200);
  await free.getByLabel('과목 이름으로 찾기').fill('경영');
  await expect(picks.first()).toContainText('경영');
  const names = await picks.allInnerTexts();
  expect(names.length).toBeGreaterThan(1);
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
  await picks.first().getByRole('button').click();
  await expect(page.locator('[data-gap-done]')).toBeVisible();
  // 빈 학점 칸을 과목으로 바꾼 것이라 졸업 시기 · 모자란 학점은 그대로: 달라졌다고 말하지 않는다
  await expect(page.locator('[data-gap-effect]')).toHaveCount(0);
  await page.locator('[data-gap-undo]').click();
  await expect(page.locator('[data-gap-done]')).toHaveCount(0);
  await free.getByRole('button', { name: '과목 고르기' }).click();
  await free.getByLabel('과목 이름으로 찾기').fill('경영');
  await expect(picks).toHaveText(names.map((n) => new RegExp(n.split('\n')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))));

  const exam = gaps(page).locator('[data-gap="exam"]');
  await exam.getByRole('button', { name: '상담 질문에 더하기' }).click();
  await exam.getByRole('button', { name: '상담 카드 보기' }).click();
  await expect(page).toHaveURL(/tab=consult-card/);
  await expect(page.locator('[data-guide="consult-questions"]').locator('input, textarea').last()).toHaveValue('졸업시험·논문은 언제, 어떻게 준비하면 될까요?');
});

test('이새로이: 선택필수교양은 영역마다 모두 보이고, 영역 단추로 내려가 대면 · 온라인 시간을 보고 넣는다', async ({ page }) => {
  await open(page, 'lee', '/status?tab=requirements');
  await gaps(page).locator('[data-gap-more]').click();
  const row = gaps(page).locator('[data-gap="liberal:areas"]');
  await row.getByRole('button', { name: '과목 고르기' }).click();
  await expect(row.locator('[data-pick-group]')).toHaveCount(4);
  expect(await row.locator('[data-pick-group] li').count()).toBeGreaterThan(100);
  await row.getByRole('button', { name: /^융합교양 \d+과목$/ }).click();
  await expect(row.getByRole('heading', { name: /^융합교양/ })).toBeInViewport();
  await expect(row.locator('[data-pick-group]').last()).toContainText('대면 1.5시간 · 온라인 1.5시간');
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
  await row.locator('[data-pick-group]').last().locator('li').first().getByRole('button').click();
  await expect(page.locator('[data-gap-done]')).toBeVisible();
});
