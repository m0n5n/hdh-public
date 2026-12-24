// AF-6(2026-12-04): 시간표 짜 보기(/timetable). #song 다음 학기(2027-1) 과목으로 본다. 시간은 2026-1 학교 시간표 기준 예상.
// PC: 마우스로 카드를 격자에 끌어 놓기 → 겹침(빨간 테두리 · 문장 · 다른 자리 권하기) → 블록을 목록으로 끌어 빼기 → 판 복사 · 비교 → 로드맵에 반영 · 되돌리기.
// 휴대폰(390): 서랍에서 길게 눌러(300ms) 끌기, 짧게 누르면 시트. 키보드만: 스페이스 집기 · 화살표 · 스페이스 놓기 · Esc 취소. axe 0.
import { test, expect, type Locator, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => {
  await prepare(page);
  await page.clock.setFixedTime(new Date('2026-12-04T03:00:00Z'));
});

async function open(page: Page) {
  await page.goto('/#song');
  await ready(page);
  await page.goto('/timetable');
  await page.locator('[data-tt-grid]').waitFor({ timeout: 20_000 });
}

/** 검색해서 과목 더하기(이미 카드가 있으면 그대로). 시간 정보 없는 과목: 생활속의 인공지능(GEN0727) · 지식재산입문(GEN0793)은 2026-1에 온라인으로만 열려 학교 칸에 직접 놓는다 */
async function add(page: Page, code: string, name: string) {
  if ((await page.locator(`[data-tt-list] [data-tt-card="${code}"]`).count()) > 0) return;
  await page.getByRole('searchbox').fill(name);
  await page.getByRole('button', { name: `${name} 더하기` }).click();
  await page.getByRole('searchbox').fill('');
}

/** 격자 위 요일(0 = 월) · 시각(분)의 화면 좌표 */
async function gridPoint(page: Page, day: number, minute: number) {
  return page.locator('[data-tt-grid]').evaluate(
    (el, [d, m]) => {
      const r = el.getBoundingClientRect();
      const col = el.querySelector(`[data-tt-day="${d}"]`)!.getBoundingClientRect();
      const ppm = r.height / (22 * 60 + 30 - 9 * 60);
      return { x: col.left + col.width / 2, y: r.top + (m - 540) * ppm };
    },
    [day, minute],
  );
}

async function mouseDrag(page: Page, from: Locator, day: number, minute: number) {
  await from.scrollIntoViewIfNeeded();
  const b = (await from.boundingBox())!;
  await page.mouse.move(b.x + 20, b.y + 15);
  await page.mouse.down();
  await page.mouse.move(b.x + 40, b.y + 30, { steps: 3 });
  const grid = page.locator('[data-tt-grid]');
  await grid.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  const p = await gridPoint(page, day, minute);
  await page.mouse.move(p.x, p.y, { steps: 8 });
  await page.mouse.up();
}

