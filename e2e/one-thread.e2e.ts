// 하나로 이어지는 길(D-081): 시작 질문에서 트랙을 찾으러 갔다 와도 답한 것이 남는지.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { noHorizontalScroll, prepare, ready } from './helpers';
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
  await expect(page.locator('[data-start]')).toHaveAttribute('data-start', /job|paste/);
  if ((await page.locator('[data-start]').getAttribute('data-start')) === 'job') await pick(page, 'none');
  // 신입생이 아니므로 성적표를 묻는다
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
