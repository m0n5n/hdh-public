// 핵심 흐름 자동 플레이: 체험 학생 선택 → 진로 로드맵 → 과목 넣기 → 트랙 바꾸면?(제2트랙, 학과 소속은 학과 전공) → 남은 학기 자동 배치
// → 이 계획을 내 로드맵으로(조합이 고른 대상으로 바뀌었는지) → 졸업 판정 확인(자동 배치 결론과 홈 "언제 졸업"이 같은 연월) → 상담 공유 링크 만들기·열기(카드를 다 읽을 때까지).
// 체험 학생 8명 모두, PC·휴대폰 두 크기. 안정성은 npx playwright test e2e/core-flow.e2e.ts --repeat-each=5 로 본다.
// 학생 이름은 코드에 적지 않고 시나리오 파일(src/data/scenarios)에서 읽는다.
import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { addFirstCourse, boardCells, noHorizontalScroll, openTab, openTop, pickStudent, prepare, ready } from './helpers';

/** 로그인 화면 순서(src/features/demo/state.tsx STUDENT_ORDER)와 시나리오 파일 */
const STUDENTS = [
  { id: 'lee', file: 'lee-saeroi' },
  { id: 'park', file: 'park-boan' },
  { id: 'kim', file: 'kim-sangsang' },
  { id: 'han', file: 'han-daon' },
  { id: 'choi', file: 'choi-dami' },
  { id: 'song', file: 'song-bareum' },
  { id: 'oh', file: 'oh-nuri' },
  { id: 'lim', file: 'lim-gaon' },
] as const;

/**
 * 결론이 졸업 연월 없이 나오는 것으로 알려진 학생(고쳐지면 지운다). X-1(#76·#77)에서 #han을 고쳐 지금은 비어 있다:
 * 자리 없던 전공선택 과목을 다른 전공선택으로 채우고 교과·비교과 판정을 나눠, 모든 학생의 결론에 졸업 연월이 나온다
 */
// 오누리(#oh) · 임가온(#lim)은 휴학 뒤 남은 학기가 짧아, 학과 전공을 바꾸면 목표 학기 안에 다 넣을 수 없다(결론에 연월 없음)
// AK-2: 이번 학기 과목이 수강 중으로 고정되면서 최다미도 고른 대상으로는 목표 학기 안에 못 맞춘다(자동 배치가 2027-1부터 놓는다)
const KNOWN_NO_DEGREE: Partial<Record<string, string>> = { oh: '목표 학기엔 어려워요', lim: '목표 학기엔 어려워요', choi: '목표 학기엔 어려워요' };

interface Scenario {
  name: string;
  program: string;
  slots: { primary: string; secondary?: string };
}
const scenario = (file: string): Scenario => JSON.parse(readFileSync(`src/data/scenarios/${file}.json`, 'utf8')) as Scenario;
/** 교육과정 단위 이름(src/data/curriculum/units/<id>.json) */
const unitName = (id: string): string => (JSON.parse(readFileSync(`src/data/curriculum/units/${id}.json`, 'utf8')) as { name: string }).name;
/** "2028년 8월" 같은 학위수여 연월 */
const DEGREE = /(\d{4})년 (\d{1,2})월/;

async function degreeIn(page: Page, locator: ReturnType<Page['locator']>): Promise<string> {
  await expect(locator).toContainText(DEGREE);
  const text = (await locator.innerText()).replace(/\s+/g, ' ');
  return text.match(DEGREE)![0];
}

test.beforeEach(async ({ page }) => prepare(page));