test('PC: 끌어 놓기 → 겹침 안내 · 다른 자리 → 목록으로 끌어 빼기 → 판 비교 → 로드맵 반영 · 되돌리기', async ({ page }, info) => {
  test.skip(info.project.name !== 'pc', 'PC 마우스');
  await open(page);
  await expect(page.locator('[data-tt-basis]')).toHaveText('기준: 2026-1 · 받은 날 2026-12-04');
  // 시간 정보 없는 과목 두 개로 본다(시간 있는 과목은 분반 자리에 붙는다: 아래 "분반" 테스트)
  await add(page, 'GEN0727', '생활속의 인공지능');
  await add(page, 'GEN0793', '지식재산입문');
  const first = 'GEN0727';
  const second = 'GEN0793';
  const one = page.locator(`[data-tt-list] [data-tt-card="${first}"]`);
  const two = page.locator(`[data-tt-list] [data-tt-card="${second}"]`);
  await expect(one).toContainText('시간은 직접 놓아요');
  // 화 11:20 → 화 3교시(11:00~11:50)
  await mouseDrag(page, one, 1, 680);
  const block = page.locator(`[data-tt-block="${first}"]`);
  await expect(block).toHaveAttribute('aria-label', /화 3교시/);
  await expect(page.locator('[data-tt-sum="credits"]')).toHaveText('3 / 18학점');
  await expect(page.locator('[data-tt-sum="daysOff"]')).toHaveText('공강 월 · 수 · 목 · 금');
  // 같은 자리에 둘째 과목: 겹침(빨간 테두리 · 문장), 반씩 나눠 보임, 다른 자리 권하기
  await mouseDrag(page, two, 1, 690);
  const notice = page.locator('[data-tt-conflict]');
  await expect(notice).toContainText(/화 3교시가 겹쳐요/);
  await expect(page.locator(`[data-tt-block="${second}"]`)).toHaveAttribute('data-conflict', 'true');
  expect(await axe(page).then((v) => v.map((x) => x.id))).toEqual([]);
  await notice.getByRole('button', { name: '그 자리로 옮기기' }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.locator('[data-conflict]')).toHaveCount(0);
  // 블록을 목록으로 끌면 빠진다
  const b = (await block.boundingBox())!;
  await page.mouse.move(b.x + 5, b.y + 5);
  await page.mouse.down();
  await page.mouse.move(b.x + 20, b.y + 20, { steps: 2 });
  const list = (await page.locator('[data-tt-list]').boundingBox())!;
  await page.mouse.move(list.x + 50, list.y + 40, { steps: 8 });
  await page.mouse.up();
  await expect(block).toHaveCount(0);
  await expect(page.locator('[data-tt-sum="credits"]')).toHaveText('3 / 18학점');
  // 판 B에 복사 → 비교 표
  await page.getByRole('button', { name: '다른 시간표 하나 더 만들기' }).click();
  await page.getByRole('button', { name: /판 나란히 보기/ }).click();
  // AN-4: 만든 판만 견준다(예전에는 빈 판 C까지 세 줄)
  await expect(page.locator('[data-tt-compare] tbody tr')).toHaveCount(2);
  // 캘린더 파일: 다음 학기 학사일정이 아직 없어 막고 까닭을 보인다
  await expect(page.locator('[data-tt-ics-blocked]')).toContainText('학사일정에 아직 없어');
  await expect(page.locator('[data-tt-reglist] li')).toHaveCount(1);
  await expect(page.locator('[data-tt-reglist]')).toContainText('분반 미정');
  // 로드맵에 반영(이미 다 있으면 그 말) → 되돌리기
  await page.getByRole('button', { name: '로드맵에 반영' }).click();
  await expect(page.getByText(/이미 로드맵에 다 있어요|로드맵 이 학기에/).first()).toBeVisible();
  await noHorizontalScroll(page);
});

test('PC: 로드맵에 없는 과목을 찾아 더하고 반영 → 되돌리기', async ({ page }, info) => {
  test.skip(info.project.name !== 'pc', 'PC');
  await open(page);
  await page.getByRole('searchbox').fill('데이터');
  const add = page.getByRole('button', { name: /더하기$/ }).first();
  const name = (await add.innerText()).replace(/ 더하기$/, '');
  await add.click();
  const card = page.locator('[data-tt-list] [data-tt-card]').filter({ hasText: name });
  await expect(card).toHaveCount(1);
  await mouseDrag(page, card, 3, 900);
  await page.getByRole('button', { name: '로드맵에 반영' }).click();
  await expect(page.getByText('로드맵 이 학기에 1과목 넣고 0과목 옮겼어요').first()).toBeVisible();
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(page.getByText('로드맵을 반영 전으로 되돌렸어요').first()).toBeVisible();
});

