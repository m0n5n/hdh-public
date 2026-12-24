// AK-4(시연 흐름): 홈 → 시간표 짜 보기 → 판 A에 놓기 → 판 B로 복사해 하나 더 → 겹침 안내 → 다른 자리 → 로드맵에 반영 → 새로고침해도 그대로.
// 체험 학생 송바름(#song, 가상). 시간 정보 없는 교양 두 과목(GEN0727 · GEN0793)을 키보드로 학교 칸에 놓는다(마우스 끌기는 e2e/timetable.e2e.ts).
// PC는 키보드로, 휴대폰(375)은 같은 흐름의 입구 · 판 고르기 · 반영 · 새로고침만 본다(휴대폰 끌기는 e2e/timetable.e2e.ts "휴대폰 390").
import { test, expect, type Page } from '@playwright/test';
import { noHorizontalScroll, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => {
  await prepare(page);
  await page.clock.setFixedTime(new Date('2026-12-04T03:00:00Z'));
});

async function fromHome(page: Page) {
  await page.goto('/#song');
  await ready(page);
  const entry = page.locator('[data-next-timetable]');
  await entry.scrollIntoViewIfNeeded();
  await entry.click();
  await expect(page).toHaveURL(/\/timetable\?term=\d+$/);
  await page.locator('[data-tt-grid]').waitFor({ timeout: 20_000 });
}

async function add(page: Page, code: string, name: string) {
  if ((await page.locator(`[data-tt-list] [data-tt-card="${code}"]`).count()) > 0) return;
  await page.getByRole('searchbox').fill(name);
  await page.getByRole('button', { name: `${name} 더하기` }).click();
  await page.getByRole('searchbox').fill('');
}

/** 카드를 키보드로 집어 화 3교시(오른쪽 1 · 아래 2)에 놓는다 */
async function placeTue3(page: Page, code: string) {
  await page.locator(`[data-tt-list] [data-tt-card="${code}"]`).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await expect(page.locator(`[data-tt-block="${code}"]`)).toHaveAttribute('aria-label', /화 3교시/);
}

const plan = (page: Page, id: 'A' | 'B') => page.getByRole('group', { name: '시간표 판' }).getByRole('button', { name: new RegExp(`^판 ${id}`) });

test('PC: 홈 → 판 A → 판 B 복사 · 겹침 → 다른 자리 → 로드맵 반영 → 새로고침해도 그대로', async ({ page }, info) => {
  test.skip(info.project.name !== 'pc', 'PC 키보드');
  await fromHome(page);
  await add(page, 'GEN0727', '생활속의 인공지능');
  await add(page, 'GEN0793', '지식재산입문');
  await placeTue3(page, 'GEN0727');
  // AN-4: 판 고르기는 두 번째 판을 만들 때 나타나고, 만들면 그 판으로 옮겨 간다
  await expect(page.getByRole('group', { name: '시간표 판' })).toHaveCount(0);
  // 판 B로 복사하고 B로 옮겨 둘째 과목을 같은 자리에: 겹침
  await page.getByRole('button', { name: '다른 시간표 하나 더 만들기' }).click();
  await expect(plan(page, 'B')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-tt-block="GEN0727"]')).toBeVisible();
  await placeTue3(page, 'GEN0793');
  const notice = page.locator('[data-tt-conflict]');
  await expect(notice).toContainText(/화 3교시가 겹쳐요/);
  await notice.getByRole('button', { name: '그 자리로 옮기기' }).click();
  await expect(page.locator('[data-conflict="true"]')).toHaveCount(0);
  // 판 A는 그대로 한 과목
  await plan(page, 'A').click();
  await expect(page.locator('[data-tt-block="GEN0793"]')).toHaveCount(0);
  await plan(page, 'B').click();
  // 로드맵에 반영
  await page.getByRole('button', { name: '로드맵에 반영' }).click();
  await expect(page.getByText(/로드맵 이 학기에 \d과목 넣고 \d과목 옮겼어요|이미 로드맵에 다 있어요/).first()).toBeVisible();
  // 새로고침: 고른 판(B)과 놓은 자리가 남는다
  await page.reload();
  await page.locator('[data-tt-grid]').waitFor({ timeout: 20_000 });
  await expect(plan(page, 'B')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-tt-block="GEN0727"]')).toBeVisible();
  await expect(page.locator('[data-tt-block="GEN0793"]')).toBeVisible();
  // 로드맵에도 두 과목이 있다
  await page.goto('/roadmap');
  await ready(page);
  // AM-2: 시간표 학기(2027-1)도 보드에 다 보인다
  await expect(page.locator('[data-roadmap-board]')).toContainText('생활속의 인공지능');
  await expect(page.locator('[data-roadmap-board]')).toContainText('지식재산입문');
  await noHorizontalScroll(page);
});

test('휴대폰: 홈 → 시간표 입구 · 판 B 복사 · 새로고침해도 고른 판', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', '휴대폰');
  await fromHome(page);
  // AN-4: 한 판 더 만들기는 과목을 놓은 뒤에 보인다(빈 판을 복사할 일이 없다)
  await page.getByRole('button', { name: '이대로 쓰기' }).click();
  await page.getByRole('button', { name: '다른 시간표 하나 더 만들기' }).click();
  await expect(plan(page, 'B')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await page.locator('[data-tt-grid]').waitFor({ timeout: 20_000 });
  await expect(plan(page, 'B')).toHaveAttribute('aria-pressed', 'true');
  await noHorizontalScroll(page);
});
