// 퍼즐 로드맵(D-078): 간단히 보기에서 학기 하나가 조각 하나. 빈 로드맵과 재학생의 남은 칸에서 완성까지 가고, 완성한 뒤 부가 기능을 골라 쓴다. PC · 휴대폰.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';
import { answerMajors, finishStart, readTranscript } from './start-steps';

test.beforeEach(async ({ page }) => prepare(page, { simple: true }));

const puzzle = (page: Page) => page.locator('[data-puzzle]');
const piece = (page: Page, term: number) => page.locator(`[data-piece="${term}"]`);
const topMenu = (page: Page) => page.locator('[data-top-menu] li, [data-bottom-tabs] li').filter({ visible: true });

async function startBlank(page: Page) {
  await page.goto('/explore?a=track-biz-econ&b=track-econ-fin');
  await ready(page);
  await page.locator('[data-pair-make] button').last().click();
  await page.waitForURL(/\/roadmap/);
  await ready(page);
}

/** 큰 단추만 눌러 끝까지: 한 번에 넣기 → 다음 학기 맞추기 → 고칠 점 */
async function finishAll(page: Page) {
  const step = page.locator('[data-tray-all], [data-term-next], [data-finish-fix], [data-finish="complete"]').first();
  for (let i = 0; i < 24; i++) {
    await expect(step).toBeVisible();
    if ((await page.locator('[data-finish="complete"]').count()) > 0) return;
    const before = await page.locator('main').innerText();
    await step.click();
    await expect.poll(() => page.locator('main').innerText()).not.toBe(before);
  }
}

test('첫 화면: 퍼즐 판과 추천 과목이 스크롤 없이 보이고, 누를 것이 여덟 개를 넘지 않는다', async ({ page }, info) => {
  await page.setViewportSize(info.project.name === 'mobile' ? { width: 390, height: 844 } : { width: 1280, height: 664 });
  await startBlank(page);
  await expect(puzzle(page)).toContainText('8조각 중 0조각 맞췄어요');
  await expect(piece(page, 1)).toHaveAttribute('aria-current', 'step');
  for (const i of [0, 1]) await expect(page.locator('[data-tray-item]').nth(i)).toBeInViewport({ ratio: 1 });
  // 과목과 조각을 뺀 누를 것. 필수 교양을 미리 넣어 추천 목록이 짧아져 그 아래 단추까지 첫 화면에 들어온다(D-088)
  const others = await page.locator('main').first().evaluate((main) => [...main.querySelectorAll('a[href], button, input, select, summary')].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.top < window.innerHeight && r.bottom > 0 && !e.matches('[data-guide-add], [data-tray-item], [data-slot-pick], [data-piece]');
  }).length);
  expect(others).toBeLessThanOrEqual(8);
  // 조각은 손가락으로 누를 수 있는 크기
  for (const b of await page.locator('[data-piece]').all()) {
    const r = (await b.boundingBox())!;
    expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44);
  }
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
});

