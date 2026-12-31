// 빈 로드맵에서 시작하기(AO-1, 지도교수 의견): 1학년은 여덟 학기가 모두 빈칸, 3학년은 지난 학기만 채워진 채 시작한다.
// 끌어 놓기 · 눌러 넣기 · 한 학기 한 번에 · 남은 학기 자동으로 · 되돌리기 · 새로고침 뒤 이어 짜기를 본다. PC·휴대폰 두 크기.
import { expect, test } from '@playwright/test';
import { axe, boardCells, noHorizontalScroll, placeFirst, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

test('1학년: 하고 싶은 일 → 빈 로드맵 → 과목 놓기 → 자동으로 채우기 → 졸업 시기', async ({ page }) => {
  await page.goto('/login');
  await ready(page);
  await page.locator('[data-trial-type="freshman"]').click();
  await expect(page).toHaveURL(/\/explore$/);
  await ready(page);
  // 고르기 전에는 찾는 칸만
  await expect(page.locator('[data-pair-start]')).toHaveCount(0);
  await page.getByLabel('진로 · 학과 · 트랙 이름으로 찾기').fill('게임');
  await page.locator('[data-pair-found] [data-partner]').first().click();
  await expect(page.locator('[data-pair-start]')).toBeVisible();
  // 시작 단추는 고르는 순간 화면 안에 있다(목록 아래로 숨지 않는다)
  await expect(page.getByRole('button', { name: '이 조합으로 로드맵 짜기' })).toBeInViewport();
  await page.locator('[data-pair-start]').getByRole('button', { name: '이 조합으로 로드맵 짜기' }).click();
  await page.waitForURL(/\/roadmap/);
  await ready(page);

  const main = page.locator('main');
  // 필수 교양 다섯 과목만 1학년에 들어 있다(D-088)
  await expect(page.locator('[data-term-empty]')).toHaveCount(6);
  await expect(boardCells(page)).toHaveCount(5);
  // 목표는 이미 골랐고 지금 할 일은 과목 넣기. 비어 있는데 졸업 시기나 고칠 점을 말하지 않는다
  await expect(page.locator('[data-build-step="courses"]')).toHaveAttribute('data-now', '');
  await expect(page.locator('[data-next]')).toHaveCount(0);
  await expect(page.locator('[data-goal-lane]')).toHaveCount(0);
  await expect(page.locator('[data-roadmap-conclusion]')).not.toContainText('졸업이에요');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);

  // 과목 이름만(목표 과목이면 옆에 화면낭독기용 글자가 붙는다)
  const name = await page.locator('[data-tray-item] span span span').first().innerText();
  await placeFirst(page);
  await expect(boardCells(page)).toHaveCount(6);
  await expect(page.locator('[role="status"], [data-toast]').filter({ hasText: '1학년 1학기에 넣었어요' }).first()).toBeVisible();
  await expect(page.locator('[data-board-term="1"]')).toContainText(name.trim().replace(/^교양 · .*/, '교양'));
  // 한 학기 한 번에
  await page.locator('[data-tray-all]').click();
  await expect(page.locator('[data-tray]')).not.toHaveAttribute('data-tray', '1');
  const term1 = await page.locator('[data-board-term="1"] [data-course-name]').allInnerTexts();
  expect(term1.length).toBeGreaterThanOrEqual(5);
  // 새로 고쳐도 짜던 데서 이어진다
  await page.reload();
  await ready(page);
  expect(await page.locator('[data-board-term="1"] [data-course-name]').allInnerTexts()).toEqual(term1);
  // 홈은 졸업 시기 대신 이어서 짜기
  await page.goto('/');
  await ready(page);
  await expect(page.locator('[data-answer="when"]')).toContainText('로드맵을 짜는 중이에요');
  await page.locator('[data-build]').click();
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);

  await page.locator('[data-tray-fill]').click();
  await expect(page.locator('[data-tray]')).toHaveCount(0);
  await expect(page.locator('[data-roadmap-conclusion]')).toContainText(/\d{4}년 \d{1,2}월 졸업이에요/);
  // 직접 놓은 학기는 그대로
  expect(await page.locator('[data-board-term="1"] [data-course-name]').allInnerTexts()).toEqual(term1);
  await expect(main).not.toContainText('더 넣어야 해요');
  await page.getByRole('button', { name: '되돌리기' }).first().click();
  await expect(page.locator('[data-tray]')).toHaveCount(1);
  await noHorizontalScroll(page);
});

