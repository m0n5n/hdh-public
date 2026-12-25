// AC-1 "답은 하나": 체험 학생 8명마다 홈 · 진로 로드맵 · 이수 현황 · 졸업요건 · 졸업 내비 · 상담 카드 · 한 장 내보내기에서 읽은
// 졸업 연월과 남은 학점이 같은지 본다. 결과는 docs/demo-check.md 표와 같다(다르면 이 테스트가 실패한다).
// PC는 8명 모두, 휴대폰은 2명(#song · #kim)만 돈다(같은 값을 그리는 화면이라 시간을 아낀다).
import { test, expect, type Page } from '@playwright/test';
import { prepare, ready, showTerm } from './helpers';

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

    // 포트폴리오(인쇄해 상담에 가져가는 한 장): 총학점이 홈과 같고, 어느 기준으로 셌는지 적혀 있다
    await open(page, '/portfolio');
    const sheet = flat(await page.locator('main article').first().innerText());
    expect(sheet.match(/이수 (\d+)\/\d+학점/)?.[1], '포트폴리오 총학점').toBe(totalEarned);
    await expect(page.locator('[data-portfolio-basis]')).toBeVisible();

    // 트랙 바꾸면?의 "지금"(D-037): 졸업 연월과 남은 학점이 홈과 같다
    await open(page, '/change');
    const mode = page.getByRole('button', { name: /^(제2트랙|학과 전공) 바꾸기$/ });
    if ((await page.locator('[data-impact]').count()) === 0) await mode.click();
    seen.change = (await page.locator('[data-impact="graduation"]').innerText()).match(DATE)?.[0] ?? '';
    const changeLeft = Number((await page.locator('[data-impact="remaining"]').innerText()).match(/(\d+)학점/)?.[1]);
    const homeLeft = [...left.split('남았어요')[0].matchAll(/(\d+)학점/g)].reduce((n, m) => n + Number(m[1]), 0);
    expect(changeLeft, `트랙 바꾸면? 남은 학점 / 홈: ${left}`).toBe(homeLeft);

    test.info().annotations.push({ type: 'graduation', description: JSON.stringify(seen) });
    for (const [screen, date] of Object.entries(seen)) expect(date, `${who} ${screen}`).toBe(EXPECTED[who]);
  });
}

// AL-1(결정 56): 트랙 바꾸면? · 상담 카드가 말하는 "변경 확인 학점 · 일반선택으로 넘어가는 학점"이 같다(이번 학기 포함)
const CHANGE: Record<(typeof STUDENTS)[number], { mode: RegExp; unit: string }> = {
  kim: { mode: /^제2트랙 바꾸기$/, unit: 'track-bigdata' },
  park: { mode: /^부전공 더하기$/, unit: 'track-bigdata' },
  lee: { mode: /^제2트랙 바꾸기$/, unit: 'track-econ-fin' },
  han: { mode: /^제2트랙 바꾸기$/, unit: 'dept-convergence-security' },
  choi: { mode: /^제2트랙 바꾸기$/, unit: 'track-bigdata' },
  song: { mode: /^제2트랙 바꾸기$/, unit: 'dept-convergence-security' },
  oh: { mode: /^부전공 더하기$/, unit: 'track-bigdata' },
  lim: { mode: /^부전공 더하기$/, unit: 'track-econ-fin' },
};
for (const who of STUDENTS) {
  test(`#${who}: 바꿀 때 자리가 바뀌는 학점이 트랙 바꾸면? · 상담 카드에서 같다`, async ({ page }, info) => {
    test.skip(info.project.name === 'mobile' && who !== 'song', '휴대폰은 1명만');
    test.setTimeout(90_000);
    await open(page, `/#${who}`);
    await open(page, '/change');
    await page.locator('[data-guide="change-kind"]').getByRole('button', { name: CHANGE[who].mode }).click();
    await page.getByLabel('대상', { exact: true }).selectOption(CHANGE[who].unit);
    const credits = page.locator('[data-change-credits]').first();
    await expect(credits).toBeAttached();
    const [pending, converted] = ((await credits.getAttribute('data-change-credits')) ?? '').split('/').map(Number);
    // 손으로 센 값(docs/decisions.md 56)
    if (who === 'song') expect([pending, converted]).toEqual([15, 6]);
    // AN-4: 비교함은 내렸다. 단추는 "내 로드맵으로 만들기"와 "상담 질문에 담기" 둘
    await page.locator('[data-change-actions]').getByRole('button', { name: '상담 질문에 담기' }).click();
    await expect(page).toHaveURL(/consult/);
    const main = page.locator('main').first();
    const text = async () => flat(await main.innerText());
    if (pending > 0) await expect.poll(text).toMatch(new RegExp(`과목 ${pending}학점의 전공 인정`));
    if (converted > 0) await expect.poll(text).toMatch(new RegExp(`${converted}학점이 일반선택으로`));
    if (pending === 0 && converted === 0) await expect.poll(text).not.toMatch(/학점이 일반선택으로|학점의 전공 인정/);
  });
}