test('빈 로드맵에서 완성까지: 조각이 하나씩 맞고, 완성하면 부가 기능과 원래 메뉴가 나온다', async ({ page }) => {
  test.setTimeout(90_000);
  await startBlank(page);
  // 완성 전: 메뉴는 홈 · 로드맵(휴대폰은 전체 메뉴까지), 부가 기능은 접힌 한 줄
  const few = await topMenu(page).count();
  expect(few).toBeLessThanOrEqual(3);
  await expect(page.locator('[data-tools="later"]')).toBeVisible();
  await expect(page.locator('[data-tool]')).toHaveCount(0);
  await page.locator('[data-tools-open]').click();
  await expect(page.locator('[data-tool]')).toHaveCount(4);
  await expect(page.locator('[data-tool="change"]')).toBeVisible();
  await page.locator('[data-tools-open]').click();

  await page.locator('[data-tray-all]').click();
  await expect(piece(page, 1)).toHaveAttribute('data-state', 'done');
  await expect(puzzle(page)).toContainText('8조각 중 1조각 맞췄어요');
  // 초점이 새 제목으로 간다
  await expect(page.locator('[data-term-done] h2')).toBeFocused();
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-term-next]').click();
  await expect(page.locator('[data-tray="2"] h2')).toBeFocused();
  // 맞춘 조각을 누르면 그 학기로 돌아간다
  await piece(page, 1).click();
  await expect(page.locator('[data-board-term="1"] [data-course-name]').first()).toBeVisible();

  await finishAll(page);
  await expect(page.locator('[data-finish="complete"]')).toContainText('로드맵이 완성됐어요');
  await expect(page.locator('[data-finish="complete"]')).toContainText(/20\d\d년 [28]월 졸업/);
  await expect(page.locator('[data-finish="complete"] h2')).toBeFocused();
  await expect(puzzle(page)).toContainText('8조각을 다 맞췄어요');
  await expect(topMenu(page)).toHaveCount(5);
  await expect(page.locator('[data-tools="ready"] [data-tool]')).toHaveCount(4);
  await page.locator('[data-tools-all]').click();
  await expect(page.locator('[data-tool-row]').nth(8)).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);

  // 새로 고쳐도 메뉴는 그대로이고, 홈에도 같은 카드가 있다
  await page.goto('/');
  await ready(page);
  await expect(topMenu(page)).toHaveCount(5);
  await expect(page.locator('[data-tools="ready"] [data-tool]')).toHaveCount(4);
  expect(await axe(page)).toEqual([]);
  // 시간표 카드는 다음 학기 과목이 담긴 시간표로 바로
  await page.locator('[data-tool="timetable"]').click();
  await page.waitForURL(/\/timetable/);
  await ready(page);
  await expect(page.locator('main')).toContainText('1학년 1학기');
});

test('재학생: 고르지 않은 칸만 골라도 완성된다', async ({ page }) => {
  await page.goto('/#lee/roadmap');
  await ready(page);
  await expect(piece(page, 1)).toHaveAttribute('data-state', 'past');
  // 체험 학생은 메뉴를 줄이지 않는다
  await expect(topMenu(page)).toHaveCount(5);
  // 3학점 칸이 여럿인 학기(2학년 2학기). 1학점 · 2학점 칸은 3학점 과목 하나로 함께 채워질 수 있어 하나씩 세지 못한다
  await piece(page, 4).click();
  const slot = page.locator('[data-slot-pick]').first();
  const count = await page.locator('[data-slot-pick]').count();
  expect(count).toBeGreaterThan(1);
  await slot.click();
  await page.getByRole('dialog').locator('[data-pick-course]').first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('[data-slot-pick]')).toHaveCount(count - 1);
  await finishAll(page);
  await expect(page.locator('[data-finish="complete"]')).toBeVisible();
});

test('처음부터 끝까지: 첫 화면의 큰 단추 → 시작 질문 → 퍼즐 → 완성 → 시간표', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await ready(page);
  await page.locator('[data-landing-hero]').getByRole('link', { name: '내 로드맵 짜기' }).click();
  await page.waitForURL(/\/input/);
  await answerMajors(page, { school: '컴퓨터공학부', first: 'track-engineering-4903', second: 'track-bigdata' });
  await page.locator('[data-job-group="track-engineering-4903"]').getByRole('button').first().click();
  await finishStart(page);
  await ready(page);
  await expect(puzzle(page)).toContainText('8조각 중 0조각 맞췄어요');
  await finishAll(page);
  await expect(page.locator('[data-finish="complete"]')).toContainText(/20\d\d년 [28]월 졸업/);
  await page.locator('[data-tool="timetable"]').click();
  await page.waitForURL(/\/timetable/);
});

