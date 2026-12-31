// 처음 시작하기(D-077): 은행 앱처럼 한 화면에 질문 하나. 신입생 · 재학생 · 학과 소속 · 상상력인재학부 네 경우가 끝까지 가서 로드맵이 열리는지. 성적표는 가상 자료다.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';
import { answerMajors, at, finishStart, go, pick, question, readTranscript } from './start-steps';

const SONG = readFileSync('tests/transcript/song-tab.txt', 'utf8');
const SECURITY = readFileSync('tests/transcript/dept-security.txt', 'utf8');

async function open(page: Page) {
  await prepare(page, { simple: true });
  await page.goto('/');
  await ready(page);
  await page.locator('[data-landing-hero]').getByRole('link', { name: '내 로드맵 짜기' }).click();
  await expect(page).toHaveURL(/\/input$/);
  await at(page, 'who');
}
/** 보이는 큰 단추는 하나, 옆으로 넘치지 않고, 새 질문은 맨 위에서 열린다 */
async function oneThing(page: Page) {
  await expect(go(page)).toHaveCount(1);
  await expect(go(page)).toBeInViewport({ ratio: 1 });
  await expect(page.locator('main h1')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await noHorizontalScroll(page);
}
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);

test('첫 화면의 큰 단추를 누르면 메뉴도 바닥도 없이 질문 하나만 보인다', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('banner')).toHaveCount(0);
  await expect(page.getByRole('contentinfo')).toHaveCount(0);
  await expect(page.locator('[data-bottom-tabs]')).toHaveCount(0);
  await expect(page.locator('main [data-start-pick]')).toHaveCount(2);
  await expect(go(page)).toBeDisabled();
  await oneThing(page);
  expect(await fits(page)).toBeLessThanOrEqual(0);
  expect(await axe(page)).toEqual([]);
});

test('신입생: 다섯 가지만 답하면 빈 로드맵이 열린다', async ({ page }) => {
  await open(page);
  await answerMajors(page, { school: '컴퓨터공학부', first: 'track-bigdata', second: 'track-biz-econ' });
  await oneThing(page);
  await page.getByRole('button', { name: '침해사고 대응 담당자' }).click();
  await at(page, 'done');
  await oneThing(page);
  expect(await fits(page)).toBeLessThanOrEqual(0);
  const rows = page.locator('[data-start-summary] [data-row]');
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(0)).toContainText('2027년 · 신입생');
  await expect(rows.nth(4)).toContainText('침해사고 대응 담당자');
  await expect(page.locator('main')).not.toContainText('성적표');
  await expect(page.locator('[data-year-note]')).toContainText('2024~2026학번 기준');
  expect(await axe(page)).toEqual([]);
  await finishStart(page);
  await ready(page);
  // 1학년 1학기에는 필수 교양이 미리 들어 있다(D-088)
  await expect(page.locator('[data-board-term="1"] [data-course-name]').first()).toBeVisible();
  await expect(page.locator('[data-board-term="1"]')).toContainText('교필');
});

