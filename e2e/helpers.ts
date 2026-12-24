// 끝-끝 테스트 공통: 첫 방문 로고·투어를 건너뛰고, 가로 스크롤이 없는지와 접근성(axe-core) 위반을 본다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';

const AXE = readFileSync(join(process.cwd(), 'node_modules/axe-core/axe.min.js'), 'utf8');

/** 시연 날(경진대회 2027-01-11 14:00 한국 시각). 할 일 · 마감 · 시기별 안내가 돌린 날에 따라 달라지지 않게 화면의 시각을 여기에 맞춘다(AN-1). 다른 날을 보는 시험은 prepare 뒤에 다시 정한다 */
export const DEMO_NOW = new Date('2027-01-11T14:00:00+09:00');

export async function prepare(page: Page) {
  await page.clock.setFixedTime(DEMO_NOW);
  await page.addInitScript(() => {
    try {
      if (!localStorage.getItem('hdh-intro-seen')) localStorage.setItem('hdh-intro-seen', '1');
      // 홈 화면에 추가 안내는 테스트에서 보지 않는다
      localStorage.setItem('hdh-install-hint', '1');
      // 체험 학생을 고른 직후의 "어디부터 볼까요?" 시트(G-3)는 e2e/guide-entry.e2e.ts에서만 본다
      localStorage.setItem('hdh-where-first', '1');
    } catch {
      // 저장이 막힌 브라우저
    }
  });
}

/** 화면이 그려질 때까지(뼈대가 사라지고 main이 보일 때까지) */
export async function ready(page: Page) {
  await expect(page.locator('main').first()).toBeVisible();
  // networkidle은 열린 요청이 0개여도 가끔 끝내 오지 않는다(여러 탭을 한꺼번에 열 때, main에서도 재현. 작업결과 AF-1 "CI e2e").
  // 그래서 기다림에 한도를 둔다(e2e/overlap.e2e.ts와 같은 방식). 값 확인은 뒤의 expect가 스스로 기다린다
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
}

export async function noHorizontalScroll(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, '가로 스크롤이 생기면 안 돼요').toBeLessThanOrEqual(0);
}

export interface AxeViolation {
  id: string;
  impact: string | null;
  help: string;
  nodes: { target: string[] }[];
}

/** axe-core로 지금 화면을 검사해 위반 목록을 돌려준다(WCAG 2.x A·AA 규칙) */
export async function axe(page: Page): Promise<AxeViolation[]> {
  // 나타나기·숫자 올라가기 같은 움직임(D-014)이 끝난 뒤에 검사한다. 느린 기기(CI)에서는 반투명한 중간 상태를 대비 위반으로 잡는다
  await page.evaluate(() => {
    const finite = document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity));
    const done = Promise.all(finite.map((a) => a.finished.catch(() => undefined)));
    return Promise.race([done, new Promise((r) => setTimeout(r, 5000))]);
  });
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    const w = window as unknown as { axe: { run: (ctx: Document, opts: object) => Promise<{ violations: AxeViolation[] }> } };
    const r = await w.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, resultTypes: ['violations'] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map((n) => ({ target: n.target })) }));
  });
}

/** 바닥(큰 바닥의 링크 단)의 링크로 간다. 메뉴에서 내린 화면(기능 한눈에 등)은 여기로 간다(G-1) */
export async function openFooterLink(page: Page, item: string) {
  const nav = page.getByRole('navigation', { name: '사이트 정보' });
  // D-026: 휴대폰에서는 바닥 링크가 접는 목록이다. 접힌 묶음을 모두 편 뒤에 누른다(PC는 묶음 단추가 보이지 않는다)
  // 하나를 펴면 "접힌 묶음" 목록이 줄어들므로, 남은 것이 없을 때까지 첫 번째를 누른다
  const closed = nav.getByRole('button', { expanded: false });
  for (let i = 0; i < 8 && (await closed.count()) > 0 && (await closed.first().isVisible()); i++) await closed.first().click();
  await nav.getByRole('link', { name: item, exact: true }).click();
}

