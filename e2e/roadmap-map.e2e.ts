// 진로 로드맵 "짜는 보드"(RM-1 한 장 지도 → AM-2): 머리(목표 · 결론 한 문장) → 막대 → 고칠 점 → 학년 × 학기 보드.
// 옛 한 장 지도 · 학기 상세 · 표로 보기를 기대하던 시험을 보드에서 같은 것을 보도록 고쳤다(지도 그림은 내보내기 · 포트폴리오에 남았다).
// 체험 학생 8명 모두 보드가 깨지지 않는지(휴학 3년 #song, 학과 소속, 1학년, 추가 학기), 넣기·빼기 뒤 결론이 바뀌는지, 저장해 둔 로드맵이 그대로 열리는지,
// 목표 고르기·옛 진로 목표 패키지 주소·졸업하고 뭘 할까요?(D-062)를 본다. PC·휴대폰 두 크기.
import { test, expect, type Page } from '@playwright/test';
import { addFirstCourse, boardCells, noHorizontalScroll, prepare, ready, showTerm } from './helpers';

const STUDENTS = ['lee', 'park', 'kim', 'han', 'choi', 'song', 'oh', 'lim'] as const;
const DEGREE = /\d{4}년 \d{1,2}월/g;

test.beforeEach(async ({ page }) => prepare(page));

async function openRoadmap(page: Page, id: string) {
  await page.goto(`/#${id}/roadmap`);
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  await expect(page.locator('[data-roadmap-board]')).toBeVisible();
}

for (const id of STUDENTS) {
  test(`#${id}: 머리의 결론 한 문장과 보드가 보이고, 숨은 과목 · 잘린 이름 · 가로 스크롤이 없다`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openRoadmap(page, id);
    // 졸업 시기를 말하는 곳은 머리의 결론 한 문장 하나
    const conclusion = page.locator('[data-roadmap-conclusion]');
    await expect(conclusion).toContainText(DEGREE);
    expect((await conclusion.innerText()).match(DEGREE)).toHaveLength(1);
    const board = page.locator('[data-roadmap-board]');
    // 8학기 이상, 지금 다니는 학기는 하나
    expect(await board.locator('[data-board-term]').count()).toBeGreaterThanOrEqual(8);
    await expect(board.getByRole('button', { name: /더 보기/ }).first()).toBeAttached();
    // 이름은 자르지 않는다(보이는 칸마다 글자가 칸 안에 다 들어간다)
    const years = page.viewportSize()!.width < 1024 ? await board.getByRole('tab').all() : [null];
    for (const tab of years) {
      if (tab) await tab.click();
      const cut = await board.locator('[data-course-name]:visible').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2).map((el) => el.textContent));
      expect(cut, '잘린 이름').toEqual([]);
      await noHorizontalScroll(page);
    }
    // 1학년 1학기의 ⋯: 그 학기에 들은 것이 시트로 열린다(PC는 접은 학년을 펴고)
    const fold = page.locator('[data-year-fold="y1"][aria-expanded="false"]');
    if (years[0] === null && (await fold.count()) > 0) await fold.click();
    await showTerm(page, 1);
    await page.locator('[data-term-menu="1"]').click();
    await expect(page.locator('[data-term-detail="1"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // 졸업하고 뭘 할까요?: 두 길 모두 할 일이 보인다
    for (const road of ['job', 'grad']) {
      await page.locator(`[data-goal-step="after"] [data-road="${road}"]`).click();
      const sheet = page.locator(`[data-after-road="${road}"]`);
      await expect(sheet.locator('[data-road-steps] li').nth(1)).toBeVisible();
      await expect(sheet.locator('[data-road-lines] li').first()).toBeVisible();
      await noHorizontalScroll(page);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    expect(errors, '화면 오류가 없어야 한다').toEqual([]);
  });
}