test('재학생: 질문마다 단추 하나, 성적표를 읽어 맞는지 묻고, 마지막에 한 줄씩 보여 준다', async ({ page }) => {
  await open(page);
  await answerMajors(page, { year: 2021, school: '사회과학부', first: 'track-sclscn-5290', second: 'track-biz-econ' });
  await oneThing(page);
  await pick(page, 'none');
  await at(page, 'paste');
  await oneThing(page);
  expect(await fits(page)).toBeLessThanOrEqual(0);
  // 과목을 찾지 못한 글이면 넘어가지 않고 까닭을 알린다
  await page.locator('textarea').fill('안녕하세요');
  await go(page).click();
  await expect(page.locator('main [role="alert"]')).toContainText('과목을 못 찾았어요');
  expect(await axe(page)).toEqual([]);
  await page.locator('textarea').fill(SONG);
  await go(page).click();
  await at(page, 'read');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('28과목 80학점을 읽었어요. 맞나요?');
  await oneThing(page);
  expect(await fits(page)).toBeLessThanOrEqual(0);
  await page.locator('[data-start-fold="read-details"]').click();
  await expect(page.locator('[data-read-details]')).toContainText('모든 줄이 학교 화면과 같아요.');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await go(page).click();
  await at(page, 'now');
  await oneThing(page);
  await page.getByLabel('과목 이름이나 코드로 찾기').fill('보험시장론');
  await page.locator('[data-start-pick]').first().click();
  await expect(page.locator('[data-taking] li')).toHaveCount(1);
  expect(await axe(page)).toEqual([]);
  await go(page).click();
  await at(page, 'points');
  await oneThing(page);
  expect(await fits(page)).toBeLessThanOrEqual(0);
  await expect(go(page)).toHaveText('나중에 넣을게요');
  await page.getByLabel('졸업 인정 비교과 포인트').fill('640');
  await expect(go(page)).toHaveText('다음');
  await go(page).click();
  await at(page, 'done');
  await oneThing(page);
  expect(await fits(page)).toBeLessThanOrEqual(0);
  const summary = page.locator('[data-start-summary]');
  for (const [row, text] of [['year', '2021년'], ['school', '사회과학부'], ['first', '금융·데이터분석트랙'], ['second', '기업ㆍ경제분석트랙'], ['job', '아직 몰라요'], ['paste', '28과목 80학점'], ['now', '1과목'], ['points', '640점']]) await expect(summary.locator(`[data-row="${row}"]`)).toContainText(text);
  await finishStart(page);
  await ready(page);
  await expect(page.locator('main')).not.toContainText('다시 골라요');
});

