// T-2 기능 소개를 앞에: 로그인 전 첫 화면(약속 한 문장 + 버튼 두 개, 화면 조각 5개, 더 있어요·신뢰 숫자, 어떻게 시작해요),
// 로그인 뒤 처음이에요 안내(홈 위 3장), 도움 › 기능 한눈에. PC·휴대폰 두 크기에서 돈다(playwright.config.ts).
import { test, expect, type Page } from '@playwright/test';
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
  await expect(hero.getByRole('button', { name: '내 성적표로 시작' })).toBeInViewport({ ratio: 1 });
  await expect(hero.getByRole('link', { name: '체험 학생으로 시작하기' })).toBeInViewport({ ratio: 1 });
  // 시연 모드는 작은 글자 링크
  await expect(hero.getByRole('button', { name: '3분 둘러보기' })).toBeVisible();
  await noHorizontalScroll(page);
});

test('첫 화면 무게: 화면 조각은 보일 때 불러온다', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  // 맨 아래 조각(상담 준비 카드)은 스크롤 전에는 자리(뼈대)만 있다
  await expect(page.locator('[data-fragment-slot="consult"]')).toBeAttached();
  await expect(page.locator('[data-fragment="consult"]')).toHaveCount(0);
  await page.locator('[data-fragment-slot="consult"]').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-fragment="consult"]')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-fragment="consult"]')).toContainText('상담 준비 카드');
});

