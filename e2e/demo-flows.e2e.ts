// 시연 흐름 6가지(M-6). PC·휴대폰 두 크기에서 돌고, 화면마다 가로 스크롤이 없는지 본다.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { addFirstCourse, boardCells, noHorizontalScroll, openOtherStudents, openTop, pickStudent, prepare, ready, showTerm } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

test('1. 체험 학생 → 홈', async ({ page }) => {
  await page.goto('/login');
  await ready(page);
  await noHorizontalScroll(page);
  await pickStudent(page, 'kim');
  await expect(page).toHaveURL(/\/$/);
  // 인사말("김상상님")은 D-016 P-3에서 뺐다. 학생 이름은 상단 칩에만, 홈 맨 위는 내 졸업 계획 3문장(T-1: 언제 졸업하나부터)
  await expect(page.getByRole('banner').getByText(/김상상/).first()).toBeVisible();
  await expect(page.locator('[data-answer="when"]').getByRole('heading', { level: 1 })).toHaveText('2028년 2월에 졸업할 수 있어요');
  await noHorizontalScroll(page);
});

test('2. 성적표 붙여넣기 → 질문 3개로 계획 → 홈(송바름 80학점)', async ({ page }) => {
  await page.goto('/input');
  await ready(page);
  // 1단계: 기본 정보(송바름: 2021학번 사회과학부, 융합전공 I, 금융·데이터분석트랙 + 기업ㆍ경제분석트랙)
  await page.getByLabel('입학년도').selectOption({ label: '2021학번(2021 입학)' });
  await page.getByLabel('소속 학부·학과').selectOption({ label: '사회과학부' });
  await page.getByLabel('이수 과정').selectOption({ label: '융합전공 I' });
  await page.getByLabel(/제1트랙/).selectOption({ label: '금융·데이터분석트랙' });
  await page.getByLabel(/제2트랙/).selectOption({ label: '기업ㆍ경제분석트랙' });
  await page.getByRole('button', { name: '다음', exact: true }).click();
  // 2단계: 붙여넣기. 시험용 성적표의 학번 칸은 0000000이라 학번 확인은 "고칠게요"로 넘긴다(1단계 값 그대로)
  await page.locator('textarea').fill(readFileSync('tests/transcript/song-tab.txt', 'utf8'));
  await page.getByRole('button', { name: '내용 인식하기' }).click();
  await expect(page.getByText('28과목 80학점을 읽었어요')).toBeVisible();
  await noHorizontalScroll(page);
  await page.getByRole('button', { name: '아니에요, 고칠게요' }).click();
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await expect(page.getByText('28과목 80학점을 읽었어요')).toBeVisible();
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '다 했어요' }).click();
  // T-1: 붙여넣기를 마친 새 학생은 바로 질문 3개로 계획 만들기(지금 그대로 · 가장 빠르게 · 18학점이 미리 골라져 있다)
  await expect(page).toHaveURL(/\/plan\/quick$/);
  await expect(page.getByRole('radio', { name: '지금 그대로' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '계획 보기' }).click();
  await page.getByRole('button', { name: '이대로 내 로드맵으로' }).click();
  await page.locator('[data-quick-result]').getByRole('button', { name: '홈', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  // 홈 맨 위(T-1 내 졸업 계획): ② 남은 것 아래 "총학점 80 / 130" 한 줄. 일반선택을 넘게 들어 남은 학점(66)이 130 - 80보다 많아 그 까닭을 함께 적는다
  // D-023(글 줄이기): 총학점 줄은 "왜 이렇게 나왔나요?"를 눌러야 보인다
  await page.getByRole('button', { name: '왜 이렇게 나왔나요?' }).click();
  // AC-1: 학점 한 줄(총학점 · 전공 · 교양)은 한 판정에서, 까닭은 그 아래 한 줄로
  const hero = page.locator('[data-tour="home-hero"]');
  await expect(hero.locator('[data-total-line]')).toHaveText(/^총학점 80 \/ 130 · 전공 12 \/ 78 · /);
  await expect(hero.getByText(/졸업까지 66학점이 더 필요해요$/)).toBeVisible();
  await noHorizontalScroll(page);
});

test('3. 로드맵 과목 넣기 → 되돌리기', async ({ page }) => {
  await page.goto('/#kim/roadmap');
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  await noHorizontalScroll(page);
  // 보드의 칸(AM-2: 옮길 수 있는 과목 · 못 고른 칸)을 센다
  const remove = boardCells(page);
  // 느린 기기(CI)에서는 main이 보인 뒤에도 학기 칸이 늦게 그려진다. 과목이 다 그려진 뒤에 센다
  await expect(page.locator('[data-roadmap-board]')).toBeVisible();
  const before = await remove.count();
  await addFirstCourse(page);
  await expect(remove).toHaveCount(before + 1);
  const undo = page.getByRole('button', { name: '되돌리기' });
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect(remove).toHaveCount(before);
  await page.getByRole('button', { name: '다시하기' }).click();
  await expect(remove).toHaveCount(before + 1);
  // 단축키(입력칸 밖에서)
  await page.locator('[data-roadmap-conclusion]').click();
  await page.keyboard.press('Control+z');
  await expect(remove).toHaveCount(before);
});

test('3-1. 로드맵 과목 시트(상태·학기 옮기기·빼기)·뒤로 가기·되돌리기(D-015)', async ({ page }) => {
  await page.goto('/#kim/roadmap');
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  const items = (await showTerm(page, 7)).locator('button[data-pick]');
  await expect(items.first()).toBeVisible();
  const before = await items.count();
  const sheet = page.getByRole('dialog');
  const openFirst = async () => {
    await showTerm(page, 7);
    await items.first().click();
    await expect(sheet).toBeVisible();
  };
  // 상태 고르기 → Esc로 닫기 → 되돌리기
  await openFirst();
  const other = sheet.getByRole('radio', { checked: false }).first();
  const label = (await other.textContent())!.trim();
  await other.click();
  await expect(sheet.getByRole('radio', { name: label })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await page.getByRole('button', { name: '되돌리기' }).click();
  await openFirst();
  await expect(sheet.getByRole('radio', { name: label })).toHaveAttribute('aria-checked', 'false');
  // 뒤로 가기로 닫힌다(화면은 그대로)
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/roadmap$/);
  // 빼기
  await openFirst();
  await sheet.locator('[data-item-remove]').click();
  await expect(sheet).toHaveCount(0);
  await expect(items).toHaveCount(before - 1);
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(items).toHaveCount(before);
  // 학기 옮기기: 갈 수 있는 학기를 고르면 시트가 닫히고 그 과목이 이 학기에서 빠진다.
  // 김한성의 4학년 1학기 과목은 모두 1학기에만 열려 갈 곳이 없다(AM-2: 옮기지 못하는 학기는 꺼진 단추). 그래서 옮기기는 이새로이(가상)의 2학년 1학기로 본다
  await page.goto('/#lee');
  await page.waitForFunction(() => location.hash === '');
  await page.goto('/roadmap');
  await ready(page);
  const third = await showTerm(page, 3);
  const cells = third.locator('button[data-pick]');
  const to = sheet.locator('[data-move-state="ok"], [data-move-state="swap"]').first();
  const names = await third.locator('[data-course-name]').allInnerTexts();
  let at = 0;
  await cells.nth(at).click();
  await expect(sheet).toBeVisible();
  while ((await to.count()) === 0) {
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    at += 1;
    expect(at, '옮길 수 있는 과목이 하나는 있다').toBeLessThan(names.length);
    await cells.nth(at).click();
    await expect(sheet).toBeVisible();
  }
  await to.click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => third.locator('[data-course-name]').allInnerTexts()).not.toContain(names[at]);
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect.poll(() => third.locator('[data-course-name]').allInnerTexts()).toEqual(names);
  await noHorizontalScroll(page);
});

