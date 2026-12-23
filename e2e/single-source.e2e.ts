// AE-1 "숫자 한 곳에서": 옛 체험 저장값이 남은 브라우저에서도, 학생을 바꿔도 화면마다 트랙 이름 · 졸업 시기 · 비교과 남은 점수가 같은지 본다.
// 옛 저장값 픽스처(e2e/fixtures/stale-han.json)는 예전 체험 학생 한다온이 경제 트랙이던 때의 가상 로드맵이다(실제 학생 정보 없음).
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { prepare, ready } from './helpers';

const stale = JSON.parse(readFileSync(join(process.cwd(), 'e2e/fixtures/stale-han.json'), 'utf8')) as Record<string, unknown>;
const DATE = /\d{4}년 \d{1,2}월/;
const flat = (s: string) => s.replace(/\s+/g, ' ');

test.beforeEach(async ({ page }) => prepare(page));

async function open(page: Page, path: string) {
  await page.goto(path);
  await ready(page);
  return flat(await page.locator('main').first().innerText());
}

/** 홈: 맨 아래 "바로 가기"(비교과 n점 남음)는 늦게 그려질 수 있어 그 줄이 보일 때까지 기다린다(CI처럼 느린 곳). 남은 점수가 없는 학생은 기다리다 그대로 읽는다 */
async function openHome(page: Page) {
  await open(page, '/');
  await expect
    .poll(async () => /비교과 \d+점 남음/.test(flat(await page.locator('main').first().innerText())), { timeout: 10_000 })
    .toBe(true)
    .catch(() => undefined);
  return flat(await page.locator('main').first().innerText());
}

/** 홈 · 로드맵 · 졸업요건 · 비교과에서 숫자를 읽는다 */
async function readScreens(page: Page) {
  const home = await openHome(page);
  const roadmap = await open(page, '/roadmap');
  const req = await open(page, '/status?tab=requirements');
  const act = await open(page, '/activities');
  return {
    when: {
      home: (await page.goto('/').then(() => ready(page)).then(() => page.locator('[data-answer="when"]').getByRole('heading', { level: 1 }).innerText())).match(DATE)?.[0],
      roadmap: (await open(page, '/roadmap').then(() => page.locator('[data-roadmap-conclusion]').innerText())).match(DATE)?.[0],
      requirements: req.match(/(\d{4}년 \d{1,2}월) 졸업/)?.[1],
    },
    points: {
      home: home.match(/비교과 (\d+)점 남음/)?.[1] ?? '0',
      requirements: String(Math.max(0, 800 - Number(req.match(/비교과 (\d+) \/ 800/)?.[1] ?? 800))),
      activities: act.match(/남은 비교과 (\d+) 점/)?.[1] ?? '0',
    },
    tracks: { roadmap: roadmap, requirements: req },
  };
}

test('옛 체험 저장값(경제 트랙 + 없는 과목코드)은 지금 시드로 다시 만들고, 모든 화면이 같은 트랙 · 졸업 시기', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'PC에서만(같은 값)');
  test.setTimeout(120_000);
  await page.goto('/version');
  await page.evaluate((f) => localStorage.setItem('hdh-demo-v1', JSON.stringify({ ...f, session: { studentId: 'han', signedIn: true, role: 'student' } })), stale);
  await page.goto('/');
  await expect(page.getByText('체험 데이터를 새로 맞췄어요')).toBeVisible();
  const r = await readScreens(page);
  expect(r.when.home).toBe('2028년 2월');
  expect(r.when.roadmap).toBe('2028년 2월');
  expect(r.when.requirements).toBe('2028년 2월');
  // AM-2: 조합은 남은 학점 막대의 이름 둘
  expect(r.tracks.roadmap).toContain('빅데이터트랙');
  expect(r.tracks.roadmap).toContain('웹공학트랙');
  expect(r.tracks.roadmap).not.toContain('기업ㆍ경제분석트랙');
  expect(r.tracks.roadmap).not.toContain('GE100');
  expect(r.tracks.requirements).toContain('제1트랙 빅데이터트랙');
  expect(r.points).toEqual({ home: '330', requirements: '330', activities: '330' });
  // 다시 읽어도 그대로(버전을 저장했다)
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hdh-demo-v1') ?? '{}').seedVersion);
  expect(saved).toBeGreaterThanOrEqual(2);
});

// 경제 트랙 3-2(김상상) · 컴퓨터공학 트랙(한다온) · 트랙을 바꾸려는 학생(송바름)
for (const who of ['kim', 'han', 'song'] as const) {
  test(`#${who}: 홈 · 로드맵 · 졸업요건 · 비교과의 졸업 시기와 비교과 남은 점수가 같다`, async ({ page }, info) => {
    test.skip(info.project.name === 'mobile' && who !== 'song', '휴대폰은 1명만');
    test.setTimeout(120_000);
    await open(page, `/#${who}`);
    const r = await readScreens(page);
    expect(r.when.roadmap, '로드맵').toBe(r.when.home);
    expect(r.when.requirements, '졸업요건').toBe(r.when.home);
    expect(r.points.requirements, '졸업요건 비교과').toBe(r.points.home);
    expect(r.points.activities, '비교과 화면').toBe(r.points.home);
  });
}

// AE-3: 첫 화면(로그인 전) 미리보기 카드와 학기 복도 졸업 문의 졸업 시기는 계산값이다 → 체험 학생(송바름) 홈의 졸업 시기와 같다
test('첫 화면 미리보기 카드 · 졸업 문의 졸업 시기가 체험 학생 홈과 같다', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'PC에서만(같은 값)');
  test.setTimeout(120_000);
  await page.goto('/');
  await ready(page);
  // 미리보기 카드는 첫 손길(마우스 움직임·스크롤) 뒤에 그린다
  await page.mouse.move(400, 300);
  const card = page.locator('[data-hero-card="when"]');
  await expect(card).toBeVisible();
  const landingWhen = flat(await card.innerText()).match(DATE)?.[0];
  const door = page.locator('[data-corridor-door]');
  await door.scrollIntoViewIfNeeded();
  const doorWhen = flat(await door.innerText()).match(DATE)?.[0];
  await open(page, '/#song');
  const home = (await page.locator('[data-answer="when"]').getByRole('heading', { level: 1 }).innerText()).match(DATE)?.[0];
  expect(landingWhen, '첫 화면 카드').toBeTruthy();
  expect(landingWhen, '첫 화면 카드').toBe(home);
  expect(doorWhen, '졸업 문').toBe(home);
});
