// 진로 로드맵 "목표에서 시작하는 한 장 지도"(RM-1): 목표 머리(결론 한 문장) → 자동 배치 제안 → 한 장 지도 → 학기 상세.
// 체험 학생 8명 모두 지도가 깨지지 않는지(휴학 3년 #song, 학과 소속, 1학년, 추가 학기), 넣기·빼기 뒤 결론이 바뀌는지, 저장해 둔 로드맵이 그대로 열리는지,
// 목표 고르기·옛 진로 목표 패키지 주소·표로 보기·졸업 후 5년을 본다. PC·휴대폰 두 크기.
import { test, expect, type Page } from '@playwright/test';
import { noHorizontalScroll, prepare, ready } from './helpers';

const STUDENTS = ['lee', 'park', 'kim', 'han', 'choi', 'song', 'oh', 'lim'] as const;
const DEGREE = /\d{4}년 \d{1,2}월/g;

test.beforeEach(async ({ page }) => prepare(page));

async function openRoadmap(page: Page, id: string) {
  await page.goto(`/#${id}/roadmap`);
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  await expect(page.locator('[data-roadmap-map]')).toBeVisible();
}

for (const id of STUDENTS) {
  test(`#${id}: 목표 머리의 결론 한 문장과 한 장 지도가 보이고 가로 스크롤이 없다`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openRoadmap(page, id);
    // 졸업 시기를 말하는 곳은 목표 머리의 결론 한 문장 하나
    const conclusion = page.locator('[data-roadmap-conclusion]');
    await expect(conclusion).toContainText(DEGREE);
    expect((await conclusion.innerText()).match(DEGREE)).toHaveLength(1);
    await expect(page.locator('[data-auto-proposal]')).toBeVisible();
    // 지도: 지금 여기 표시는 하나, 줄 4개, 졸업 뒤 구간과 목표 칸
    const map = page.locator('[data-roadmap-map]');
    await expect(map.getByRole('button', { name: /지금 여기.*계획 열기$/ })).toHaveCount(1);
    await expect(map.locator('[data-map-after-strip]')).toBeAttached();
    await expect(map.locator('[data-map-goal]')).toBeAttached();
    // 학기를 누르면 그 학기 상세가 아래에 열린다
    const terms = map.locator('[data-map-term]');
    expect(await terms.count()).toBeGreaterThanOrEqual(2);
    const first = terms.first();
    // 휴대폰은 지금 학년 카드부터 보인다. 위의 전체 미니 지도에서 1학년을 눌러 그 카드로 넘긴다
    const mini = map.getByRole('navigation', { name: '전체 지도' });
    if ((await mini.count()) > 0) await mini.getByRole('button', { name: '1학년' }).click();
    await expect(first).toBeInViewport();
    await first.click();
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-term-detail]').getByRole('region', { name: '1학년 1학기' })).toBeVisible();
    await noHorizontalScroll(page);
    // 표로 보기: 같은 내용이 표로
    await map.getByRole('button', { name: '표로 보기' }).click();
    await expect(map.locator('[data-map-table]')).toBeVisible();
    await expect(map.getByRole('rowheader', { name: /1학년 1학기/ })).toBeVisible();
    await map.getByRole('button', { name: '지도로 보기' }).click();
    await expect(map.locator('[data-map-table]')).toHaveCount(0);
    await noHorizontalScroll(page);
    expect(errors, '화면 오류가 없어야 한다').toEqual([]);
  });
}

test('과목을 빼면 결론이 바뀌고, 되돌리면 돌아온다. 넣은 뒤 새로 열어도 그대로다(저장한 로드맵이 그대로 열림)', async ({ page }) => {
  await openRoadmap(page, 'kim');
  const conclusion = page.locator('[data-roadmap-conclusion]');
  const before = (await conclusion.innerText()).trim();
  const items = page.locator('[data-pick]');
  await expect(items.first()).toBeVisible();
  const count = await items.count();
  // 빼기: 이번 학기 과목 하나를 빼면 학점이 모자라 결론이 달라진다
  await items.first().getByRole('button').first().click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: / 빼기$/ }).click();
  await expect(items).toHaveCount(count - 1);
  await expect(conclusion).not.toHaveText(before);
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(items).toHaveCount(count);
  await expect(conclusion).toHaveText(before);
  // 넣기 → 새로 열기: 넣은 과목과 결론이 그대로
  await page.getByRole('button', { name: '더하기', exact: true }).first().click();
  await page.getByTestId('course-option').first().click();
  await expect(items).toHaveCount(count + 1);
  const after = (await conclusion.innerText()).trim();
  await page.reload();
  await ready(page);
  await expect(page.locator('[data-roadmap-map]')).toBeVisible();
  await expect(page.locator('[data-pick]')).toHaveCount(count + 1);
  await expect(page.locator('[data-roadmap-conclusion]')).toHaveText(after);
});

test('목표가 없는 학생: 목표 고르기 → 머리가 "목표: ○○"로 바뀌고 지도 끝에 목표가 온다', async ({ page }) => {
  await openRoadmap(page, 'oh');
  const head = page.locator('[data-goal-head]');
  await expect(head.getByRole('heading', { level: 2 })).toHaveText('어떤 일을 하고 싶은지 정하면 로드맵이 그 방향으로 정리돼요');
  await expect(head.getByRole('button', { name: '아직 모르겠어요' })).toBeVisible();
  await head.getByRole('button', { name: '목표 고르기' }).click();
  const sheet = page.getByRole('dialog', { name: '로드맵의 목표' });
  await sheet.getByRole('combobox', { name: '목표 직무' }).selectOption({ label: '데이터 분석가' });
  await expect(sheet.getByText('HDH 추천(학교 공식 아님)')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(head.getByRole('heading', { level: 2 })).toHaveText('목표: 데이터 분석가');
  await expect(page.locator('[data-map-goal]').first()).toContainText('데이터 분석가');
  // 되돌리기로 목표 없음으로
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(head.getByRole('heading', { level: 2 })).toHaveText('어떤 일을 하고 싶은지 정하면 로드맵이 그 방향으로 정리돼요');
});

test('옛 진로 목표 패키지 주소(/career)는 로드맵의 목표 시트로 넘어간다', async ({ page }) => {
  await page.goto('/#kim/career');
  await expect(page).toHaveURL(/\/roadmap$/);
  const sheet = page.getByRole('dialog', { name: '로드맵의 목표' });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('[data-goal-prep] li').first()).toBeVisible();
});

test('졸업 후 5년은 지도의 끝 구간: 누르면 적는 시트, 적으면 지도에 보인다', async ({ page }) => {
  await openRoadmap(page, 'oh');
  // AK-2: 시트의 빈 칸은 첫 빈 해 하나(1년 차)만 보인다
  const year2 = page.locator('[data-map-after="1"]').first();
  const mini = page.locator('[data-roadmap-map]').getByRole('navigation', { name: '전체 지도' });
  if ((await mini.count()) > 0) {
    await mini.getByRole('button', { name: '목표' }).click();
    await expect(year2).toBeInViewport();
  } else await year2.scrollIntoViewIfNeeded();
  await year2.click();
  const sheet = page.getByRole('dialog', { name: '졸업 후 5년' });
  await sheet.getByRole('textbox', { name: '1년 차' }).fill('데이터 분석 자격 준비');
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('[data-map-after="1"]').first()).toContainText('데이터 분석 자격 준비');
});
