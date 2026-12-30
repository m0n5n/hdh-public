// 짜는 보드(AM-2): 끌어 옮기기 · 눌러 옮기기 · 자리 바꾸기 · 갈 수 없는 학기의 이유 · 되돌리기 · 새로고침 뒤 유지 · 막대 = 졸업요건 숫자, 빈칸 고르기, 키보드, 접근성.
import { test, expect, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready, showTerm } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

async function open(page: Page, id: string) {
  await page.goto(`/#${id}/roadmap`);
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  await expect(page.locator('[data-roadmap-board]')).toBeVisible();
}
const isPc = (page: Page) => page.viewportSize()!.width >= 1024;
const sheet = (page: Page) => page.getByRole('dialog');

/** term 학기에서 state(ok · swap)로 갈 수 있는 첫 과목을 찾아 그 시트를 연 채로 돌려준다 */
async function findMove(page: Page, state: 'ok' | 'swap', terms: number[]) {
  for (const term of terms) {
    const box = await showTerm(page, term);
    const cells = box.locator('button[data-pick]');
    for (let i = 0; i < (await cells.count()); i++) {
      const name = (await cells.nth(i).locator('[data-course-name]').innerText()).trim();
      await cells.nth(i).click();
      const to = sheet(page).locator(`[data-move-state="${state}"]`).first();
      const slot = sheet(page).locator('[data-pick-toggle]');
      if ((await to.count()) === 0 && (await cells.nth(i).getAttribute('data-slot')) !== null) await slot.click();
      if ((await to.count()) > 0) return { term, index: i, name, to: Number(await to.getAttribute('data-move-to')), button: to };
      await page.keyboard.press('Escape');
      await expect(sheet(page)).toHaveCount(0);
    }
  }
  throw new Error(`${state}로 옮길 과목이 없어요`);
}
const names = (page: Page, term: number) => page.locator(`[data-board-term="${term}"] [data-course-name]`).allInnerTexts();

test('이새로이 PC 1440×900: 8개 학기가 스크롤 없이 한 화면에 다 보인다', async ({ page }) => {
  test.skip(!isPc(page), 'PC');
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'lee');
  const terms = page.locator('[data-board-term]');
  await expect(terms).toHaveCount(8);
  for (const t of await terms.all()) {
    const box = (await t.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(900);
  }
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
});

test('송바름 PC: 마친 두 학년은 접히고 휴학 띠와 남은 학기가 한 화면에, 접은 학년은 눌러 펼친다', async ({ page }) => {
  test.skip(!isPc(page), 'PC');
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'song');
  await expect(page.locator('[data-year-fold][aria-expanded="false"]')).toHaveCount(2);
  await expect(page.locator('[data-leave]:visible')).toHaveText(['휴학 4학기', '휴학 2학기']);
  for (const t of await page.locator('[data-board-term]:visible').all()) {
    const box = (await t.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(900);
  }
  await page.locator('[data-year-fold="y1"]').click();
  await expect(page.locator('[data-board-term="1"]')).toBeVisible();
});

test('눌러 옮기기: 과목 → 갈 수 있는 학기, 두 번이면 옮겨지고 화면은 스크롤되지 않는다. 되돌리기 · 새로고침 뒤 유지', async ({ page }) => {
  await open(page, 'lee');
  const m = await findMove(page, 'ok', [3, 4, 5, 6, 7, 8]);
  const before = [await names(page, m.term), await names(page, m.to)];
  const y = await page.evaluate(() => window.scrollY);
  await m.button.click();
  await expect(sheet(page)).toHaveCount(0);
  await expect.poll(() => names(page, m.to)).toContain(m.name);
  expect((await names(page, m.term)).length).toBe(before[0].length - 1);
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - y)).toBeLessThanOrEqual(2);
  // 화면 낭독기에도 옮긴 곳을 알린다
  await expect(page.locator('[role="status"], [aria-live="polite"]').filter({ hasText: /옮겼어요/ }).first()).toBeAttached();
  await page.reload();
  await ready(page);
  await expect.poll(() => names(page, m.to)).toContain(m.name);
});

test('자리 바꾸기: 학점이 꽉 찬 학기는 "○○ 자리와 바꾸기", 두 학기의 칸 수가 그대로고 되돌리면 처음과 같다', async ({ page }) => {
  await open(page, 'song');
  const m = await findMove(page, 'swap', [7, 8, 9]);
  await expect(m.button).toContainText('자리와 바꾸기');
  const before = [await names(page, m.term), await names(page, m.to)];
  await m.button.click();
  await expect(sheet(page)).toHaveCount(0);
  await expect.poll(() => names(page, m.to)).toContain(m.name);
  expect((await names(page, m.term)).length).toBe(before[0].length);
  expect((await names(page, m.to)).length).toBe(before[1].length);
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect.poll(() => names(page, m.term)).toEqual(before[0]);
  expect(await names(page, m.to)).toEqual(before[1]);
});

