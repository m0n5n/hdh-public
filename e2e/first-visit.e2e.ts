// 처음 온 학생: 상상력인재학부(자유전공)로 시작하기, 신입생에게 옛 트랙 숨기기, 고르지 않은 목표를 정하지 않기, 입학 전 안내, 메뉴의 할 일 · 학사일정 한 줄.
import { expect, test, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, openMenuItem, prepare, ready } from './helpers';

const OPEN = '상상력인재학부';
const AFFILIATION = '소속 학부·학과';
const box = (page: Page, label: string | RegExp) => page.locator('main').getByLabel(label);
const texts = (page: Page, label: string | RegExp) => box(page, label).locator('option').allInnerTexts();

test('상상력인재학부 신입생: 두 전공을 직접 고르고, 시작한 뒤 조합을 바꿔도 소속이 그대로다', async ({ page }) => {
  await prepare(page, { simple: true });
  await page.goto('/input');
  await ready(page);
  await page.locator('[data-freshman-toggle]').click();
  await box(page, AFFILIATION).selectOption(OPEN);
  await expect(page.locator('[data-open-major]')).toContainText('제1트랙은 예술학부만 빼고');
  const next = page.locator('[data-guide="entry-next"]');
  await expect(next).toBeDisabled();
  await expect(box(page, /^제1트랙/).locator('optgroup[label="예술학부"]')).toHaveCount(0);
  await box(page, /^제1트랙/).selectOption('track-biz-econ');
  await expect(next).toBeDisabled();
  await box(page, /^제2트랙/).selectOption('dept-convergence-security');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await next.click();
  await page.waitForURL(/\/roadmap/);
  await ready(page);

  await page.goto('/explore');
  await ready(page);
  await page.locator('[data-pair-direct], [data-pair-picks]').first().waitFor();
  if (await page.locator('[data-pair-direct]').isVisible()) await page.locator('[data-pair-direct]').click();
  await expect(box(page, /^제1트랙/).locator('optgroup[label="사회과학부"], option')).not.toHaveCount(0);
  await page.goto('/explore?a=track-bigdata&b=track-biz-econ');
  await ready(page);
  await page.locator('[data-pair-make] button').last().click();
  await page.waitForURL(/\/roadmap/);
  const saved = await page.evaluate(() => Object.values(localStorage).find((v) => v.includes('"admissionYear"') && v.includes('track-bigdata')) ?? '');
  expect(saved).toContain(`"affiliation":"${OPEN}"`);
});

test('신입생 칸에는 옛 트랙이 없고, 재학생 칸에는 있다', async ({ page }) => {
  await prepare(page, { simple: true });
  await page.goto('/input');
  await ready(page);
  expect(await texts(page, AFFILIATION)).toEqual(expect.arrayContaining([expect.stringContaining('IT융합공학부'), expect.stringContaining(OPEN)]));
  await box(page, AFFILIATION).selectOption('IT융합공학부');
  expect(await texts(page, /^제1트랙/)).toEqual(expect.arrayContaining([expect.stringContaining('사물인터넷트랙')]));
  await page.locator('[data-freshman-toggle]').click();
  expect((await texts(page, AFFILIATION)).join()).not.toContain('IT융합공학부');
  await box(page, AFFILIATION).selectOption('컴퓨터공학부');
  expect((await texts(page, /^제2트랙/)).join()).not.toContain('사물인터넷트랙');
});

test('상상력인재학부 재학생(23학번): 전공을 고르기 전에는 넘어가지 않는다', async ({ page }) => {
  await prepare(page, { simple: true });
  await page.goto('/input');
  await ready(page);
  await box(page, '입학년도').selectOption('2023');
  await box(page, AFFILIATION).selectOption(OPEN);
  const next = page.locator('[data-guide="entry-next"]');
  await expect(next).toBeDisabled();
  await box(page, /^제1트랙/).selectOption('track-bigdata');
  await expect(next).toBeDisabled();
  await box(page, /^제2트랙/).selectOption('track-biz-econ');
  await expect(next).toBeEnabled();
  expect(await axe(page)).toEqual([]);
});

test('계약학과는 빈칸이 남는다고 고를 때 알린다', async ({ page }) => {
  await prepare(page, { simple: true });
  await page.goto('/input');
  await ready(page);
  const school = await box(page, AFFILIATION).locator('option', { hasText: /^미래플러스대학/ }).getAttribute('value');
  await box(page, AFFILIATION).selectOption(school);
  await box(page, /^제1트랙/).selectOption({ label: '디지털콘텐츠디자인학과(계약학과)' });
  await expect(page.locator('[data-short-list]')).toContainText('전공 42학점이 빈칸으로 남아요');
});

test('트랙만 고르고 시작하면 고르지 않은 목표가 정해지지 않는다', async ({ page }) => {
  await prepare(page, { simple: true });
  await page.goto('/explore');
  await ready(page);
  await page.getByLabel('진로 · 학과 · 트랙 이름으로 찾기').fill('자유전공');
  await expect(page.locator('[data-pair-found]')).toContainText('두 전공을 골라요');
  await page.getByLabel('진로 · 학과 · 트랙 이름으로 찾기').fill('융합보안학과');
  await page.locator('[data-pair-found] [data-partner]').first().click();
  const start = page.locator('[data-pair-start]');
  await expect(start).toContainText('융합보안학과');
  await expect(start).not.toContainText('목표:');
  await start.locator('[data-pair-make] button').last().click();
  await page.waitForURL(/\/roadmap/);
  await ready(page);
  await expect(page.locator('main')).toContainText('목표 직무를 골라 보세요');
});

test('입학 전 신입생에게는 이번 학기 체크 · 모집 마감을 보이지 않고, 메뉴에는 할 일과 학사일정이 한 줄이다', async ({ page }) => {
  await prepare(page, { simple: true });
  await page.goto('/explore?a=track-biz-econ&b=track-econ-fin');
  await ready(page);
  await page.locator('[data-pair-make] button').last().click();
  await page.waitForURL(/\/roadmap/);
  await ready(page);
  await openMenuItem(page, '할 일 · 학사일정');
  await page.waitForURL(/\/todo$/);
  await ready(page);
  await expect(page.getByRole('button', { name: '이번 학기 체크' })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: '이 화면의 탭' })).toContainText('학사일정');
  await page.goto('/activities');
  await ready(page);
  await expect(page.locator('[data-recruit-later]')).toBeAttached();
  await expect(page.locator('[data-m-rail="recruiting"]')).toHaveCount(0);
  await page.goto('/inbox');
  await ready(page);
  await expect(page.locator('main')).not.toContainText('방학이에요');
  expect(await axe(page)).toEqual([]);
});
