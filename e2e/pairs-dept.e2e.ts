// 학과 학생의 트랙 조합: 제1 칸에서 자기 학과를 고를 수 있고, 로그인한 학과 학생은 자기 학과로 열린다.
import { expect, test, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, ready } from './helpers';

const open = async (page: Page, path: string) => {
  await page.goto(path);
  await ready(page);
};
const first = (page: Page) => page.getByLabel('제1트랙', { exact: true });

test('로그인 없이: 융합보안학과를 제1로 고르고 4년 계획을 만든다', async ({ page }) => {
  await open(page, '/explore');
  await first(page).selectOption('dept-convergence-security');
  await expect(page.locator('[data-pair-label]')).toHaveText('학교가 추천한 조합이에요');
  await expect(page).toHaveURL(/a=dept-convergence-security&b=track-bigdata$/);
  await expect(page.locator('[data-pair-required]')).toContainText('정보보안개론');
  await expect(page.locator('[data-pair-facts]')).toContainText('졸업요건을 학과에 확인하세요');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: '이 조합으로 4년 계획 만들기' }).click();
  await page.waitForURL(/\/roadmap/);
  await ready(page);
  await expect(page.locator('main')).toContainText('정보보안개론');
  await expect(page.locator('main')).toContainText('컴퓨터프로그래밍');
  // 다시 열어도 만든 조합 그대로이고, 제1은 자기 학과만 나온다
  await open(page, '/explore');
  await expect(first(page)).toHaveValue('dept-convergence-security');
  await expect(first(page).locator('option')).toHaveCount(1);
  await expect(page.getByLabel('제2트랙', { exact: true })).toHaveValue('track-bigdata');
});

test('학과 체험 학생은 자기 학과가 제1로 골라져 있고, 내 학점은 전공 설계에서 본다(#park)', async ({ page }) => {
  await open(page, '/#park');
  await open(page, '/explore');
  await expect(first(page)).toHaveValue('dept-convergence-security');
  await page.getByRole('button', { name: '전공 설계에서 내 학점으로 보기' }).click();
  await expect(page).toHaveURL(/\/design/);
});