test('갈 수 없는 학기에는 이유가 적혀 있고 누를 수 없다', async ({ page }) => {
  await open(page, 'song');
  const box = await showTerm(page, 7);
  await box.locator('button[data-pick]').filter({ hasText: '국제금융론' }).click();
  const no = sheet(page).locator('[data-move-state="no"]');
  expect(await no.count()).toBeGreaterThan(0);
  for (const b of await no.all()) await expect(b).toBeDisabled();
  await expect(sheet(page).locator('[data-move-to="8"]')).toContainText('1학기에만 열려요');
  expect(await axe(page)).toEqual([]);
});

test('PC 끌어 옮기기: 끄는 동안 놓을 수 있는 학기가 표시되고 칸 높이는 그대로, 놓으면 옮겨진다', async ({ page }) => {
  test.skip(!isPc(page), '휴대폰은 누르기로만 옮긴다');
  await open(page, 'lee');
  const m = await findMove(page, 'ok', [3, 4, 5, 6, 7, 8]);
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toHaveCount(0);
  const cell = page.locator(`[data-board-term="${m.term}"] button[data-pick]`).nth(m.index);
  const target = page.locator(`[data-board-term="${m.to}"]`);
  const heights = () => page.locator('[data-board-term]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  const before = await heights();
  const from = (await cell.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + from.height / 2 + 12, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await expect(target).toHaveAttribute('data-drop', 'ok');
  // 놓을 수 없는 학기에는 이유
  for (const no of await page.locator('[data-drop="no"]').all()) expect(await no.getAttribute('data-drop-note')).toBeTruthy();
  expect(await heights()).toEqual(before);
  await page.mouse.up();
  await expect.poll(() => names(page, m.to)).toContain(m.name);
  await expect(page.locator('[data-drop]')).toHaveCount(0);
  await expect(sheet(page)).toHaveCount(0);
});

test('빈칸 고르기: 고칠 점의 단추 → 과목, 두 번이면 칸이 과목이 되고 막대의 정한 학점이 늘어난다', async ({ page }) => {
  await open(page, 'lee');
  const need = page.locator('[data-need="liberal"] [data-need-text]');
  const before = Number((await need.innerText()).split('/')[0]);
  await page.locator('[data-next-act="open"]').click();
  const first = sheet(page).locator('[data-pick-course]').first();
  await first.click();
  await expect(sheet(page)).toHaveCount(0);
  await expect.poll(async () => Number((await need.innerText()).split('/')[0])).toBeGreaterThan(before);
});

test('첫 칸 고르기 창: PC는 화면 가운데(위아래 여백이 같음), 휴대폰은 아래에 붙는다', async ({ page }) => {
  // 노트북에서 배율을 키운 창 크기(D-076을 고치게 된 화면)
  if (isPc(page)) await page.setViewportSize({ width: 1280, height: 664 });
  await open(page, 'lee');
  await page.locator('[data-next-act="open"]').click();
  await expect(sheet(page).locator('[data-pick-course]').first()).toBeInViewport();
  const { height } = page.viewportSize()!;
  // 올라오는 움직임이 끝난 자리를 잰다
  const gaps = async () => {
    const box = (await sheet(page).boundingBox())!;
    return { top: Math.round(box.y), bottom: Math.round(height - box.y - box.height) };
  };
  if (isPc(page)) {
    await expect.poll(async () => Math.abs((await gaps()).top - (await gaps()).bottom)).toBeLessThanOrEqual(2);
    expect((await gaps()).bottom).toBeGreaterThan(40);
  } else {
    await expect.poll(async () => (await gaps()).bottom).toBe(0);
  }
  await noHorizontalScroll(page);
});

test('막대의 숫자는 졸업요건 "로드맵대로"와 같다(송바름)', async ({ page }) => {
  await open(page, 'song');
  const bars = await page.locator('[data-need]').evaluateAll((els) => els.map((e) => ({ id: e.getAttribute('data-need')!, text: e.querySelector('[data-need-text]')!.textContent!.trim() })));
  expect(bars).toEqual([
    { id: 'primary', text: '39/39' },
    { id: 'secondary', text: '39/39' },
    { id: 'liberal', text: '28/28' },
    { id: 'free', text: '21/21' },
  ]);
  await page.goto('/status?tab=requirements');
  await ready(page);
  await page.getByRole('radio', { name: /로드맵대로/ }).or(page.getByRole('button', { name: /로드맵대로/ })).first().click();
  const main = page.locator('main');
  for (const n of ['39', '28', '21']) await expect(main).toContainText(new RegExp(`${n} ?/ ?${n}`));
});

test('키보드만으로 옮기고, 초점이 옮긴 과목으로 간다', async ({ page }) => {
  test.skip(!isPc(page), 'PC');
  await open(page, 'lee');
  const m = await findMove(page, 'ok', [3, 4, 5, 6, 7, 8]);
  await m.button.focus();
  await page.keyboard.press('Enter');
  await expect(sheet(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.activeElement?.closest('[data-board-term]')?.getAttribute('data-board-term'))).toBe(String(m.to));
});
