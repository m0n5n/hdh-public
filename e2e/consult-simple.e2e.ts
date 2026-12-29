// 상담 · 상담 카드 · 학사일정은 할 일 하나만 펴 두고 나머지는 접는다(지도교수 의견, 2026-12-29). 접은 것을 펴면 예전처럼 되는지도 본다.
import { expect, test, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

async function open(page: Page, path: string) {
  await page.goto('/#song');
  await ready(page);
  await page.goto(path);
  await ready(page);
}

test('첫 화면: 묻는 칸 → 예시 셋 → 물어볼 곳 여섯 → 커뮤니티 → 맨 아래 상담 카드 단추', async ({ page }) => {
  await open(page, '/consult');
  const main = page.locator('main');
  await expect(main.locator('[data-ask-examples] button')).toHaveCount(3);
  await expect(main.locator('[data-guide="consult-topics"] [data-list-row]')).toHaveCount(6);
  await expect(main.locator('[data-topic-more]')).toBeVisible();
  const top = async (sel: string) => (await main.locator(sel).first().boundingBox())!.y;
  const order = await Promise.all(['#ask-input', '[data-ask-examples]', '[data-guide="consult-topics"]', '[data-ask-community]', '[data-consult-card-cta]'].map(top));
  expect(order).toEqual([...order].sort((a, b) => a - b));
  await main.locator('[data-consult-card-cta]').click();
  await expect(page).toHaveURL(/\/consult\?tab=consult-card$/);
  // 카드가 먼저, 공유와 기록은 접힌 칸
  await expect(main.getByRole('article')).toBeVisible();
  for (const fold of ['[data-guide="consult-share"]', '[data-consult-notes]']) await expect(main.locator(`${fold} > button`)).toHaveAttribute('aria-expanded', 'false');
});

test('학사일정: 앞으로의 일정과 내려받기만 펴 두고, 나머지는 더 보기 한 칸', async ({ page }) => {
  await open(page, '/calendar');
  const main = page.locator('main');
  await expect(main.getByRole('heading', { name: '앞으로의 일정' })).toBeVisible();
  await expect(main.locator('[data-calendar-export] button')).toBeEnabled();
  await expect(main.getByText('상담 뒤 할 일의 마감')).toHaveCount(0);
  const more = main.locator('[data-calendar-more]');
  for (const id of ['비교과 마감', '자격증 일정', '휴대폰 캘린더에 넣기']) await expect(more.getByRole('heading', { name: id, includeHidden: true })).toBeHidden();
  await more.locator('> button').click();
  for (const id of ['비교과 마감', '자격증 일정', '휴대폰 캘린더에 넣기']) await expect(more.getByRole('heading', { name: id })).toBeVisible();
  await expect(more.getByLabel('기준 날짜(체험)')).toBeVisible();
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
});

test('교수님 제안을 받아들이면 접힌 상담 기록이 펴져 정한 것이 바로 보인다', async ({ page }) => {
  await open(page, '/consult?tab=consult-card');
  await page.getByRole('button', { name: /읽기 전용 링크·QR 만들기/ }).click();
  await page.getByRole('button', { name: '링크 만들기', exact: true }).click();
  await page.getByRole('button', { name: '교수님 화면 체험으로 열기' }).click();
  await page.getByRole('button', { name: /교수님 화면(에 보관| 체험으로 보관하기)/ }).first().click();
  await page.goto('/advisor');
  await ready(page);
  await page.getByRole('button', { name: '자세히' }).first().click();
  await page.getByRole('textbox', { name: '정한 것 1' }).fill('다음 학기 전에 한 번 더 면담');
  await page.getByRole('button', { name: '학생에게 제안 보내기' }).click();
  await page.getByRole('button', { name: '학생 화면으로 돌아가기' }).click();
  await page.goto('/consult?tab=consult-card');
  await ready(page);
  const notes = page.locator('[data-consult-notes]');
  await expect(notes.locator('> button')).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: '정한 것으로 받아들이기' }).click();
  await expect(notes.locator('> button')).toHaveAttribute('aria-expanded', 'true');
  await expect(notes.getByRole('checkbox', { name: '다음 학기 전에 한 번 더 면담' })).toBeVisible();
});