test('성적표로 시작한 재학생: 앞으로의 학기는 저절로 채워지지 않고, 하나씩 맞추거나 단추를 누르면 완성된다(D-079)', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/input');
  await ready(page);
  await answerMajors(page, { year: 2024, school: '융합보안학과', second: 'none' });
  // 만들어 낸 가상 성적표
  await readTranscript(page, readFileSync('tests/transcript/dept-security.txt', 'utf8'));
  await finishStart(page);
  await ready(page);
  // 마친 여섯 학기는 이미 맞춘 조각이고, 메뉴는 줄어 있다
  for (const term of [1, 6]) await expect(piece(page, term)).toHaveAttribute('data-state', 'past');
  expect(await topMenu(page).count()).toBeLessThanOrEqual(3);
  const cells = page.locator('[data-board-term="7"] [data-course-name], [data-board-term="7"] [data-slot]');
  await expect(piece(page, 7)).toHaveAttribute('data-state', 'todo');
  await expect(piece(page, 8)).toHaveAttribute('data-state', 'todo');
  await expect(cells).toHaveCount(0);
  // 자동으로 채우는 것은 이 단추를 눌렀을 때만. 되돌리면 다시 비어 있다
  await page.locator('[data-tray-fill]').click();
  await expect(page.locator('[data-finish="complete"]')).toBeVisible();
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await expect(cells).toHaveCount(0);
  // 직접 하나 넣고, 끝까지 맞춘다
  await page.locator('[data-tray] li button').first().click();
  await expect(cells).toHaveCount(1);
  await finishAll(page);
  await expect(page.locator('[data-finish="complete"]')).toBeVisible();
  await expect(topMenu(page)).toHaveCount(5);
});

test('남은 학기 자동으로 채우기: 한 번에 완성되고, 되돌리면 완성이 아니다', async ({ page }) => {
  await startBlank(page);
  await page.locator('[data-tray-fill]').click();
  await expect(page.locator('[data-finish="complete"]')).toBeVisible();
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await expect(page.locator('[data-finish="complete"]')).toHaveCount(0);
  await expect(puzzle(page)).toContainText('8조각 중 0조각');
});

test('키보드만으로 한 조각을 맞추고 다음 학기로 간다', async ({ page }) => {
  await startBlank(page);
  await piece(page, 1).focus();
  const tabTo = async (selector: string) => {
    for (let i = 0; i < 40; i++) {
      if (await page.evaluate((s) => !!document.activeElement?.closest('button')?.querySelector(s), selector)) return;
      await page.keyboard.press('Tab');
    }
    throw new Error(`${selector}까지 Tab으로 갈 수 없어요`);
  };
  await tabTo('[data-tray-all]');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-term-done] h2')).toBeFocused();
  await tabTo('[data-term-next]');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-tray="2"] h2')).toBeFocused();
});

test('주간 · 야간은 처음 한 번만 묻고 접는다', async ({ page }) => {
  await startBlank(page);
  await page.getByRole('button', { name: '주간', exact: true }).click();
  await expect(page.locator('[data-shift-fold]')).toContainText('내 학적: 주간');
  await expect(page.getByRole('button', { name: '야간', exact: true })).toBeHidden();
  await page.reload();
  await ready(page);
  await expect(page.getByRole('button', { name: '야간', exact: true })).toBeHidden();
  await page.locator('[data-shift-fold] summary').click();
  await expect(page.getByRole('button', { name: '야간', exact: true })).toBeVisible();
});

test('줄인 메뉴에서도 전체 메뉴로 모든 기능에 가고, 닫으면 누른 곳으로 돌아온다', async ({ page }, info) => {
  await startBlank(page);
  const open = info.project.name === 'mobile' ? page.locator('[data-top="menu"]') : page.getByRole('button', { name: /전체 메뉴|메뉴/ }).last();
  await open.click();
  const menu = page.getByRole('dialog');
  await expect(menu).toContainText('비교과');
  await expect(menu).toContainText('상담');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(open).toBeFocused();
});

