// 트랙별 남은 과목(AO-4): 3학년이 짜는 중에는 탭으로, 다 짠 로드맵에서는 단추로 열어 전공기초 · 전공필수 · 전공선택을 나눠 보고 넣는다. PC·휴대폰 두 크기.
import { expect, test } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

test('3학년: 남은 과목 탭에서 눌러 넣으면 보드에 들어가고 목록에는 있는 학기가 적힌다', async ({ page }) => {
  await page.goto('/login');
  await ready(page);
  await page.locator('[data-trial-type="current"]').click();
  await ready(page);
  await page.locator('[data-tray-tab="remaining"]').click();
  await expect(page.locator('[data-remaining-unit]')).toHaveCount(2);
  // 다 채운 이수구분은 접혀 있고, 남은 이수구분은 펼쳐져 있다
  await expect(page.locator('[data-remaining-group="전공필수"]')).toContainText('다 채웠어요');
  await expect(page.locator('[data-remaining-group="전공필수"]')).not.toHaveAttribute('open', '');
  await expect(page.locator('[data-remaining-group="전공선택"]')).toContainText('학점 더 넣어요');
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
  const first = page.locator('[data-remaining-group][open] [data-remaining-course]:has(button)').first();
  const code = await first.getAttribute('data-remaining-course');
  await first.getByRole('button').click();
  await expect(page.locator(`[data-remaining-course="${code}"]`)).toContainText('에 있음');
  await expect(page.locator('[data-term-empty]')).toHaveCount(1);
  // 두 트랙을 오간다
  await page.locator('[data-remaining-unit]').nth(1).click();
  await expect(page.locator('[data-remaining-unit]').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-tray-tab="recommend"]').click();
  await expect(page.locator('[data-tray]')).toBeVisible();
});

test('3학년: 남은 과목을 끌어 놓는다(PC)', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1024, 'PC만');
  await page.goto('/login');
  await ready(page);
  await page.locator('[data-trial-type="current"]').click();
  await ready(page);
  await page.locator('[data-tray-tab="remaining"]').click();
  const row = page.locator('[data-remaining-group][open] [data-remaining-course]:has(button)', { hasText: '1학기만' }).first();
  const code = await row.getAttribute('data-remaining-course');
  const drag = async (term: number) => {
    const from = (await row.getByRole('button').boundingBox())!;
    const to = (await page.locator(`[data-board-term="${term}"]`).boundingBox())!;
    await page.mouse.move(from.x + 40, from.y + 20);
    await page.mouse.down();
    await page.mouse.move(from.x + 60, from.y + 30, { steps: 3 });
    await page.mouse.move(to.x + to.width / 2, to.y + 60, { steps: 8 });
  };
  await drag(8);
  await expect(page.locator('[data-board-term="8"]')).toHaveAttribute('data-drop', 'no');
  await page.mouse.up();
  await drag(7);
  await page.mouse.up();
  await expect(page.locator(`[data-remaining-course="${code}"]`)).toContainText('4학년 1학기에 있음');
});

test('송바름: 다 짠 로드맵에서도 남은 과목을 열고, 시간표에서는 그 학기에 열리는 것만 더한다', async ({ page }) => {
  await page.goto('/#song/roadmap');
  await ready(page);
  await expect(page.locator('[data-remaining]')).toHaveCount(0);
  await page.locator('[data-remaining-open]:visible').click();
  await expect(page.locator('[data-remaining]')).toBeVisible();
  // 이번 학기에 듣는 노동경제학은 남은 과목이 아니다
  await expect(page.locator('[data-remaining]')).not.toContainText('노동경제학');
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
  await page.goto('/timetable');
  await ready(page);
  if ((page.viewportSize()?.width ?? 0) < 1024) return;
  await page.locator('[data-tt-remaining] > summary').click();
  const add = page.locator('[data-tt-remaining] [data-remaining-course]:has(button)').first();
  const code = await add.getAttribute('data-remaining-course');
  await add.getByRole('button').click();
  await expect(page.locator(`[data-tt-card="${code}"]`)).toBeVisible();
});
