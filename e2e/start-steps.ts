// 처음 시작하기(/input, D-077)를 시험에서 답하는 도우미: 지금 질문(data-start)에 맞춰 하나씩 고른다.
import { expect, type Page } from '@playwright/test';

export const question = (page: Page) => page.locator('[data-start]');
/** 그 질문이 열릴 때까지 기다린다 */
export const at = (page: Page, id: string) => expect(question(page)).toHaveAttribute('data-start', id, { timeout: 20_000 });
/** 아래 큰 단추 */
export const go = (page: Page) => page.locator('[data-start-go]');

/** 고를 것 하나를 누른다. 접힌 묶음에 있으면 편다 */
export async function pick(page: Page, id: string) {
  const option = page.locator(`[data-start-pick="${id}"]`);
  const group = page.locator('section', { has: option }).locator('[data-pick-group][aria-expanded="false"]');
  if (await group.count()) await group.click();
  await option.click();
}

export interface StartAnswers {
  /** 없으면 신입생 */
  year?: number;
  school: string;
  /** 소속에 전공이 하나뿐이면 묻지 않는다 */
  first?: string;
  /** 'none'이면 학과 하나로 졸업 */
  second: string;
}
/** 첫 질문부터 전공까지 답하고 "하고 싶은 일"에서 멈춘다 */
export async function answerMajors(page: Page, a: StartAnswers) {
  await at(page, 'who');
  await pick(page, a.year ? 'current' : 'freshman');
  if (a.year) {
    await at(page, 'year');
    await pick(page, String(a.year));
  }
  await at(page, 'school');
  await pick(page, a.school);
  if (a.first) {
    await at(page, 'first');
    await pick(page, a.first);
  }
  await at(page, 'second');
  await pick(page, a.second);
  await at(page, 'job');
}
/** 진로는 "아직 몰라요"로 두고 성적표를 읽힌 뒤 "이번 학기"에서 멈춘다 */
export async function readTranscript(page: Page, text: string) {
  await at(page, 'job');
  await pick(page, 'none');
  await paste(page, text);
}
/** 성적표 붙여넣기에서 이번 학기까지 */
export async function paste(page: Page, text: string) {
  await at(page, 'paste');
  await page.locator('[data-guide="entry-paste"]').fill(text);
  await page.locator('[data-guide="entry-read"]').click();
  await at(page, 'read');
  await go(page).click();
  await at(page, 'now');
}
/** 이번 학기 · 비교과는 그대로 넘기고 로드맵을 연다 */
export async function finishStart(page: Page) {
  if ((await question(page).getAttribute('data-start')) === 'now') {
    await go(page).click();
    await at(page, 'points');
  }
  if ((await question(page).getAttribute('data-start')) === 'points') await go(page).click();
  await at(page, 'done');
  await go(page).click();
  await page.waitForURL(/\/roadmap/);
}