test('3학년: 1 · 2학년과 지금 듣는 학기는 채워져 있고 4학년만 비어 있다. 다 짠 예시는 따로 연다', async ({ page }) => {
  await page.goto('/login');
  await ready(page);
  await page.locator('[data-trial-type="current"]').click();
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  await expect(page.locator('[data-term-empty]')).toHaveCount(2);
  await expect(page.locator('[data-tray]')).toHaveAttribute('data-tray', '7');
  await expect(page.locator('[data-board-term="6"]')).toContainText('수강 중');
  await placeFirst(page);
  await expect(page.locator('[data-term-empty]')).toHaveCount(1);
  // 다 짠 예시: 같은 학생을 다 짠 로드맵으로
  await page.goto('/login');
  await ready(page);
  await page.locator('[data-trial-others] summary').click();
  await page.locator('[data-guide="pick-kim"]').click();
  await expect(page.locator('[data-answer="when"]')).toContainText('2028년 2월에 졸업할 수 있어요');
});

test('체험 카드는 몇 번을 눌러도 처음부터: 다른 학생을 보다가 1학년을 눌러도 찾는 칸만 보이고, 하던 것은 한 줄로 이어서 본다', async ({ page }) => {
  // 먼저 복학생으로 보던 브라우저
  await page.goto('/#song/roadmap');
  await ready(page);
  const card = async (type: string) => {
    await page.goto('/login');
    await ready(page);
    await page.locator(`[data-trial-type="${type}"]`).click();
    await ready(page);
  };
  await card('freshman');
  await expect(page).toHaveURL(/\/explore$/);
  await expect(page.locator('[data-pair-direct]')).toBeVisible();
  await expect(page.locator('[data-pair-start]')).toHaveCount(0);
  await expect(page.locator('header').first()).not.toContainText('송바름');
  // 1학년으로 다 채운 뒤 다시 1학년: 또 빈 로드맵에서 시작한다
  for (const again of [false, true]) {
    if (again) await card('freshman');
    await page.getByLabel('진로 · 학과 · 트랙 이름으로 찾기').fill('게임');
    await page.locator('[data-pair-found] [data-partner]').first().click();
    await page.locator('[data-pair-start]').getByRole('button', { name: '이 조합으로 로드맵 짜기' }).click();
    await page.waitForURL(/\/roadmap/);
    await ready(page);
    await expect(page.locator('[data-term-empty]')).toHaveCount(6);
    await page.locator('[data-tray-fill]').click();
    await expect(page.locator('[data-tray]')).toHaveCount(0);
  }
  // 3학년도 두 번째에 다시 빈 4학년에서
  await card('current');
  await page.locator('[data-tray-fill]').click();
  await expect(page.locator('[data-tray]')).toHaveCount(0);
  // 하던 것 이어서 보기: 채운 채로
  await page.goto('/login');
  await ready(page);
  await expect(page.locator('[data-trial-resume]')).toContainText('김상상');
  await page.locator('[data-trial-resume]').click();
  await expect(page).toHaveURL(/\/roadmap$/);
  await expect(page.locator('[data-tray]')).toHaveCount(0);
  await card('current');
  await expect(page.locator('[data-term-empty]')).toHaveCount(2);
});

test('열리지 않는 학기에는 놓이지 않고 까닭을 말한다(PC 끌기)', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1024, 'PC만');
  await page.goto('/login');
  await ready(page);
  await page.locator('[data-trial-type="current"]').click();
  await ready(page);
  const item = page.locator('[data-tray-item]', { hasText: '1학기만' }).first();
  const from = (await item.boundingBox())!;
  const to = (await page.locator('[data-board-term="8"]').boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 30, { steps: 3 });
  await page.mouse.move(to.x + to.width / 2, to.y + 60, { steps: 8 });
  await expect(page.locator('[data-board-term="8"]')).toHaveAttribute('data-drop', 'no');
  await expect(page.locator('[data-board-term="8"]')).toHaveAttribute('data-drop-note', /1학기에만/);
  await page.mouse.up();
  await expect(page.locator('[data-term-empty]')).toHaveCount(2);
});
