// AE-2: 목표에 맞춘 자동 배치(목표를 고르면 목표 과목이 계획에 들어가 "로드맵에 있음"이 0보다 커진다)와 홈 배치(졸업 카드가 맨 위, 첫 화면 안).
import { test, expect } from '@playwright/test';
import { prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => {
  await prepare(page);
});

test('목표가 없던 오누리이 목표(침해사고 대응 담당자)를 고르면 자동 배치에 목표 과목이 들어가 "로드맵에 있음"이 0보다 크다', async ({ page }) => {
  await page.goto('/#oh');
  await ready(page);
  await page.goto('/roadmap');
  await ready(page);
  await page.locator('[data-goal-open]').click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('목표 직무').selectOption('sec');
  // AM-2: 이름은 머리에, 준비 숫자는 목표 시트 맨 위에
  await expect(page.locator('[data-board-head]')).toContainText('침해사고 대응 담당자');
  const head = page.getByRole('dialog');
  await expect(head).toContainText('침해사고 대응 담당자');
  await expect(head.locator('[data-goal-prep]').first()).toContainText(/로드맵에 있음 \d+/);
  const m = (await head.innerText()).replace(/\s+/g, ' ').match(/로드맵에 있음 (\d+)/);
  expect(m, '목표 준비 숫자').not.toBeNull();
  expect(Number(m![1])).toBeGreaterThan(0);
});

test('홈: 졸업 카드가 맨 위에 있고 첫 화면 안에 보인다, 비교과 모집은 "지금 할 일" 안의 한 줄', async ({ page }) => {
  await page.goto('/#han');
  await ready(page);
  const card = page.locator('[data-plan-summary]');
  await expect(card).toBeVisible();
  const box = (await card.boundingBox())!;
  const vh = page.viewportSize()!.height;
  // 졸업 시기 문장이 첫 화면 안
  const when = (await card.locator('[data-answer="when"]').boundingBox())!;
  expect(when.y + when.height).toBeLessThan(vh);
  // 카드 위에는 머리(메뉴)만: 시기별 카드·알림 줄이 카드보다 위에 없다
  for (const sel of ['[data-moment]', '[data-since]']) {
    const n = await page.locator(sel).count();
    for (let i = 0; i < n; i++) expect((await page.locator(sel).nth(i).boundingBox())!.y).toBeGreaterThan(box.y);
  }
  await expect(page.locator('[data-moment="recruit"]')).toHaveCount(0);
});
