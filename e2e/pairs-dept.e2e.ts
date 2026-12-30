// 학과 학생의 트랙 조합: 제1 칸에서 자기 학과를 고를 수 있고, 로그인한 학과 학생은 자기 학과로 열린다.
import { expect, test, type Page } from '@playwright/test';
import { axe, fullView, noHorizontalScroll, pickTracksDirectly, ready, startAndFill } from './helpers';

test.beforeEach(async ({ page }) => {
  await fullView(page);
});

const open = async (page: Page, path: string) => {
  await page.goto(path);
  await ready(page);
};
const first = (page: Page) => page.getByLabel('제1트랙', { exact: true });

test('로그인 없이: 융합보안학과를 제1로 고르고 로드맵을 짠다', async ({ page }) => {
  await open(page, '/explore');
  await pickTracksDirectly(page);
  await first(page).selectOption('dept-convergence-security');
  // 학과는 하나로도 졸업해서 제2전공은 비어 있다. 원하면 더한다(D-065)
  await expect(page.locator('[data-pair-label]')).toHaveText('학과 전공만 하는 계획이에요');
  await page.getByLabel('제2트랙', { exact: true }).selectOption('track-bigdata');
  await expect(page.locator('[data-pair-label]')).toHaveText('학교가 추천한 조합이에요');
  await expect(page).toHaveURL(/a=dept-convergence-security&b=track-bigdata$/);
  await expect(page.locator('[data-pair-required]')).toContainText('정보보안개론');
  await expect(page.locator('[data-pair-facts]')).not.toContainText('졸업요건을 학과에 확인하세요');
  await expect(first(page).locator('option', { hasText: '확인 필요' })).toHaveCount(0);
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await startAndFill(page);
  await expect(page.locator('main')).toContainText('정보보안개론');
  await expect(page.locator('main')).toContainText('컴퓨터프로그래밍');
  // 다시 열어도 만든 조합 그대로이고, 제1은 자기 학과만 나온다
  await open(page, '/explore');
  await expect(first(page)).toHaveValue('dept-convergence-security');
  await expect(first(page).locator('option')).toHaveCount(1);
  await expect(page.getByLabel('제2트랙', { exact: true })).toHaveValue('track-bigdata');
});

test('제2전공 없음: 학과 전공만으로 로드맵을 짜고, 다시 열어도 없음이다', async ({ page }) => {
  await open(page, '/explore');
  await pickTracksDirectly(page);
  const second = page.getByLabel('제2트랙', { exact: true });
  // 트랙은 두 개를 골라야 해서 "없음"이 없다
  await expect(second.locator('option[value="none"]')).toHaveCount(0);
  await first(page).selectOption('dept-convergence-security');
  await expect(second).toHaveValue('none');
  await expect(page).toHaveURL(/a=dept-convergence-security&b=none$/);
  await expect(page.locator('[data-pair-label]')).toHaveText('학과 전공만 하는 계획이에요');
  await expect(page.locator('[data-pair-facts]')).toContainText('학과 전공 78학점');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  // 트랙으로 바꾸면 제2트랙이 다시 채워지고, 학과로 돌아오면 "없음" 그대로다
  await first(page).selectOption('track-bigdata');
  await expect(second).not.toHaveValue('none');
  await first(page).selectOption('dept-convergence-security');
  await expect(second).toHaveValue('none');
  await startAndFill(page);
  await expect(page.locator('main')).toContainText('정보보안개론');
  await open(page, '/explore');
  await expect(first(page)).toHaveValue('dept-convergence-security');
  await expect(second).toHaveValue('none');
});

test('내 성적표로 시작하기: 융합보안학과를 고르면 제2전공이 "없음"이고, 골랐다가 되돌릴 수 있다', async ({ page }) => {
  await open(page, '/input');
  const program = page.getByLabel('이수 과정', { exact: true });
  const second = page.getByLabel('제2트랙(제2전공)', { exact: true });
  await page.getByLabel('소속 학부·학과', { exact: true }).selectOption('융합보안학과');
  await expect(second).toHaveValue('none');
  await expect(program).toHaveValue('deep');
  await expect(page.locator('[data-same-dept]')).toBeVisible();
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await second.selectOption('track-bigdata');
  await expect(program).toHaveValue('convergence-1');
  await second.selectOption('none');
  await expect(program).toHaveValue('deep');
  // 이수 과정부터 융합전공 I로 바꾸면 저절로 고르지 않고 골라 달라고 한다
  await program.selectOption('convergence-1');
  await expect(second.locator('option:checked')).toHaveText('골라 주세요');
  // 트랙제 소속은 전과 같다
  await page.getByLabel('소속 학부·학과', { exact: true }).selectOption('컴퓨터공학부');
  await expect(program).toHaveValue('convergence-1');
  await expect(second.locator('option[value="none"]')).toHaveCount(0);
  await expect(second).not.toHaveValue('');
});

test('학과 체험 학생은 자기 학과가 제1로 골라져 있고, 내 학점은 전공 설계에서 본다(#park)', async ({ page }) => {
  await open(page, '/#park');
  await open(page, '/explore');
  await expect(first(page)).toHaveValue('dept-convergence-security');
  await page.getByRole('button', { name: '전공 설계에서 내 학점으로 보기' }).click();
  await expect(page).toHaveURL(/\/design/);
});
