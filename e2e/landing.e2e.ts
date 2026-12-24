// 로그인 전 첫 화면(AN-4): 약속 한 문장 + 단추 둘 + 트랙 두 개 고르기 카드, 학기 띠, 강점 셋. 화면 조각 5개 · 더 있어요는 사용법, 신뢰 숫자 · 자주 묻는 질문은 소개로 옮겼다. PC·휴대폰 두 크기에서 돈다(playwright.config.ts).
import { test, expect, type Page } from '@playwright/test';
import { FIRST_PAIR } from '../src/features/explore/pairs';
import { axe, noHorizontalScroll, openFooterLink, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

const CORE = ['plan', 'left', 'change', 'miss', 'consult'] as const;

/** 조각을 하나씩 화면에 넣어 모두 불러온다 */
async function loadAllFragments(page: Page) {
  for (const id of CORE) {
    await page.locator(`[data-fragment-slot="${id}"]`).scrollIntoViewIfNeeded();
    await expect(page.locator(`[data-fragment="${id}"]`)).toBeVisible({ timeout: 15_000 });
  }
}

test('첫 화면: 스크롤 전에 약속 문장과 버튼 두 개가 다 보인다', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  const hero = page.locator('[data-landing-hero]');
  await expect(hero.getByRole('heading', { level: 1 })).toHaveText('나만의 졸업·진로 계획 HDH');
  await expect(hero.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
  await expect(hero.getByRole('link', { name: '내 트랙 조합 찾기' }).or(hero.getByRole('button', { name: '내 트랙 조합 찾기' }))).toBeInViewport({ ratio: 1 });
  await expect(hero.getByRole('button', { name: '내 성적표로 시작' })).toBeInViewport({ ratio: 1 });
  await expect(hero.getByRole('link', { name: '체험 학생으로 둘러보기' })).toBeInViewport({ ratio: 1 });
  // 시연 투어는 첫 화면 버튼이 아니라 시연 주소(/?tour=1)로만 연다(AK-1)
  await expect(hero.getByRole('button', { name: '3분 둘러보기' })).toHaveCount(0);
  await noHorizontalScroll(page);
});

test('트랙 두 개 고르기: 바꾸면 진로와 먼저 들을 과목이 바로 바뀌고, 4년 과목 모두 보기는 같은 조합을 연다', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  const card = page.locator('[data-pair-card]');
  await expect(card.getByLabel('제1트랙')).toHaveValue(FIRST_PAIR[0]);
  await expect(card.getByLabel('제2트랙')).toHaveValue(FIRST_PAIR[1]);
  const job = card.locator('[data-pair-job]');
  await expect(job).toHaveText('경영 데이터 분석가');
  await expect(card.locator('[data-pair-first] li')).toHaveCount(4);
  const before = await card.locator('[data-pair-first]').innerText();
  // 다른 단과대 트랙으로
  const other = await card.getByLabel('제2트랙').locator('option').filter({ hasText: /^패션마케팅트랙$/ }).getAttribute('value');
  await card.getByLabel('제2트랙').selectOption(other!);
  await expect(job).not.toHaveText('경영 데이터 분석가');
  await expect(card.locator('[data-pair-first] li')).toHaveCount(4);
  expect(await card.locator('[data-pair-first]').innerText()).not.toBe(before);
  const first = (await card.locator('[data-pair-first] li').first().innerText()).split('\n')[0].trim();
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await card.locator('[data-pair-all]').click();
  await expect(page).toHaveURL(/\/explore/);
  await ready(page);
  await expect(page.locator('main')).toContainText('패션마케팅트랙');
  await expect(page.locator('main')).toContainText(first);
});

test('사용법의 화면 조각은 보일 때 불러온다(AN-4: 첫 화면에서 옮김)', async ({ page }) => {
  await page.goto('/how-to-use');
  await ready(page);
  // 맨 아래 조각(상담 준비 카드)은 스크롤 전에는 자리(뼈대)만 있다
  await expect(page.locator('[data-fragment-slot="consult"]')).toBeAttached();
  await expect(page.locator('[data-fragment="consult"]')).toHaveCount(0);
  await page.locator('[data-fragment-slot="consult"]').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-fragment="consult"]')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-fragment="consult"]')).toContainText('상담 준비 카드');
});

