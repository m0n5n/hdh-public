// AK-2 흐름 다듬기: 3단계 흐름(첫 화면 → 체험(1학년) → 목표 고르기 → 로드맵에 과목 넣기 → 홈), 체험 시작 카드 3장,
// 신입생 시작(세 가지만), 첫 화면 길이 · 처음부터 보이는 구역, 졸업 후 5년 빈 칸 하나, 로드맵 아래 고정 버튼 두 개. PC · 휴대폰 두 크기에서 돈다.
import { expect, test, type Page } from '@playwright/test';
import { addFirstCourse, axe, boardCells, noHorizontalScroll, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

const flat = async (page: Page, sel: string) => (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ');

test('3단계 흐름: 첫 화면 → 체험(1학년) → 목표 고르기 → 로드맵에 과목 넣기 → 홈 졸업 줄이 내 로드맵 기준으로', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await ready(page);
  // 첫 화면 버튼은 바로 체험 시작 카드(/login)로 간다(D-036)
  await page.locator('[data-landing-hero]').getByRole('link', { name: '체험 학생으로 둘러보기' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: '어떤 학생인가요?' })).toBeVisible();
  await expect(page.locator('[data-trial-type]')).toHaveCount(3);
  // 다 짠 예시의 1학년 이새로이(빈 로드맵에서 시작하는 카드는 e2e/blank-start.e2e.ts)
  await page.locator('[data-trial-others] summary').click();
  await page.locator('[data-guide="pick-lee"]').click();
  await expect(page).toHaveURL(/\/$/);
  await ready(page);
  // 신입생 홈(AM-3): 졸업 카드가 맨 위, 할 일은 한 곳에 세 줄까지, 트랙 고르기도 그 안의 한 줄
  const now = page.locator('[data-home-card="now"]');
  await expect(now.locator('[data-now-row]')).toHaveCount(3);
  await expect(now).toContainText('트랙 선택 일정과 조건 확인하기');
  const y = async (sel: string) => (await page.locator(sel).first().boundingBox())!.y;
  expect(await y('[data-plan-summary]')).toBeLessThan(await y('[data-home-card="now"]'));
  await expect(page.locator('[data-build]')).toHaveText(/과목 \d+칸 고르기/);
  // 이번 학기(2026-2) 과목은 수강 중이라 홈 "다음 학기"는 그다음 학기(2027-1)
  await expect(page.locator('[data-answer="next"]')).toContainText('2027-1');
  const before = await flat(page, '[data-plan-summary]');
  expect(before).toContain('자동으로 짠 계획');
  const when = before.match(/(\d{4}년 \d{1,2}월)에 졸업/)![1];

  // ① 목표 고르기
  await page.goto('/roadmap');
  await ready(page);
  // 머리의 목표 이름(없으면 "목표 직무를 골라 보세요")을 누른다
  await page.locator('[data-goal-open]').click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('목표 직무').selectOption('sec');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-board-head]')).toContainText('침해사고 대응 담당자');

  // ③ 로드맵에 과목 넣기
  const picks = boardCells(page);
  const n = await picks.count();
  await addFirstCourse(page);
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

test('체험 시작: 다 짠 예시 보기는 접혀 있고, 펴면 체험 학생 여덟 명 · 운영자 · 통합 로그인은 단추가 아닌 한 줄(AN-4)', async ({ page }) => {
  await page.goto('/login');
  await ready(page);
  const others = page.locator('[data-trial-others]');
  await expect(others).not.toHaveAttribute('open', '');
  await others.locator('summary').click();
  await expect(others.locator('[data-guide="pick-park"]')).toBeVisible();
  await expect(others.locator('[data-guide^="pick-"]')).toHaveCount(8);
  await expect(page.locator('[data-trial-sso]')).toHaveText('한성대 통합 로그인 · 학교 연동 뒤 열려요');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
});

test('신입생 시작: 트랙을 직접 고르면 빈 로드맵이 열리고, 채우면 졸업 시기가 나온다. 성적표 이야기는 하지 않는다', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/input');
  await ready(page);
  await page.locator('[data-freshman-toggle]').click();
  const form = page.locator('[data-freshman-form]');
  await expect(form).toBeVisible();
  // 트랙은 저절로 고르지 않는다(AN-1): 소속을 고른 뒤 두 칸을 직접 고를 때까지 단추가 잠긴다
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('내 로드맵 짜기');
  // 숨긴 단계 막대(재학생 입력용)는 빼고 보이는 글자만 본다
  expect(await page.locator('main').innerText()).not.toContain('성적표');
  await expect(form.locator('[data-year-note]')).toHaveText('2027학번 요건이 나오면 바뀔 수 있어요. 지금은 2024~2026학번 기준이에요');
  const finish = page.getByRole('button', { name: '빈 로드맵 열기' });
  await expect(finish).toBeDisabled();
  await form.getByLabel('소속 학부·학과').selectOption('IT융합공학부');
  await expect(form.getByLabel('제1트랙')).toHaveValue('');
  await form.getByLabel('제1트랙').selectOption({ label: '지능시스템트랙' });
  await expect(finish).toBeDisabled();
  await form.getByLabel('제2트랙').selectOption({ label: '사이버보안트랙' });
  await form.getByRole('button', { name: '침해사고 대응 담당자' }).click();
  await finish.click();
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  await expect(page.locator('[data-term-empty]')).toHaveCount(8);
  await expect(page.locator('[data-goal-open]')).toContainText('침해사고 대응 담당자');
  await page.locator('[data-tray-fill]').click();
  await expect(page.locator('[data-tray]')).toHaveCount(0);
  await page.goto('/');
  await ready(page);
  await expect(page.locator('main')).not.toContainText(/성적표|0과목|목표 없음/);
  await expect(page.locator('[data-plan-summary] [data-year-note]')).toHaveCount(1);
  await expect(page.locator('[data-home-card="now"] [data-now-row]').first()).toBeVisible();
  await expect(page.locator('[data-plan-summary]')).toContainText(/\d{4}년 \d{1,2}월/);
  await page.goto('/roadmap');
  await ready(page);
  await expect(boardCells(page).first()).toBeVisible();
});

