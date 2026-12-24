// SW연계전공: 이어지는 트랙에만 카드가 나오고, 홈 한 줄은 신청 기간에만 보인다. 마감 뒤에는 신청하라고 하지 않는다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

const OPEN = new Date('2026-12-28T10:00:00+09:00');
/** 가상 학생 김상상의 제2트랙만 비즈니스애널리틱스트랙으로 바꾼 값 */
const base = JSON.parse(readFileSync(join(process.cwd(), 'src/data/scenarios/kim-sangsang.json'), 'utf8')) as Record<string, unknown> & { slots: object };
const mine = { student: { ...base, id: 'me', name: '연계 시험', slots: { ...base.slots, secondary: 'track-sclscn-5338' } }, enrolled: [], goals: { interests: [] }, readCourses: 0 };

const asMe = async (page: Page, now: Date) => {
  await prepare(page);
  await page.clock.setFixedTime(now);
  await page.addInitScript((v) => localStorage.setItem('hdh-me-v1', v), JSON.stringify(mine));
  await page.goto('/#me');
  await ready(page);
};

test('트랙 조합: 이어지는 트랙에만 카드가 나오고, 마감 뒤에는 말이 바뀐다', async ({ page }) => {
  await prepare(page);
  await page.clock.setFixedTime(OPEN);
  await page.goto('/explore?a=track-sclscn-5338&b=track-bigdata');
  await ready(page);
  const card = page.locator('[data-linked-major]');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('AI·비즈니스 융합 연계전공');
  await expect(card).toContainText('2027학년도 신설');
  await expect(card.locator('[data-linked-apply]')).toHaveText('1월 3일 오후 1시까지 신청해요');
  await expect(card).toContainText('컴퓨터공학부 트랙이 있으면');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await page.goto('/explore?a=track-biz-econ&b=track-econ-fin');
  await ready(page);
  await expect(page.locator('[data-pair-facts]')).toBeVisible();
  await expect(card).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2027-03-02T10:00:00+09:00'));
  await page.goto('/explore?a=track-design-5105&b=track-sclscn-5338');
  await ready(page);
  await expect(card).toHaveCount(2);
  await expect(card.first().locator('[data-linked-apply]')).toContainText('이번 신청은 1월 3일에 끝났어요');
});

test('홈: 이어지는 트랙 학생에게 신청 기간에만 한 줄이 보이고, 누르면 트랙 조합으로 간다', async ({ page }) => {
  await asMe(page, OPEN);
  const row = page.locator('[data-now-row]').filter({ hasText: 'AI·비즈니스 융합 연계전공 신청' });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('마감까지 6일');
  await row.click();
  await expect(page.getByRole('dialog')).toContainText('비즈니스애널리틱스트랙 과목 17개가 이 과정 과목이에요');
  await page.getByRole('dialog').getByRole('button', { name: '바로 가기' }).click();
  await expect(page).toHaveURL(/\/explore/);
  await expect(page.locator('[data-linked-major="Y064"]')).toBeVisible();
});

test('홈: 마감 뒤(시연 날)에는 한 줄이 없다', async ({ page }) => {
  await asMe(page, new Date('2027-01-11T14:00:00+09:00'));
  await expect(page.getByRole('button', { name: /연계 시험/ })).toBeVisible();
  await expect(page.locator('[data-now-row]').first()).toBeVisible();
  await expect(page.getByText('연계전공 신청')).toHaveCount(0);
});
