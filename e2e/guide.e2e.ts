// 사용 가이드(G-1): 장면 재생기가 모든 장을 끝까지 재생하는지, 장면이 가리키는 data-guide 대상이 실제 화면에 모두 있는지,
// 키보드(← → 스페이스)·움직임 줄이기에서 쓸 수 있는지. PC·휴대폰 두 크기에서 돈다(playwright.config.ts).
// ?rate=20은 시험용 빠르기(기다리는 시간만 줄인다. 동작과 대상 찾기는 그대로).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';
import { axe, noHorizontalScroll, openFooterLink, prepare, ready } from './helpers';

const DIR = join(process.cwd(), 'src/data/guide/scenes');
const CHAPTERS = readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(DIR, f), 'utf8')) as { id: string; title: string; steps: { id: string; caption: string }[] });

test.beforeEach(async ({ page }) => prepare(page));

test('장 9개를 처음부터 끝까지 자동 재생한다: 모든 단계를 지나고, 가리키는 대상이 실제 화면에 다 있다', async ({ page }) => {
  test.setTimeout(240_000);
  expect(CHAPTERS).toHaveLength(9);
  for (const c of CHAPTERS) {
    await page.goto(`/guide?c=${c.id}&auto=1&rate=20`);
    const player = page.locator(`[data-guide-player="${c.id}"]`);
    await expect(player, c.id).toHaveAttribute('data-status', 'done', { timeout: 30_000 });
    await expect(player, `${c.id}: 재생한 단계 수`).toHaveAttribute('data-played', String(c.steps.length));
    await expect(player, `${c.id}: 화면에 없는 대상`).toHaveAttribute('data-missing', '');
    // 마지막 단계의 자막이 보인다
    await expect(player.getByRole('status')).toHaveText(c.steps.at(-1)!.caption);
  }
});

test('재생 화면은 실제 화면 부품이고(영상·iframe 없음), 누를 수 없고 화면 낭독기에서 빠져 있다', async ({ page }) => {
  await page.goto('/guide?c=start&auto=1&rate=20');
  const player = page.locator('[data-guide-player="start"]');
  await expect(player).toHaveAttribute('data-status', 'done', { timeout: 30_000 });
  expect(await player.locator('video, iframe, img[src$=".gif"]').count()).toBe(0);
  const scene = player.locator('.hdh-guide-scroller');
  await expect(scene).toHaveAttribute('aria-hidden', 'true');
  expect(await scene.evaluate((el) => (el as HTMLElement).inert)).toBe(true);
  // 장면 안에는 실제 홈 화면(체험 학생 #song의 졸업 계획)이 그려져 있다
  await expect(scene.locator('[data-guide="home-plan"]')).toHaveCount(1);
  // 가이드를 봐도 주소와 체험 상태는 그대로(장면은 격리된 상태)
  await expect(page).toHaveURL(/\/guide\?c=start/);
  await noHorizontalScroll(page);
});

test('포스터 → 재생하기, 멈춤/재생, 이전/다음, 처음부터, 속도, 진행 막대', async ({ page }) => {
  await page.goto('/guide?c=roadmap');
  await ready(page);
  const player = page.locator('[data-guide-player="roadmap"]');
  await expect(player).toHaveAttribute('data-status', 'poster');
  await player.getByRole('button', { name: '재생하기' }).click();
  await expect(player).toHaveAttribute('data-status', 'playing');
  await player.getByRole('button', { name: '멈춤' }).click();
  await expect(player).toHaveAttribute('data-status', 'paused');
  await player.getByRole('button', { name: '다음 단계' }).click();
  await expect(player).toHaveAttribute('data-step', '2');
  await expect(player.getByRole('status')).toHaveText(CHAPTERS.find((c) => c.id === 'roadmap')!.steps[1].caption);
  await player.getByRole('button', { name: '이전 단계' }).click();
  await expect(player).toHaveAttribute('data-step', '1');
  await player.getByRole('button', { name: '3단계로 가기' }).click();
  await expect(player).toHaveAttribute('data-step', '3');
  await player.getByRole('button', { name: /^1× 재생 속도/ }).click();
  await expect(player.getByRole('button', { name: /^1\.5× 재생 속도/ })).toBeVisible();
  await player.getByRole('button', { name: '처음부터' }).click();
  await expect(player).toHaveAttribute('data-step', '1');
  await expect(player).toHaveAttribute('data-status', 'playing');
});

