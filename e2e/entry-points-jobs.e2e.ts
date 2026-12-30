// 내 성적표로 시작하기: 비교과 포인트를 붙여 넣고, 고른 학과 · 트랙의 진로에서 목표를 고른다. 성적표와 점수는 가상 값이다.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

const next = (page: Page) => page.getByRole('button', { name: '다음', exact: true }).click();

test('융합보안학과: 비교과 화면을 붙여 넣으면 점수가 들어가고, 학과 진로가 로드맵의 목표가 된다', async ({ page }) => {
  await prepare(page);
  await page.goto('/input');
  await ready(page);
  await page.getByLabel('입학년도').selectOption('2024');
  await page.getByLabel('소속 학부·학과').selectOption('융합보안학과');
  await next(page);
  await page.locator('textarea').fill(readFileSync('tests/transcript/dept-security.txt', 'utf8'));
  await page.getByRole('button', { name: '내용 인식하기' }).click();
  await next(page);

  const box = page.locator('[data-points-paste]');
  const number = box.getByLabel('졸업 인정 비교과 포인트');
  await expect(box).toContainText('비우면 0점으로 세서 졸업이 실제보다 늦게 나올 수 있어요');
  await box.getByLabel('비교과 포인트 화면 붙여넣기').fill('취업 특강\t10');
  await expect(box.getByRole('status')).toContainText('찾지 못했어요');
  await expect(number).toHaveValue('');
  await box.getByLabel('비교과 포인트 화면 붙여넣기').fill('이번 학기 취득\t60\n전체 누적\t700\n졸업 인정\t640');
  await expect(box.getByRole('status')).toHaveText('졸업 인정 640점을 넣었어요. 다르면 고쳐 주세요');
  await expect(number).toHaveValue('640');
  await expect(box).not.toContainText('비우면 0점으로');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await next(page);

  const dept = page.locator('[data-job-group="dept-convergence-security"]');
  await expect(dept.getByRole('button')).toHaveCount(7);
  await dept.getByRole('button', { name: '6개 더 보기' }).click();
  await expect(dept.getByRole('button')).toHaveCount(13);
  await dept.getByRole('button', { name: '국가망 보안 관리 전문가' }).click();
  await dept.getByRole('button', { name: '접기' }).click();
  // 접어도 고른 진로는 보인다
  await expect(dept.getByRole('button', { name: '국가망 보안 관리 전문가' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-job-group="general"]').getByRole('button', { name: '침해사고 대응 담당자' })).toBeVisible();
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: '다 했어요' }).click();
  await expect(page).toHaveURL(/\/roadmap$/);
  await expect(page.locator('[data-goal-open]')).toContainText('국가망 보안 관리 전문가');
  // 붙여 넣은 글은 저장하지 않고 점수만 남긴다
  const saved = await page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
  expect(saved).not.toContain('취득');
  await page.goto('/activities');
  await ready(page);
  await expect(page.locator('main')).toContainText('160');
});

test('신입생: 두 트랙을 고르면 두 트랙의 진로가 나오고, 트랙을 바꾸면 앞 트랙의 진로는 풀린다', async ({ page }) => {
  await prepare(page, { simple: true });
  await page.goto('/input');
  await ready(page);
  await page.locator('[data-freshman-toggle]').click();
  const form = page.locator('[data-freshman-form]');
  await expect(form.locator('[data-job-group]')).toHaveCount(1);
  await form.getByLabel('소속 학부·학과').selectOption('컴퓨터공학부');
  await form.getByLabel('제1트랙').selectOption('track-engineering-4903');
  await form.getByLabel('제2트랙').selectOption('track-bigdata');
  await expect(form.locator('[data-job-group]')).toHaveCount(3);
  // 가장 긴 진로 이름까지 펼쳐도 옆으로 넘치지 않는다
  await form.locator('[data-job-group="track-engineering-4903"]').getByRole('button', { name: /더 보기$/ }).click();
  await noHorizontalScroll(page);
  const job = form.locator('[data-job-group="track-engineering-4903"]').getByRole('button').first();
  await job.click();
  await expect(job).toHaveAttribute('aria-pressed', 'true');
  await form.getByLabel('제1트랙').selectOption('track-bigdata');
  await expect(form.locator('[data-job-picker] [aria-pressed="true"]')).toHaveCount(0);
  expect(await axe(page)).toEqual([]);
});
