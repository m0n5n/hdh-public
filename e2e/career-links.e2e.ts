// 전공을 고른 학생에게 진로 이름과 자격증이 빈칸으로 남지 않는지: 시작 화면의 진로 목록과 로드맵의 목표 시트(자격증이 어느 전공 소개에 적힌 것인지). PC · 휴대폰 두 크기.
import { expect, test, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

/** 신입생으로 시작해 진로를 고르고 로드맵의 목표 시트를 연다 */
async function start(page: Page, affiliation: string, primary: string | null, unit: string, career: string) {
  await prepare(page, { simple: true });
  await page.goto('/input');
  await ready(page);
  await page.locator('[data-freshman-toggle]').click();
  const form = page.locator('[data-freshman-form]');
  await form.getByLabel('소속 학부·학과').selectOption(affiliation);
  if (primary) {
    await form.getByLabel(/^제1트랙/).selectOption(primary);
    await form.getByLabel(/^제2트랙/).selectOption('track-bigdata');
  }
  const group = form.locator(`[data-job-group="${unit}"]`);
  const more = group.getByRole('button', { name: /더 보기$/ });
  if (await more.count()) await more.click();
  await group.getByRole('button', { name: career, exact: true }).click();
  const title = await group.innerText();
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-guide="entry-next"]').click();
  await page.waitForURL(/\/roadmap/);
  await ready(page);
  await page.locator('[data-goal-open]').first().click();
  await expect(page.locator('[data-goal-package]')).toBeVisible();
  return title;
}

test('융합보안학과: 학과 소개에 자격증이 없어도 다른 전공 소개의 자격증을 어디 것인지와 함께 보여 준다', async ({ page }) => {
  await start(page, '융합보안학과', null, 'dept-convergence-security', '시스템 보안 전문가');
  const pack = page.locator('[data-goal-package]');
  await expect(pack).toContainText('내 전공 소개에는 없어서, 다른 전공 소개에 적힌 것을 보여 드려요');
  await expect(pack.getByRole('listitem').filter({ hasText: '정보보안기사' }).filter({ hasText: '외 3곳 소개' })).toBeVisible();
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
});

test('AI로봇융합트랙: 트랙가이드북에 없는 진로 이름은 학교 소개 페이지의 것이라고 적는다', async ({ page }) => {
  const title = await start(page, '기계전자공학부', 'track-engineering-4938', 'track-engineering-4938', '지능형 로봇 설계자');
  expect(title).toContain('AI로봇융합트랙 진로(학교 소개 페이지)');
  const pack = page.locator('[data-goal-package]');
  await expect(pack).toContainText('학교 소개 페이지의 진로 이름');
  await expect(pack.getByLabel('목표 직무').locator('option:checked')).toHaveText('지능형 로봇 설계자');
  await expect(pack.getByLabel('목표 직무').locator('optgroup[label="내 전공의 진로(학교 소개 페이지)"] option')).toHaveCount(12);
});