test('첫 화면: 1440×900에서 바닥까지 3장 안(AN-4), 아래 구역은 들어오기 전에도 보인다(투명에서 시작하지 않음)', async ({ page }) => {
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
  expect(h).toBeLessThanOrEqual(900 * 3);
});

test('로드맵: 졸업 후 5년은 빈 칸 하나와 더하기, 내보내기 안에 이미지 저장 · 주소 공유(AL-2: 화면 아래 고정 버튼을 내보내기로 모음)', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.goto('/#lee');
  await ready(page);
  await page.goto('/roadmap');
  await ready(page);
  await expect(page.locator('[data-roadmap-share]')).toHaveCount(0);
  await page.getByRole('button', { name: '더보기', exact: true }).click();
  await page.locator('[data-menu="export"]').click();
  await expect(page.locator('[data-export="url"]')).toBeVisible();
  const dl = page.waitForEvent('download');
  await page.locator('[data-export="image"]').click();
  expect((await dl).suggestedFilename()).toMatch(/\.png$/);
  await expect(page.getByRole('dialog', { name: '내보내기' })).toHaveCount(0);
  // AO-2: 졸업 후 계획은 보드 아래 한 줄에서 연다
  await page.locator('[data-goal-step="after"] button').last().click();
  const after = page.getByRole('dialog', { name: '한 장 지도 · 졸업 후 계획' }).locator('[data-after-graduation]');
  const boxes = after.locator('textarea');
  const filled = await after.evaluate((el) => [...el.querySelectorAll('textarea')].filter((t) => (t as HTMLTextAreaElement).value.trim()).length);
  // 빈 칸은 하나만
  await expect(boxes).toHaveCount(filled + 1);
  await after.locator('[data-after-add]').click();
  await expect(boxes).toHaveCount(filled + 2);
});