/** 위 메뉴 다섯(AC-2)으로 간다: PC(1024px 이상)는 머리의 한 줄, 휴대폰은 아래 고정 탭 */
export async function openTop(page: Page, name: '홈' | '로드맵' | '졸업요건' | '비교과' | '상담') {
  const width = page.viewportSize()?.width ?? 1440;
  const nav = page.getByRole('navigation', { name: width >= 1024 ? '주요 메뉴' : '주요 메뉴(아래)', exact: true });
  await nav.getByRole('link', { name, exact: true }).click();
  await expect(nav.getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', /page|true/);
}

/** AK-1: 탭에서 카드 화면으로 옮긴 기능(카드 이름 → 그 카드가 있는 탭). 더 보기의 기능은 ☰ › 더 보기에서 */
const CARD_TAB: Record<string, string> = {
  '트랙 바꾸면?': '비교하기',
  '전공 바꾸면?': '비교하기',
  '선배 로드맵': '비교하기',
  '트랙 조합': '비교하기',
  '전공 설계': '비교하기',
  '질문 3개로 계획 만들기': '비교하기',
  '졸업 내비': '만약에',
  '휴학 타임머신': '만약에',
};

/** 화면 안 탭 한 줄(AC-2 → AK-1)에서 고른다. 탭에 없으면 카드 화면(비교하기 · 만약에)나 더 보기의 카드에서 찾는다 */
export async function openTab(page: Page, name: string) {
  const nav = page.getByRole('navigation', { name: '이 화면의 탭' });
  const tab = nav.locator('[data-way-tab]').filter({ hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) });
  if ((await tab.count()) > 0) return tab.first().click();
  if (CARD_TAB[name]) await nav.locator('[data-way-tab]').filter({ hasText: CARD_TAB[name] }).click();
  else await openMenuItem(page, '더 보기');
  await page.locator('[data-card-item]').filter({ hasText: name }).first().click();
}

/** 전체 메뉴(☰)에서 간다: 위 메뉴 다섯과 "더 보기" 묶음의 화면 */
export async function openMenuItem(page: Page, item: string) {
  await page.getByRole('button', { name: '전체 메뉴 열기' }).click();
  const dialog = page.getByRole('dialog', { name: '전체 메뉴' });
  await dialog.locator('[data-menu-item]').filter({ has: page.getByText(item, { exact: true }) }).first().click();
  await expect(dialog).toHaveCount(0);
}

/** 체험 시작(/login, AK-2)에서 가상 학생을 고른다: 카드 3장(1학년 · 재학생 · 복학생)에 없으면 "다른 학생 보기"를 펴고 고른다 */
export async function pickStudent(page: Page, id: string) {
  const target = page.locator(`main [data-guide="pick-${id}"]`);
  if (!(await target.isVisible())) await page.locator('[data-trial-others] summary').click();
  await target.click();
}

/** 체험 시작의 "다른 학생 보기"를 편다(운영자 · 상담 교수 체험이 그 안에 있다) */
export async function openOtherStudents(page: Page) {
  const others = page.locator('[data-trial-others]');
  if ((await others.getAttribute('open')) === null) await others.locator('summary').click();
}

/** 짜는 보드(AM-2)의 옮길 수 있는 칸. 휴대폰은 고른 학년만 보이지만 모든 학년의 칸이 문서에 있다 */
export const boardCells = (page: Page) => page.locator('[data-roadmap-board] button[data-pick]');

/** 휴대폰이면 그 학기가 있는 학년 탭을 고른다(PC는 한 판에 다 보인다) */
export async function showTerm(page: Page, term: number) {
  const box = page.locator(`[data-board-term="${term}"]`);
  await expect(box).toBeAttached();
  if (!(await box.isVisible())) await page.locator(`[data-year-tab="${await box.evaluate((el) => el.closest('[data-board-year]')!.getAttribute('data-board-year'))}"]`).click();
  await expect(box).toBeVisible();
  return box;
}

/** 로드맵 ⋯ › 과목 넣기 › 첫 과목. 넣으면 시트가 닫히고 보드의 칸이 하나 늘어난다 */
export async function addFirstCourse(page: Page) {
  await page.getByRole('button', { name: '더보기', exact: true }).click();
  await page.locator('[data-menu="add"]').click();
  await page.getByTestId('course-option').first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}