test('버튼 이동: 내 성적표로 시작 → 성적표 넣기, 체험해 보기 → 체험 학생 고르기, 시연 주소 → 투어', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.getByRole('button', { name: '내 성적표로 시작' }).click();
  await expect(page).toHaveURL(/\/input$/);
  await page.goto('/');
  await ready(page);
  await page.getByRole('link', { name: '체험 학생으로 둘러보기' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/?tour=1');
  await expect(page.getByRole('dialog', { name: '시연 안내' })).toBeVisible({ timeout: 20_000 });
});

test('화면 조각 = 체험 학생의 실제 화면 값, 누르면 그 화면 체험으로', async ({ page }) => {
  await page.goto('/how-to-use');
  await ready(page);
  await loadAllFragments(page);
  const plan = page.locator('[data-fragment="plan"]');
  const change = page.locator('[data-fragment="change"]');
  await expect(plan).toContainText('지금 계획이면 2028년 8월이에요');
  await expect(plan).toContainText('2028년 2월에 졸업하려면 융합보안학과로 바꾸고 계절학기 6학점을 더 들어요');
  await expect(change).toContainText('융합보안학과');
  await expect(page.locator('[data-fragment="miss"]')).toContainText(/놓치면 1년 밀리는 과목 \d+개/);
  await noHorizontalScroll(page);

  // 트랙 바꾸면? 조각을 누르면 송바름으로 그 화면
  await change.getByRole('button', { name: '트랙 바꾸면? 체험으로 열기' }).click();
  await expect(page).toHaveURL(/\/change$/);
  await expect(page.getByRole('banner').getByText(/송바름/).first()).toBeVisible();

  // 같은 학생의 홈: 조각과 같은 졸업 시기
  await page.goto('/#song');
  await ready(page);
  await expect(page.locator('[data-answer="when"]').getByRole('heading', { level: 1 })).toHaveText('지금 계획이면 2028년 8월이에요');
});

test('더 있어요·신뢰 숫자(AN-4: 더 있어요는 사용법, 신뢰 숫자는 소개로 옮김)', async ({ page }) => {
  await page.goto('/how-to-use');
  await ready(page);
  // AA: 제목은 숫자를 앞세우지 않고, 묶음마다 대표 기능 2개만 보인다. 나머지는 "그 밖에 n개 기능 모두 보기"를 눌러 편다
  await expect(page.getByRole('heading', { name: '필요할 때 꺼내 쓰는 기능들' })).toBeVisible();
  await expect(page.getByText(/기능은 모두 \d+개예요/)).toHaveCount(0);
  for (const g of ['plan', 'check', 'act', 'help']) await expect(page.locator(`[data-more-group="${g}"] > li`)).toHaveCount(2);
  await expect(page.locator('[data-more-rest]')).toHaveCount(0);
  const toggle = page.locator('[data-more-toggle]');
  await expect(toggle).toHaveText(/^그 밖에 \d+개 기능 모두 보기$/);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  const rest = Number(((await toggle.textContent()) ?? '').replace(/[^0-9]/g, ''));
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(await page.locator('[data-more-rest] > li').count()).toBe(rest);
  // 휴학 타임머신은 졸업 내비의 탭(V-2)이라 현황 묶음에 있다
  await expect(page.locator('[data-more-rest="check"]')).toContainText('휴학 타임머신');
  await page.goto('/about');
  await ready(page);
  // W-2: 신뢰 숫자는 짙은 남색 숫자 띠로 옮겼고 체험 학생 수가 더해져 네 개다
  const trust = page.locator('[data-trust]');
  for (const label of ['학교 공개 자료', '교육과정 규칙', '자동 테스트', '체험 학생']) await expect(trust.getByText(label, { exact: true })).toBeVisible();
  // 화면 밖 구역은 그리기를 건너뛰어(content-visibility) innerText가 비므로 textContent로 읽는다
  const numbers = await trust.locator('dd').allTextContents();
  expect(numbers).toHaveLength(4);
  for (const n of numbers) expect(Number(n.replace(/[^0-9]/g, ''))).toBeGreaterThan(0);
  await expect(page.locator('[data-privacy]')).toHaveText('이름·학번은 저장 안 해요. 성적은 이 브라우저에만 둬요');
});

test('axe: 첫 화면·사용법(조각 모두 불러온 뒤)', async ({ page }) => {
  test.setTimeout(90_000);
  for (const path of ['/', '/how-to-use']) {
    await page.goto(path);
    await ready(page);
    if (path !== '/') await loadAllFragments(page);
    await page.waitForTimeout(400);
    await noHorizontalScroll(page);
    const violations = await axe(page);
    const text = violations.map((v) => `${v.id}(${v.impact}): ${v.help} → ${v.nodes.slice(0, 12).map((n) => n.target.join(' ')).join(' | ')}`).join('\n');
    expect(violations, `${path}\n${text}`).toEqual([]);
  }
});

// AK-1: 처음이에요 안내(한 장)와 사용법은 e2e/simplify-ia.e2e.ts. 기능 한눈에(/help/features)는 사용법으로 넘어간다

// T-4 성능: 첫 화면 약속 한 문장은 자바스크립트가 돌기 전 서버 HTML에 이미 있다. 학생으로 들어가 있으면(저장한 세션·주소 끝 #학생) 그리기 전에 숨긴다.
// 화면 묶음(js)을 막아 서버 HTML만 남긴 채로 본다.
test('서버 HTML의 약속 한 문장: 로그인 전이면 보이고, 학생으로 들어가 있으면 숨긴다', async ({ page }) => {
  await page.route('**/_next/static/chunks/**/*.js', (route) => route.abort());
  await page.goto('/');
  const boot = page.locator('[data-boot-landing]');
  await expect(boot.getByRole('heading', { level: 1 })).toHaveText('나만의 졸업·진로 계획 HDH');
  await expect(boot.getByRole('link', { name: /내 성적표로 시작/ })).toHaveAttribute('href', '/input');
  await expect(page.locator('[data-boot-loading]')).toBeHidden();

  await page.evaluate(() => localStorage.setItem('hdh-demo-v1', JSON.stringify({ roadmaps: {}, events: [], session: { studentId: 'song', signedIn: true, role: 'student' } })));
  await page.goto('/');
  await expect(page.locator('[data-boot-landing]')).toBeHidden();
  await expect(page.locator('[data-boot-loading]')).toBeVisible();

  await page.evaluate(() => localStorage.clear());
  await page.goto('/#kim');
  await expect(page.locator('[data-boot-landing]')).toBeHidden();
});

// W-2 웹사이트형 첫 화면(D-022): 체험해 보기 → 체험 학생 고르기 → 홈, 서비스 소개, 학기 복도, 움직임 줄이기
test('체험해 보기 → 체험 학생 고르기 → 홈까지', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.locator('[data-landing-hero]').getByRole('link', { name: '체험 학생으로 둘러보기' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.locator('main').getByRole('button', { name: /김상상/ }).first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('[data-answer="when"]').getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 });
});