test('휴대폰 390: 서랍에서 길게 눌러 끌기, 짧게 누르면 시트에서 빼기', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', '휴대폰');
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.locator('[data-tt-drawer-open]').getByRole('button').click();
  const card = page.getByRole('dialog').locator('[data-tt-card]').first();
  const code = await card.getAttribute('data-tt-card');
  const b = (await card.boundingBox())!;
  const start = { x: b.x + 30, y: b.y + 20 };
  await card.dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, clientX: start.x, clientY: start.y });
  await page.waitForTimeout(450);
  // 길게 누르면 서랍이 닫히고 격자가 보인다
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const p = await gridPoint(page, 2, 640);
  await page.evaluate(
    ([sx, sy, x, y]) => {
      for (let i = 1; i <= 6; i++) window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: sx + ((x - sx) * i) / 6, clientY: sy + ((y - sy) * i) / 6 }));
      window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y }));
    },
    [start.x, start.y, p.x, p.y],
  );
  const block = page.locator(`[data-tt-block="${code}"]`);
  // 시간 있는 과목이면 가장 가까운 분반 자리에, 없으면 학교 칸에 붙는다(어느 쪽이든 수요일)
  await expect(block).toHaveAttribute('aria-label', /, 수 \d{2}:\d{2}/);
  // 짧게 누르면 시트: 놓은 수업과 빼기
  await block.tap();
  const sheet = page.getByRole('dialog');
  await expect(sheet.locator('[data-tt-sheet]')).toBeVisible();
  await sheet.getByRole('button', { name: '시간표에서 빼기' }).click();
  await expect(block).toHaveCount(0);
  await noHorizontalScroll(page);
  expect(await axe(page).then((v) => v.map((x) => x.id))).toEqual([]);
});

test('키보드만: 스페이스로 집고 화살표로 화 3교시 → 스페이스로 놓기, Esc는 취소', async ({ page }, info) => {
  test.skip(info.project.name !== 'pc', 'PC 키보드');
  await open(page);
  // 시간 정보 없는 과목은 학교 칸을 화살표로 고른다(시간 있는 과목은 분반을 고른다)
  await add(page, 'GEN0727', '생활속의 인공지능');
  const cards = page.locator('[data-tt-list] [data-tt-card]');
  const code = 'GEN0727';
  await page.locator(`[data-tt-list] [data-tt-card="${code}"]`).focus();
  await page.keyboard.press('Space');
  await expect(page.locator('[data-tt-live]')).toContainText('집었어요');
  await expect(page.locator('[data-tt-target]')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-tt-live]')).toHaveText('화 3교시');
  await page.keyboard.press('Space');
  await expect(page.locator(`[data-tt-block="${code}"]`)).toHaveAttribute('aria-label', /화 3교시/);
  await expect(page.locator('[data-tt-live]')).toContainText('화 3교시에 놓았어요');
  // 둘째 과목: 집었다가 Esc
  await cards.nth(1).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-tt-live]')).toHaveText('취소했어요');
  await expect(page.locator('[data-tt-target]')).toHaveCount(0);
  // 놓은 블록에서 Delete로 빼기
  await page.locator(`[data-tt-block="${code}"]`).focus();
  await page.keyboard.press('Delete');
  await expect(page.locator(`[data-tt-block="${code}"]`)).toHaveCount(0);
});

test('입구: 로드맵 학기 표와 홈 "다음 학기 과목"의 시간표 짜 보기', async ({ page }) => {
  await page.goto('/#song');
  await ready(page);
  const home = page.locator('[data-next-timetable]');
  await home.scrollIntoViewIfNeeded();
  await home.click();
  await expect(page).toHaveURL(/\/timetable\?term=\d+$/);
  await page.locator('[data-tt-grid]').waitFor({ timeout: 20_000 });
  await expect(page.getByRole('heading', { level: 1, name: '시간표 짜 보기' })).toBeVisible();
});

