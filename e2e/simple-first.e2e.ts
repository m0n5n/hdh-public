// 간단히 보기(AO-5): 처음 온 1학년이 보는 기본 화면. 홈은 카드 세 장, 로드맵은 퍼즐 판과 한 학기 상자에서 시작해 조각을 맞춘다(D-078). PC · 휴대폰.
import { expect, test, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, placeFirst, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page, { simple: true }));

async function startBlank(page: Page) {
  await page.goto('/login');
  await ready(page);
  await page.locator('[data-trial-type="freshman"]').click();
  await page.waitForURL(/\/explore/);
  await ready(page);
  await page.getByLabel('진로 · 학과 · 트랙 이름으로 찾기').fill('게임');
  await page.locator('[data-pair-found] [data-partner]').first().click();
  await page.locator('[data-pair-start]').getByRole('button', { name: '이 조합으로 로드맵 짜기' }).click();
  await page.waitForURL(/\/roadmap/);
  await ready(page);
}
/** 화면(main) 안에서 보이는 누를 것 */
// 1학년의 4년 추천 과목(D-088)은 고를 과목이라 세지 않는다
const pressable = (page: Page) => page.locator('main').first().locator('a[href], button:not([data-guide-add]), input, select, summary').filter({ visible: true }).count();
const boxes = (page: Page) => page.locator('[data-board-term]');
const left = (page: Page) => page.locator('main [data-simple="left"]');

test('1학년: 한 학기 상자 하나에서 시작하고, 채우면 다음 학기를 맞춘다', async ({ page }) => {
  await startBlank(page);
  await expect(boxes(page)).toHaveCount(1);
  await expect(page.locator('[data-piece]')).toHaveCount(8);
  await expect(page.locator('[data-board-term="1"] [data-term-credits]')).toHaveText('8학점');
  // 필수 교양 13학점은 미리 들어 있다(D-088)
  await expect(left(page)).toContainText('117학점');
  await expect(page.locator('[data-way-tabs], [data-needs], [data-goal-lane]')).toHaveCount(0);
  // 학기를 고르는 퍼즐 조각(D-078)은 따로 센다
  // 추천 · 직접 고르기 탭이 생기고 "다른 과목 찾기"가 그 안으로 들어가 하나 늘고, 필수 교양의 시간표에 "분반 바꾸기"가 처음부터 있다(D-087 · D-088, 팀 요청)
  expect((await pressable(page)) - 8).toBeLessThanOrEqual(18);
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);

  await placeFirst(page);
  await expect(left(page)).not.toContainText('117학점');
  await page.locator('[data-tray-all]').click();
  // 1학년 1학기를 다 채웠으니 조각이 맞고, 큰 단추로 1학년 2학기 상자가 뜬다
  await expect(page.locator('[data-piece="1"]')).toHaveAttribute('data-state', 'done');
  await page.locator('[data-term-next]').click();
  await expect(page.locator('[data-board-term="2"]')).toBeVisible();
  await expect(boxes(page)).toHaveCount(1);
  // 채운 학기는 눌러서 다시 본다
  await page.locator('[data-piece="1"]').click();
  await expect(page.locator('[data-board-term="1"] [data-course-name]').first()).toBeVisible();
});

test('트랙 조합: 고르면 고른 조합과 시작 단추만, 자세한 내용은 눌러야 나온다', async ({ page }) => {
  await page.goto('/explore');
  await ready(page);
  await page.getByLabel('진로 · 학과 · 트랙 이름으로 찾기').fill('게임');
  await page.locator('[data-pair-found] [data-partner]').first().click();
  await expect(page.locator('[data-pair-start]')).toBeInViewport();
  await expect(page.locator('[data-pair-picks], [data-pair-required], [data-pair-partners]')).toHaveCount(0);
  expect(await pressable(page)).toBeLessThanOrEqual(25);
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-pair-detail]').click();
  await expect(page.locator('[data-pair-required]')).toBeVisible();
  // 트랙을 직접 고르는 학생
  await page.goto('/explore');
  await ready(page);
  await page.locator('[data-pair-direct]').click();
  await expect(page.locator('[data-pair-picks]')).toBeVisible();
  await expect(page.locator('[data-pair-partners]')).toHaveCount(0);
});