test('과목을 빼면 결론이 바뀌고, 되돌리면 돌아온다. 넣은 뒤 새로 열어도 그대로다(저장한 로드맵이 그대로 열림)', async ({ page }) => {
  await openRoadmap(page, 'kim');
  const conclusion = page.locator('[data-roadmap-conclusion]');
  const before = (await conclusion.innerText()).trim();
  const items = boardCells(page);
  const count = await items.count();
  // 빼기: 다음 학기 과목 하나를 빼면 학점이 모자라 결론이 달라진다
  const next = await showTerm(page, 7);
  await next.locator('button[data-pick]').first().click();
  await page.locator('[data-item-remove]').click();
  await expect(items).toHaveCount(count - 1);
  await expect(conclusion).not.toHaveText(before);
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(items).toHaveCount(count);
  await expect(conclusion).toHaveText(before);
  // 넣기 → 새로 열기: 넣은 과목과 결론이 그대로
  await addFirstCourse(page);
  await expect(items).toHaveCount(count + 1);
  const after = (await conclusion.innerText()).trim();
  await page.reload();
  await ready(page);
  await expect(page.locator('[data-roadmap-board]')).toBeVisible();
  await expect(items).toHaveCount(count + 1);
  await expect(conclusion).toHaveText(after);
});

test('목표가 없는 학생: 머리의 목표를 눌러 고르면 이름이 바뀌고, 되돌리면 돌아온다', async ({ page }) => {
  await openRoadmap(page, 'oh');
  const goal = page.locator('[data-goal-open]');
  await expect(goal).toHaveText('목표 직무를 골라 보세요');
  await goal.click();
  const sheet = page.getByRole('dialog', { name: '로드맵의 목표' });
  await expect(sheet.getByRole('button', { name: '아직 모르겠어요' })).toBeVisible();
  await sheet.getByRole('combobox', { name: '목표 직무' }).selectOption({ label: '데이터 분석가' });
  await expect(sheet.getByText('HDH 추천(학교 공식 아님)')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(goal).toHaveText('데이터 분석가');
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(goal).toHaveText('목표 직무를 골라 보세요');
});

test('옛 진로 목표 패키지 주소(/career)는 로드맵의 목표 시트로 넘어간다', async ({ page }) => {
  await page.goto('/#kim/career');
  await expect(page).toHaveURL(/\/roadmap$/);
  const sheet = page.getByRole('dialog', { name: '로드맵의 목표' });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('[data-goal-prep]').first()).toBeVisible();
});

test('졸업하고 뭘 할까요?: 취업을 고르면 준비가 보드에 들어가고, 새로 열어도 남으며, 대학원으로 바꿀 수 있다', async ({ page }) => {
  await openRoadmap(page, 'kim');
  const lane = page.locator('[data-goal-step="after"]');
  await expect(lane).toContainText('졸업하고 뭘 할까요?');
  await lane.locator('[data-road="job"]').click();
  const sheet = page.getByRole('dialog', { name: '졸업하고 뭘 할까요?' });
  // 시트 내용은 열 때 받는다: 할 일이 그려진 뒤에 센다
  await expect(sheet.locator('[data-road-state="new"]').first()).toBeVisible();
  const fresh = await sheet.locator('[data-road-state="new"]').count();
  expect(fresh).toBeGreaterThan(0);
  await sheet.getByRole('button', { name: `이 길로 정하고 로드맵에 ${fresh}개 넣기` }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByText(`취업 준비 ${fresh}개를 로드맵에 넣었어요`, { exact: false })).toBeVisible();
  await expect(lane).toContainText('취업');
  // 4학년 칸에 들어갔다
  const last = await showTerm(page, 8);
  await expect(last).toContainText('목표 직무 채용공고 확인하고 지원');
  await page.reload();
  await ready(page);
  await lane.getByRole('button').first().click();
  await expect(sheet.locator('[data-road-taken]')).toBeVisible();
  await expect(sheet.locator('[data-road-state="new"]')).toHaveCount(0);
  // 대학원으로 바꾸면 무엇이 빠지는지 먼저 보인다
  await sheet.getByRole('button', { name: '대학원', exact: true }).click();
  await expect(sheet.getByText('다른 길의 할 일은 빼요', { exact: false })).toContainText('목표 직무 채용공고 확인하고 지원');
  await sheet.getByRole('button', { name: /^이 길로 정하고 로드맵에/ }).click();
  await expect(lane).toContainText('대학원');
  await expect(await showTerm(page, 8)).not.toContainText('목표 직무 채용공고 확인하고 지원');
});