test('분반: 시간 있는 과목을 집으면 분반 자리가 보이고, 겹치면 경고와 안 겹치는 다른 분반을 권한다(2027-1 = 2026-1 시간표 기준)', async ({ page }, info) => {
  test.skip(info.project.name !== 'pc', 'PC 키보드');
  await open(page);
  // 머리 기준 줄과 학교 시간표 조회 링크
  await expect(page.locator('[data-tt-basis]')).toHaveText('기준: 2026-1 · 받은 날 2026-12-04');
  await expect(page.locator('[data-tt-source]')).toHaveAttribute('href', 'https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp');
  // 2026-1 시간표: UX 디자인의 이해(CTA0014)는 분반 하나, 미시경제학(R013012)은 주간 A · 야간 N. 미시경제학 A가 UX 디자인의 이해와 겹치고 N은 안 겹친다

  await add(page, 'CTA0014', 'UX 디자인의 이해');
  await add(page, 'R013012', '미시경제학');
  const ux = page.locator('[data-tt-list] [data-tt-card="CTA0014"]');
  const micro = page.locator('[data-tt-list] [data-tt-card="R013012"]');
  await expect(micro).toContainText('분반 2개');
  // 집으면 분반 자리(점선)가 격자에 보인다
  await ux.focus();
  await page.keyboard.press('Space');
  await expect(page.locator('[data-tt-ghost]')).not.toHaveCount(0);
  await page.keyboard.press('Space');
  await expect(page.locator('[data-tt-block="CTA0014"]').first()).toBeVisible();
  await expect(page.locator('[data-tt-ghost]')).toHaveCount(0);
  await micro.focus();
  await page.keyboard.press('Space');
  const ghosts = await page.locator('[data-tt-ghost]').count();
  expect(ghosts).toBeGreaterThanOrEqual(2);
  await page.keyboard.press('Space');
  // 첫 분반(A)은 겹친다: 경고 · 빨간 테두리 · 다른 분반 권하기
  const notice = page.locator('[data-tt-conflict]');
  await expect(notice).toContainText('겹쳐요');
  await expect(notice).toContainText(/분반 N(으)?로 바꾸면 안 겹쳐요/);
  await expect(page.locator('[data-tt-block="R013012"][data-conflict="true"]').first()).toBeVisible();
  await notice.getByRole('button', { name: '그 자리로 옮기기' }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.locator('[data-conflict="true"]')).toHaveCount(0);
  await expect(page.locator('[data-tt-reglist]')).toContainText('R013012');
  expect(await axe(page).then((v) => v.map((x) => x.id))).toEqual([]);
});

test('처음 열면 추천 시간표 미리보기 → 이대로 쓰기 → 겹침 없이 놓이고, 채우기 전으로 되돌린다(D-037, AL-5)', async ({ page }) => {
  await page.goto('/#kim');
  await ready(page);
  await page.goto('/timetable');
  await ready(page);
  await page.locator('[data-tt-grid]').waitFor({ timeout: 20_000 });
  // AN-4: 판 B · C는 두 번째 판을 만들 때만
  await expect(page.getByRole('group', { name: '시간표 판' })).toHaveCount(0);
  // AL-5: 빈 시간표에는 추천이 연한 미리보기로만 보인다. 저절로 저장하지 않고(새로고침해도 빈 판), 공강 요일을 적지 않는다
  await expect(page.locator('[data-tt-preview]').first()).toBeVisible();
  await expect(page.locator('[data-tt-block]')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText('공강');
  // D-044: 빈 판에서는 반영할 것이 없어 단추를 비활성으로 두지 않고 그리지 않는다. 과목을 놓으면 나타난다(아래)
  await expect(page.getByRole('button', { name: '로드맵에 반영' })).toHaveCount(0);
  await page.reload();
  await expect(page.locator('[data-tt-preview]').first()).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-tt-block]')).toHaveCount(0);
  // 직접 짜기를 누르면 미리보기가 사라지고, 채우기 버튼은 남는다
  await page.getByRole('button', { name: '직접 짜기' }).click();
  await expect(page.locator('[data-tt-preview]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '추천 시간표로 채우기' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '이대로 쓰기' }).click({ timeout: 20_000 });
  await expect(page.locator('[data-tt-filled]')).toContainText('학점을 놓았어요');
  await expect(page.locator('[data-tt-block]').first()).toBeVisible();
  await expect(page.locator('[data-conflict="true"]')).toHaveCount(0);
  await expect(page.locator('[data-tt-sum="over"]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '로드맵에 반영' })).toBeEnabled();
  await noHorizontalScroll(page);
  expect(await axe(page).then((v) => v.map((x) => x.id))).toEqual([]);
  await page.getByRole('button', { name: '채우기 전으로' }).click();
  await expect(page.locator('[data-tt-block]')).toHaveCount(0);
});
