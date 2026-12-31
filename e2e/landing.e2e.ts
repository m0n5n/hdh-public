// 로그인 전 첫 화면(D-080): 제목 + 단추 둘, PC에만 글 없는 로드맵 그림, 낮은 바닥. 신뢰 숫자 · 자주 묻는 질문은 소개에 있다. PC·휴대폰 두 크기에서 돈다
import { test, expect } from '@playwright/test';
import { axe, noHorizontalScroll, openFooterLink, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

test('첫 화면(D-080): 본문에는 제목과 단추 둘뿐이고, 바닥까지 한 화면에 다 보인다', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  const hero = page.locator('[data-landing-hero]');
  await expect(hero.getByRole('heading', { level: 1 })).toHaveText('나만의 진로·졸업 계획 HDH');
  await expect(hero.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
  // 누를 것은 둘뿐이고 큰 단추(채운 것)는 하나다(D-077)
  await expect(page.locator('main a, main button')).toHaveText(['내 로드맵 짜기', '진로·트랙 골라보기']);
  await expect(hero.locator('.hdh-btn-primary')).toHaveCount(1);
  for (const link of await hero.getByRole('link').all()) await expect(link).toBeInViewport({ ratio: 1 });
  // 글은 제목과 단추 이름뿐
  await expect(page.locator('main p')).toHaveCount(0);
  // 머리에는 로고만
  await expect(page.getByRole('banner').getByRole('link')).toHaveCount(1);
  await expect(page.locator('[data-utility-bar]')).toHaveCount(0);
  // 그림은 PC에만
  const art = page.locator('[data-hero-art]');
  if (page.viewportSize()!.width >= 1024) await expect(art.getByRole('img', { name: /캠퍼스에서 시작한 길/ })).toBeVisible();
  else await expect(art).toBeHidden();
  // 체험 학생 · 소개 · 사용법과 참고용 안내는 바닥에
  const footer = page.locator('[data-site-footer]');
  await expect(footer.getByRole('link')).toHaveText(['체험 학생으로 둘러보기', '소개', '사용법']);
  await expect(footer).toContainText('참고용');
  await expect(footer).toBeInViewport({ ratio: 1 });
  // 시연 투어는 첫 화면 버튼이 아니라 시연 주소(/?tour=1)로만 연다(AK-1)
  await expect(page.getByRole('button', { name: '3분 둘러보기' })).toHaveCount(0);
  await noHorizontalScroll(page);
});

test('첫 화면에서 뺀 것은 소개에 있다: 자주 묻는 질문 · 자료 이름', async ({ page }) => {
  await page.goto('/about');
  await ready(page);
  await expect(page.locator('[data-faq] li')).toHaveCount(5);
  await expect(page.locator('[data-trust-chips] li')).toHaveCount(4);
});

test('첫 화면에서 뺀 기능(로드맵 · 트랙 바꾸면? · 물어보기)은 주소로도, 로드맵 안에서도 열린다', async ({ page }) => {
  for (const [path, name] of [['roadmap', '로드맵'], ['change', null], ['consult', '상담']] as const) {
    await page.goto('about:blank');
    await page.goto(`/#song/${path}`);
    await expect(page).toHaveURL(new RegExp(`/${path}$`));
    await ready(page);
    await expect(page.locator('main').getByRole('heading', { level: 1 }).first()).toBeVisible();
    if (!name) continue;
    await page.getByRole('button', { name: '전체 메뉴 열기' }).click();
    await expect(page.getByRole('dialog', { name: '전체 메뉴' }).locator('[data-menu-item]').filter({ hasText: name }).first()).toBeAttached();
    await page.keyboard.press('Escape');
  }
  // 트랙 바꾸면?은 메뉴가 아니라 간단히 보기 로드맵의 부가 기능 카드에 있다(e2e/puzzle-roadmap.e2e.ts)
});

test('버튼 이동: 내 로드맵 짜기 → 처음 시작하기, 진로·트랙 골라보기 → 트랙 찾기, 체험 학생 → 고르기, 시연 주소 → 투어', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.locator('[data-landing-hero]').getByRole('link', { name: '내 로드맵 짜기' }).click();
  await expect(page).toHaveURL(/\/input$/);
  await page.goto('/');
  await ready(page);
  await page.getByRole('link', { name: '진로·트랙 골라보기' }).click();
  await expect(page).toHaveURL(/\/explore$/);
  await page.goto('/');
  await ready(page);
  await page.getByRole('link', { name: '체험 학생으로 둘러보기' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/?tour=1');
  await expect(page.getByRole('dialog', { name: '시연 안내' })).toBeVisible({ timeout: 20_000 });
});

test('신뢰 숫자(AN-4: 소개로 옮김)', async ({ page }) => {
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

test('axe: 첫 화면·사용법', async ({ page }) => {
  test.setTimeout(90_000);
  for (const path of ['/', '/how-to-use']) {
    await page.goto(path);
    await ready(page);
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
  await expect(boot.getByRole('heading', { level: 1 })).toHaveText('나만의 진로·졸업 계획 HDH');
  await expect(boot.getByRole('link', { name: /내 로드맵 짜기/ })).toHaveAttribute('href', '/input');
  await expect(boot.getByRole('link', { name: '진로·트랙 골라보기' })).toHaveAttribute('href', '/explore');
  await expect(page.locator('[data-boot-loading]')).toBeHidden();

  await page.evaluate(() => localStorage.setItem('hdh-demo-v1', JSON.stringify({ roadmaps: {}, events: [], session: { studentId: 'song', signedIn: true, role: 'student' } })));
  await page.goto('/');
  await expect(page.locator('[data-boot-landing]')).toBeHidden();
  await expect(page.locator('[data-boot-loading]')).toBeVisible();

  await page.evaluate(() => localStorage.clear());
  await page.goto('/#kim');
  await expect(page.locator('[data-boot-landing]')).toBeHidden();
});

// 체험해 보기 → 체험 학생 고르기 → 홈, 서비스 소개, 움직임 줄이기
test('체험해 보기 → 체험 학생 고르기 → 빈 로드맵까지', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.getByRole('link', { name: '체험 학생으로 둘러보기' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.locator('main').getByRole('button', { name: /김상상/ }).first().click();
  await expect(page).toHaveURL(/\/roadmap$/);
  await expect(page.locator('[data-tray]')).toBeVisible({ timeout: 20_000 });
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
  // 그림의 표지판과 길이 처음부터 다 켜져 있다
  expect(await page.locator('[data-roadmap-art] .hdh-sign').evaluateAll((els) => els.filter((el) => getComputedStyle(el).opacity !== '1').length)).toBe(0);
  await expect(page.locator('[data-landing-hero] a')).toHaveCount(2);
  await noHorizontalScroll(page);
});

test('첫 화면 길이(D-080): 1440×900에서 바닥까지 한 장 안', async ({ page }, info) => {
  test.skip(info.project.name !== 'pc', 'PC 화면 크기만');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await ready(page);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(900);
});

test('옛 체험 주소(/?demo=1)는 체험 학생 고르기로 넘어간다', async ({ page }) => {
  await page.goto('/?demo=1');
  await expect(page).toHaveURL(/\/login(\?|$)/);
  await expect(page.getByRole('heading', { name: '어떤 학생인가요?' })).toBeVisible();
  await expect(page.locator('[data-trial-type]')).toHaveCount(3);
});