test('학과 소속: 학과를 다시 묻지 않고, 학과 하나로 졸업이 골라져 있다', async ({ page }) => {
  await open(page);
  await pick(page, 'current');
  await pick(page, '2024');
  await pick(page, '융합보안학과');
  await at(page, 'second');
  await expect(page.locator('[data-start-pick="none"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(go(page)).toBeEnabled();
  expect(await axe(page)).toEqual([]);
  await go(page).click();
  await readTranscript(page, SECURITY);
  await finishStart(page);
});

test('상상력인재학부: 트랙이 많아도 이름으로 찾아 고르고 로드맵이 열린다', async ({ page }) => {
  await open(page);
  await pick(page, 'freshman');
  await at(page, 'school');
  await page.getByLabel('학부 · 학과 · 트랙 이름으로 찾기').fill('상상력');
  await pick(page, '상상력인재학부');
  await at(page, 'first');
  await expect(page.locator('main')).toContainText('제1트랙은 예술학부만 빼고');
  await expect(page.locator('[data-pick-group="예술학부"]')).toHaveCount(0);
  await page.getByLabel('이름으로 찾기').fill('빅데이터');
  await page.locator('[data-start-pick="track-bigdata"]').click();
  await at(page, 'second');
  await page.getByLabel('이름으로 찾기').fill('융합보안');
  await page.locator('[data-start-pick="dept-convergence-security"]').click();
  await at(page, 'job');
  await pick(page, 'none');
  await finishStart(page);
});

test('브라우저 뒤로 가기는 앞 질문으로 가고 답이 남아 있다. 앞으로 가면 이어진다', async ({ page }) => {
  await open(page);
  await answerMajors(page, { year: 2023, school: '컴퓨터공학부', first: 'track-bigdata', second: 'track-biz-econ' });
  await page.goBack();
  await at(page, 'second');
  await expect(page.locator('[data-start-pick="track-biz-econ"]')).toHaveAttribute('aria-pressed', 'true');
  await oneThing(page);
  await page.locator('[data-start-back]').click();
  await at(page, 'first');
  await expect(page.locator('[data-start-pick="track-bigdata"]')).toHaveAttribute('aria-pressed', 'true');
  // 고치지 않고 다음을 누르면 아직 답하지 않은 질문으로 돌아간다
  await go(page).click();
  await at(page, 'job');
  await page.goBack();
  await at(page, 'first');
  for (const id of ['school', 'year', 'who']) {
    await page.goBack();
    await at(page, id);
  }
  await expect(page.locator('[data-start-pick="current"]')).toHaveAttribute('aria-pressed', 'true');
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
});

test('마지막 화면에서 소속을 고치면 트랙만 다시 묻고 바로 돌아온다', async ({ page }) => {
  await open(page);
  await answerMajors(page, { year: 2022, school: '컴퓨터공학부', first: 'track-bigdata', second: 'track-biz-econ' });
  await pick(page, 'none');
  await at(page, 'paste');
  await page.locator('textarea').fill(SONG);
  await go(page).click();
  await at(page, 'read');
  await go(page).click();
  // 성적표의 소속(사회과학부)이 고른 것과 달라 한 번 더 묻는다
  await at(page, 'match');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('성적표에는 사회과학부라고 나와요');
  expect(await axe(page)).toEqual([]);
  await pick(page, 'use');
  await at(page, 'first');
  await pick(page, 'track-sclscn-5290');
  await at(page, 'second');
  await pick(page, 'track-biz-econ');
  await at(page, 'now');
  await go(page).click();
  await go(page).click();
  await at(page, 'done');
  await page.getByRole('button', { name: '입학 고치기' }).click();
  await at(page, 'year');
  await pick(page, '2021');
  await at(page, 'done');
  await expect(page.locator('[data-row="year"]')).toContainText('2021년');
  // 자주 고치지 않는 것은 접혀 있다
  await expect(page.getByLabel('이수 과정')).toBeHidden();
  await page.locator('[data-start-fold="more"]').click();
  await expect(page.getByLabel('이수 과정')).toHaveValue('convergence-1');
  await expect(page.getByLabel('목표 졸업 학기')).toBeVisible();
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await finishStart(page);
});

test('아직 트랙을 모르면 트랙 찾기로 가고, 돌아오면 보던 질문이 그대로다', async ({ page }) => {
  await open(page);
  await pick(page, 'freshman');
  await pick(page, '컴퓨터공학부');
  await at(page, 'first');
  await page.locator('[data-start-small="unsure"]').click();
  await expect(page).toHaveURL(/\/explore/);
  await ready(page);
  await page.goBack();
  await at(page, 'first');
  await expect(page.locator('[data-start-pick="track-bigdata"]')).toBeVisible();
  // 새로 고치면 답이 지워지고 첫 질문부터
  await page.reload();
  await at(page, 'who');
  await expect(page.locator('main [aria-pressed="true"]')).toHaveCount(0);
});

test('내 정보가 있는 학생이 다시 들어오면 고른 답이 남아 있어 바로 성적표부터 묻는다', async ({ page }) => {
  await open(page);
  await answerMajors(page, { year: 2021, school: '사회과학부', first: 'track-sclscn-5290', second: 'track-biz-econ' });
  await readTranscript(page, SONG);
  await finishStart(page);
  await ready(page);
  await page.goto('/input');
  await at(page, 'who');
  await expect(page.locator('[data-start-pick="current"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('main')).toContainText('저장한 내 정보 지우기');
  expect(await axe(page)).toEqual([]);
  await go(page).click();
  await at(page, 'paste');
  // 지우면 처음 온 사람과 같다
  await page.goBack();
  await at(page, 'who');
  await page.getByRole('button', { name: '저장한 내 정보 지우기' }).click();
  await expect(page.locator('main [aria-pressed="true"]')).toHaveCount(0);
  await expect(go(page)).toBeDisabled();
});

test('키보드만으로 다음 질문까지 가고, 초점이 새 질문으로 옮겨 간다', async ({ page }) => {
  await open(page);
  await page.locator('[data-start-pick="freshman"]').focus();
  await page.keyboard.press('Enter');
  await at(page, 'school');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('학부 · 학과 · 트랙 이름으로 찾기')).toBeFocused();
  await expect(question(page)).toHaveAttribute('data-start', 'school');
});
