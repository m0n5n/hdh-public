// 트랙 조합(AN-3): 고르기 → 진로 → 과목 → 4년 계획 만들기 → 되돌리기. 고른 조합은 주소에 남고 학생 정보는 남지 않는다.
import { expect, test, type Page } from '@playwright/test';
import { axe, fullView, noHorizontalScroll, pickTracksDirectly, ready, startAndFill } from './helpers';

test.beforeEach(async ({ page }) => {
  await fullView(page);
});

const open = async (page: Page, path: string) => {
  await page.goto(path);
  await ready(page);
};

test('로그인 없이: 다른 단과대 두 트랙의 진로와 과목이 나오고, 바꾸면 주소에 남는다', async ({ page }) => {
  await open(page, '/explore');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('어떤 일을 하고 싶어요?');
  // 처음 온 사람에게는 찾는 칸만(AO-1). 직접 고르면 처음 짝이 예시라고 밝히고, 고르면 사라진다(D-058)
  await expect(page.locator('[data-pair-picks]')).toHaveCount(0);
  await pickTracksDirectly(page);
  await expect(page.locator('[data-pair-example]')).toBeVisible();
  // 처음 짝은 같은 학부(D-067). 제1트랙을 바꾸면 짝도 그 학부의 전공 심화로 따라 바뀐다
  const second = page.getByLabel('제2트랙', { exact: true });
  await expect(second).toHaveValue('track-econ-fin');
  await expect(second.locator('optgroup').first()).toHaveAttribute('label', '사회과학부');
  await page.getByLabel('제1트랙', { exact: true }).selectOption({ label: '기업경영트랙' });
  await expect(second.locator('option:checked')).toHaveText('회계ㆍ재무경영트랙');
  // 체험 학생의 기록이 내 것처럼 보이지 않는다
  await expect(page.locator('[data-pair-mine]')).toHaveCount(0);
  await expect(page.locator('[data-pair-record]')).toHaveCount(0);
  await page.getByLabel('제1트랙', { exact: true }).selectOption({ label: '시각디자인트랙' });
  await page.getByLabel('제2트랙', { exact: true }).selectOption({ label: '빅데이터트랙' });
  await expect(page.locator('[data-pair-label]')).toContainText('학교 책자에 없는 조합이에요');
  // 제2트랙을 직접 고른 뒤에는 제1트랙을 바꿔도 그대로다
  await expect(page.locator('[data-pair-example]')).toHaveCount(0);
  await expect(page).toHaveURL(/\/explore\?a=track-design-5147&b=track-bigdata$/);
  await expect(page.locator('[data-pair-required] [data-pair-course]')).toHaveCount(12);
  // 진로를 누르면 가까운 선택 과목이 바뀐다
  await page.locator('[data-pair-jobs]').getByRole('button', { name: '데이터베이스 관리자' }).click();
  await expect(page.locator('[data-pair-elective]').first()).toBeVisible();
  await expect(page.locator('[data-pair-near]')).toContainText('데이터베이스 관리자');
  await page.reload();
  await ready(page);
  await expect(page.getByLabel('제1트랙', { exact: true })).toHaveValue('track-design-5147');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
});