test('3-2. 로드맵 더보기: 항목마다 그 화면으로 가고, 뒤로 가기로 로드맵에 돌아온다(D-015·P-4)', async ({ page }) => {
  await page.goto('/#kim/roadmap');
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  await expect(page.locator('[data-roadmap-board]')).toBeVisible();
  const more = page.getByRole('button', { name: '더보기', exact: true });
  const menu = page.getByRole('dialog', { name: '로드맵 더보기' });
  for (const name of ['트랙 바꾸면?', '휴학하면?', '해외 프로그램 비교', '졸업 내비', '졸업 미리보기', '포트폴리오로 보기', '상담 준비', '내 로드맵 목록', '트랙 추천', '선배 로드맵 가져오기']) {
    await more.click();
    await expect(menu).toBeVisible();
    const item = menu.getByRole('button', { name, exact: true });
    if ((await item.count()) === 0) {
      await page.keyboard.press('Escape');
      continue;
    }
    await item.click();
    await expect(page).not.toHaveURL(/\/roadmap$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/roadmap$/);
    await expect(page.locator('[data-roadmap-board]')).toBeVisible();
  }
  // AM-2: 보기 설정(지난 학기 · 종류 필터 · 색 안내)은 보드가 대신한다. 마친 학년은 펼치고(PC) 탭으로 보고(휴대폰), 막대를 누르면 그 칸만 진하다
  if (page.viewportSize()!.width >= 1024) {
    await page.locator('[data-year-fold="y2"]').click();
    await expect(page.locator('[data-board-term="3"]')).toBeVisible();
    await page.locator('[data-year-fold="y2"]').click();
    await expect(page.locator('[data-board-term="3"]')).toBeHidden();
  } else await showTerm(page, 3);
  await page.locator('[data-need="primary"]').click();
  await expect(page.locator('[data-need="primary"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-need="primary"]').click();
  await more.click();
  // 기준일 배지는 더보기에 없다(P-4: 화면 머리 ⓘ 기준·출처 시트로)
  await expect(menu.getByRole('button', { name: /학번 기준/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  const info = page.getByRole('dialog', { name: '기준·출처' });
  await more.click();
  await menu.getByRole('button', { name: '기준과 출처' }).click();
  await expect(info).toContainText(/학번 기준/);
  await page.keyboard.press('Escape');
  await expect(info).toHaveCount(0);
  // 학기 ⋯ 안의 "다른 방법"은 접혀 있다가 누르면 K-MOOC·학점교류 넣기가 보인다(P-4)
  // 다른 방법은 앞으로의 학기에만 있다
  await showTerm(page, 8);
  await page.locator('[data-term-menu]:visible').last().click();
  const ways = page.getByRole('button', { name: '다른 방법' }).first();
  await expect(ways).toHaveAttribute('aria-expanded', 'false');
  await ways.click();
  await expect(ways).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'K-MOOC 넣기' }).first()).toBeVisible();
});

test('0. 트랙 바꾸면 4학년에 뭐 듣지? → 자동 배치 → 이 계획을 내 로드맵으로(P-1)', async ({ page }) => {
  await page.goto('/#song/home');
  await ready(page);
  // 홈 맨 위(T-1): 기준 계획 하나의 답 + 바꾸면 어떻게 되는지(자주 묻는 것)
  // AC-2: 바꾸면 어떻게 되는지는 바로 가기 "로드맵" 카드의 한 줄(짧게), 풀어 쓴 문장은 title에
  await expect(page.locator('[data-answer="change"]')).toHaveText('융합보안학과로 바꾸면 2028년 8월 졸업');
  await expect(page.locator('[data-answer="change"]')).toHaveAttribute('title', '융합보안학과로 바꾸면 2028년 8월 졸업이에요 · 계절학기 6학점이면 2028년 2월');
  await openTop(page, '로드맵');
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  // RM-1: 로드맵의 결론은 목표 머리의 한 문장 하나, 자동 배치는 그 아래 "제안" 한 줄이다. 펼치면 기준 전환 · 학기별 과목이 나온다
  await expect(page.locator('[data-roadmap-conclusion]')).toContainText(/지금 (로드맵은|계획이면) \d{4}년 \d{1,2}월/);
  const proposal = page.locator('[data-auto-proposal]');
  // AM-2: 자동 배치는 머리의 "다시 배치"를 누르면 시트로 열린다
  // AC-1: 화면과 제안은 지금 트랙 기준에서 시작한다(홈과 같은 답). 자동으로 짠 계획 그대로라 제안할 것이 없다
  await expect(page.locator('[data-roadmap-conclusion]')).toHaveText('지금 계획이면 2028년 8월 졸업이에요');
  await page.getByRole('button', { name: '다시 배치' }).click();
  await expect(proposal).toContainText('자동 배치와 같아요');
  // 기준 전환(P-4): 기준이 둘(지금 / 바꾸면)이라 스위치 하나. 꺼져 있으면 지금 트랙 기준, 켜면 바꾸면 기준
  const basisSwitch = page.getByRole('switch', { name: '융합보안학과로 바꾸면' });
  await expect(basisSwitch).toHaveAttribute('aria-checked', 'false');
  // 결론은 한 가지만(T-1), 바꾸면 기준에서만 "2028년 2월에 졸업하려면 계절학기 6학점" 한 줄
  await expect(page.getByText('2028년 2월에 졸업하려면 계절학기 6학점을 더 들어요')).toHaveCount(0);
  await basisSwitch.click();
  await expect(basisSwitch).toHaveAttribute('aria-checked', 'true');
  // 켜면 화면 전체가 바꿀 트랙 기준으로 바뀌고 위에 한 번 알린다. 제안은 그 기준에서 내 로드맵과 견준다
  await expect(page.locator('[data-basis-notice]')).toContainText('바꿀 트랙 기준(융합보안학과)으로 보는 중');
  await expect(proposal).toContainText('자동으로 채우면 2028년 8월까지 당길 수 있어요');
  await expect(page.getByText('이 조건이면 2028년 8월 졸업').first()).toBeVisible();
  await expect(page.getByText('2028년 2월에 졸업하려면 계절학기 6학점을 더 들어요')).toBeVisible();
  const term = page.getByRole('region', { name: '4학년 1학기(2027-1)' });
  await expect(term).toBeVisible();
  await expect(term.getByRole('button', { name: /암호프로그래밍 기초/ })).toBeVisible();
  await noHorizontalScroll(page);
  // 과목을 누르면 바꿀 과목 시트
  await term.getByRole('button', { name: /재정학/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(2);
  // 시트 위의 시트: Esc는 맨 위의 것만 닫는다
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  // 이 계획을 내 로드맵으로 → 로드맵 조합이 바뀌고, 되돌리기로 돌아온다
  await page.getByRole('button', { name: '이 계획을 내 로드맵으로' }).click();
  await expect(page.getByText(/자동 배치를 내 로드맵으로 옮겼어요/)).toBeVisible();
  await expect(page.locator('[data-need="secondary"]')).toContainText('융합보안학과');
  const board = page.locator('[data-roadmap-board]');
  await expect(board).toContainText('암호프로그래밍 기초');
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(page.locator('[data-need="secondary"]')).toContainText('기업ㆍ경제분석트랙');
  await expect(board).not.toContainText('암호프로그래밍 기초');
});

test('4. 비교함 3판', async ({ page }) => {
  await page.goto('/#kim/compare');
  await expect(page).toHaveURL(/\/compare$/);
  await ready(page);
  for (const change of ['휴학', '계절학기']) {
    await page.getByRole('button', { name: change, exact: true }).click();
    await page.getByRole('button', { name: '이 바꾸기 더하기' }).click();
    await page.getByRole('button', { name: '판 저장' }).click();
  }
  // D-016 P-5: 판 고르기 칩은 표 아래 "나란히 볼 판" 접힌 줄 안
  await page.getByRole('button', { name: /나란히 볼 판/ }).click();
  for (const name of ['지금', '새 판 1', '새 판 2']) await expect(page.getByRole('button', { name, exact: true, pressed: true })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: '새 판 2' }).or(page.getByText('새 판 2')).first()).toBeVisible();
  await noHorizontalScroll(page);
  // 판 저장도 되돌리기로 한 번에 뺀다
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(page.getByRole('button', { name: '새 판 2', exact: true })).toHaveCount(0);
});

test('5. 상담 카드 → QR 링크 열기', async ({ page, context }) => {
  // 상담 카드는 상담 화면의 탭(V-2). 옛 이름 바로가기(#kim/consult-card)도 그 탭으로 간다
  await page.goto('/#kim/consult-card');
  await expect(page).toHaveURL(/\/consult\?tab=consult-card$/);
  await ready(page);
  await page.getByRole('button', { name: '링크 만들기' }).click();
  const link = page.getByRole('textbox', { name: '링크 복사' });
  await expect(link).toHaveValue(/\/consult\/view#/);
  await expect(page.getByRole('img', { name: '상담 카드 QR 코드' })).toBeVisible();
  const url = await link.inputValue();
  await noHorizontalScroll(page);
  const other = await context.newPage();
  await other.goto(url);
  await expect(other.getByRole('heading', { name: '공유받은 상담 카드' })).toBeVisible();
  for (const bad of ['만료된 카드예요', '학생이 공유를 끈 카드예요', '카드를 읽을 수 없어요']) await expect(other.getByText(bad)).toHaveCount(0);
  await noHorizontalScroll(other);
});

test('6. Wrapped 넘기기·이미지 저장', async ({ page }) => {
  // 학기 돌아보기(Wrapped)는 할 일 화면의 탭(V-2)
  await page.goto('/#kim/wrapped');
  await expect(page).toHaveURL(/\/todo\?tab=wrapped$/);
  await ready(page);
  const next = page.getByRole('button', { name: '다음 카드' });
  for (let i = 0; i < 3; i++) await next.click();
  await noHorizontalScroll(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /이 카드 한 장 · PNG로 저장/ }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.png$/);
});

test('저장소가 막힌 브라우저(사생활 보호 모드)에서도 이번 방문 동안 동작', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  await page.goto('/#kim/roadmap');
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  // 보드의 칸(AM-2: 옮길 수 있는 과목 · 못 고른 칸)을 센다
  const remove = boardCells(page);
  // 느린 기기(CI)에서는 main이 보인 뒤에도 학기 칸이 늦게 그려진다. 과목이 다 그려진 뒤에 센다
  await expect(page.locator('[data-roadmap-board]')).toBeVisible();
  const before = await remove.count();
  await addFirstCourse(page);
  await expect(remove).toHaveCount(before + 1);
  // 화면을 옮겨 다녀도(같은 방문) 남아 있다
  // 머리 메뉴(D-017): PC는 "계획" 펼침 메뉴, 휴대폰은 ☰ 전체 메뉴에서 고른다
  // 로드맵 목록은 제목 옆 로드맵 고르기의 전체 관리(AL-2, 전에는 더 보기의 카드)
  await page.locator('[data-roadmap-picker]').click();
  await page.locator('[data-picker="manage"]').click();
  await expect(page).toHaveURL(/\/roadmap\?tab=roadmaps$/);
  await openTop(page, '로드맵');
  await expect(page).toHaveURL(/\/roadmap$/);
  await expect(remove).toHaveCount(before + 1);
});

