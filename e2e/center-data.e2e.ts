// D-060: 운영 대시보드의 자료 관리(표 붙여 넣기 → 확인 → 적용 → 학생 화면 → 되돌리기), 계절학기에 열 만한 과목과 희망강좌조사, 해 보고 싶은 것으로 트랙 찾기.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

const box = (page: Page) => page.getByRole('textbox', { name: '엑셀 표 붙여 넣기' });
const open = async (page: Page, kind?: string) => {
  await page.goto('/admin?tab=data#admin');
  await ready(page);
  if (kind) await page.locator(`[data-data-kind="${kind}"]`).click();
};

test('학사일정 표를 고쳐 적용하면 학생 화면의 날짜가 바뀌고, 되돌리면 처음 자료로 돌아온다', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await expect(page.locator('[data-data-kind="recruiting"]')).toContainText('새로 받아야 해요');
  await page.getByRole('button', { name: '지금 표 불러오기' }).click();
  const now = await box(page).inputValue();
  await expect(page.locator('[data-data-preview]')).toContainText('바뀐 것이 없어요');

  // 틀린 줄은 줄 번호와 함께 나오고 적용할 수 없다
  await box(page).fill(`${now}\n2028-02-30\t2028-03-02\t개강`);
  await expect(page.locator('[data-data-errors]')).toContainText('시작일은 2027-03-02처럼 적어요');
  await expect(page.getByRole('button', { name: '이 브라우저에 적용' })).toHaveCount(0);

  await box(page).fill(now.replace('2027-01-18\t2027-01-22\t트랙변경 신청', '2027-01-25\t2027-01-29\t트랙변경 신청'));
  await expect(page.locator('[data-data-effects]')).toContainText('다음 트랙변경 신청 2027-01-18 ~ 2027-01-22 → 2027-01-25 ~ 2027-01-29');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'haksa-2026-2027.json' }).click()]);
  const saved = JSON.parse(readFileSync((await file.path())!, 'utf8')) as { events: { name: string; start: string }[] };
  expect(saved.events.some((e) => e.name === '트랙변경 신청' && e.start === '2027-01-25')).toBe(true);

  await page.getByRole('button', { name: '이 브라우저에 적용' }).click();
  await expect(page.locator('[data-data-kind="calendar"]')).toContainText('이 브라우저에 적용 중', { timeout: 20_000 });

  await page.goto('/#kim/calendar');
  await ready(page);
  await expect(page.locator('main')).toContainText('1.25~1.29');
  expect(errors).toEqual([]);

  await open(page);
  await page.getByRole('button', { name: '처음 자료로 되돌리기' }).click();
  await expect(page.locator('[data-data-kind="calendar"]')).not.toContainText('적용 중', { timeout: 20_000 });
});

test('교육과정표: 새 학번 과목표를 더하면 지금 학생의 계산은 그대로라고 알리고, 모집 목록은 오늘 신청할 수 있는 수를 센다', async ({ page }) => {
  await open(page, 'curriculum');
  await page.getByRole('combobox', { name: '과목표를 바꿀 전공' }).selectOption({ label: '경제금융투자트랙' });
  await page.getByRole('combobox', { name: '적용 학번' }).selectOption({ label: '2027학번부터 새 과목표' });
  await page.getByRole('button', { name: '지금 표 불러오기' }).click();
  await box(page).fill(`${await box(page).inputValue()}\nR019999\t새 금융 과목\t3\t전공선택\t1·2\t`);
  const effects = page.locator('[data-data-effects]');
  await expect(effects).toContainText('2027학번부터 새 과목표로 계산하고');
  await expect(effects).toContainText('체험 학생 8명의 남은 학점');
  await expect(page.locator('[data-data-diff="added"]')).toContainText('새 금융 과목');
  await expect(page.getByRole('button', { name: 'track-econ-fin.json' })).toBeVisible();

  await page.locator('[data-data-kind="recruiting"]').click();
  await expect(box(page)).toHaveValue('');
  await page.getByRole('button', { name: '지금 표 불러오기' }).click();
  await expect(effects).toContainText('오늘(2027-01-11) 신청할 수 있는 비교과');
  await noHorizontalScroll(page);
});

test('계절학기: 센터는 기다리는 학생이 많은 과목을, 학생은 조사에 적을 과목을 본다. 조사하는 달에는 할 일로 나온다', async ({ page }) => {
  await page.goto('/admin#admin');
  await ready(page);
  await expect(page.locator('#admin-seasonal')).toContainText('10명을 채울 수 있는 필수 과목');
  // 이수 현황(자세한 표를 펼친 졸업요건)의 계절학기 카드
  await page.goto('/#kim/status');
  await ready(page);
  const wish = page.locator('[data-seasonal-wish]').first();
  await expect(wish).toBeVisible();
  await expect(wish).toContainText('희망강좌조사에 적을 과목');
  await expect(wish).toContainText('다음 조사는 4월쯤이에요');

  await page.clock.setFixedTime(new Date('2027-04-05T10:00:00+09:00'));
  await page.goto('/#kim/todo');
  await ready(page);
  await expect(page.locator('main')).toContainText('계절학기 희망강좌조사에');
});

test('하고 싶은 일이 없으면 해 보고 싶은 것 두 가지로 조합을 찾아 고른다', async ({ page }) => {
  await page.goto('/explore');
  await ready(page);
  const finder = page.locator('[data-career-finder]');
  await finder.getByRole('button', { name: '하고 싶은 일이 아직 없으면' }).click();
  await finder.getByRole('button', { name: '숫자와 자료에서 답 찾기' }).click();
  await finder.getByRole('button', { name: '물건과 브랜드 알리기' }).click();
  const first = finder.locator('[data-partner]').first();
  await expect(first).toContainText('학교 추천 조합');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  // 이름으로 찾기 시작하면 고른 활동은 풀린다
  await finder.getByRole('searchbox').fill('보안');
  await expect(finder.locator('[data-interests] [aria-pressed="true"]')).toHaveCount(0);
});
