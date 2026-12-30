// 학과 학생의 트랙 조합: 제1 칸에서 자기 학과를 고를 수 있고, 로그인한 학과 학생은 자기 학과로 열린다.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { axe, fullView, noHorizontalScroll, pickTracksDirectly, ready, startAndFill } from './helpers';
import { answerMajors, at, go, pick, readTranscript } from './start-steps';

test.beforeEach(async ({ page }) => {
  await fullView(page);
});

const open = async (page: Page, path: string) => {
  await page.goto(path);
  await ready(page);
};
const first = (page: Page) => page.getByLabel('제1트랙', { exact: true });

test('로그인 없이: 융합보안학과를 제1로 고르고 로드맵을 짠다', async ({ page }) => {
  await open(page, '/explore');
  await pickTracksDirectly(page);
  await first(page).selectOption('dept-convergence-security');
  // 학과는 하나로도 졸업해서 제2전공은 비어 있다. 원하면 더한다(D-065)
  await expect(page.locator('[data-pair-label]')).toHaveText('학과 전공만 하는 계획이에요');
  await page.getByLabel('제2트랙', { exact: true }).selectOption('track-bigdata');
  await expect(page.locator('[data-pair-label]')).toHaveText('학교가 추천한 조합이에요');
  await expect(page).toHaveURL(/a=dept-convergence-security&b=track-bigdata$/);
  await expect(page.locator('[data-pair-required]')).toContainText('정보보안개론');
  await expect(page.locator('[data-pair-facts]')).not.toContainText('졸업요건을 학과에 확인하세요');
  await expect(first(page).locator('option', { hasText: '확인 필요' })).toHaveCount(0);
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await startAndFill(page);
  await expect(page.locator('main')).toContainText('정보보안개론');
  await expect(page.locator('main')).toContainText('컴퓨터프로그래밍');
  // 다시 열어도 만든 조합 그대로이고, 제1은 자기 학과만 나온다
  await open(page, '/explore');
  await expect(first(page)).toHaveValue('dept-convergence-security');
  await expect(first(page).locator('option')).toHaveCount(1);
  await expect(page.getByLabel('제2트랙', { exact: true })).toHaveValue('track-bigdata');
});

test('제2전공 없음: 학과 전공만으로 로드맵을 짜고, 다시 열어도 없음이다', async ({ page }) => {
  await open(page, '/explore');
  await pickTracksDirectly(page);
  const second = page.getByLabel('제2트랙', { exact: true });
  // 트랙은 두 개를 골라야 해서 "없음"이 없다
  await expect(second.locator('option[value="none"]')).toHaveCount(0);
  await first(page).selectOption('dept-convergence-security');
  await expect(second).toHaveValue('none');
  await expect(page).toHaveURL(/a=dept-convergence-security&b=none$/);
  await expect(page.locator('[data-pair-label]')).toHaveText('학과 전공만 하는 계획이에요');
  await expect(page.locator('[data-pair-facts]')).toContainText('학과 전공 78학점');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  // 트랙으로 바꾸면 제2트랙이 다시 채워지고, 학과로 돌아오면 "없음" 그대로다
  await first(page).selectOption('track-bigdata');
  await expect(second).not.toHaveValue('none');
  await first(page).selectOption('dept-convergence-security');
  await expect(second).toHaveValue('none');
  await startAndFill(page);
  await expect(page.locator('main')).toContainText('정보보안개론');
  await open(page, '/explore');
  await expect(first(page)).toHaveValue('dept-convergence-security');
  await expect(second).toHaveValue('none');
});

test('처음 시작하기: 융합보안학과를 고르면 "학과 하나로 졸업"이고, 제2전공을 골랐다가 되돌릴 수 있다', async ({ page }) => {
  await open(page, '/input');
  await pick(page, 'current');
  await pick(page, '2024');
  await pick(page, '융합보안학과');
  await at(page, 'second');
  const none = page.locator('[data-start-pick="none"]');
  await expect(none).toHaveAttribute('aria-pressed', 'true');
  await expect(none).toContainText('제1 · 제2전공이 같은 학과로 나와도');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await pick(page, 'track-bigdata');
  await readTranscript(page, readFileSync('tests/transcript/dept-security.txt', 'utf8'));
  await go(page).click();
  await at(page, 'points');
  await go(page).click();
  await at(page, 'done');
  const row = page.locator('[data-row="second"]');
  const program = page.getByLabel('이수 과정');
  await expect(row).toContainText('빅데이터트랙');
  await page.locator('[data-start-fold="more"]').click();
  await expect(program).toHaveValue('convergence-1');
  await row.getByRole('button').click();
  await at(page, 'second');
  await pick(page, 'none');
  await at(page, 'done');
  await expect(row).toContainText('없음 · 학과 하나로 졸업');
  await expect(program).toHaveValue('deep');
  // 이수 과정부터 융합전공 I로 바꾸면 저절로 고르지 않고 골라 달라고 한다
  await program.selectOption('convergence-1');
  await expect(row).toContainText('골라 주세요');
  await go(page).click();
  await at(page, 'second');
  await expect(go(page)).toBeDisabled();
  await expect(page.locator('main [aria-pressed="true"]')).toHaveCount(0);
});

test('처음 시작하기: 트랙제 소속은 "학과 하나로 졸업"이 없고 제2트랙을 골라야 한다', async ({ page }) => {
  await open(page, '/input');
  await answerMajors(page, { year: 2024, school: '컴퓨터공학부', first: 'track-bigdata', second: 'track-biz-econ' });
  await page.goBack();
  await at(page, 'second');
  await expect(page.locator('[data-start-pick="none"]')).toHaveCount(0);
});

test('학과 체험 학생은 자기 학과가 제1로 골라져 있고, 내 학점은 전공 설계에서 본다(#park)', async ({ page }) => {
  await open(page, '/#park');
  await open(page, '/explore');
  await expect(first(page)).toHaveValue('dept-convergence-security');
  await page.getByRole('button', { name: '전공 설계에서 내 학점으로 보기' }).click();
  await expect(page).toHaveURL(/\/design/);
});

test('전공 설계: 추천에 없는 전공과 마이크로디그리도 이름으로 찾아 고른다(#park, D-079)', async ({ page }) => {
  await open(page, '/#park');
  await open(page, '/design');
  const partner = page.locator('[data-design-pick="partner"]');
  const md = page.locator('[data-design-pick="md"]');
  await partner.getByRole('button', { name: /모든 전공에서 찾기/ }).click();
  await partner.getByRole('textbox').fill('패션마케팅');
  await partner.getByLabel('전공', { exact: true }).selectOption('패션마케팅트랙');
  await expect(partner.getByRole('button', { name: '패션마케팅트랙' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('main')).toContainText('부전공 패션마케팅트랙');
  await md.getByRole('button', { name: /모든 MD에서 찾기/ }).click();
  expect(await md.locator('option').count()).toBeGreaterThan(25);
  await md.getByRole('textbox').fill('웹툰');
  await md.getByLabel('마이크로디그리', { exact: true }).selectOption('md-webtoon');
  await expect(page.locator('[data-design-md="md-webtoon"]')).toContainText('9학점');
  await expect(page.locator('[data-design-md="md-webtoon"]')).toContainText('12월 ~ 1월에 신청');
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
  await md.getByRole('button', { name: '더하지 않음' }).click();
  await expect(page.locator('[data-design-md]')).toHaveCount(0);
});