test('키보드: → 다음, ← 이전, 스페이스 멈춤/재생', async ({ page }) => {
  await page.goto('/guide?c=status&auto=1');
  const player = page.locator('[data-guide-player="status"]');
  await expect(player).toHaveAttribute('data-status', 'playing');
  await player.focus();
  await page.keyboard.press('Space');
  await expect(player).toHaveAttribute('data-status', 'paused');
  await page.keyboard.press('ArrowRight');
  await expect(player).toHaveAttribute('data-step', '2');
  await page.keyboard.press('ArrowRight');
  await expect(player).toHaveAttribute('data-step', '3');
  await page.keyboard.press('ArrowLeft');
  await expect(player).toHaveAttribute('data-step', '2');
  await page.keyboard.press('Space');
  await expect(player).toHaveAttribute('data-status', 'playing');
});

test('움직임 줄이기: 자동으로 넘기지 않고, 단계마다 마지막 모습을 바로 보여 준다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/guide?c=quick');
  await ready(page);
  const player = page.locator('[data-guide-player="quick"]');
  const steps = CHAPTERS.find((c) => c.id === 'quick')!.steps;
  await player.getByRole('button', { name: '단계 보기' }).click();
  // 재생·속도 버튼은 없다
  await expect(player.locator('[data-guide-toggle]')).toHaveCount(0);
  await expect(player.locator('[data-guide-speed]')).toHaveCount(0);
  await expect(player).toHaveAttribute('data-played', '1');
  // 기다려도 넘어가지 않는다
  await page.waitForTimeout(1500);
  await expect(player).toHaveAttribute('data-step', '1');
  for (let i = 2; i <= steps.length; i += 1) {
    await player.getByRole('button', { name: '다음 단계' }).click();
    await expect(player).toHaveAttribute('data-played', String(i));
    await expect(player.getByRole('status')).toHaveText(steps[i - 1].caption);
  }
  // 질문 3개에 답한 결과(실제 계산값)가 장면에 그려져 있다
  await expect(player.locator('.hdh-guide-scroller [data-guide="quick-result"]')).toHaveCount(1);
  await expect(player).toHaveAttribute('data-missing', '');
});

test('axe: 사용 가이드(재생 전·재생 뒤)', async ({ page }) => {
  await page.goto('/guide?c=start');
  await ready(page);
  expect(await axe(page), '재생 전').toEqual([]);
  await page.goto('/guide?c=start&auto=1&rate=20');
  await expect(page.locator('[data-guide-player="start"]')).toHaveAttribute('data-status', 'done', { timeout: 30_000 });
  expect(await axe(page), '재생 뒤').toEqual([]);
});

// ---------- G-2: 가이드 페이지와 "직접 해 보기" ----------

test('가이드 페이지: 제목, 재생 목록 카드 3장, 장 9개 목차. 도움 메뉴 맨 앞과 바닥에서 들어온다', async ({ page }) => {
  await page.goto('/#song');
  await ready(page);
  await openFooterLink(page, '사용 가이드');
  await expect(page).toHaveURL(/\/guide$/);
  await expect(page.getByRole('heading', { level: 1, name: 'HDH, 이렇게 쓰세요' })).toBeVisible();
  // AC-3: 머리 설명은 화면 낭독기용으로만 남았다
  await expect(page.locator('[data-guide-page] p.sr-only').first()).toHaveText('기능마다 1분, 누를 곳을 직접 보여 드려요');
  const cards = page.locator('[data-guide-playlist]');
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toContainText('처음이에요');
  await expect(cards.nth(0)).toContainText(/3장 · \d분/);
  await expect(cards.nth(1)).toContainText('졸업까지 뭐 남았는지 보고 싶어요');
  await expect(cards.nth(2)).toContainText('트랙 바꿀지 고민이에요');
  await expect(page.locator('[data-guide-chapter]')).toHaveCount(9);
  await noHorizontalScroll(page);
});

