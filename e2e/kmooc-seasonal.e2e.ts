// AF-5(2026-12-04): K-MOOC 학점 반영과 계절학기 한눈에.
// 송바름(song) 로드맵의 데이터 시각화 기초(K-MOOC): 시간을 모르면 "예상 1학점 · 심의 전", 750분을 넣으면 2학점, 인정이면 "2학점 인정".
// 졸업요건 · 로드맵의 계절학기 카드(12월 4일: 겨울 수강신청 시기), 졸업 당김 한 줄, 공지 탭 "계절학기" 칩. 오늘 날짜는 시계를 고정해 본다.
import { test, expect, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

const TODAY = new Date('2026-12-04T03:00:00Z'); // 한국 시각 12월 4일 정오

test.beforeEach(async ({ page }) => {
  await prepare(page);
  await page.clock.setFixedTime(TODAY);
});

async function start(page: Page, path: string) {
  await page.goto('/#song');
  await ready(page);
  await page.goto(path);
  await ready(page);
}

test('K-MOOC 칸: 예상 1학점(심의 전) → 750분이면 2학점 → 인정됨이면 "2학점 인정"', async ({ page }, info) => {
  await start(page, '/roadmap');
  if (info.project.name === 'mobile') {
    // 휴대폰: 지금 학기 지도 칸의 "+n"(다 못 보인 과목) → 학기 표
    await page.locator('[data-map-phone-open] button', { hasText: /^\+\d+$/ }).first().click();
  }
  const row = page.getByRole('button', { name: /데이터 시각화 기초\(K-MOOC\)/ }).first();
  await row.scrollIntoViewIfNeeded();
  await expect(row).toContainText('예상 1학점');
  await row.click();
  const panel = page.locator('[data-kmooc-panel]');
  await expect(panel.locator('p').first()).toHaveText('자율교양 · 예상 1학점 · 심의 전 · P/F · 수강신청 학점 미포함');
  await expect(panel).toContainText('시간을 넣으면 정확해져요');
  await expect(panel.locator('ol li')).toHaveCount(5);
  await panel.locator('[data-kmooc-time]').fill('374');
  await expect(panel.locator('p').first()).toContainText('인정 기준 미달');
  await panel.locator('[data-kmooc-time]').fill('750');
  await expect(panel.locator('[data-kmooc-right]')).toHaveText('예상 2학점');
  await panel.locator('[data-kmooc-step]').selectOption('recognized');
  await expect(panel.locator('p').first()).toHaveText('자율교양 · 2학점 인정 · P/F · 수강신청 학점 미포함');
  const v = await axe(page);
  expect(v.map((x) => x.id)).toEqual([]);
});

test('졸업요건: 계절학기 카드(겨울 수강신청 시기 · 12학점이면 1학기 당겨짐 · 링크 · 빈 공지 안내)', async ({ page }) => {
  await start(page, '/status?tab=requirements');
  const card = page.locator('[data-seasonal-card]');
  await card.scrollIntoViewIfNeeded();
  await expect(card.locator('[data-seasonal-now]')).toHaveText('겨울 계절학기 수강신청 시기 · 학사공지 확인(12월 21일 개강)');
  await expect(card.locator('[data-seasonal-pull]')).toHaveText('계절학기 12학점이면 졸업이 1학기 당겨져요(2028년 2월)');
  await expect(card.getByRole('link', { name: '계절학기 안내(학교)' })).toHaveAttribute('href', 'https://www.hansung.ac.kr/hansung/6224/subview.do');
  await expect(card.locator('[data-seasonal-notices]')).toContainText('학교 공지사항에서 확인해요');
  await noHorizontalScroll(page);
  const v = await axe(page);
  expect(v.map((x) => x.id)).toEqual([]);
});

test('공지 탭: "계절학기" 칩을 누르면 빈 안내와 기준일', async ({ page }) => {
  await start(page, '/notices');
  await page.getByRole('button', { name: /^계절학기/ }).click();
  await expect(page.getByText('2026-11-26까지 모은 공지에는 계절학기 · K-MOOC · 학점교류 공지가 없어요')).toBeVisible();
});

test('홈: 12월은 K-MOOC 2학기분 제출 달이라 할 일에 "이수증을 받아 교학팀에 내요"', async ({ page }) => {
  await start(page, '/');
  await expect(page.getByText('데이터 시각화 기초(K-MOOC): 이수증을 받아 상상력교양대학 교학팀에 내요').first()).toBeVisible();
});