test('진로 이름으로 찾고, 빈 로드맵을 열어 자동으로 채우면 4년 계획이 된다', async ({ page }) => {
  await open(page, '/explore');
  await page.getByLabel('진로 · 학과 · 트랙 이름으로 찾기').fill('게임');
  await expect(page.locator('[data-pair-found]')).toContainText('게임그래픽디자인트랙');
  // 고르기 전에는 어느 줄에도 "고름"이 없다
  await page.getByLabel('진로 · 학과 · 트랙 이름으로 찾기').fill('금융');
  await expect(page.locator('[data-pair-found] [data-partner]').first()).toContainText('같은 학부');
  await expect(page.locator('[data-pair-found] [aria-pressed="true"]')).toHaveCount(0);
  await page.getByLabel('진로 · 학과 · 트랙 이름으로 찾기').fill('없는직업');
  await expect(page.locator('[data-pair-found]')).toContainText('그 이름의 진로나 학과가 없어요');
  await page.getByLabel('진로 · 학과 · 트랙 이름으로 찾기').fill('경영 데이터 분석');
  await page.locator('[data-pair-found]').getByRole('button', { name: /비즈니스애널리틱스트랙 \+ 빅데이터트랙/ }).click();
  await expect(page.locator('[data-pair-start]')).toContainText('목표: 경영 데이터 분석가');
  await startAndFill(page);
  await expect(page.locator('main')).toContainText('비즈니스 애널리틱스의 이해');
  await expect(page.locator('main')).toContainText('컴퓨터프로그래밍');
  // 고른 진로가 로드맵의 목표가 되고, 보드 아래에 졸업 → 졸업 후 → 목표가 보인다(D-054)
  await expect(page.locator('[data-goal-open]')).toContainText('경영 데이터 분석가');
  const lane = page.locator('[data-goal-lane]');
  await expect(lane).toContainText('경영 데이터 분석가');
  await expect(lane).toContainText('로드맵에 있는 준비: 과목');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  // 목표 과목 표시와 4학년 취업 준비(D-055)
  await expect(page.locator('[data-goal-mark]').first()).toBeAttached();
  await expect(page.locator('[data-board-term="8"]')).toContainText('목표 직무 채용공고 확인하고 지원');
  // 이름이 맞는 과목이 없는 진로는 책자가 소개한 전공의 전공필수로 보인다
  await lane.getByRole('button', { name: '준비한 것 보기' }).click();
  const goal = page.getByRole('dialog');
  await expect(goal.locator('ul[data-goal-prep]')).toBeVisible();
  // 목표를 바꾸고 맞추면 바뀌는 것이 바로 보이고, 받아들이면 예전 목표의 자격증 준비가 빠진다(D-056)
  await goal.locator('select').selectOption('book:디지털 퍼포먼스 마케터');
  await goal.getByRole('button', { name: '목표에 맞추기' }).click();
  await expect(goal.locator('[data-goal-fit-verdict]')).toBeInViewport();
  await goal.locator('select').selectOption('book:백엔드 개발자');
  await expect(goal).toContainText('이 진로를 소개한 빅데이터트랙');
});

test('하고 싶은 일부터: 책자에 없는 말도 같은 뜻으로 찾고, 고르면 트랙 두 개와 목표가 함께 정해진다(D-058)', async ({ page }) => {
  await open(page, '/explore');
  // 휴대폰에서도 찾는 칸이 첫 화면 안, 계획 만들기 단추보다 위에 있다
  const field = page.getByLabel('진로 · 학과 · 트랙 이름으로 찾기');
  await expect(field).toBeInViewport();
  await field.fill('프로그래머');
  const found = page.locator('[data-pair-found]');
  await expect(found).toContainText('학교 책자에는 「프로그래머」 대신 「개발자」로 적혀 있어요');
  await field.fill('승무원');
  await expect(found).toContainText('그 이름의 진로나 학과가 없어요');
  await page.locator('[data-career-finder]').getByRole('button', { name: '공무원', exact: true }).click();
  await found.locator('button[data-partner="track-sclscn-5305"], button[data-partner]').first().click();
  await expect(page.locator('[data-pair-example]')).toHaveCount(0);
  await expect(page).toHaveURL(/\?a=.+&b=.+/);
  const first = (await found.locator('button[data-partner]').first().locator('span span').first().innerText()).trim().split(' + ')[0];
  await expect(page.getByLabel('제1트랙', { exact: true }).locator('option:checked')).toHaveText(first);
  expect(await axe(page)).toEqual([]);
  await noHorizontalScroll(page);
  await startAndFill(page);
  await expect(page.locator('[data-goal-open]')).toContainText('공무원');
});

test('재학생: 제1트랙은 소속 학부에서만, 내 학점이 트랙 바꾸면?과 같고, 만든 계획은 되돌릴 수 있다(#song)', async ({ page }) => {
  await open(page, '/#song');
  await open(page, '/explore');
  await expect(page.locator('[data-pair-mine]')).toContainText('51학점 더 듣고 2028년 8월에 졸업해요');
  await page.getByLabel('제2트랙', { exact: true }).selectOption('dept-convergence-security');
  await expect(page.locator('[data-pair-mine]')).toContainText('42학점 더 듣고 2028년 8월에 졸업해요');
  await expect(page.locator('[data-pair-facts]')).toContainText('졸업요건을 학과에 확인하세요');
  await page.getByRole('button', { name: '이 조합으로 4년 계획 만들기' }).click();
  await page.waitForURL(/\/roadmap/);
  await ready(page);
  await expect(page.locator('[data-roadmap-conclusion]')).toContainText('2028년 8월');
  const undo = page.getByRole('button', { name: '되돌리기' }).first();
  await expect(undo).toBeEnabled();
  await undo.click();
  await open(page, '/explore');
  await expect(page.locator('[data-pair-mine]')).toContainText('51학점');
});