test('내 데이터: 내보내기 → 모두 지우기(두 번 확인) → 가져오기', async ({ page }) => {
  await page.goto('/#kim/my-data');
  await expect(page).toHaveURL(/\/my-data$/);
  await ready(page);
  await noHorizontalScroll(page);
  // 표시용 항목 하나(최근 검색)를 넣어 두고 지우기·가져오기에서 따라간다
  await page.evaluate(() => localStorage.setItem('hdh-search-recent-v1', '["졸업"]'));
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '파일로 받기' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^hdh-my-data-\d{4}-\d{2}-\d{2}\.json$/);
  const path = await file.path();
  const saved = JSON.parse((await import('node:fs')).readFileSync(path, 'utf8'));
  expect(saved).toMatchObject({ app: 'hdh', schema: 2 });
  expect(Object.keys(saved.items)).toContain('hdh-demo-v1');

  await page.getByRole('button', { name: '모두 지우기' }).click();
  await page.getByRole('button', { name: '네, 지울게요' }).click();
  await page.getByRole('button', { name: '지우기 확정' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => localStorage.getItem('hdh-search-recent-v1'))).toBeNull();

  await page.goto('/my-data');
  await ready(page);
  await page.getByTestId('import-file').setInputFiles(path);
  await expect(page.getByText(/에 받은 파일/)).toBeVisible();
  await page.getByRole('radio', { name: '덮어쓰기' }).or(page.getByRole('button', { name: '덮어쓰기' })).first().click();
  await page.getByRole('button', { name: '가져오기', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => localStorage.getItem('hdh-search-recent-v1'))).toBe('["졸업"]');
});

