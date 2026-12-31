// 하나로 이어지는 길(D-081): 시작 질문에서 트랙을 찾으러 갔다 와도 답한 것이 남는지.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';
import { at, finishStart, go, pick } from './start-steps';

const SONG = readFileSync('tests/transcript/song-tab.txt', 'utf8');

async function toTracks(page: Page) {
  await page.locator('[data-start]').getByRole('button', { name: '아직 모르겠어요 · 트랙 찾아보기' }).click();
  await expect(page).toHaveURL(/\/explore/);
  await ready(page);
}
const back = (page: Page) => page.locator('[data-pair-make]').getByRole('button', { name: '이 조합으로 이어서 답하기' });

test('재학생이 트랙을 찾아보고 오면 학번 · 소속은 그대로고, 고른 조합을 들고 남은 질문부터 답한다', async ({ page }) => {
  await prepare(page, { simple: true });
  await page.goto('/input');
  await at(page, 'who');
  await pick(page, 'current');
  await at(page, 'year');
  await pick(page, '2021');
  await at(page, 'school');
  await pick(page, '컴퓨터공학부');
  await at(page, 'first');
  await toTracks(page);
  await page.getByRole('button', { name: '데이터', exact: true }).click();
  await page.getByText('웹공학트랙 + 빅데이터트랙').click();
  // 입학 연도를 다시 묻지 않고 단추는 하나
  await expect(page.locator('[data-pair-start] select')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '이 조합으로 로드맵 짜기' })).toHaveCount(0);
  await noHorizontalScroll(page);
  await back(page).click();
  await expect(page).toHaveURL(/\/input$/);
  // 전공과 진로는 다시 묻지 않는다. 신입생이 아니므로 성적표를 묻는다
  await at(page, 'paste');
  await page.locator('[data-guide="entry-paste"]').fill(SONG);
  await page.locator('[data-guide="entry-read"]').click();
  await at(page, 'read');
  await go(page).click();
  // 가상 성적표는 다른 학부의 것이라 어느 쪽이 맞는지 묻는다. 고른 조합을 지킨다
  await at(page, 'match');
  await pick(page, 'keep');
  await at(page, 'now');
  await go(page).click();
  await at(page, 'points');
  await go(page).click();
  await at(page, 'done');
  const rows = page.locator('[data-start-summary]');
  await expect(rows).toContainText('2021');
  await expect(rows).toContainText('웹공학트랙');
  await expect(rows).toContainText('빅데이터트랙');
  await finishStart(page);
});

test('처음 온 사람이 트랙 조합을 바로 열면 예전처럼 입학 연도를 고르고 로드맵을 만든다', async ({ page }) => {
  await prepare(page, { simple: true });
  await page.goto('/explore');
  await ready(page);
  await page.getByRole('button', { name: '데이터', exact: true }).click();
  await page.getByText('웹공학트랙 + 빅데이터트랙').click();
  await expect(back(page)).toHaveCount(0);
  await expect(page.locator('[data-pair-start]').getByRole('button', { name: '이 조합으로 로드맵 짜기' })).toBeVisible();
});

test('화면마다 지금 단계가 하나 보이고, 완성한 뒤에는 "다음"만 눌러 시간표 → 비교과 → 상담 → 홈으로 이어진다', async ({ page }) => {
  await prepare(page, { simple: true });
  await page.goto('/#lee/activities');
  await ready(page);
  const now = page.locator('[data-thread] [aria-current="step"]');
  await expect(now).toHaveAttribute('data-thread-step', 'roadmap');
  // 덜 맞춘 로드맵이면 어디서든 로드맵으로
  await expect(page.locator('[data-next-step]')).toHaveCount(1);
  await page.locator('[data-next-step="roadmap"]').click();
  await expect(page).toHaveURL(/\/roadmap/);
  await ready(page);
  await page.locator('[data-tray-fill]').click();
  await expect(page.locator('[data-finish="complete"]')).toBeVisible();
  await expect(now).toHaveAttribute('data-thread-step', 'todo');
  await page.locator('[data-tool-lead]').click();
  for (const [path, next] of [[/\/timetable/, 'activities'], [/\/activities/, 'consult-card'], [/\/consult/, 'home']] as const) {
    await expect(page).toHaveURL(path);
    await ready(page);
    await expect(page.locator('[data-next-step]')).toHaveCount(1);
    expect(await axe(page)).toEqual([]);
    await noHorizontalScroll(page);
    await page.locator(`[data-next-step="${next}"]`).click();
  }
  await expect(page.locator('[data-simple-home]')).toBeVisible();
  await expect(page.locator('[data-next-step]')).toHaveCount(0);
});

