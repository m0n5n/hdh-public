// 재수강 계산기(AK-3): 졸업요건의 "재수강 가능" 칩 → 계산기 → 과목 고르기 → 로드맵에 넣기 → 로드맵에 "재수강" 표시.
// 체험 학생 오누리(#oh, 가상)는 확률 및 통계(Y040004)를 D0로 받았다.
import { test, expect } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready, showTerm } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

test('졸업요건 칩 → 재수강 계산기 → 평점 오름 · 고른 과목 합 → 로드맵에 넣으면 "재수강"', async ({ page }) => {
  await page.goto('/#oh/requirements');
  await ready(page);
  const chip = page.locator('[data-retake-chip]');
  await expect(chip).toContainText('재수강 가능');
  await chip.click();
  await expect(page).toHaveURL(/\/retake$/);
  await ready(page);
  const row = page.locator('[data-retake-row="Y040004"]');
  await expect(row).toBeVisible();
  await expect(row.locator('[data-retake-gain]')).toHaveText(/^평점 \+0\.\d\d$/);
  await expect(page.getByText('A0를 받았다고 가정한 계산이에요')).toBeVisible();
  await expect(page.locator('[data-retake-left]')).toHaveText('12/12');
  await row.getByRole('checkbox').check();
  await expect(page.locator('[data-retake-selection]')).toContainText('→');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-retake-selection]').getByRole('button', { name: '고른 과목 모두 로드맵에 넣기' }).click();
  await expect(row.getByText('로드맵에 있음')).toBeVisible();
  await page.goto('/roadmap');
  await ready(page);
  // AM-2: 보드의 칸에 "재수강"이 적힌다. 넣은 학기는 재수강 계산기가 정하므로(2027-2) 칸이 있는 학기를 찾아 그 학년을 연다
  const cell = page.locator('[data-roadmap-board] button[data-pick]', { hasText: '재수강' }).filter({ hasText: '확률 및 통계' }).first();
  await showTerm(page, Number((await cell.getAttribute('data-pick'))!.split(':')[0]));
  await expect(cell).toBeVisible();
});

test('졸업 내비의 탭에 재수강 계산기가 있다(AN-4: 만약에 카드 화면 대신)', async ({ page }) => {
  await page.goto('/#oh');
  await page.waitForFunction(() => location.hash === '');
  await page.goto('/navigate');
  await ready(page);
  await page.locator('[data-way-tab="retake"]').click();
  await expect(page).toHaveURL(/\/retake$/);
  await expect(page.locator('[data-retake-list]')).toBeVisible();
});

test('졸업요건(AO-2): 펼친 두 구역 · "왜?"는 하나만 · 맨 아래 접힌 칸은 펼칠 때 그린다(#oh)', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/#oh/requirements');
  await ready(page);
  const main = page.locator('main');
  const why = main.locator('[data-why]').filter({ visible: true });
  await expect(main.locator('[data-gap-list]')).toBeVisible();
  // 보이는 "왜?"는 총 이수 학점 카드의 하나. 졸업 시기 · 트랙 · 비교과는 그 카드의 "자세히"에
  await expect(why).toHaveCount(1);
  const more = main.locator('[data-grad-more-ways]');
  await more.getByRole('button', { name: /자세히/ }).click();
  await expect(more).toContainText('졸업 시기');
  await expect(more).toContainText('비교과 점수');
  await expect(more).toContainText('학과 전공 융합보안학과 학점');
  // 총 이수 학점 1 + 자세히 안 4(졸업 시기 · 학과 전공 · 비교과 · 학기 한도)
  await expect(why).toHaveCount(5);
  await more.locator('[data-why]').nth(1).click();
  await expect(page.getByRole('dialog')).toContainText('융합보안학과');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const folds = page.locator('[data-req-fold]');
  await expect(folds).toHaveCount(4);
  await expect(folds.nth(0)).toContainText('꼭 제때 들어야 하는 과목');
  await expect(folds.nth(1)).toContainText('재수강하면 평점이 얼마나 오르나');
  await expect(folds.nth(2)).toContainText('휴학하면 졸업이 언제로 밀리나');
  await expect(folds.nth(3)).toContainText('외국인 유학생이라면');
  await expect(page.locator('[data-retake-summary], [data-leave-quick]')).toHaveCount(0);
  // 꼭 제때 들어야 하는 과목: 졸업 내비의 목록
  await folds.nth(0).locator('h2 button').click();
  await expect(folds.nth(0).locator('[data-course-name]').first()).toBeVisible();
  // 재수강: 결론 한 줄과 가장 많이 올리는 조합
  await folds.nth(1).locator('h2 button').click();
  await expect(page.locator('[data-retake-summary]')).toContainText('다시 들을 수 있는 과목이 1개 있어요');
  await expect(page.locator('[data-retake-best]')).toContainText('확률 및 통계');
  // 휴학: 입력 두 개와 결론 한 문장. 옮겨지는 과목은 한 번 더 접혀 있다
  await folds.nth(2).locator('h2 button').click();
  const leave = page.locator('[data-leave-quick]');
  await expect(leave.locator('select')).toHaveCount(2);
  await expect(leave.locator('[data-leave-lead]')).toContainText('졸업');
  await expect(leave.locator('[data-leave-moved]')).toBeHidden();
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-retake-summary]').getByRole('button', { name: '재수강 계산기에서 과목 고르기' }).click();
  await expect(page).toHaveURL(/\/retake$/);
});

test('졸업요건(AO-2): C+ 이하 과목이 없으면 재수강 칸이 없다(#song)', async ({ page }) => {
  await page.goto('/#song/requirements');
  await ready(page);
  await expect(page.locator('[data-req-fold]')).toHaveCount(3);
  await expect(page.locator('[data-req-fold="retake"]')).toHaveCount(0);
});

test('비교과 · 할 일(AO-2): 접힌 칸 둘, 추천 카드의 역량 하나, 할 일은 목록 하나에 같은 일이 한 번', async ({ page }) => {
  await page.goto('/#lee/activities');
  await ready(page);
  await expect(page.locator('[data-act-fold]')).toHaveCount(2);
  await expect(page.locator('[data-school-boards]')).toBeVisible();
  // 추천 카드마다 보이는 역량은 하나, 나머지는 그 카드의 "자세히"를 펼치면
  const cards = page.locator('[data-guide="act-recommend"] li');
  await expect(cards.first()).toBeVisible();
  let more = 0;
  for (const card of await cards.all()) {
    const tags = card.locator('[data-competency]');
    const total = await tags.count();
    await expect(tags.filter({ visible: true })).toHaveCount(1);
    await card.getByRole('button', { name: /자세히/ }).click();
    await expect(tags.filter({ visible: true })).toHaveCount(total);
    more += total - 1;
  }
  expect(more).toBeGreaterThan(0);
  await page.locator('[data-act-fold="records"] > button').click();
  await expect(page.locator('[data-act-fold="records"]')).toContainText('졸업 인정');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await page.goto('/#song/todo');
  await ready(page);
  const main = page.locator('main');
  await expect(main.locator('[data-todo-list]')).toHaveCount(1);
  const todos = main.locator('[data-todo-row]');
  await expect(todos.filter({ hasText: '트랙변경 신청' })).toHaveCount(1);
  await expect(todos.filter({ hasText: '국제금융론' })).toHaveCount(1);
  const n = await todos.count();
  await expect(main.getByRole('heading', { level: 1 })).toHaveText(`할 일 ${n}개`);
  await expect(main.getByRole('checkbox')).toHaveCount(0);
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
});