test('재생 목록 카드를 누르면 그 목록의 첫 장부터 재생하고, 끝나면 배운 것과 다음 장이 나온다. 본 장은 체크된다', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/guide?rate=20');
  await ready(page);
  await page.locator('[data-guide-playlist="change"]').click();
  const change = page.locator('[data-guide-player="change"]');
  await expect(change).toHaveAttribute('data-status', 'done', { timeout: 30_000 });
  const learned = page.locator('[data-guide-learned]');
  await expect(learned.getByText('이 장에서 배운 것')).toBeVisible();
  await expect(learned.getByRole('listitem')).toHaveCount(3);
  await expect(page.locator('[data-guide-chapter="change"]')).toHaveAttribute('data-seen', '');
  await expect(page.locator('[data-guide-progress]')).toHaveText('9장 가운데 1장 봤어요');
  // 다음 장은 목록 순서(트랙 바꾸면? → 질문 3개 → 상담 준비)
  await learned.getByRole('button', { name: /다음 장: 질문 3개로 졸업 계획 만들기/ }).click();
  const quick = page.locator('[data-guide-player="quick"]');
  await expect(quick).toHaveAttribute('data-status', 'done', { timeout: 30_000 });
  await expect(page.locator('[data-guide-progress]')).toHaveText('9장 가운데 2장 봤어요');
  // 새로 고쳐도 본 장은 남는다(브라우저 저장)
  await page.reload();
  await ready(page);
  await expect(page.locator('[data-guide-chapter="change"]')).toHaveAttribute('data-seen', '');
  await expect(page.locator('[data-guide-chapter="start"]')).not.toHaveAttribute('data-seen', '');
});

test('목차에서 장을 고르면 그 장의 포스터가 뜨고, 자막 자리에 장 소개가 보인다', async ({ page }) => {
  await page.goto('/guide');
  await ready(page);
  await page.locator('[data-guide-chapter="consult"]').click();
  await expect(page.locator('[data-guide-chapter-title]')).toHaveText('9장 상담 준비');
  const player = page.locator('[data-guide-player="consult"]');
  await expect(player).toHaveAttribute('data-status', 'poster');
  await expect(page.locator('[data-guide-chapter="consult"]')).toHaveAttribute('aria-current', 'true');
});

test('직접 해 보기(질문 3개): 실제 화면에서 밝힌 곳을 누르면 다음 단계로 가고, 끝까지 하면 본 장이 된다', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/#song/guide');
  await ready(page);
  await page.locator('[data-guide-chapter="quick"]').click();
  await page.locator('[data-guide-try]').click();
  const bubble = page.getByRole('dialog', { name: '직접 해 보기 안내' });
  await expect(bubble).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/plan\/quick$/);
  const steps = CHAPTERS.find((c) => c.id === 'quick')!.steps;
  // 질문 세 개: 밝힌 "다음"을 학생이 직접 누른다
  for (let i = 0; i < 3; i += 1) {
    await expect(bubble.getByText(`${i + 1} / ${steps.length}`)).toBeVisible();
    await expect(bubble.getByText(steps[i].caption)).toBeVisible();
    await expect(bubble.getByText('밝은 곳을 직접 눌러 보세요')).toBeVisible();
    await expect(page.locator('.hdh-tour-spot')).toBeVisible();
    await page.locator('main [data-guide="quick-next"]').click();
  }
  // 결과가 나왔다(실제 계산). 읽는 단계는 다음으로 넘긴다
  await expect(bubble.getByText(`4 / ${steps.length}`)).toBeVisible();
  await expect(page.locator('main [data-quick-result]')).toBeVisible();
  await bubble.getByRole('button', { name: '다음' }).click();
  await expect(bubble.getByText(`5 / ${steps.length}`)).toBeVisible();
  await bubble.getByRole('button', { name: '마치기' }).click();
  await expect(bubble).toHaveCount(0);
  await page.goto('/guide');
  await ready(page);
  await expect(page.locator('[data-guide-chapter="quick"]')).toHaveAttribute('data-seen', '');
});

test('직접 해 보기: 그만하기로 끝내고, 화면에 없는 대상은 건너뛴다', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/#song');
  await ready(page);
  await page.goto('/guide?c=quick');
  await ready(page);
  await page.locator('[data-guide-try]').click();
  const bubble = page.getByRole('dialog', { name: '직접 해 보기 안내' });
  await expect(bubble.getByText('1 / 5')).toBeVisible({ timeout: 20_000 });
  // 누르지 않고 건너뛰면 질문이 그대로라, 결과 단계(4)의 대상이 없다 → 기다렸다가 건너뛰고 끝난다
  await bubble.getByRole('button', { name: '건너뛰기' }).click();
  await bubble.getByRole('button', { name: '건너뛰기' }).click();
  await bubble.getByRole('button', { name: '건너뛰기' }).click();
  await expect(bubble).toHaveCount(0, { timeout: 20_000 });
  await expect(page).toHaveURL(/\/plan\/quick$/);
  // 다시 켜서 그만하기
  await page.goto('/guide?c=change');
  await ready(page);
  await page.locator('[data-guide-try]').click();
  await expect(bubble.getByText('1 / 4')).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('Escape');
  await expect(bubble).toHaveCount(0);
  await expect(page).toHaveURL(/\/change$/);
});
