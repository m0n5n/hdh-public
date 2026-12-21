// 재수강 계산기(AK-3): 졸업요건의 "재수강 가능" 칩 → 계산기 → 과목 고르기 → 로드맵에 넣기 → 로드맵에 "재수강" 표시.
// 체험 학생 오누리(#oh, 가상)는 확률 및 통계(Y040004)를 D0로 받았다.
import { test, expect } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

test('졸업요건 칩 → 재수강 계산기 → 평점 오름 · 고른 과목 합 → 로드맵에 넣으면 "재수강"', async ({ page }) => {
  await page.goto('/#oh/requirements');
  await ready(page);
  const chip = page.locator('[data-retake-chip]');
  await expect(chip).toContainText('재수강 가능');
  await chip.click();
  await expect(page).toHaveURL(/\/retake$/);
  await ready(page);
  const row = page.locator('[data-retake-row="Y040004"]');
  await expect(row).toBeVisible();
  await expect(row.locator('[data-retake-gain]')).toHaveText(/^평점 \+0\.\d\d$/);
  await expect(page.getByText('A0를 받았다고 가정한 계산이에요')).toBeVisible();
  await expect(page.locator('[data-retake-left]')).toHaveText('12/12');
  await row.getByRole('checkbox').check();
  await expect(page.locator('[data-retake-selection]')).toContainText('→');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-retake-selection]').getByRole('button', { name: '고른 과목 모두 로드맵에 넣기' }).click();
  await expect(row.getByText('로드맵에 있음')).toBeVisible();
  await page.goto('/roadmap');
  await ready(page);
  // 다음 개설 학기(2027-2)는 접혀 있으니 열어서 본다.
  await page.getByRole('button', { name: /2027-2 .*계획 열기/ }).click();
  await expect(page.locator('main').getByText('재수강', { exact: false }).filter({ visible: true }).first()).toBeVisible();
});

test('졸업요건 › 만약에 카드에 재수강 계산기가 있다', async ({ page }) => {
  await page.goto('/#oh');
  await page.waitForFunction(() => location.hash === '');
  await page.goto('/whatif');
  await ready(page);
  await page.locator('[data-card-item="retake"]').click();
  await expect(page).toHaveURL(/\/retake$/);
  await expect(page.locator('[data-retake-list]')).toBeVisible();
});
