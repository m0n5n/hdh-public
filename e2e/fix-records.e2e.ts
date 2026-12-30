// 들은 과목 고치기 · 선택필수교양 · 계절학기 · 끝난 학기(D-068). 성적표는 만들어 낸 가상 자료다(tests/transcript/two-terms.txt).
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

const TEXT = readFileSync('tests/transcript/two-terms.txt', 'utf8');

async function start(page: Page, text: string) {
  await prepare(page);
  await page.goto('/input');
  await ready(page);
  await page.getByLabel('입학년도', { exact: true }).selectOption('2022');
  await page.getByLabel('소속 학부·학과', { exact: true }).selectOption('사회과학부');
  await page.getByLabel(/^제1트랙/).selectOption('track-sclscn-5330');
  await page.getByLabel(/^제2트랙/).selectOption('track-bigdata');
  const next = page.locator('[data-guide="entry-next"]').first();
  await next.click();
  await page.locator('[data-guide="entry-paste"]').fill(text);
  await page.locator('[data-guide="entry-read"]').click();
  await next.click();
  await next.click();
  await next.click();
  await page.waitForURL(/\/roadmap/);
  await ready(page);
}
const past = async (page: Page) => {
  for (const y of ['y1', 'y2', 'y3']) {
    const fold = page.locator(`button[data-year-fold="${y}"][aria-expanded="false"]`);
    if (await fold.isVisible()) await fold.click();
  }
};

test('두 학기가 합쳐진 성적표: 알려 주고, 시트에서 학기를 옮겨 고친다', async ({ page }) => {
  // 1학기 이름이 아예 없는 성적표: 2024-2 뒤의 과목이 2026-2 한 학기로 읽힌다
  const [head, second] = TEXT.split('2026 학년도 2 학기\n');
  const [before, first] = head.split('2026 학년도 1 학기\n');
  await start(page, `${before}2026 학년도 2 학기\n${second.trimEnd()}\n${first}`);
  const doubt = page.locator('[data-record-doubt]');
  await expect(doubt).toContainText('3학년 1학기에 30학점이 들어 있어요');
  await doubt.getByRole('button', { name: '고치기' }).click();
  const sheet = page.locator('[data-record-fix]');
  for (const name of ['컴퓨터프로그래밍', '빅데이터프로그래밍', '객체지향언어1', '자료구조']) await sheet.getByLabel(`${name} 학기`, { exact: true }).selectOption('2026-1');
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
  await sheet.getByRole('button', { name: '고친 대로 저장' }).click();
  await expect(doubt).toHaveCount(0);
  await past(page);
  if ((page.viewportSize()?.width ?? 0) < 1024) await page.locator('[data-year-tab="y3"]').click();
  await expect(page.locator('[data-board-term="5"] [data-term-credits]')).toHaveText('12학점');
  await expect(page.locator('[data-board-term="6"] [data-term-credits]')).toHaveText('18학점');
  // 전공 이름표가 보인다
  await expect(page.locator('[data-board-term="6"] [data-record-cell]', { hasText: '마케팅커뮤니케이션' })).toContainText('필수');
});

test('일반선택으로 적힌 전공 과목을 전공으로 세고, 선택필수교양이 영역마다 보인다', async ({ page }) => {
  await start(page, TEXT.replaceAll('전선\t', '일선\t'));
  const ask = page.locator('[data-claim-ask]');
  await expect(ask).toContainText('일반선택으로 적혀 있어요');
  await ask.getByRole('button', { name: '전공으로 세기' }).click();
  await expect(page.locator('[data-claim-note]')).toContainText('학사운영팀에 확인해요');
  const line = page.locator('[data-liberal-line]');
  await expect(line).toContainText('3/3개 영역');
  await expect(line.locator('[data-liberal-area="사회과학"]')).toHaveAttribute('data-state', 'empty');
  await line.getByRole('button', { name: '어떤 과목으로 셌는지 보기' }).click();
  await expect(line).toContainText('삶과 꿈');
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
});

