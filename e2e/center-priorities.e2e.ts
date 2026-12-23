// AL-2 센터가 요구한 기능을 찾는 길: 로드맵 고르기 · 관리(이름 바꾸기 · 지우기 되돌리기) · 내보내기 · 같은 조합 학생에게 묻기 · 선배 로드맵 · 내 결과 한 줄.
import { expect, test } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

test('로드맵 고르기: 복사 → 대표로 지정 → 전체 관리에서 이름 바꾸기 → 지우기 → 되돌리기', async ({ page }) => {
  await page.goto('/#song/roadmap');
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  const picker = page.locator('[data-roadmap-picker]');
  await picker.click();
  await expect(page.locator('[data-picker-item]')).toHaveCount(1);
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-picker="copy"]').click();
  await expect(picker).toContainText('사본');
  await picker.click();
  await expect(page.locator('[data-picker-item]')).toHaveCount(2);
  await page.locator('[data-picker="representative"]').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await picker.click();
  // 대표가 맨 위로 온다
  await expect(page.locator('[data-picker-item]').first()).toContainText('사본');
  await page.locator('[data-picker="manage"]').click();
  await expect(page).toHaveURL(/tab=roadmaps/);
  const cards = page.locator('[data-roadmap-card]');
  await expect(cards).toHaveCount(2);
  await cards.first().getByRole('button', { name: '이름 바꾸기' }).click();
  await cards.first().getByLabel('로드맵 이름').fill('빨리 졸업하는 안');
  await cards.first().getByRole('button', { name: '저장' }).click();
  await expect(cards.first()).toContainText('빨리 졸업하는 안');
  await cards.first().getByRole('button', { name: '지우기' }).click();
  await expect(cards).toHaveCount(1);
  await page.locator('[data-roadmap-removed]').getByRole('button', { name: '되돌리기' }).click();
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText('빨리 졸업하는 안');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
});

test('상담 › 물어볼 곳에서 같은 조합 학생에게 묻기, 1학년 홈에서 선배 로드맵(예시)', async ({ page }) => {
  await page.goto('/#lee');
  await ready(page);
  // AM-3: 홈에는 할 일 세 줄까지. 나머지(선배 로드맵)는 "전체 보기"의 할 일 화면에
  await page.locator('[data-home-card="now"]').getByRole('button', { name: '전체 보기' }).click();
  await page.locator('[data-todo-list]').getByText('선배 로드맵 둘러보기(예시)').click();
  await expect(page).toHaveURL(/tab=shared/);
  await expect(page.locator('main').getByText('예시 · 졸업 동문', { exact: true }).first()).toBeVisible();
  await page.goto('/consult');
  await ready(page);
  await page.locator('[data-ask-community]').click();
  await expect(page).toHaveURL(/\/community$/);
});

test('비교하기 · 만약에 카드에 내 결과 한 줄', async ({ page }) => {
  await page.goto('/#song');
  await ready(page);
  await page.goto('/roadmap/compare');
  await expect(page.locator('[data-card-result="change"]')).toContainText(/남은 학점 \d+학점 → \d+학점/);
  await page.goto('/whatif');
  await expect(page.locator('[data-card-result="navigate"]')).toContainText(/놓치면 1년 밀리는 과목/);
  await expect(page.locator('[data-card-result="retake"]')).toContainText(/평점/);
  await noHorizontalScroll(page);
});