test('트랙 조합 맨 아래 "내 기록으로 보면": 현재 제1 · 제2트랙이 학생의 트랙이고 숫자가 졸업요건과 같다(#song), 1학년은 순위 대신 안내(#lee)', async ({ page }) => {
  await open(page, '/#song');
  await open(page, '/explore');
  await page.locator('[data-pair-record] summary').first().click();
  const row = (id: string) => page.locator('[data-recommend="ranked"] div').filter({ has: page.locator(`[data-rec-track="${id}"]`) }).last().locator('..');
  await expect(row('track-sclscn-5290')).toContainText('현재 제1트랙');
  await expect(row('track-biz-econ')).toContainText('현재 제2트랙');
  await expect(row('track-sclscn-5290')).toContainText('21 / 39학점');
  await expect(row('track-sclscn-5290')).toContainText('남은 51학점 · 2028년 8월');
  await expect(row('dept-convergence-security')).toContainText('남은 42학점 · 2028년 8월');
  await open(page, '/#lee');
  await open(page, '/explore');
  await page.locator('[data-pair-record] summary').first().click();
  await expect(page.locator('[data-recommend="starter"]')).toContainText('아직 비교할 기록이 없어요');
  await expect(page.locator('[data-rec-track]')).toHaveCount(3);
});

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
  // 목표 자료(과목 · 자격증 · 비교과)는 화면을 그린 뒤에 온다. 온 다음에 읽는다
  // AM-2: 목표 준비 숫자는 목표를 누르면 열리는 시트에 있다
  await page.locator('[data-goal-open]').click();
  const goal = page.locator('[data-goal-prep]').first();
  await expect(goal).toContainText(/목표 준비 \d+개/);
  // 목표 준비는 세 숫자 하나의 셈법(전체 = 마침 + 로드맵에 있음 + 없음)
  const prep = flat(await goal.innerText()).match(/목표 준비 (\d+)개 · 마침 (\d+) · 로드맵에 있음 (\d+) · 없음 (\d+)/);
  expect(prep).not.toBeNull();
  expect(Number(prep![2]) + Number(prep![3]) + Number(prep![4])).toBe(Number(prep![1]));
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // 보드(4학년 1학기)의 이수구분이 홈과 같다(지금 트랙 기준): 칸은 "필수", 누르면 전공필수
  const row = (await showTerm(page, 7)).locator('button').filter({ hasText: '재정학' });
  await expect(row).toContainText('필수');
  await row.click();
  await expect(page.locator('[data-item-sheet]')).toContainText('전공필수');
  await expect(page.locator('[data-item-sheet]')).not.toContainText('일반선택');
});

test('학기 중 점검: 달성률(%) 대신 상태 개수(지난 일정이 홈 체크에 남지 않는 것은 tests/consistency-sweep.test.ts가 날짜를 바꿔 가며 본다)', async ({ page }) => {
  await open(page, '/#song/roadmap');
  // AM-2: 이번 학기 점검은 이번 학기 칸의 ⋯
  await page.locator('[data-term-menu="6"]').click();
  const check = page.locator('[data-term-check]');
  await expect(check).toBeVisible();
  await expect(check).not.toContainText('달성률');
  await expect(check).not.toContainText('%');
  await expect(check.locator('[data-term-check-group="doing"]')).toContainText(/하는 중\s*\d+/);
});