test('첫 화면 장면(AN-4): 학기 복도(체험 학생의 학기 카드와 졸업 문)와 강점 셋뿐. 숫자 띠 · 자주 묻는 질문은 소개에', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await expect(page.locator('[data-strengths] li')).toHaveCount(3);
  await expect(page.locator('[data-strengths]')).toContainText('703가지 조합');
  for (const gone of ['[data-core]', '[data-trust]', '[data-faq]', '[data-more-toggle]', '#landing-final']) await expect(page.locator(gone), gone).toHaveCount(0);
  const corridor = page.locator('[data-scene="corridor"]');
  await corridor.scrollIntoViewIfNeeded();
  await expect(page.locator('[data-corridor]')).toBeAttached({ timeout: 15_000 });
  // AD-1: 학기 카드 1-1 … 4-2(체험 학생은 추가 학기 하나가 더 있다)와 졸업 문
  const cards = page.locator('[data-corridor] [data-corridor-card]');
  await expect(cards).toHaveCount(9);
  expect(await cards.evaluateAll((els) => els.map((e) => e.getAttribute('data-corridor-card')))).toEqual(['1-1', '1-2', '2-1', '2-2', '3-1', '3-2', '4-1', '4-2', '추가 학기']);
  await expect(page.locator('[data-corridor-door]')).toContainText('졸업 2028년 8월');
  // 고정(sticky) 스크롤이 없고, 구역 전체가 화면 한 장 안(휴대폰은 카드 줄을 옆으로 넘긴다)
  expect(await corridor.evaluate((el) => [el, ...el.querySelectorAll('*')].some((e) => getComputedStyle(e).position === 'sticky'))).toBe(false);
  expect((await corridor.boundingBox())!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await noHorizontalScroll(page);
  await page.goto('/about');
  await ready(page);
  await expect(page.locator('[data-faq] li')).toHaveCount(5);
  await expect(page.locator('[data-trust-chips] li')).toHaveCount(4);
});