test('버튼 이동: 내 성적표로 시작 → 성적표 넣기, 체험해 보기 → 체험 학생 고르기, 시연 모드 → 투어', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.getByRole('button', { name: '내 성적표로 시작' }).click();
  await expect(page).toHaveURL(/\/input$/);
  await page.goto('/');
  await ready(page);
  await page.getByRole('link', { name: '체험 학생으로 시작하기' }).click();
  await expect(page.locator('[data-guided-demo]')).toBeVisible();
  await page.getByRole('link', { name: '다른 체험 학생 고르기' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/');
  await ready(page);
  await page.getByRole('button', { name: '3분 둘러보기' }).click();
  await expect(page.getByRole('dialog', { name: '시연 안내' })).toBeVisible({ timeout: 20_000 });
});

test('화면 조각 = 체험 학생의 실제 화면 값, 누르면 그 화면 체험으로', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await loadAllFragments(page);
  const plan = page.locator('[data-fragment="plan"]');
  const change = page.locator('[data-fragment="change"]');
  await expect(plan).toContainText('지금 계획이면 2028년 8월이에요');
  await expect(plan).toContainText('2028년 2월에 졸업하려면 융합보안학과로 바꾸고 계절학기 6학점을 더 들어요');
  await expect(change).toContainText('융합보안학과');
  await expect(page.locator('[data-fragment="miss"]')).toContainText(/놓치면 1년 밀리는 과목 \d+개/);
  const changeAnswer = (await change.locator('p.text-section').innerText()).trim();
  await noHorizontalScroll(page);

  // 트랙 바꾸면? 조각을 누르면 송바름으로 그 화면
  await change.getByRole('button', { name: '트랙 바꾸면? 체험으로 열기' }).click();
  await expect(page).toHaveURL(/\/change$/);
  await expect(page.getByRole('banner').getByText(/송바름/).first()).toBeVisible();

  // 같은 학생의 홈: 조각과 같은 졸업 시기 · 같은 트랙 바꾸면? 답
  await page.goto('/#song');
  await ready(page);
  await expect(page.locator('[data-answer="when"]').getByRole('heading', { level: 1 })).toHaveText('지금 계획이면 2028년 8월이에요');
  // AC-2: 홈에서는 바로 가기 "로드맵" 카드의 한 줄(짧게)이고, 풀어 쓴 문장은 title에 있다
  await expect(page.locator('[data-answer="change"]')).toHaveAttribute('title', new RegExp(changeAnswer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

test('더 있어요·신뢰 숫자·어떻게 시작해요', async ({ page }) => {
  await page.goto('/');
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
  // W-2: 신뢰 숫자는 짙은 남색 숫자 띠로 옮겼고 체험 학생 수가 더해져 네 개다
  const trust = page.locator('[data-trust]');
  for (const label of ['학교 공개 자료', '교육과정 규칙', '자동 테스트', '체험 학생']) await expect(trust.getByText(label, { exact: true })).toBeVisible();
  // 화면 밖 구역은 그리기를 건너뛰어(content-visibility) innerText가 비므로 textContent로 읽는다
  const numbers = await trust.locator('dd').allTextContents();
  expect(numbers).toHaveLength(4);
  for (const n of numbers) expect(Number(n.replace(/[^0-9]/g, ''))).toBeGreaterThan(0);
  await expect(page.locator('[data-how] li')).toHaveCount(3);
  await expect(page.locator('[data-privacy]')).toHaveText('이름·학번은 저장 안 해요. 성적은 이 브라우저에만 둬요');
});

test('axe: 첫 화면(조각 모두 불러온 뒤)·기능 한눈에', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await ready(page);
  await loadAllFragments(page);
  await page.waitForTimeout(400);
  for (const path of ['/', '/#kim/help-features']) {
    if (path !== '/') {
      await page.goto(path);
      await ready(page);
      await page.waitForTimeout(400);
    }
    await noHorizontalScroll(page);
    const violations = await axe(page);
    const text = violations.map((v) => `${v.id}(${v.impact}): ${v.help} → ${v.nodes.slice(0, 12).map((n) => n.target.join(' ')).join(' | ')}`).join('\n');
    expect(violations, `${path}\n${text}`).toEqual([]);
  }
});

test('처음이에요 안내: 첫 방문 한 번만 홈 위 3장, 건너뛰기, 도움에서 다시 보기', async ({ page }) => {
  await page.goto('/#kim');
  await ready(page);
  const guide = page.locator('[data-first-guide]');
  await expect(guide).toBeVisible();
  await expect(guide.getByRole('heading', { name: '이 화면이 답이에요' })).toBeVisible();
  // 홈의 답(3문장)은 그대로 아래에 있다
  await expect(page.locator('[data-answer="when"]')).toBeVisible();
  await guide.getByRole('button', { name: '다음' }).click();
  await expect(guide.getByRole('heading', { name: '과목은 여기서 바꿔요' })).toBeVisible();
  await guide.getByRole('button', { name: '건너뛰기' }).click();
  await expect(guide).toHaveCount(0);
  // 다시 들어와도 나오지 않는다
  await page.reload();
  await ready(page);
  await expect(page.locator('[data-answer="when"]')).toBeVisible();
  await expect(page.locator('[data-first-guide]')).toHaveCount(0);
  // 도움 첫 화면 → 처음 안내 다시 보기 → 홈 위에 다시
  await page.goto('/help');
  await ready(page);
  await page.getByRole('button', { name: '처음 안내 다시 보기' }).click();
  await expect(page).toHaveURL(/\/$/);
  const again = page.locator('[data-first-guide]');
  await expect(again).toBeVisible();
  await again.getByRole('button', { name: '다음' }).click();
  await again.getByRole('button', { name: '다음' }).click();
  await expect(again.getByRole('heading', { name: '궁금하면 검색' })).toBeVisible();
  await again.getByRole('button', { name: '시작해요' }).click();
  await expect(page.locator('[data-first-guide]')).toHaveCount(0);
  await noHorizontalScroll(page);
});

test('도움 › 기능 한눈에: "휴학하면 졸업이 얼마나 밀릴까?" → 휴학 타임머신', async ({ page }) => {
  await page.goto('/#kim/help');
  await ready(page);
  await openFooterLink(page, '기능 한눈에');
  await expect(page).toHaveURL(/\/help\/features$/);
  await page.getByLabel('기능 찾기').fill('휴학하면 졸업이 얼마나 밀릴까?');
  const first = page.locator('[data-uses] [data-list-row]').first();
  await expect(first).toContainText('휴학하면 졸업이 얼마나 밀릴까?');
  await expect(first).toContainText('휴학 타임머신');
  await first.getByRole('button').click();
  await expect(page).toHaveURL(/\/navigate\?tab=timemachine$/);
  await noHorizontalScroll(page);
});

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
  await page.locator('[data-landing-hero]').getByRole('link', { name: '체험 학생으로 시작하기' }).click();
  await expect(page.locator('[data-guided-demo]')).toBeVisible();
  await page.getByRole('link', { name: '다른 체험 학생 고르기' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.locator('main').getByRole('button', { name: /김상상/ }).first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('[data-answer="when"]').getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 });
});

test('첫 화면 장면: 믿음 띠, 학기 복도(체험 학생의 학기 카드와 졸업 문), 숫자 띠, 자주 묻는 질문, 마지막 장면', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await expect(page.locator('[data-trust-chips] li')).toHaveCount(4);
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
  await expect(page.locator('[data-faq] li')).toHaveCount(5);
  // 마지막 장면의 버튼은 링크(체험 학생 고르기로)
  const cta = page.locator('[data-final-cta]');
  await cta.scrollIntoViewIfNeeded();
  await expect(cta).toHaveAttribute('href', '/?demo=1');
  await noHorizontalScroll(page);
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
  await openFooterLink(page, '서비스 소개');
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
  for (const id of ['landing-corridor', 'landing-core', 'landing-trust', 'landing-differ', 'landing-more', 'landing-faq', 'landing-final']) await expect(page.locator(`#${id}`)).toBeAttached();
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

test('대표 학생 체험: 두 안의 반영 결과가 다르고 학교 로그인 안내를 거치지 않는다', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.locator('[data-landing-hero]').getByRole('link', { name: '체험 학생으로 시작하기' }).click();
  await expect(page.locator('[data-guided-demo]')).toBeVisible();
  await expect(page.locator('[data-guided-plan]')).toHaveCount(2);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: '선택한 안을 로드맵에 반영하기' }).click();
  const result = page.locator('[data-guided-result]');
  const remaining = result.getByRole('row', { name: /남은 총학점/ });
  const full = await remaining.getByRole('cell').last().textContent();
  await expect(result.getByRole('heading', { name: '로드맵에 반영했어요' })).toBeFocused();
  await page.getByRole('button', { name: '다른 안도 반영해 보기' }).click();
  await page.getByRole('button', { name: '안 B · 부담 줄여 듣기 이 안 선택' }).click();
  await page.getByRole('button', { name: '선택한 안을 로드맵에 반영하기' }).click();
  await expect(remaining.getByRole('cell').last()).not.toHaveText(full!);
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
});
