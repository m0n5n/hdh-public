// 다시 찾아오게 하기(V-3): 기준 날짜(학사일정 화면의 체험 날짜, hdh-calendar-v1 demoToday)를 바꿔 가며
// 김상상(#kim, 바꾸기 계획 없음)·송바름(#song, 7학기에 융합보안학과로 바꿀 계획) 홈 맨 위 시기별 할 일 카드가 맞게 바뀌는지 본다.
// 날짜는 학사일정(src/data/calendar)에서: 4학년 수강신청 2027.2.16, 종강 2026.12.19, 트랙변경 신청 2027.1.18~1.22.
import { test, expect, type Page } from '@playwright/test';
import { axe, noHorizontalScroll, prepare } from './helpers';

/** 기준 날짜를 고정한다(페이지를 열 때마다) */
async function at(page: Page, today: string) {
  await page.addInitScript((d) => {
    try {
      localStorage.setItem('hdh-calendar-v1', JSON.stringify({ demoToday: d, excluded: [], certPicks: [] }));
    } catch {
      // 저장이 막힌 브라우저
    }
  }, today);
}

/** 그 학생으로 들어가 홈을 연다 */
async function home(page: Page, student: 'kim' | 'song') {
  await page.goto(`/#${student}/status`);
  await page.waitForFunction(() => location.pathname === '/status' && location.hash === '');
  await page.goto('/');
  await expect(page.locator('[data-plan-summary]')).toBeVisible({ timeout: 20_000 });
}

const card = (page: Page) => page.locator('[data-moment]');

test.beforeEach(async ({ page }) => prepare(page));

test.describe('날짜별 시기 카드(PC)', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, 'PC만(카드 모양은 휴대폰 시험이 따로 본다)');

  test('수강신청 주간(2027.2.10): 둘 다 다음 학기 과목 카드, 과목명·코드·학점과 근거 날짜', async ({ page }) => {
    await at(page, '2027-02-10');
    for (const s of ['kim', 'song'] as const) {
      await home(page, s);
      await expect(card(page), s).toHaveAttribute('data-moment', 'registration');
      await expect(card(page).locator('[data-moment-title]'), s).toHaveText(/^(다음 학기에 넣을 과목 \d+개 정해 뒀어요|다음 학기 계획이 아직 없어요)$/);
      await expect(card(page).locator('[data-moment-basis]'), s).toHaveText('근거: 학부 학사일정 2026~2027학년도 「4학년 수강신청」 2027.2.16');
      if ((await card(page).locator('[data-moment-course]').count()) > 0) {
        await expect(card(page).locator('[data-moment-course]').first()).toContainText(/학점$/);
        await expect(card(page).getByRole('button', { name: '과목 목록 복사' })).toBeVisible();
      }
    }
    const violations = await axe(page);
    expect(violations.map((v) => v.id)).toEqual([]);
  });

  test('성적 발표 뒤(2026.12.22): 김상상은 성적 카드와 들었어요/못 들었어요 흐름, 송바름은 트랙변경 카드', async ({ page }) => {
    await at(page, '2026-12-22');
    await home(page, 'kim');
    await expect(card(page)).toHaveAttribute('data-moment', 'grades');
    // AM-3: 카드 대신 "지금 할 일"의 한 줄. 누르면 표시 시트가 열리고 까닭 · 근거 · 성적표 붙여넣기는 그 안에 있다
    await expect(page.locator('[data-home-card="now"] [data-moment="grades"]')).toContainText('이번 학기 성적 넣기');
    await card(page).click();
    const sheet = page.getByRole('dialog', { name: /과목 표시$/ });
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText('이번 학기 성적을 넣으면 졸업까지 남은 학점이 바뀌어요');
    await expect(sheet.locator('[data-moment-basis]')).toContainText('성적 공개일은 학사일정에 없어 종강 뒤로 봤어요(확인 필요)');
    await expect(sheet.getByRole('button', { name: '성적표 붙여넣기' })).toBeVisible();
    await sheet.getByRole('group').first().getByRole('button', { name: '못 들었어요' }).click();
    await expect(sheet.getByRole('group').first().getByRole('button', { name: '못 들었어요' })).toHaveAttribute('aria-pressed', 'true');
    await sheet.getByRole('button', { name: '한 번에 저장' }).click();
    await expect(page.getByText('못 들은 과목 1개를 로드맵에서 접었어요. 성적은 성적표 붙여넣기로 넣어요')).toBeVisible();

    await home(page, 'song');
    await expect(card(page)).toHaveAttribute('data-moment', 'track-change');
    // AL-5: 트랙변경 안내는 맨 위 "지금 할 일" 카드 하나로 합쳤다. 날짜는 그 할 일 제목에, 무엇으로 바꾸는 신청인지와 남은 날은 아래 줄에 있다
    await expect(card(page)).toHaveCount(1);
    await expect(page.locator('[data-answer="now"]')).toContainText('2027.1.18~1.22');
    await expect(card(page).locator('[data-moment-title]')).toContainText('융합보안학과로 바꾸는 신청');
    // AE-1: 6학기 뒤 1월 신청은 마지막 기회가 아니다(마지막은 4-1 끝난 7월, 전공트랙제도 6213 + 학사 담당 부서 답변)
    await expect(card(page).locator('[data-moment-warn]')).toHaveCount(0);
  });

  test('트랙변경 기간(2027.1.19): 송바름만 트랙변경 카드(마감까지 3일), 김상상은 아님', async ({ page }) => {
    await at(page, '2027-01-19');
    await home(page, 'song');
    await expect(card(page)).toHaveAttribute('data-moment', 'track-change');
    await expect(card(page)).toContainText('마감까지 3일');
    await home(page, 'kim');
    await expect(page.locator('[data-moment="track-change"]')).toHaveCount(0);
  });

  test('방학(2027.1.5): 김상상은 학기 흐름 카드가 없고(비교과 모집 카드이거나 카드 없음), 송바름은 트랙변경 카드(시작까지 13일)', async ({ page }) => {
    await at(page, '2027-01-05');
    await home(page, 'kim');
    // AE-2: 내게 맞는 비교과 모집은 카드가 아니라 "지금 할 일"의 마감 한 줄이라 시기별 카드가 없다
    await expect(card(page)).toHaveCount(0);
    await home(page, 'song');
    await expect(card(page)).toHaveAttribute('data-moment', 'track-change');
    await expect(card(page)).toContainText('시작까지 13일');
  });

  test('학기 끝(2026.12.10): 카드 없음, 옛 주소는 할 일로(AN-4: 학기 돌아보기를 내림)', async ({ page }) => {
    await at(page, '2026-12-10');
    await home(page, 'kim');
    await expect(card(page)).toHaveCount(0);
    await page.goto('/wrapped');
    await expect(page).toHaveURL(/\/todo$/);
  });
});