test('오프라인: 마지막으로 본 화면과 위쪽 배너(서비스 워커)', async ({ page, context }) => {
  // /#kim/roadmap은 /를 받은 뒤 화면 안에서 /roadmap으로 옮겨 간다(문서를 새로 받지 않음).
  // 앱이 서비스 워커에 그 주소의 문서를 저장해 두라고 알리므로, 다시 열지 않아도 오프라인에서 이 화면이 나와야 한다
  await page.goto('/#kim/roadmap');
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 20_000 }).toBe(true);
  await expect
    .poll(() => page.evaluate(async () => !!(await caches.match('/roadmap', { ignoreVary: true }))), { timeout: 20_000 })
    .toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: '진로 로드맵' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('오프라인 · 마지막 화면', { exact: false })).toBeVisible();
  await context.setOffline(false);
});

test('기준·출처 ⓘ(D-016 P-2): 화면 머리 ⓘ → 시트에 학번 기준·각주, Esc·뒤로 가기로 닫힘. "도움 됐나요?"는 도움 허브에만', async ({ page }) => {
  await page.goto('/status#song/status');
  await ready(page);
  // 화면 머리의 기준일 배지는 없고 ⓘ 하나. 학번 기준·갱신일 한 줄은 바닥(D-017)에만
  await expect(page.locator('main').getByText('2021학번 기준 · ', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('contentinfo').getByText('2021학번 기준 · ', { exact: false })).toBeVisible();
  const info = page.locator('[data-info-button]:visible').first();
  await info.click();
  const sheet = page.getByRole('dialog', { name: '기준·출처' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText('21학번 과목표가 없어', { exact: false }).first()).toBeVisible();
  await expect(sheet.getByRole('link', { name: /자료 출처|출처/ }).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await info.click();
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByText('이 화면이 도움 됐나요?')).toHaveCount(0);
  await page.goto('/help#song/help');
  await ready(page);
  await expect(page.getByText('이 화면이 도움 됐나요?')).toBeVisible();
  await noHorizontalScroll(page);
});

test('홈 다시 배치(D-016 P-3): 할 일 제목 → 설명 시트(Esc·뒤로 가기) → 바로 가기, 이번 학기 펼침, 허브 목록 한 줄', async ({ page }) => {
  await page.goto('/#song');
  await ready(page);
  // 4묶음 카드·인사말은 없다(하단 탭·상단 메뉴가 같은 일)
  await expect(page.getByText('무엇을 할까요')).toHaveCount(0);
  // AC-2: 지금 할 일 한 구역(data-home-card="now")에 마감·할 일·체크를 합쳐 3줄까지. 할 일 줄을 누르면 설명 시트
  const now = page.locator('[data-home-card="now"]');
  expect(await now.locator('[data-now-row]').count()).toBeLessThanOrEqual(3);
  const todo = now.locator('[data-todo-row]').first();
  const title = (await todo.locator('[data-now-title]').innerText()).trim();
  await todo.click();
  const sheet = page.getByRole('dialog', { name: title });
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await todo.click();
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await todo.click();
  await sheet.getByRole('button', { name: '바로 가기' }).click();
  await expect(page).not.toHaveURL(/\/$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  // 나머지(이번 학기 체크 포함)는 "전체 보기" 한 번으로 할 일 화면에서
  await now.getByRole('button', { name: '전체 보기' }).click();
  await expect(page).toHaveURL(/\/todo$/);
  await expect(page.getByRole('checkbox').first()).toBeVisible();
  // 계획 허브: 남은 학기 2 + 기능 한 줄 목록
  await page.goto('/plan#song/plan');
  await ready(page);
  await expect(page.locator('[data-summary-number]')).toContainText('2');
  await expect(page.locator('[data-hub-features] [data-list-row]').first()).toBeVisible();
  await noHorizontalScroll(page);
});

test('나머지 화면 정리(D-016 P-5): 이수 현황 숫자 하나·보기 전환·접힌 트랙 줄, 졸업 내비 과목 줄 펼침, 홈 할 일 시트의 상담', async ({ page }) => {
  await page.goto('/status#song/status');
  await ready(page);
  // AK-1: 이수 현황은 졸업요건 아래 펼침(예전 주소는 펼친 채로 연다)
  const fold = page.locator('[data-status-fold]');
  const top = fold.locator('[data-main-content]');
  // Y-1(2026-12-01): 기본 기준이 "이번 학기 포함"이라 수강 중 21학점까지 센 101(직전 학기까지는 80)
  await expect(top.locator('[data-summary-number]')).toContainText('101');
  // 기준 계획(T-1): 홈·졸업 내비와 같은 값
  await expect(top).toContainText('2028년 8월 졸업');
  // 알림 줄·진행 고리·지금 할 일 목록은 이 화면에 없다(알림함·홈 한 곳)
  await expect(page.getByText('졸업까지 진행')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '지금 할 일' })).toHaveCount(0);
  // 트랙변경 신청 할 일은 한 번만
  await expect(fold.getByText(/트랙변경 신청하기/)).toHaveCount(1);
  await fold.getByRole('button', { name: '로드맵대로', exact: true }).click();
  await expect(fold.getByRole('button', { name: '로드맵대로', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const track = fold.getByRole('button', { name: /제1트랙/ }).first();
  await expect(track).toHaveAttribute('aria-expanded', 'false');
  await track.click();
  await expect(track).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: /^자동 배치/ }).first()).toBeVisible();
  await noHorizontalScroll(page);

  await page.goto('/navigate#song/navigate');
  await ready(page);
  const row = page.locator('[data-list-row] button[aria-expanded]').first();
  await row.click();
  await expect(row).toHaveAttribute('aria-expanded', 'true');
  await noHorizontalScroll(page);

  await page.goto('/#song');
  await ready(page);
  // T-1: 가장 급한 할 일은 맨 위 "지금 할 일 하나"(③). 누르면 같은 설명 시트
  await page.locator('[data-answer="now"]').getByRole('button', { name: /트랙변경 신청하기/ }).click();
  const sheet = page.getByRole('dialog', { name: /트랙변경 신청하기/ });
  await expect(sheet.getByRole('button', { name: '누구에게 물어보지?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
});

test('운영자 체험을 선택하지 않은 방문자와 학생은 로그인으로 이동한다', async ({ page }) => {
  const dashboard = page.getByRole('heading', { name: '운영 대시보드', exact: true });
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login$/);
  await expect(dashboard).toHaveCount(0);

  await ready(page);
  await page.getByRole('button', { name: /김상상/ }).first().click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login$/);
  await expect(dashboard).toHaveCount(0);
});

test('운영자 → 더미 60명 기준 통계(S-2, 실제 기록과 따로)', async ({ page }) => {
  await page.goto('/login');
  await ready(page);
  await openOtherStudents(page);
  await page.getByRole('button', { name: /센터 운영자/ }).click();
  await expect(page).toHaveURL(/\/admin$/);
  // AL-4: 다른 통계는 접어 두고 맨 위에 과목별 계획 인원을 둔다. 더미 통계는 눌러서 편다
  const demand = page.locator('[data-admin-demand]');
  await expect(demand.getByRole('heading', { name: '2027-1에 계획한 학생이 많은 과목' })).toBeVisible();
  await expect(demand.locator('[data-demand-basis]')).toContainText('가상 학생 60명 기준');
  await demand.getByRole('combobox', { name: '학부 고르기' }).selectOption('융합보안학과');
  await expect(demand.locator('[data-demand-basis]')).toContainText('융합보안학과');
  const [file] = await Promise.all([page.waitForEvent('download'), demand.getByRole('button', { name: 'CSV 내려받기' }).click()]);
  expect(file.suggestedFilename()).toBe('hdh-demand-2027-1.csv');
  await expect(page.locator('[data-admin-empty]')).toContainText('아직 기록이 없는 구역');
  await page.getByRole('button', { name: /더미 60명 기준 통계 체험/ }).click();
  await expect(page.getByText('더미 데이터', { exact: true })).toBeVisible();
  await expect(page.getByText(/정규 8학기 안에 졸업할 수 있어요/)).toBeVisible();
  await noHorizontalScroll(page);
});