test('더 넣을 전공 학점이 보이고, 직접 고른 과목이 보고 있는 학기와 옆 시간표에 들어간다(D-087)', async ({ page }) => {
  await startBlank(page);
  const need = page.locator('[data-need-left="primary"] [data-need-kind="전공필수"]');
  await expect(need).toContainText('15');
  await expect(page.locator('[data-puzzle-rule]')).toBeVisible();
  await page.locator('[data-panel-tab="own"]').click();
  const row = page.locator('[data-remaining-group="전공필수"] [data-remaining-course]:has(button)').first();
  const code = await row.getAttribute('data-remaining-course');
  await row.locator('button').click();
  await expect(page.locator('[data-board-term="1"] [data-course-name]')).toHaveCount(4);
  await expect(need).toContainText('12');
  // 이어서 또 고를 수 있게 목록이 그대로 있고, 시간표에 그 과목이 그려진다
  await expect(page.locator('[data-panel-tab="own"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(`[data-week-block="${code}"]`).first()).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
  // 조각을 맞춘 뒤에도 까닭과 직접 고르기가 남아 있다
  await page.locator('[data-panel-tab="recommend"]').click();
  await page.locator('[data-tray-all]').click();
  await expect(page.locator('[data-term-why]')).toContainText('추천 과목이 더 없어요');
  await expect(page.locator('[data-term-why]')).toContainText(/지금 \d+학점/);
  await expect(page.locator('[data-panel-tab="own"]')).toBeVisible();
  await page.locator('[data-week-open]').click();
  await page.waitForURL(/\/timetable\?term=1/);
});

test('1학년: 아래에 펼쳐 둔 4년 추천에서 하나씩 눌러 넣는다(D-088)', async ({ page }) => {
  await startBlank(page);
  const guide = page.locator('[data-guide-term]');
  await expect(guide).toHaveCount(8);
  // 필수 교양은 고정, 선필교 칸은 듣고 싶은 과목 고르기
  await expect(page.locator('[data-guide-put="pinned"]')).toHaveCount(5);
  await expect(page.locator('[data-guide-term="1"]')).toContainText('선필교 · 듣고 싶은 과목 고르기');
  const third = page.locator('[data-guide-term="3"]');
  const add = third.locator('[data-guide-add]:not(.border-dashed)').first();
  await add.scrollIntoViewIfNeeded();
  const before = await third.evaluate((e) => e.getBoundingClientRect().top);
  await add.click();
  await expect(third.locator('[data-guide-put]')).toHaveCount(1);
  await expect(third).toContainText('1개 넣음');
  await expect(third.locator('h3')).toBeFocused();
  // 보던 자리와 보고 있던 학기는 그대로
  expect(Math.abs((await third.evaluate((e) => e.getBoundingClientRect().top)) - before)).toBeLessThan(60);
  await expect(piece(page, 1)).toHaveAttribute('aria-current', 'step');
  // 보고 있는 학기의 과목을 누르면 위 학기 상자에도 들어간다
  await page.locator('[data-guide-term="1"] [data-guide-add]:not(.border-dashed)').first().click();
  await expect(page.locator('[data-board-term="1"] [data-course-name]')).toHaveCount(4);
  // 선필교 칸을 누르면 그 영역의 과목을 고르는 창이 열리고, 고른 과목이 그 학기에 들어간다
  await page.locator('[data-guide-term="1"] [data-guide-add]', { hasText: '선필교' }).click();
  await page.getByRole('dialog').locator('[data-pick-course]').first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('[data-board-term="1"]')).toContainText('선필교 인문');
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
  // 다 채우면 내 4년 로드맵으로 바뀐다
  await page.locator('[data-tray-fill]').click();
  await expect(page.locator('[data-overview]')).toBeVisible();
  await expect(guide).toHaveCount(0);
});
