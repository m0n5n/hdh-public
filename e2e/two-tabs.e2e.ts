// 같은 브라우저에 탭 두 개: 먼저 연 탭이 나중 탭에서 저장한 것을 덮거나, 지운 것을 되살리지 않는지 본다(src/features/app/otherTabs.ts).
import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { addFirstCourse, prepare, ready } from './helpers';

const TRANSCRIPT = readFileSync('tests/transcript/song-tab.txt', 'utf8');
const saved = (page: Page) =>
  page.evaluate(() => {
    const v = JSON.parse(localStorage.getItem('hdh-demo-v1') ?? '{}') as { roadmaps?: Record<string, { title: string }[]>; session?: { studentId: string } };
    return { mine: (v.roadmaps?.me ?? []).length, kim: (v.roadmaps?.kim ?? []).length, seen: v.session?.studentId ?? null, me: localStorage.getItem('hdh-me-v1') !== null };
  });
const move = (page: Page, path: string) =>
  page.evaluate((p) => {
    const a = [...document.querySelectorAll<HTMLAnchorElement>('a[href]')].find((x) => new URL(x.href).pathname === p);
    if (!a) throw new Error(`${p}로 가는 링크가 없어요`);
    a.click();
  }, path);

/** 다른 탭이 저장했다는 알림을 세어 둔다. 알림이 온 뒤에 누르게 기다린다(사람은 알림보다 빨리 탭을 옮겨 누를 수 없다) */
const listen = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { heard: (string | null)[] };
    w.heard = [];
    window.addEventListener('storage', (e) => w.heard.push(e.key));
  });
const heard = (page: Page) => page.evaluate(() => (window as unknown as { heard: (string | null)[] }).heard.join(' '));

/** 성적표를 붙여 넣어 내 정보로 들어간다 */
async function enterMine(page: Page) {
  await page.goto('/input');
  await ready(page);
  await page.getByLabel('입학년도').selectOption({ label: '2021학번(2021 입학)' });
  await page.getByLabel('소속 학부·학과').selectOption({ label: '사회과학부' });
  const next = page.getByRole('button', { name: '다음', exact: true });
  await next.click();
  await page.locator('textarea').fill(TRANSCRIPT);
  await page.getByRole('button', { name: '내용 인식하기' }).click();
  // 예시 성적표의 학번은 가린 값(00)이라, 위에서 고른 학번을 쓴다
  await page.getByRole('button', { name: '아니에요, 고칠게요' }).click();
  await expect(page.getByLabel('입학년도')).toBeVisible();
  await next.click();
  await next.click();
  await next.click();
  await page.getByRole('button', { name: '다 했어요' }).click();
  await expect.poll(async () => (await saved(page)).me).toBe(true);
}

test('먼저 연 탭에서 화면만 옮겨도 나중 탭에서 넣은 내 정보가 그대로다', async ({ page, context }) => {
  await prepare(page);
  await page.goto('/#kim');
  await ready(page);
  await listen(page);
  const mine = await context.newPage();
  await prepare(mine);
  await enterMine(mine);
  await expect.poll(() => saved(mine)).toMatchObject({ mine: 1, seen: 'me' });
  await expect.poll(() => heard(page)).toMatch(/hdh-me-v1.* hdh-demo-v1/);

  await move(page, '/status');
  await expect(page).toHaveURL(/\/status(\?|$)/);
  await ready(page);
  expect(await saved(page)).toMatchObject({ mine: 1, seen: 'me', me: true });

  // 새로 고쳐도 탭마다 보던 학생 그대로
  await mine.goto('/status');
  await ready(mine);
  await expect(mine.getByRole('banner').getByText('김상상')).toHaveCount(0);
  await page.reload();
  await ready(page);
  await expect(page.getByRole('banner').getByText('김상상').first()).toBeAttached();
});

test('두 탭에서 번갈아 로드맵을 고쳐도 둘 다 남는다', async ({ page, context }) => {
  const codes = (p: Page) =>
    p.evaluate(() => {
      const v = JSON.parse(localStorage.getItem('hdh-demo-v1') ?? '{}') as { roadmaps?: Record<string, { terms: { items: { code?: string }[] }[] }[]> };
      return (v.roadmaps?.kim?.[0]?.terms ?? []).flatMap((t) => t.items.flatMap((i) => (i.code ? [i.code] : [])));
    });
  await prepare(page);
  await page.goto('/#kim/roadmap');
  await ready(page);
  const other = await context.newPage();
  await prepare(other);
  await other.goto('/roadmap');
  await ready(other);

  await listen(page);
  await other.bringToFront();
  await addFirstCourse(other);
  await expect.poll(async () => (await codes(other)).length).toBeGreaterThan(0);
  const first = await codes(other);
  await expect.poll(() => heard(page)).toContain('hdh-demo-v1');
  await page.bringToFront();
  await addFirstCourse(page);
  await expect.poll(async () => (await codes(page)).length).toBe(first.length + 1);
  const both = await codes(page);
  for (const c of first) expect(both, `나중 탭에서 넣은 ${c}`).toContain(c);
});

test('한 탭에서 모두 지우면 다른 탭이 되살리지 않는다', async ({ page, context }) => {
  await prepare(page);
  await enterMine(page);
  await page.goto('/status');
  await ready(page);
  const other = await context.newPage();
  await prepare(other);
  await other.goto('/my-data');
  await ready(other);
  await listen(page);
  await other.getByRole('button', { name: '모두 지우기' }).click();
  await other.getByRole('button', { name: '네, 지울게요' }).click();
  await other.getByRole('button', { name: '지우기 확정' }).click();
  await expect.poll(async () => (await saved(other)).me).toBe(false);
  await expect.poll(() => heard(page)).toContain('hdh-me-v1');

  await page.bringToFront();
  await move(page, '/about');
  await expect(page).toHaveURL(/\/about$/);
  await ready(page);
  expect(await saved(page)).toMatchObject({ mine: 0, me: false });
  expect((await saved(page)).seen).not.toBe('me');
});