test('목표와 이어진 과목은 아이콘만이 아니라 글로도 알린다', async ({ page }) => {
  await prepare(page, { simple: true });
  await page.goto('/#song/roadmap');
  await ready(page);
  // 송바름의 로드맵은 이미 다 맞춰져 있다
  await expect(page.locator('[data-overview-goal]').first()).toBeVisible();
  await page.locator('[data-overview-term]').filter({ has: page.locator('[data-overview-goal]') }).last().click();
  await expect(page.locator('[data-simple-board] [data-goal-mark]').first()).toHaveText('목표');
  expect(await axe(page)).toEqual([]);
});

test('졸업 화면은 결론과 할 일 셋만 펼쳐 두고, 나머지는 접힌 칸 안에 그대로 있다', async ({ page }) => {
  await prepare(page, { simple: true });
  await page.goto('/#kim/requirements');
  await ready(page);
  await expect(page.locator('[data-req-answer]')).toContainText(/졸업까지 \d+학점 남았어요/);
  await expect(page.locator('[data-req-answer]')).toContainText(/들은 학점 \d+ · 계획한 학점 \d+/);
  expect(await page.locator('[data-gap]').count()).toBeLessThanOrEqual(3);
  await expect(page.locator('[data-req-grid], [data-requirements-basis], [data-status-fold]')).toHaveCount(0);
  const shown = await page.locator('main').evaluate((m) => [...m.querySelectorAll('a[href], button, input, select, summary')].filter((e) => e.getBoundingClientRect().width > 0).length);
  expect(shown).toBeLessThanOrEqual(16);
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
  // D-090: 유학생 안내는 접힌 한 줄, 펼치면 두 가지와 학교 원문
  await page.locator('[data-req-fold="international"] button').click();
  await expect(page.locator('[data-international="topik"]')).toContainText('한국어능력시험(TOPIK) 4급 이상');
  await expect(page.locator('[data-international="deferral"]')).toContainText('졸업유예는 신청할 수 없어요');
  await expect(page.locator('[data-international] a')).toHaveCount(2);
  await page.locator('[data-req-fold="areas"] button').first().click();
  await expect(page.locator('[data-req-grid]')).toBeVisible();
  await expect(page.locator('[data-requirements-basis]')).toBeVisible();
  await page.locator('[data-req-fold="more"] button').first().click();
  await expect(page.locator('[data-req-fold="critical"]')).toBeVisible();
  await expect(page.locator('[data-status-fold]')).toBeVisible();
  expect(await axe(page)).toEqual([]);
});

test('트랙 탭 하나에서 조합과 바꾸기를 오간다', async ({ page }) => {
  await prepare(page);
  await page.goto('/#kim/roadmap');
  await ready(page);
  await page.locator('[data-way-tab="change"]').click();
  await expect(page).toHaveURL(/\/change/);
  await page.locator('[data-track-to="explore"]').click();
  await expect(page).toHaveURL(/\/explore/);
  await expect(page.locator('[data-way-tab="change"]')).toHaveAttribute('aria-current', 'page');
  await noHorizontalScroll(page);
});