test('막대에 남은 필수 · 선택과 남은 선택필수교양 영역이 보인다(D-069)', async ({ page }) => {
  await start(page, TEXT.split('\n').filter((l) => !/GEN0649/.test(l)).join('\n'));
  await expect(page.locator('[data-need="secondary"] [data-need-note]')).toHaveText(/^남은 학점: .*필수 \d+(\(\d+ 넣음\))? · 선택 \d+(\(\d+ 넣음\))?$/);
  await expect(page.locator('[data-need="liberal"] [data-need-note]')).toHaveText('선필교 2/3 · 사회·자연·예체 중 1개 더');
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
});

test('마친 학기에 K-MOOC를 넣으면 보드에 보이고 단계를 바꾼다(D-070)', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-30T05:00:00Z'));
  await start(page, TEXT);
  await past(page);
  if ((page.viewportSize()?.width ?? 0) < 1024) await page.locator('[data-year-tab="y3"]').click();
  await page.locator('[data-term-menu="6"]').click();
  const box = page.locator('[data-past-kmooc]');
  await box.getByRole('button', { name: 'K-MOOC 넣기' }).click();
  await expect(box.locator('[data-kmooc-guide]')).toContainText('12월 18일에 마감했어요');
  await expect(box.locator('[data-kmooc-filed]')).toHaveValue('missed');
  await box.getByRole('button', { name: '유의사항 모두 보기' }).click();
  expect(await axe(page)).toEqual([]);
  await box.locator('[data-kmooc-filed]').selectOption('certified');
  await box.getByRole('textbox').first().fill('가상 K-MOOC 강좌');
  await box.getByLabel('인정 학점(알면)').selectOption('1');
  await box.getByRole('button', { name: /넣기$/ }).last().click();
  const cell = page.locator('[data-board-term="6"] button', { hasText: '가상 K-MOOC 강좌' });
  await expect(cell).toBeVisible();
  await expect(page.locator('[data-board-term="6"] [data-term-plus]')).toContainText('K-MOOC');
  expect(await axe(page)).toEqual([]);
  await cell.click();
  await expect(page.locator('[data-kmooc-panel]')).toContainText('인정받는 순서');
  await page.locator('[data-kmooc-step]').selectOption('missed');
  await expect(page.locator('[data-kmooc-sub]')).toContainText('학점으로 세지 않아요');
  await noHorizontalScroll(page);
});

test('과목에 담당 교수가 나오고, 학적을 고르면 신청할 수 있는 과목만 넣는다(D-074)', async ({ page }) => {
  await start(page, TEXT);
  await page.locator('button[data-pick]:not([data-slot])').first().click();
  const box = page.locator('[data-course-teacher]');
  await expect(box).toContainText('교수님');
  await expect(box).toContainText('학교 시간표 기준');
  await expect(box).toContainText('연결 준비 중');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: '닫기' }).last().click();
  await page.locator('[data-remaining-open]:visible').first().click();
  const pick = page.locator('[data-shift]:visible').first();
  await expect(pick).toHaveAttribute('data-shift', 'none');
  await pick.getByRole('button', { name: '주간' }).click();
  await expect(page.locator('[data-shift]:visible').first()).toHaveAttribute('data-shift', 'day');
  await expect(page.locator('[data-teacher]:visible').first()).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
});