for (const s of STUDENTS) {
  const { program, slots } = scenario(s.file);
  // 학과 소속(심화전공) 학생은 제2트랙이 없어 "학과 전공 바꾸기"로 자리를 바꾼다
  const dept = program === 'deep';

  test(`핵심 흐름 #${s.id}: 학생 선택 → 로드맵 과목 넣기 → ${dept ? '학과 전공' : '제2트랙'} 바꾸면 → 자동 배치 → 졸업 판정 → 상담 공유 링크`, async ({ page, context }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    // 1. 체험 학생 선택
    await page.goto('/login');
    await ready(page);
    await pickStudent(page, s.id);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('[data-answer="when"]')).toBeVisible();

    // 2. 진로 로드맵
    await openTop(page, '로드맵');
    await expect(page).toHaveURL(/\/roadmap$/);
    await ready(page);

    // 3. 과목 넣기: ⋯ → 과목 넣기 → 첫 과목. 보드의 칸이 하나 늘어난다
    const picks = boardCells(page);
    await expect(page.locator('[data-roadmap-board]')).toBeVisible();
    const before = await picks.count();
    await addFirstCourse(page);
    await expect(picks).toHaveCount(before + 1);
    await noHorizontalScroll(page);

    // 4. 트랙 바꾸면?: 제2트랙(학과 소속은 학과 전공) 자리를 기본 대상으로 바꿔 본다
    await openTop(page, '로드맵');
    // AN-4: 로드맵의 탭에서 바로(이름은 소속에 따라 트랙 바꾸면? / 전공 바꾸면?)
    await page.locator('[data-way-tab="change"]').click();
    await expect(page).toHaveURL(/\/change$/);
    await ready(page);
    await page.getByRole('button', { name: dept ? '학과 전공 바꾸기' : '제2트랙 바꾸기', exact: true }).click();
    const target = await page.getByRole('combobox', { name: '대상', exact: true }).inputValue();
    expect(target, '바꿀 대상이 하나는 골라져 있어야 한다').not.toBe('');
    await noHorizontalScroll(page);

    // 5. 바꾼 조합으로 남은 학기를 채운 새 로드맵(AN-4: "내 로드맵으로 만들기" 한 번). 이름 고르기에서 대표로 정해야 홈이 바뀐다
    const known = KNOWN_NO_DEGREE[s.id];
    // "지금 2028년 2월 → 바꾸면 2028년 8월"의 뒤 값(같으면 하나만 적는다)
    const impact = page.locator('[data-impact="graduation"]');
    await expect(impact).toContainText(DEGREE);
    const planned = known ? null : (await impact.innerText()).match(new RegExp(DEGREE, 'g'))!.at(-1)!;
    await page.locator('[data-change-actions]').getByRole('button', { name: '내 로드맵으로 만들기' }).click();
    await expect(page).toHaveURL(/\/roadmap$/);
    for (const name of dept ? [unitName(target)] : [unitName(slots.primary), unitName(target)]) await expect(page.locator('[data-needs]').getByText(name, { exact: true })).toBeVisible();
    await page.locator('[data-roadmap-picker]').click();
    await page.locator('[data-picker="representative"]').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await noHorizontalScroll(page);

    // 6. 졸업 판정 확인: 옮긴 계획으로 홈 "언제 졸업"이 트랙 바꾸면?이 말한 연월과 같다(기준 계획 하나, T-1).
    // 결론에 연월이 없는 알려진 학생은 홈에 연월이 나오는지만 본다
    await page.goto('/');
    await ready(page);
    const home = await degreeIn(page, page.locator('[data-answer="when"]').getByRole('heading', { level: 1 }));
    if (planned) expect(home, `홈 예상 졸업(${home})이 트랙 바꾸면?의 졸업 시기(${planned})과 같아야 한다`).toBe(planned);

    // 7. 상담 공유 링크 만들기 → 다른 탭에서 열기
    // 상담 준비 카드는 V-2에서 상담 화면의 탭이 됐다(옛 주소 /consult/card는 이 탭으로 넘어간다, D-020)
    await openTop(page, '상담');
    await expect(page).toHaveURL(/\/consult$/);
    await openTab(page, '상담 카드');
    await expect(page).toHaveURL(/\/consult\?tab=consult-card$/);
    await ready(page);
    await page.getByRole('button', { name: /읽기 전용 링크·QR 만들기/ }).click();
    await page.getByRole('button', { name: '링크 만들기', exact: true }).click();
    const link = page.getByRole('textbox', { name: '링크 복사' });
    await expect(link).toHaveValue(/\/consult\/view#/);
    const url = await link.inputValue();
    const other = await context.newPage();
    await other.goto(url);
    await expect(other.getByRole('heading', { name: '공유받은 상담 카드' })).toBeVisible();
    // 불러오는 중에도 같은 제목이 보이므로(ShareView), 카드를 다 읽은 뒤에만 나오는 만료일 표시를 기다린다
    await expect(other.getByText(/에 만료$/)).toBeVisible();
    for (const bad of ['만료된 카드예요', '학생이 공유를 끈 카드예요', '카드를 읽을 수 없어요']) await expect(other.getByText(bad)).toHaveCount(0);
    await other.close();

    expect(errors, '페이지 오류가 없어야 한다').toEqual([]);
  });
}
