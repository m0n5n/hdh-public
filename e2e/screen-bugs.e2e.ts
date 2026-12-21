// X-2(#75): 전공 설계(/design)가 체험 학생 8명 모두에서 열리는지. #han(빅데이터트랙)에서 "화면을 그리지 못했어요"가 나던 화면이다.
// 화면 모양은 휴대폰에서도 같은 부품이라 PC에서만 돈다.
import { test, expect } from '@playwright/test';
import { prepare } from './helpers';

const STUDENTS = ['kim', 'park', 'lee', 'han', 'choi', 'song', 'oh', 'lim'] as const;

test.beforeEach(async ({ page }) => prepare(page));
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, 'PC만');

for (const student of STUDENTS) {
  test(`전공 설계 #${student}: 오류 화면 없이 열린다`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
    await page.goto(`/#${student}/design`);
    await page.waitForFunction(() => location.pathname === '/design' && location.hash === '');
    const main = page.locator('main').first();
    await expect(main.getByRole('heading', { name: '전공 설계' }).first()).toBeVisible({ timeout: 20_000 });
    const text = (await main.innerText()).replace(/\s+/g, ' ');
    expect(text).not.toMatch(/화면을 그리지 못했어요|찾는 화면이 없어요/);
    // 학과 소속이면 세 가지 방식, 트랙제면 안내문
    expect(text).toMatch(/세 가지를 나란히 봐요|학과 소속 학생에게 보이는 화면이에요/);
    expect(errors).toEqual([]);
  });
}

// Y-1: 졸업요건의 기본 기준 "이번 학기 포함"과 K-MOOC 빠른 입력(시트 열기 → 입력 → 결과 한 줄)
test('졸업요건 #song: 기본은 이번 학기 포함(101 / 130), 직전 학기로 바꾸면 80 / 130, 수강 중 칩', async ({ page }) => {
  await page.goto('/#song/requirements');
  await page.waitForFunction(() => location.pathname === '/status' && location.search.includes('tab=requirements'));
  const basis = page.locator('[data-requirements-basis]');
  await expect(basis).toHaveAttribute('data-requirements-basis', 'current', { timeout: 20_000 });
  await expect(page.locator('[data-total]')).toHaveText('101 / 130');
  // 이번 학기에 듣는 필수 과목은 남은 필수에서 빠지고 "수강 중" 칩으로
  await expect(page.locator('[data-enrolled-chip]').filter({ hasText: '보험시장론' })).toBeVisible();
  await expect(page.locator('[data-enrolled-part]').first()).toBeAttached();
  await basis.getByRole('button', { name: '직전 학기', exact: true }).click();
  await expect(basis).toHaveAttribute('data-requirements-basis', 'now');
  await expect(page.locator('[data-total]')).toHaveText('80 / 130');
  await expect(page.locator('[data-enrolled-chip]')).toHaveCount(0);
});

test('K-MOOC 빠른 입력 #lee: 시트 열기 → 이름·이수 시간 입력 → 결과 한 줄 → 넣기 → 지우기', async ({ page }) => {
  // AK-2: 이번 학기는 오늘 날짜로 정한다. 손으로 센 값(113)은 2026-2가 아직 시작 전인 여름방학 기준(tests/current-term-kmooc.test.ts와 같은 날)
  await page.clock.setFixedTime(new Date('2026-07-15T03:00:00Z'));
  await page.goto('/#lee/requirements');
  await page.waitForFunction(() => location.pathname === '/status' && location.search.includes('tab=requirements'));
  await page.getByRole('button', { name: 'K-MOOC·외부 강좌 넣기' }).click();
  const sheet = page.getByRole('dialog', { name: 'K-MOOC·외부 강좌 넣기' });
  await expect(sheet).toBeVisible();
  await sheet.getByLabel('과목 이름').fill('인공지능 입문');
  await sheet.getByLabel('이수 시간(시간)').fill('15');
  await expect(sheet.locator('[data-kmooc-result]')).toContainText('K-MOOC 1학점을 넣으면 남은 학점 113 → 112, 졸업은 2030년 2월 그대로예요');
  await expect(sheet.locator('[data-kmooc-result]')).toContainText('학교 확인 필요');
  await sheet.getByRole('button', { name: '넣기', exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('[data-kmooc-added]')).toContainText('남은 학점 113 → 112');
  await expect(page.locator('[data-kmooc-list]')).toContainText('인공지능 입문 · 예상 1학점');
  // 한도 초과는 그 자리에서: 같은 학기에 3학점을 더 넣으려 하면 경고
  await page.getByRole('button', { name: 'K-MOOC·외부 강좌 넣기' }).click();
  await sheet.getByLabel('과목 이름').fill('둘째 강좌');
  await sheet.getByLabel('인정 학점(알면)').selectOption('3');
  await expect(sheet.locator('[data-kmooc-over]').first()).toContainText('한도 3학점 넘음');
  await page.keyboard.press('Escape');
  // 지우기
  await page.getByRole('button', { name: /인공지능 입문 · 예상 1학점 지우기/ }).click();
  await expect(page.locator('[data-kmooc-list]')).toHaveCount(0);
});