test('나중 학기를 먼저 만들 수 있고, 덜 채우고도 다음 학기로 넘어간다', async ({ page }) => {
  await startBlank(page);
  await page.locator('[data-piece="5"]').click();
  await expect(page.locator('[data-board-term="5"]')).toBeVisible();
  await expect(page.locator('[data-tray="5"]')).toBeVisible();
  await placeFirst(page);
  await expect(page.locator('[data-board-term="5"] [data-term-credits]')).not.toHaveText('0학점');
  await page.locator('[data-piece="6"]').click();
  await expect(page.locator('[data-board-term="6"]')).toBeVisible();
});

test('자동으로 채우면 4년 전체가 한 판에 보이고 고칠 학기 상자는 하나, 전체 학기 보기와 ⋯에서 나머지를 연다', async ({ page }) => {
  await startBlank(page);
  await page.locator('[data-tray-fill]').click();
  await expect(page.locator('[data-roadmap-conclusion]')).toContainText('졸업이에요');
  await expect(boxes(page)).toHaveCount(1);
  await expect(page.locator('[data-puzzle]')).toHaveAttribute('data-puzzle', '8/8');
  // 완성한 뒤(D-083): 여덟 학기가 과목 이름과 함께 보이고, 누르면 그 학기 상자가 열린다
  await expect(page.locator('[data-overview-term]')).toHaveCount(8);
  await page.locator('[data-overview-term="3"]').click();
  await expect(page.locator('[data-board-term="3"]')).toBeVisible();
  await expect(page.locator('[data-board-term="3"]')).toBeInViewport();
  // 학기 옆 시간표의 "분반 바꾸기" 하나가 늘었다(D-087, 팀 요청)
  expect(await pressable(page)).toBeLessThanOrEqual(27);
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
  const menu = page.getByRole('button', { name: '더보기', exact: true });
  await menu.click();
  await page.locator('[data-menu="after"]').click();
  await expect(page.getByRole('dialog')).toContainText('대학원');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await menu.click();
  await page.locator('[data-menu="remaining"]').click();
  await expect(page.locator('[data-remaining]')).toBeVisible();
  // 전체 보기는 새로 고쳐도 남고, ⋯에서 되돌린다
  await page.locator('[data-view-full]').click();
  await expect(boxes(page)).toHaveCount(8);
  await page.reload();
  await ready(page);
  await expect(boxes(page)).toHaveCount(8);
  await menu.click();
  await page.locator('[data-menu="simple"]').click();
  await expect(boxes(page)).toHaveCount(1);
});

for (const id of ['lee', 'kim', 'song', 'oh'])
  test(`${id}: 홈은 남은 학점 · 지금 할 일 · 다음 학기 과목 세 장`, async ({ page }) => {
    await page.goto(`/#${id}`);
    await ready(page);
    await expect(page.locator('[data-simple-home] [data-simple]')).toHaveCount(3);
    await expect(page.locator('main [data-simple="next"] li').first()).toBeVisible();
    // 카드 세 장까지. 맨 아래 골라 쓰기(D-078)는 완성했으면 카드 네 장과 모두 보기, 아니면 접힌 한 줄
    const tools = page.locator('[data-tools]');
    await expect(tools).toBeVisible();
    const extra = await tools.locator('button').filter({ visible: true }).count();
    expect(extra).toBeLessThanOrEqual((await tools.getAttribute('data-tools')) === 'ready' ? 5 : 1);
    expect((await pressable(page)) - extra).toBeLessThanOrEqual(7);
    expect(await axe(page)).toEqual([]);
    await noHorizontalScroll(page);
    // 자세히 보기로 바꿔도 남은 학점은 같다
    const n = await left(page).innerText();
    await page.locator('[data-view-full]').click();
    // 두 트랙을 다 채우면 130학점을 넘기도 하므로(song) 130 − 들은 학점이 아니라 졸업요건 화면의 남은 학점과 견준다(D-089)
    await expect(page.locator('.contest-ring')).toBeVisible();
    await page.goto(`/#${id}/requirements`);
    await ready(page);
    const total = page.locator('main').getByText(/^남은 \d+학점/).first();
    await expect(total).toBeVisible();
    expect(n).toContain(`\n${(await total.innerText()).match(/\d+/)![0]}학점`);
    await page.goto(`/#${id}`);
    await ready(page);
    await page.locator('[data-view-simple]').click();
    await expect(page.locator('[data-simple-home]')).toBeVisible();
    await page.goto('/roadmap');
    await ready(page);
    await expect(boxes(page)).toHaveCount(1);
  });
