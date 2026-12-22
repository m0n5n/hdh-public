// AC-1 "답은 하나": 체험 학생 8명마다 홈 · 진로 로드맵 · 이수 현황 · 졸업요건 · 졸업 내비 · 상담 카드 · 한 장 내보내기에서 읽은
// 졸업 연월과 남은 학점이 같은지 본다. 결과는 docs/demo-check.md 표와 같다(다르면 이 테스트가 실패한다).
// PC는 8명 모두, 휴대폰은 2명(#song · #kim)만 돈다(같은 값을 그리는 화면이라 시간을 아낀다).
import { test, expect, type Page } from '@playwright/test';
import { prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

const STUDENTS = ['kim', 'park', 'lee', 'han', 'choi', 'song', 'oh', 'lim'] as const;
/** 고친 뒤 기대값(tests/graduation-consistency.test.ts와 같은 표) */
const EXPECTED: Record<(typeof STUDENTS)[number], string> = {
  kim: '2028년 2월',
  park: '2029년 2월',
  lee: '2030년 2월',
  han: '2028년 2월',
  choi: '2028년 2월',
  song: '2028년 8월',
  oh: '2028년 8월',
  lim: '2028년 2월',
};
const DATE = /\d{4}년 \d{1,2}월/;
const flat = (s: string) => s.replace(/\s+/g, ' ');

async function open(page: Page, path: string) {
  await page.goto(path);
  await ready(page);
}

for (const who of STUDENTS) {
  test(`#${who}: 졸업 연월과 남은 학점이 화면마다 같다`, async ({ page }, info) => {
    test.skip(info.project.name === 'mobile' && who !== 'song' && who !== 'kim', '휴대폰은 2명만');
    test.setTimeout(120_000);
    const seen: Record<string, string> = {};

    // 홈: 결론 한 문장, 남은 것, 학점 한 줄(왜? 안)
    await open(page, `/#${who}`);
    const when = page.locator('[data-answer="when"]').getByRole('heading', { level: 1 });
    seen.home = (await when.innerText()).match(DATE)?.[0] ?? '';
    const left = flat(await page.locator('[data-answer="left"]').innerText());
    const majorLeft = Number(left.match(/전공 (\d+)학점/)?.[1] ?? 0);
    await page.getByRole('button', { name: '왜 이렇게 나왔나요?' }).click();
    const totalLine = await page.locator('[data-plan-summary] [data-total-line]').innerText();
    const [, mEarned, mNeed] = totalLine.match(/전공 (\d+) \/ (\d+)/) ?? [];
    // 한 카드 안의 숫자는 같은 기준: 전공 a / b에서 b − a = 남은 전공 학점
    expect(Number(mNeed) - Number(mEarned), `홈 학점 한 줄: ${totalLine} / ${left}`).toBe(majorLeft);
    const totalEarned = totalLine.match(/총학점 (\d+) \/ \d+/)?.[1];
    await expect(page.locator('[data-plan-summary] [data-basis]')).toHaveText(/학기(?: 포함|까지) 기준$/);

    // 진로 로드맵: 목표 머리의 결론 한 문장(기본 = 지금 트랙 기준)과 한 장 내보내기
    await open(page, '/roadmap');
    await expect(page.locator('[data-basis-notice]')).toHaveCount(0);
    seen.roadmap = (await page.locator('[data-roadmap-conclusion]').innerText()).match(DATE)?.[0] ?? '';

    // 이수 현황 · 졸업요건
    await open(page, '/status');
    const status = flat(await page.locator('main').first().innerText());
    seen.status = status.match(/(\d{4}년 \d{1,2}월) 졸업/)?.[1] ?? '';
    expect(status.match(/총 학점 (\d+) \/ \d+/)?.[1], '이수 현황 총학점').toBe(totalEarned);
    await open(page, '/status?tab=requirements');
    const req = flat(await page.locator('main').first().innerText());
    seen.requirements = req.match(/(\d{4}년 \d{1,2}월) 졸업/)?.[1] ?? '';
    const reqMajor = req.match(/남은 \d+학점 · 전공 (\d+)학점/)?.[1];
    if (reqMajor !== undefined) expect(Number(reqMajor), '졸업요건 남은 전공').toBe(majorLeft);

    // 졸업 내비
    await open(page, '/navigate');
    seen.navigate = flat(await page.locator('main').first().innerText()).match(/(\d{4}년 \d{1,2}월)에 졸업/)?.[1] ?? '';

    // 상담 카드: 남은 전공 학점과 총학점
    await open(page, '/consult?tab=consult-card');
    const card = flat(await page.locator('main').first().innerText());
    const cardMajor = card.match(/학점 남았어요\(전공 (\d+)학점\)/)?.[1];
    if (cardMajor !== undefined) expect(Number(cardMajor), '상담 카드 남은 전공').toBe(majorLeft);

    // 트랙 바꾸면?의 "지금"(D-037): 졸업 연월과 남은 학점이 홈과 같다
    await open(page, '/change');
    const mode = page.getByRole('button', { name: /^(제2트랙|학과 전공) 바꾸기$/ });
    if ((await page.locator('[data-change-impact]').count()) === 0) await mode.click();
    seen.change = (await page.locator('[data-impact="graduation"]').innerText()).match(DATE)?.[0] ?? '';
    const changeLeft = Number((await page.locator('[data-impact="remaining"]').innerText()).match(/(\d+)학점/)?.[1]);
    const homeLeft = [...left.split('남았어요')[0].matchAll(/(\d+)학점/g)].reduce((n, m) => n + Number(m[1]), 0);
    expect(changeLeft, `트랙 바꾸면? 남은 학점 / 홈: ${left}`).toBe(homeLeft);

    test.info().annotations.push({ type: 'graduation', description: JSON.stringify(seen) });
    for (const [screen, date] of Object.entries(seen)) expect(date, `${who} ${screen}`).toBe(EXPECTED[who]);
  });
}

test('#song 로드맵: 바꿀 트랙 기준은 골랐을 때만, 고르면 화면 위에 한 번 알린다. 이수구분 칩은 홈과 같다', async ({ page }) => {
  await open(page, '/#song');
  // 홈 다음 학기 목록의 이수구분(과목명 → 칩 글자)
  const home: Record<string, string> = {};
  // 목록이 그려진 뒤에 센다(.all()은 기다리지 않는다). AC-3: 목록은 3줄 + "+n"(+n 줄은 과목이 아니다)
  await expect(page.locator('[data-answer="next"] [data-course-name]').first()).toBeVisible();
  for (const li of await page.locator('[data-answer="next"] li:has([data-course-name])').all()) {
    const name = (await li.locator('[data-course-name]').innerText()).trim();
    home[name] = (await li.locator('span[aria-hidden]').first().innerText()).trim();
  }
  expect(Object.keys(home).length).toBe(3);
  expect(home['재정학']).toBe('전필');
  await open(page, '/roadmap');
  await expect(page.locator('[data-roadmap-conclusion]')).toHaveText('지금 계획이면 2028년 8월 졸업이에요');
  // 목표 준비는 세 숫자 하나의 셈법(전체 = 마침 + 로드맵에 있음 + 없음)
  const prep = flat(await page.locator('[data-goal-head]').innerText()).match(/목표 준비 (\d+)개 · 마침 (\d+) · 로드맵에 있음 (\d+) · 없음 (\d+)/);
  expect(prep).not.toBeNull();
  expect(Number(prep![2]) + Number(prep![3]) + Number(prep![4])).toBe(Number(prep![1]));
  // 로드맵 학기 표(4학년 1학기)의 이수구분이 홈과 같다(지금 트랙 기준)
  await page.locator('[data-roadmap-map] [data-map-term="7"]').click();
  const detail = page.locator('[data-term-detail]');
  await expect(detail).toContainText('재정학');
  const row = detail.locator('tr, li').filter({ hasText: '재정학' }).first();
  await expect(row).toContainText('전필');
  await expect(row).not.toContainText('일선');
});

test('학기 중 점검: 달성률(%) 대신 상태 개수(지난 일정이 홈 체크에 남지 않는 것은 tests/consistency-sweep.test.ts가 날짜를 바꿔 가며 본다)', async ({ page }) => {
  await open(page, '/#song/roadmap');
  const check = page.locator('[data-term-check]');
  await expect(check).toBeVisible();
  await expect(check).not.toContainText('달성률');
  await expect(check).not.toContainText('%');
  await expect(check.locator('[data-term-check-group="doing"]')).toContainText(/하는 중\s*\d+/);
});