test('지난 방문 뒤 바뀐 것: 다시 오면 한 줄, 닫으면 다음 방문까지 안 보임', async ({ page }) => {
  await at(page, '2026-11-30');
  await page.addInitScript(() => {
    try {
      if (!sessionStorage.getItem('since-set')) {
        sessionStorage.setItem('since-set', '1');
        localStorage.setItem('hdh-visits-v1', JSON.stringify({ visits: 1, last: '2026-11-20', prev: null, dismissed: null }));
      }
    } catch {
      // 저장이 막힌 브라우저
    }
  });
  await home(page, 'kim');
  const line = page.locator('[data-since]');
  await expect(line).toBeVisible();
  await expect(line).toContainText('지난 방문(2026.11.20) 뒤');
  await noHorizontalScroll(page);
  await line.getByRole('button', { name: '지난 방문 뒤 바뀐 것 닫기' }).click();
  await expect(line).toHaveCount(0);
  await page.reload();
  await expect(page.locator('[data-plan-summary]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-since]')).toHaveCount(0);
});

test('이번 주 할 일은 결론 바로 아래, "할 일 전체"는 할 일 화면으로', async ({ page }) => {
  await at(page, '2027-01-12');
  await home(page, 'song');
  // AC-2: 마감 · 할 일 · 체크를 합친 "지금 할 일" 한 구역, 나머지는 "전체 보기"
  const weekly = page.locator('[data-home-card="now"]');
  await expect(weekly).toBeVisible();
  await weekly.getByRole('button', { name: '전체 보기' }).click();
  await expect(page).toHaveURL(/\/todo$/);
  // AO-2: 할 일 화면은 할 일 목록 하나(휴대폰 캘린더에 넣기는 학사일정 탭)
  const row = page.locator('[data-todo-list] [data-todo-row]').filter({ hasText: '트랙변경 신청' });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('시작까지 6일');
});

test('할 일 화면(AO-2): 수강신청 날에는 일정 이름과 오늘 마감이 맨 앞 줄에, 누르면 홈과 같은 시트(#kim)', async ({ page }) => {
  await at(page, '2027-02-16');
  await page.goto('/#kim/todo');
  const first = page.locator('[data-todo-list] [data-todo-row]').first();
  await expect(first).toContainText('4학년 수강신청 · 오늘 마감', { timeout: 20_000 });
  await first.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page).toHaveURL(/\/todo$/);
  // 누른 일정은 알림함에서도 읽음
  expect(await page.evaluate(() => localStorage.getItem('hdh-hub-v1'))).toContain('calendar-deadline|2027-02-16|4학년 수강신청');
});

test('수강신청 카드는 PC·휴대폰 폭 모두 가로 스크롤 없이', async ({ page }) => {
  await at(page, '2027-02-10');
  await home(page, 'kim');
  await expect(card(page)).toBeVisible();
  await noHorizontalScroll(page);
});