test('서비스 소개(/about): 열리고, 위 메뉴·바닥에서 갈 수 있고, 연표와 만든 사람들(역할만)이 보인다', async ({ page }) => {
  await page.goto('/about');
  await ready(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hansung Direction Helper');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('한성대 학생의 졸업 계획을 대신 계산합니다');
  expect(await page.locator('[data-about-timeline] li').count()).toBeGreaterThanOrEqual(6);
  await expect(page.locator('[data-about-team] li')).toHaveCount(3);
  await expect(page.locator('[data-about-flow] li')).toHaveCount(3);
  await noHorizontalScroll(page);
  // 바닥의 "서비스 소개" 링크
  await page.goto('/');
  await ready(page);
  await openFooterLink(page, '소개');
  await expect(page).toHaveURL(/\/about$/);
  const violations = await axe(page);
  expect(violations, violations.map((v) => `${v.id}: ${v.nodes.slice(0, 5).map((n) => n.target.join(' ')).join(' | ')}`).join('\n')).toEqual([]);
});

test('움직임 줄이기: 스크롤하지 않아도 모든 장면의 내용이 보인다(숨긴 채로 남는 것이 없다)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await ready(page);
  // 스크롤 등장(hdh-reveal)이 숨긴 요소가 없다
  const hidden = await page.evaluate(() => [...document.querySelectorAll('.hdh-reveal')].filter((el) => getComputedStyle(el).opacity !== '1').length);
  expect(hidden).toBe(0);
  await expect(page.locator('#landing-corridor')).toBeAttached();
  await expect(page.locator('[data-strengths]')).toBeVisible();
  await expect(page.locator('[data-pair-job]')).toBeVisible();
  // 학기 복도는 처음부터 다 켜진 채로(흐린 카드가 없다)
  await page.locator('[data-scene="corridor"]').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-corridor] [data-corridor-card]').first()).toBeVisible({ timeout: 15_000 });
  const dim = await page.locator('[data-corridor] li').evaluateAll((els) => els.filter((el) => getComputedStyle(el).opacity !== '1').length);
  expect(dim).toBe(0);
  await noHorizontalScroll(page);
});

test('학기 복도(AD-1): 노트북 화면(1366×768) 한 장 안, 카드를 누르면 그 카드만 앞으로 나오며 과목 수·학점이 보인다', async ({ page }, info) => {
  test.skip(info.project.name !== 'pc', 'PC 화면 크기만');
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await ready(page);
  const corridor = page.locator('[data-scene="corridor"]');
  await corridor.scrollIntoViewIfNeeded();
  const cards = page.locator('[data-corridor] [data-corridor-card]');
  await expect(cards).toHaveCount(9, { timeout: 15_000 });
  expect((await corridor.boundingBox())!.height).toBeLessThanOrEqual(768);
  // 카드 줄은 한 줄(가로 스크롤 없음)이고 졸업 문까지 화면 폭 안
  const door = await page.locator('[data-corridor-door]').boundingBox();
  expect(door!.x + door!.width).toBeLessThanOrEqual(1366);
  const third = cards.nth(2);
  const detail = third.locator('[data-corridor-detail]');
  await expect(detail).toHaveText(/^\d+과목 · \d+학점$/);
  // 켜짐 연출이 붙은 뒤(화면이 움직일 준비가 된 뒤)에 누른다
  await expect(page.locator('[data-corridor]')).toHaveAttribute('data-lit', '');
  await third.click();
  await expect(third).toHaveAttribute('aria-expanded', 'true');
  await expect(detail).toHaveCSS('opacity', '1');
  await expect(cards.nth(3).locator('[data-corridor-detail]')).toHaveCSS('opacity', '0');
  await noHorizontalScroll(page);
});

test('첫 화면 길이(AN-4): 1440×900에서 본문이 두 장 안팎', async ({ page }, info) => {
  test.skip(info.project.name !== 'pc', 'PC 화면 크기만');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await ready(page);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(900 * 2.2);
});

test('옛 체험 주소(/?demo=1)는 체험 학생 고르기로 넘어간다', async ({ page }) => {
  await page.goto('/?demo=1');
  await expect(page).toHaveURL(/\/login(\?|$)/);
  await expect(page.getByRole('heading', { name: '어떤 학생인가요?' })).toBeVisible();
  await expect(page.locator('[data-trial-type]')).toHaveCount(3);
});
