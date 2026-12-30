// 기능 합치기·덜어내기(V-2, docs/feature-audit.md): 체험 학생 8명으로 메뉴의 모든 화면과 합친 화면의 옛 주소를 열어
// 오류·빈 화면이 없는지, 옛 주소가 품은 화면의 탭으로 가는지 본다. 화면 모양은 휴대폰에서도 같은 부품이라 PC에서만 돈다.
import { test, expect, type Page } from '@playwright/test';
import { isRetired, MERGED, MERGED_IDS as ALL_MERGED } from '../src/features/demo/screens';
import { siteMenu } from '../src/features/hub/siteMenu';
import { prepare } from './helpers';

/** 내린 기능(AN-4)의 옛 주소는 e2e/simplify-ia.e2e.ts가 본다 */
const MERGED_IDS = ALL_MERGED.filter((id) => !isRetired(id));
const STUDENTS = ['kim', 'park', 'lee', 'han', 'choi', 'song', 'oh', 'lim'] as const;
const NESTED: Record<string, string> = { 'plan-quick': '/plan/quick', 'help-features': '/help/features' };
const pathOf = (s: string) => NESTED[s] ?? (s === 'home' ? '/' : `/${s}`);
/** 메뉴(트랙제·학과 소속 둘 다)의 묶음 첫 화면과 하위 화면, 그리고 홈·알림함 */
const MENU = [...new Set(['home', ...[false, true].flatMap((d) => siteMenu(d).flatMap((g) => [g.hub, ...g.items.map((i) => i.screen)])), 'inbox'])];

test.beforeEach(async ({ page }) => prepare(page));
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, 'PC만(npm run judging이 휴대폰까지 본다)');

/** 화면이 그려졌고(제목 h1에 글자), 오류 경계·없는 화면·빈 본문이 아닌지 */
async function looksFine(page: Page, label: string, errors: string[]) {
  const main = page.locator('main').first();
  await expect(main.locator('h1').first(), label).toBeVisible({ timeout: 20_000 });
  await expect(main.locator('h1').first(), label).not.toHaveText(/^\s*$/);
  const text = (await main.innerText()).replace(/\s+/g, ' ');
  expect(text, label).not.toMatch(/화면을 그리지 못했어요|찾는 화면이 없어요/);
  expect(text.length, `${label}: 본문이 비었어요`).toBeGreaterThan(40);
  expect(text, label).not.toMatch(/(^|[^A-Za-z])(undefined|NaN|\[object Object\])(?![A-Za-z])/);
  expect(errors, label).toEqual([]);
}

for (const student of STUDENTS) {
  test(`${student}: 메뉴 화면 ${MENU.length}개와 옛 주소 ${MERGED_IDS.length}개`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
    await page.goto(`/#${student}/status`);
    await page.waitForFunction(() => location.pathname === '/status' && location.hash === '');
    for (const s of MENU) {
      await page.goto(pathOf(s));
      await looksFine(page, `${student} ${s}`, errors);
    }
    for (const id of MERGED_IDS) {
      const { screen, oldPath } = MERGED[id];
      await page.goto(oldPath);
      await expect(page, `${student} ${oldPath}`).toHaveURL(new RegExp(`/${screen}\\?tab=${id}$`));
      // AC-2: 탭 한 줄(더 보기 포함)에 있는 화면이면 그 탭이 지금 화면으로 표시된다. 화면 안에서 여는 것(대학원 = 목표 시트의 탭)은 탭 줄에 없다
      const here = page.getByRole('navigation', { name: '이 화면의 탭' }).locator(`a[href="/${screen}?tab=${id}"]`);
      if ((await here.count()) > 0) await expect(here.first()).toHaveAttribute('aria-current', 'page');
      await looksFine(page, `${student} ${oldPath}`, errors);
    }
  });
}

test('옛 바로가기(#kim/requirements)와 검색어 붙은 옛 주소도 새 자리로', async ({ page }) => {
  test.setTimeout(120_000);
  for (const id of MERGED_IDS) {
    await page.goto(`/#kim/${id}`);
    await expect(page, id).toHaveURL(new RegExp(`/${MERGED[id].screen}\\?tab=${id}$`));
    await expect(page.locator('main h1').first(), id).toBeVisible({ timeout: 20_000 });
  }
  // 옛 질문으로 찾기 주소(검색어 포함) → 상담 › 물어보기, 검색어가 그대로 들어간다
  await page.goto('/questions?q=' + encodeURIComponent('휴학'));
  await expect(page).toHaveURL(/\/consult\?.*tab=questions/);
  await expect(page.locator('#ask-input')).toHaveValue('휴학');
});

test('탭을 누르면 주소가 바뀌고 뒤로 가기로 앞 탭에 돌아온다', async ({ page }) => {
  await page.goto('/#kim/status');
  await page.waitForFunction(() => location.pathname === '/status' && location.hash === '');
  const tabs = page.getByRole('navigation', { name: '이 화면의 탭' });
  // 졸업요건 첫 화면에는 탭이 없다(아래 접힌 칸에서 간다). 간 화면에는 돌아올 탭이 있다
  await expect(tabs).toHaveCount(0);
  await page.goto('/navigate');
  await tabs.getByRole('link', { name: '재수강' }).click();
  await expect(page).toHaveURL(/\/retake$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/navigate$/);
  await expect(tabs.getByRole('link', { name: '졸업 내비' })).toHaveAttribute('aria-current', 'page');
  await tabs.getByRole('link', { name: '졸업요건' }).click();
  await expect(page).toHaveURL(/\/status/);
  await expect(tabs).toHaveCount(0);
});

test('개발용 디자인 갤러리는 배포 빌드에서 열리지 않는다', async ({ page }) => {
  await page.goto('/design-gallery');
  await expect(page.getByText('찾는 화면이 없어요')).toBeVisible({ timeout: 20_000 });
});
