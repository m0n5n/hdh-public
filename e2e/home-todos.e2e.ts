// 홈의 할 일(AM-3): 할 일은 한 곳에 세 줄까지, 같은 일은 한 번만, 졸업 카드의 큰 단추는 로드맵의 못 고른 칸 수와 같다. 과목 고르기는 검색 한 줄과 바로 보이는 목록.
import { test, expect } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready, showTerm } from './helpers';
import { STUDENT_ORDER } from '../src/features/demo/state';

test.beforeEach(async ({ page }) => prepare(page));

for (const id of STUDENT_ORDER) {
  test(`#${id} 홈: 같은 일은 한 번만, 할 일은 세 줄까지`, async ({ page }) => {
    await page.goto(`/#${id}`);
    await ready(page);
    const now = page.locator('[data-home-card="now"]');
    await expect(now).toHaveCount(1);
    const titles = (await now.locator('[data-now-title]').allInnerTexts()).map((x) => x.trim());
    expect(titles.length).toBeGreaterThan(0);
    expect(titles.length).toBeLessThanOrEqual(3);
    // 줄의 제목은 홈 전체에 한 번만 나온다(졸업 카드의 가장 급한 일과도 겹치지 않는다)
    const main = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    const top = (await page.locator('[data-answer="now"] button').first().innerText()).split('\n')[0].trim();
    for (const t of [top, ...titles]) expect(main.split(t).length - 1, t).toBe(1);
    // 다른 말로 적은 같은 일: 성적 넣기, 트랙 고르기 · 바꾸기는 저마다 한 줄까지
    const jobs = [top, ...titles];
    expect(jobs.filter((t) => t.includes('성적')).length).toBeLessThanOrEqual(1);
    expect(jobs.filter((t) => /트랙.*(선택|변경|바꾸)/.test(t)).length).toBeLessThanOrEqual(1);
    // 큰 단추의 칸 수 = 로드맵 고칠 점의 칸 수
    const n = (await page.locator('[data-build]').innerText()).match(/과목 (\d+)칸 고르기/)?.[1];
    // 큰 단추는 옆 문장과 같은 일을 한다(D-058): 빈칸이 가장 급하면 로드맵, 트랙변경 신청이면 신청 조건
    if (n) expect(top).toBe(`로드맵에 빈칸 ${n}개가 남았어요`);
    await page.locator('[data-build]').click();
    if (n) await expect(page).toHaveURL(/\/roadmap$/);
    else {
      expect(top).toContain('트랙변경 신청하기');
      await expect(page).toHaveURL(/\/change/);
      await page.goto('/roadmap');
    }
    await ready(page);
    // 트랙변경 신청 기간이 먼저인 학기(1월 · 7월)에는 못 고른 칸이 "다른 점" 안에 있다
    const more = page.getByRole('button', { name: /^다른 점 \d+개/ });
    if (await more.count()) await more.click();
    const board = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    if (n) expect(board).toContain(`고르지 않은 칸 ${n}개`);
    else expect(board).not.toMatch(/고르지 않은 칸 \d+개/);
  });
}

test('과목 고르기: 검색 한 줄 아래 바로 목록, 거르기는 단추 하나 안에', async ({ page }) => {
  await page.goto('/#lee/roadmap');
  await ready(page);
  const term = await showTerm(page, 4);
  await term.locator('button[data-pick]', { hasText: '고르기 3학점' }).first().click();
  const sheet = page.getByRole('dialog');
  const rows = sheet.locator('[data-pick-course]');
  await expect(rows.first()).toBeVisible();
  // 처음 화면에 온전히 보이는 과목 수: PC 5개, 휴대폰 4개 이상
  await expect
    .poll(async () => {
      const h = page.viewportSize()!.height;
      const boxes = await Promise.all((await rows.all()).slice(0, 12).map((r) => r.boundingBox()));
      return boxes.filter((b) => b && b.y + b.height <= h).length;
    })
    .toBeGreaterThanOrEqual(page.viewportSize()!.width >= 1024 ? 5 : 4);
  await expect(rows.first()).toContainText(/ · 3학점 · /);
  // 거르기는 눌러야 나오고, 고른 것은 칩으로 남는다
  const open = sheet.getByRole('button', { name: '거르기' });
  await expect(open).toHaveAttribute('aria-expanded', 'false');
  await expect(sheet.getByRole('button', { name: '과제 중심' })).toBeHidden();
  const before = await rows.count();
  await open.click();
  await sheet.getByRole('button', { name: '과제 중심' }).click();
  await open.click();
  await expect(sheet.locator('[data-filter-chip]')).toHaveCount(1);
  expect(await rows.count()).toBeLessThan(before);
  expect(await axe(page)).toEqual([]);
  await sheet.locator('[data-filter-chip]').click();
  await expect(rows).toHaveCount(before);
  // 이름으로 찾기
  const name = (await rows.nth(1).locator('span span').first().innerText()).trim();
  await sheet.getByRole('textbox').fill(name.slice(0, 4));
  await expect(rows.first()).toContainText(name.slice(0, 2));
  await noHorizontalScroll(page);
});