test('남은 과목을 학기로 나눠 보고, 고르지 않은 칸을 빼고, 듣고 있는 계절학기 과목을 넣는다(D-073)', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-30T05:00:00Z'));
  await start(page, TEXT);
  const pc = (page.viewportSize()?.width ?? 0) >= 1024;
  await page.locator('[data-remaining-open]:visible').first().click();
  const list = page.locator('[data-remaining]:visible').first();
  await list.getByRole('button', { name: '1학기', exact: true }).click();
  await expect(list.locator('[data-remaining-course]').first()).toBeVisible();
  await expect(list).not.toContainText('2학기만');
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-remaining-open]:visible').first().click();
  // 고르지 않은 칸 빼기
  const slots = page.locator('[data-board-term="8"] [data-slot]');
  const before = await slots.count();
  await slots.first().click();
  await page.locator('[data-item-remove]').click();
  await expect(slots).toHaveCount(before - 1);
  // 겨울 계절학기(종강 1월 12일 전)
  await past(page);
  if (!pc) await page.locator('[data-year-tab="y3"]').click();
  await page.locator('[data-term-menu="6"]').click();
  const box = page.locator('[data-running-season]');
  await box.getByRole('button', { name: '겨울 계절학기 과목 넣기' }).click();
  await box.locator('[data-testid="course-option"]').first().click();
  await expect(page.locator('[data-board-term="6"] [data-term-plus]')).toContainText('계절학기');
  await expect(page.locator('[data-board-term="6"] [data-state="missed"]')).toHaveCount(0);
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
});

test('학점이 모자라면 방학에 채우는 방법이 나오고, 홈 할 일에 신청 기간이 나온다(D-073)', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-30T05:00:00Z'));
  await start(page, TEXT);
  const help = page.locator('[data-vacation-help]');
  await expect(help).toContainText('학점이 모자라요');
  await help.getByRole('button', { name: /채우는 방법 보기/ }).click();
  await expect(help.locator('[data-exchange-check]')).toContainText('학점교류');
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
  await page.goto('/');
  await ready(page);
  await expect(page.getByText('트랙을 바꿀 거면 1월 18~22일에 신청해요').first()).toBeVisible();
  await page.goto('/inbox');
  await ready(page);
  await expect(page.locator('main')).toContainText('트랙변경');
});

test('로드맵에서 자격증을 찾아 넣고 뺀다(D-075)', async ({ page }) => {
  await start(page, TEXT);
  const lane = page.locator('[data-cert-lane]');
  await expect(lane.locator('[data-cert]').first()).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await lane.scrollIntoViewIfNeeded();
  await lane.getByRole('textbox', { name: '자격증 이름으로 찾기' }).fill('정보보안');
  const card = lane.locator('[data-cert]').first();
  await card.locator('[data-cert-add]').click();
  await expect(card).toContainText('에 있어요');
  await card.getByRole('button', { name: /빼기/ }).click();
  await expect(card.locator('[data-cert-add]')).toBeVisible();
  await noHorizontalScroll(page);
});

test('종강한 학기: 정규 과목은 못 넣고, 계절학기 과목을 넣고, 성적을 넣어 마친다', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-30T05:00:00Z'));
  // 2학기 첫 과목만 성적이 아직이다
  const lines = TEXT.trimEnd().split('\n');
  lines[lines.length - 1] = lines.at(-1)!.split('\t').slice(0, 4).join('\t');
  await start(page, lines.join('\n'));
  if ((page.viewportSize()?.width ?? 0) < 1024) await page.locator('[data-year-tab="y3"]').click();
  const term = page.locator('[data-board-term="6"]');
  await expect(term).toContainText('종강');
  await page.locator('[data-term-menu="6"]').click();
  const sheet = page.locator('[data-term-detail="6"]');
  await expect(sheet.locator('[data-term-closed="ended"]')).toContainText('3학년 2학기는 끝났어요');
  await expect(sheet.getByRole('button', { name: '교과', exact: true })).toHaveCount(0);
  await expect(sheet.locator('[data-season-lead="winter"]')).toContainText('겨울 계절학기');
  await sheet.getByTestId('course-option').first().click();
  await expect(term).toContainText('겨울 계절');
  await page.locator('[data-term-menu="6"]').click();
  await sheet.getByRole('button', { name: '성적 넣고 학기 마치기' }).click();
  for (const s of await sheet.locator('[data-finish-term] select').all()) await s.selectOption('A0');
  expect(await axe(page)).toEqual([]);
  await sheet.getByRole('button', { name: '이 학기 마치기' }).click();
  await past(page);
  await expect(page.locator('[data-board-term="6"]')).toContainText('마침');
});
