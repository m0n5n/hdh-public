// 운영 대시보드(D-059): 탭 넷(현황 · 추천 로드맵 · 자료 관리 · 사용 기록). 현황의 네 칸 → 목표 진로 · 트랙 조합 → 추천 로드맵 만들어 올리기 → 학생 화면에서 보고 가져오기 → 사용 빈도와 시점.
import { expect, test } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

test('한눈에 네 칸을 누르면 그 구역으로 가고, 구역마다 쓰임 한 줄과 CSV가 있다', async ({ page }) => {
  await page.goto('/admin#admin');
  await ready(page);
  const top = page.locator('[data-admin-overview]');
  await expect(top).toContainText('가상 학생 60명');
  await expect(top.locator('[data-admin-tiles] > li')).toHaveCount(4);
  await top.getByRole('button', { name: /같은 조합이 5명 미만인 학생/ }).click();
  await expect(page.locator('#admin-combo')).toBeInViewport();
  await expect(page.locator('#admin-combo')).toContainText('먼저 알릴 때 써요');
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#admin-field').getByRole('button', { name: 'CSV 내려받기' }).click()]);
  expect(file.suggestedFilename()).toBe('hdh-goals.csv');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
});

test('추천 로드맵을 만들어 올리면 학생 화면에 보이고, 가린 예시는 빠지고, 가져와도 지난 학기는 그대로다', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/admin?tab=roadmaps#admin');
  await ready(page);
  const box = page.locator('[data-admin-roadmaps]');
  await box.getByRole('button', { name: '새 로드맵 만들기' }).click();
  await box.getByRole('button', { name: '4년 계획 만들기' }).click();
  await expect(box.locator('[data-admin-draft]')).toContainText('졸업요건을 모두 채우고 8학기에 졸업해요', { timeout: 20_000 });
  await box.getByRole('textbox', { name: '제목' }).fill('데이터로 일하고 싶다면');
  await box.getByRole('button', { name: '학생 화면에 올리기' }).click();
  await expect(box.locator('[data-admin-roadmap^="center-"]')).toContainText('데이터로 일하고 싶다면');
  await box.getByRole('group', { name: '융합보안학과 침해사고 대응 추천 로드맵' }).getByRole('switch').click();
  await noHorizontalScroll(page);

  // 같은 브라우저의 학생 화면
  await page.goto('/#kim/roadmap');
  await ready(page);
  await page.goto('/roadmap?tab=shared');
  await ready(page);
  await expect(page.locator('main')).not.toContainText('융합보안학과 침해사고 대응');
  await page.getByRole('button', { name: /데이터로 일하고 싶다면/ }).click();
  await page.getByRole('button', { name: '내 로드맵으로 가져오기' }).click();
  await page.getByRole('button', { name: '가져온 로드맵 열기' }).click();
  const board = page.locator('[data-roadmap-board]');
  await expect(board).toBeVisible();
  await expect(board).toContainText('수강 중');
  await expect(board).toContainText('계량경제학');

  // 학생이 누른 것이 사용 기록에 쌓인다
  await page.goto('/admin?tab=usage#admin');
  await ready(page);
  await expect(page.locator('[data-admin-usage]')).toContainText('2027-01-11');
  // 처음으로 되돌리면 올린 것도 사라진다
  await page.getByRole('button', { name: '체험 데이터 처음으로' }).click();
  await page.getByRole('button', { name: '추천 로드맵', exact: true }).click();
  await expect(page.locator('[data-admin-roadmaps]')).toBeVisible();
  await expect(page.locator('[data-admin-roadmap^="center-"]')).toHaveCount(0);
});
