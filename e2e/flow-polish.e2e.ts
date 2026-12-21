// AK-2 흐름 다듬기: 3단계 흐름(첫 화면 → 체험(1학년) → 목표 고르기 → 로드맵에 과목 넣기 → 홈), 체험 시작 카드 3장,
// 신입생 시작(세 가지만), 첫 화면 길이 · 처음부터 보이는 구역, 졸업 후 5년 빈 칸 하나, 로드맵 아래 고정 버튼 두 개. PC · 휴대폰 두 크기에서 돈다.
import { expect, test, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

const flat = async (page: Page, sel: string) => (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ');

test('3단계 흐름: 첫 화면 → 체험(1학년) → 목표 고르기 → 로드맵에 과목 넣기 → 홈 졸업 줄이 내 로드맵 기준으로', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await ready(page);
  // 첫 화면 버튼은 수강 계획 비교 체험(/?demo=1, D-035), 거기서 "다른 체험 학생 고르기"로 체험 시작 카드에 간다
  await page.locator('[data-landing-hero]').getByRole('link', { name: '체험 학생으로 시작하기' }).click();
  await expect(page).toHaveURL(/\?demo=1$/);
  await page.locator('main').getByRole('link', { name: '다른 체험 학생 고르기' }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: '어떤 학생인가요?' })).toBeVisible();
  await expect(page.locator('[data-trial-type]')).toHaveCount(3);
  await page.locator('[data-trial-type="freshman"]').click();
  await expect(page).toHaveURL(/\/$/);
  await ready(page);
  // 신입생 홈 위쪽: 이번 학기 할 일 3개와 트랙 고르기까지
  const top = page.locator('[data-freshman-top]');
  await expect(top).toBeVisible();
  await expect(top.locator('ol > li')).toHaveCount(3);
  await expect(top.locator('[data-freshman-dday]')).toContainText('트랙');
  // 이번 학기(2026-2) 과목은 수강 중이라 홈 "다음 학기"는 그다음 학기(2027-1)
  await expect(page.locator('[data-answer="next"]')).toContainText('2027-1');
  const before = await flat(page, '[data-plan-summary]');
  expect(before).toContain('자동으로 짠 계획');
  const when = before.match(/(\d{4}년 \d{1,2}월)에 졸업/)![1];

  // ① 목표 고르기
  await page.goto('/roadmap');
  await ready(page);
  // 목표가 있으면 목표 줄의 화살표, 없으면 "목표 고르기"
  await page.locator('[data-goal-open], [data-guide="roadmap-goal-pick"]').first().click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('목표 직무').selectOption('sec');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-goal-head]')).toContainText('침해사고 대응 담당자');

  // ③ 로드맵에 과목 넣기
  const picks = page.locator('[data-pick]');
  const n = await picks.count();
  await page.getByRole('button', { name: '더하기', exact: true }).first().click();
  await page.getByTestId('course-option').first().click();
  await expect(picks).toHaveCount(n + 1);

  // 결과: 홈 맨 위 졸업 줄이 내 로드맵 기준으로 바뀌고, 졸업 시기는 로드맵과 같다
  await page.goto('/');
  await ready(page);
  const after = await flat(page, '[data-plan-summary]');
  expect(after).toContain('내 로드맵');
  expect(after).not.toContain('자동으로 짠 계획');
  expect(after).toContain('침해사고 대응 담당자');
  expect(after).toContain(`${when}에 졸업`);
  await noHorizontalScroll(page);
});

test('체험 시작: 다른 학생 보기는 접혀 있고, 펴면 나머지 체험 학생 · 운영자 · 통합 로그인(준비 중)은 아래 작은 카드', async ({ page }) => {
  await page.goto('/login');
  await ready(page);
  const others = page.locator('[data-trial-others]');
  await expect(others).not.toHaveAttribute('open', '');
  await others.locator('summary').click();
  await expect(others.locator('[data-guide="pick-park"]')).toBeVisible();
  await expect(others.locator('[data-guide="pick-lee"]')).toHaveCount(0);
  await expect(page.locator('[data-trial-sso]')).toContainText('준비 중');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
});

test('신입생 시작: 세 가지만 넣으면 4년 계획 초안이 홈에', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/input');
  await ready(page);
  await page.locator('[data-freshman-toggle]').click();
  const form = page.locator('[data-freshman-form]');
  await expect(form).toBeVisible();
  await expect(form.locator('select')).toHaveCount(2);
  await form.getByRole('button', { name: '침해사고 대응 담당자' }).click();
  await page.getByRole('button', { name: '4년 계획 만들기' }).click();
  await expect(page).toHaveURL(/\/$/);
  await ready(page);
  await expect(page.locator('[data-freshman-top]')).toBeVisible();
  await expect(page.locator('[data-plan-summary]')).toContainText(/\d{4}년 \d{1,2}월/);
  await page.goto('/roadmap');
  await ready(page);
  await expect(page.locator('[data-pick]').first()).toBeVisible();
});

test('첫 화면: 1440×900에서 7장 이하, 아래 구역은 들어오기 전에도 보인다(투명에서 시작하지 않음)', async ({ page }) => {
  test.skip(page.viewportSize()!.width < 1024, 'PC 기준');
  await page.goto('/');
  await ready(page);
  const hidden = await page.evaluate(() => [...document.querySelectorAll('.hdh-reveal, .hdh-hero-card')].filter((e) => Number(getComputedStyle(e).opacity) < 0.99).length);
  expect(hidden).toBe(0);
  for (let y = 0; y < 9000; y += 700) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(120);
  }
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(h).toBeLessThanOrEqual(900 * 7);
});

test('로드맵: 졸업 후 5년은 빈 칸 하나와 더하기, 아래 고정 버튼 두 개(이미지로 저장 · 주소로 공유)', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.goto('/#lee');
  await ready(page);
  await page.goto('/roadmap');
  await ready(page);
  const bar = page.locator('[data-roadmap-share]');
  await expect(bar.locator('[data-share-image]')).toBeVisible();
  await expect(bar.locator('[data-share-url]')).toBeVisible();
  await expect(bar.locator('[data-share-url]')).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, 0));
  const dl = page.waitForEvent('download');
  await bar.locator('[data-share-image]').click();
  expect((await dl).suggestedFilename()).toMatch(/\.png$/);
  const mini = page.locator('[data-roadmap-map]').getByRole('navigation', { name: '전체 지도' });
  if ((await mini.count()) > 0) await mini.getByRole('button', { name: '목표' }).click();
  const cell = page.locator('[data-map-after="1"]').first();
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const after = page.getByRole('dialog', { name: '졸업 후 5년' }).locator('[data-after-graduation]');
  const boxes = after.locator('textarea');
  const filled = await after.evaluate((el) => [...el.querySelectorAll('textarea')].filter((t) => (t as HTMLTextAreaElement).value.trim()).length);
  // 빈 칸은 하나만
  await expect(boxes).toHaveCount(filled + 1);
  await after.locator('[data-after-add]').click();
  await expect(boxes).toHaveCount(filled + 2);
});
