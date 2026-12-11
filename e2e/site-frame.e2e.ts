// 화면 틀(D-017 → AC-2 길 안내는 두 겹): 모든 화면에 머리·바닥·본문 바로 가기, 위 메뉴 다섯(PC 머리 한 줄 · 휴대폰 아래 고정 탭), 화면 안 탭 한 줄, ☰ 전체 메뉴.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';
import { noHorizontalScroll, openTab, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

/** 학생 화면 전부(운영자·교수·공유 카드 보기 빼고). 합친 화면(V-2)은 옛 이름 바로가기로 열면 품은 화면의 탭으로 간다 */
const PATHS = ['', 'plan', 'roadmap', 'change', 'timemachine', 'navigate', 'compare', 'explore', 'shared', 'career', 'roadmaps', 'check', 'status', 'liberal-bingo', 'diploma-preview', 'requirements', 'calendar', 'todo', 'act', 'activities', 'notices', 'overseas', 'grad', 'help', 'consult', 'consult-card', 'questions', 'glossary', 'sources', 'community', 'portfolio', 'wrapped', 'settings', 'my-data', 'privacy', 'changes', 'inbox', 'plan/quick'];

test('모든 화면에 머리(banner)·바닥(contentinfo)·본문 바로 가기가 있고, 아래 고정 막대는 휴대폰의 탭 다섯 하나뿐이다', async ({ page, viewport }) => {
  test.setTimeout(240_000);
  const mobile = (viewport?.width ?? 0) < 1024;
  for (const p of PATHS) {
    await page.goto(`/#kim${p ? `/${p}` : ''}`);
    await ready(page);
    await expect(page.getByRole('banner'), p).toHaveCount(1);
    await expect(page.getByRole('contentinfo'), p).toHaveCount(1);
    await expect(page.getByRole('contentinfo').getByText('참고용 · 최종 확인은 학사 안내에서'), p).toBeVisible();
    await expect(page.getByRole('link', { name: '본문 바로 가기' }), p).toHaveCount(1);
    // 화면 아래에 붙어 있는 nav: PC는 없고, 휴대폰은 탭 다섯(홈 · 로드맵 · 졸업요건 · 비교과 · 상담) 하나
    const bottom = await page.evaluate(() =>
      Array.from(document.querySelectorAll('nav'))
        .filter((n) => {
          const cs = getComputedStyle(n);
          const r = n.getBoundingClientRect();
          return cs.position === 'fixed' && r.height > 0 && Math.abs(r.bottom - window.innerHeight) < 2;
        })
        .map((n) => Array.from(n.querySelectorAll('a')).map((a) => a.textContent?.trim())),
    );
    expect(bottom, `${p}: 아래 고정 막대`).toEqual(mobile ? [['홈', '로드맵', '졸업요건', '비교과', '상담']] : []);
    // 경로(홈 › 묶음 › 화면)는 없다. 길은 위 메뉴와 탭 두 겹뿐
    await expect(page.getByRole('navigation', { name: '지금 위치' }), p).toHaveCount(0);
    // 탭 한 줄은 많아야 하나, 늘 보이는 탭은 3개까지 + 더 보기
    const tabs = page.locator('[data-way-tabs]');
    expect(await tabs.count(), `${p}: 탭 줄`).toBeLessThanOrEqual(1);
    expect(await tabs.locator('[data-way-tab]').count(), `${p}: 탭 수`).toBeLessThanOrEqual(3);
  }
});

test('깊은 화면에는 탭 대신 "돌아가기" 하나: 지나온 화면이 없으면 홈으로', async ({ page }) => {
  await page.goto('/#kim/sources');
  await ready(page);
  await page.waitForFunction(() => location.pathname === '/sources' && location.hash === '');
  await expect(page.locator('[data-way-tabs]')).toHaveCount(0);
  await page.locator('main [data-back]').click();
  await expect(page).toHaveURL(/\/$/);
  // 위 메뉴의 화면에는 돌아가기가 없다
  await page.goto('/#kim/status');
  await ready(page);
  await expect(page.locator('main [data-back]')).toHaveCount(0);
});

test('화면 안 탭 한 줄: 졸업요건 / 이수 현황 / 졸업 내비 / 더 보기, 더 보기 안의 화면에 가면 그 이름이 단추에', async ({ page }) => {
  await page.goto('/#kim/status');
  await ready(page);
  const nav = page.getByRole('navigation', { name: '이 화면의 탭' });
  await expect(nav.locator('[data-way-tab]')).toHaveText(['졸업요건', '이수 현황', '졸업 내비']);
  await expect(nav.getByRole('link', { name: '이수 현황', exact: true })).toHaveAttribute('aria-current', /page|true/);
  await nav.getByRole('link', { name: '졸업 내비', exact: true }).click();
  await expect(page).toHaveURL(/\/navigate$/);
  const more = nav.locator('[data-way-more]');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await openTab(page, '교양 빙고');
  await expect(page).toHaveURL(/liberal-bingo/);
  await expect(page.getByRole('navigation', { name: '이 화면의 탭' }).locator('[data-way-more]')).toContainText('교양 빙고');
  await noHorizontalScroll(page);
});

test.describe('PC 위 메뉴', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, 'PC만');

  test('바로 가는 다섯(펼침 없음), 지금 화면에 밑줄(aria-current). 맨 위 얇은 띠는 없다', async ({ page }) => {
    await page.goto('/#kim');
    await ready(page);
    await page.waitForFunction(() => location.pathname === '/' && location.hash === '');
    const nav = page.getByRole('navigation', { name: '주요 메뉴', exact: true });
    await expect(nav.getByRole('link')).toHaveText(['홈', '로드맵', '졸업요건', '비교과', '상담']);
    await expect(nav.getByRole('button')).toHaveCount(0);
    await expect(nav.getByRole('link', { name: '홈', exact: true })).toHaveAttribute('aria-current', /page|true/);
    await nav.getByRole('link', { name: '졸업요건', exact: true }).click();
    await expect(page).toHaveURL(/\/status\?tab=requirements$/);
    await expect(nav.getByRole('link', { name: '졸업요건', exact: true })).toHaveAttribute('aria-current', /page|true/);
    // 그 아래 화면(만약에 비교함)에서도 로드맵에 밑줄
    await page.goto('/#kim/compare');
    await ready(page);
    await expect(nav.getByRole('link', { name: '로드맵', exact: true })).toHaveAttribute('aria-current', /page|true/);
    await expect(page.locator('[data-utility-bar]')).toHaveCount(0);
  });

  test('오른쪽: 검색 · 알림 · ?(가이드) · 학생 칩(내 데이터 · 설정 · 나가기)', async ({ page }) => {
    await page.goto('/#kim');
    await ready(page);
    const banner = page.getByRole('banner');
    await banner.locator('[data-guide-link]').click();
    await expect(page).toHaveURL(/\/guide$/);
    const chip = banner.locator('[data-student-chip] button').first();
    await chip.click();
    await expect(chip).toHaveAttribute('aria-expanded', 'true');
    for (const name of ['내 데이터', '설정']) await expect(banner.locator('[data-student-chip]').getByRole('link', { name, exact: true })).toBeVisible();
    await banner.locator('[data-student-chip]').getByRole('link', { name: '설정', exact: true }).click();
    await expect(page).toHaveURL(/\/settings$/);
  });

  test('키보드: Tab으로 위 메뉴를 차례로 지나고 Enter로 간다', async ({ page }) => {
    await page.goto('/#kim/sources');
    await ready(page);
    await page.waitForFunction(() => location.pathname === '/sources' && location.hash === '');
    const nav = page.getByRole('navigation', { name: '주요 메뉴', exact: true });
    await nav.getByRole('link', { name: '홈', exact: true }).focus();
    await page.keyboard.press('Tab');
    await expect(nav.getByRole('link', { name: '로드맵', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/roadmap$/);
  });
});

test.describe('☰ 전체 메뉴', () => {
  test('열면 맨 위 검색, 위 메뉴 다섯, "더 보기" 묶음 3개 이하(화면마다 한 줄 설명). Esc로 닫으면 ☰로 포커스', async ({ page }) => {
    await page.goto('/#kim/status');
    await ready(page);
    const open = page.getByRole('button', { name: '전체 메뉴 열기' });
    await open.click();
    const dialog = page.getByRole('dialog', { name: '전체 메뉴' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: '전체 메뉴 닫기' })).toBeFocused();
    await expect(dialog.locator('[data-menu-search]')).toBeVisible();
    const groups = dialog.locator('[data-menu-group]');
    expect(await groups.count()).toBeLessThanOrEqual(3);
    expect(await groups.count()).toBeGreaterThan(0);
    // 줄마다 이름 + 한 줄 설명
    const items = dialog.locator('[data-menu-item]');
    const n = await items.count();
    expect(n).toBeGreaterThan(10);
    for (let i = 0; i < n; i++) expect((await items.nth(i).locator('span').count()), `줄 ${i}`).toBeGreaterThanOrEqual(2);
    // 지금 화면(이수 현황)이 속한 위 메뉴(졸업요건) 강조
    await expect(dialog.locator('[data-menu-top] [data-menu-item][aria-current]')).toContainText('졸업요건');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(open).toBeFocused();
  });

  test('고르면 그 화면으로 가고 메뉴가 닫힌다. 맨 위 검색을 누르면 통합 검색', async ({ page }) => {
    await page.goto('/#kim');
    await ready(page);
    await page.getByRole('button', { name: '전체 메뉴 열기' }).click();
    const dialog = page.getByRole('dialog', { name: '전체 메뉴' });
    await dialog.locator('[data-menu-item]').filter({ hasText: '공지' }).first().click();
    await expect(page).toHaveURL(/\/notices$/);
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: '이 화면의 탭' }).getByRole('link', { name: '공지', exact: true })).toHaveAttribute('aria-current', /page|true/);
    await page.getByRole('button', { name: '전체 메뉴 열기' }).click();
    await dialog.locator('[data-menu-search]').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: '통합 검색' })).toBeVisible();
  });

  test('휴대폰: 머리 한 줄 메뉴는 숨고 아래 탭 다섯이 같은 일을 한다. 본문 끝이 탭에 가리지 않는다', async ({ page, viewport }) => {
    test.skip((viewport?.width ?? 0) >= 1024, '휴대폰만');
    await page.goto('/#kim/status');
    await ready(page);
    await expect(page.getByRole('navigation', { name: '주요 메뉴', exact: true })).toBeHidden();
    const tabs = page.getByRole('navigation', { name: '주요 메뉴(아래)' });
    await expect(tabs.getByRole('link', { name: '졸업요건', exact: true })).toHaveAttribute('aria-current', /page|true/);
    await tabs.getByRole('link', { name: '비교과', exact: true }).click();
    await expect(page).toHaveURL(/\/activities$/);
    // 맨 아래까지 내리면 바닥의 마지막 줄이 탭 위에 보인다
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const gap = await page.evaluate(() => {
      const foot = document.querySelector('footer')!.getBoundingClientRect();
      const bar = document.querySelector('[data-bottom-tabs]')!.getBoundingClientRect();
      return bar.top - foot.bottom;
    });
    expect(gap, '바닥이 탭에 가려요').toBeGreaterThanOrEqual(-1);
  });
});

// 시연 투어는 가이드의 코치와 한 벌이다(G-2): 가이드 1장 + 3장 + 5장의 단계를 실제 화면에서 차례로 밝힌다
test('가이드 투어(?tour=1): 단계마다 밝힐 부분이 머리(64px) 아래 화면 안에 보이고, 안내 상자가 화면 안에 있다', async ({ page }) => {
  test.setTimeout(180_000);
  const scenes = join(process.cwd(), 'src/data/guide/scenes');
  // RM-3: 가운데 장이 진로 로드맵(목표 → 지도 → 진단)으로 바뀌었다
  const steps = ['start', 'roadmap', 'change'].flatMap((id) => (JSON.parse(readFileSync(join(scenes, `${id}.json`), 'utf8')) as { steps: { id: string; caption: string }[] }).steps.map((s) => ({ id: `${id}:${s.id}`, caption: s.caption })));
  await page.goto('/?tour=1');
  const bubble = page.getByRole('dialog', { name: '시연 안내' });
  await expect(bubble).toBeVisible({ timeout: 20_000 });
  // 심사 3분 흐름: 체험 학생 고르기 → 홈(내 졸업 계획) → 진로 로드맵(목표 → 지도 → 진단) → 트랙 바꾸면?
  const paths: string[] = [];
  for (let i = 0; i < steps.length; i++) {
    await expect(bubble.getByText(`${i + 1} / ${steps.length}`), steps[i].id).toBeVisible({ timeout: 20_000 });
    await expect(bubble.getByText(steps[i].caption), steps[i].id).toBeVisible();
    // 밝힌 부분이 실제로 잡힌다(대상을 못 찾아 건너뛰지 않는다)
    await expect(page.locator('.hdh-tour-spot'), steps[i].id).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(700);
    const box = await page.evaluate(() => {
      const spot = document.querySelector('.hdh-tour-spot') as HTMLElement | null;
      const header = document.querySelector('[data-site-header]')!.getBoundingClientRect();
      const b = document.querySelector('[role="dialog"][aria-label="시연 안내"]')!.getBoundingClientRect();
      const r = spot?.getBoundingClientRect();
      return { spotTop: r ? r.top : null, header: header.bottom, bubbleTop: b.top, bubbleBottom: b.bottom, vh: window.innerHeight };
    });
    // 밝힌 부분의 위 끝은 머리 아래(여백 8px 안쪽 허용), 안내 상자는 화면 안. 머리 메뉴를 밝히는 단계는 머리 자체라 뺀다
    if (box.spotTop !== null && steps[i].id !== 'start:menu') expect(box.spotTop, steps[i].id).toBeGreaterThanOrEqual(box.header - 12);
    expect(box.bubbleTop, steps[i].id).toBeGreaterThanOrEqual(0);
    expect(box.bubbleBottom, steps[i].id).toBeLessThanOrEqual(box.vh);
    paths.push(new URL(page.url()).pathname);
    await page.keyboard.press('ArrowRight');
  }
  expect([...new Set(paths)]).toEqual(['/login', '/', '/roadmap', '/change']);
  // 마지막 단계 뒤에는 안내가 닫히고 트랙 바꾸면? 화면에 그대로 머문다
  await expect(bubble).toHaveCount(0);
  await expect(page).toHaveURL(/\/change$/);
});

// D-023 대학 사이트식 기본 구성 → AC-2: 맨 위 바로가기 줄은 로그인 전에만. 로그인 뒤에는 그 링크가 바닥과 전체 메뉴에 있다
test.describe('바로가기 줄 · 관련 사이트 · 맨 위로', () => {
  test('로그인 뒤: 바로가기 줄은 없고, 그 링크(서비스 소개 · 자료 신뢰 · 업데이트 노트)는 전체 메뉴와 바닥에', async ({ page }) => {
    await prepare(page);
    await page.goto('/#song');
    await ready(page);
    await expect(page.locator('[data-utility-bar]')).toHaveCount(0);
    await page.getByRole('button', { name: '전체 메뉴 열기' }).click();
    const dialog = page.getByRole('dialog', { name: '전체 메뉴' });
    for (const name of ['서비스 소개', '자료 신뢰', '업데이트 노트']) await expect(dialog.locator('[data-menu-item]').filter({ hasText: name }).first()).toBeVisible();
    await page.keyboard.press('Escape');
    const related = page.locator('[data-related-sites] ul a');
    await expect(related).toHaveCount(3);
    for (const a of await related.all()) {
      await expect(a).toHaveAttribute('target', '_blank');
      expect(await a.getAttribute('href')).toMatch(/^https:\/\/(www|info|hsportal)\.hansung\.ac\.kr\//);
    }
    await noHorizontalScroll(page);
  });

  test('맨 위로: 내려가면 나타나고 누르면 맨 위로', async ({ page }) => {
    await prepare(page);
    await page.goto('/');
    await ready(page);
    await expect(page.locator('[data-top-button]')).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, 2000));
    const top = page.getByRole('button', { name: '맨 위로' });
    await expect(top).toBeVisible();
    await top.click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(50);
  });
});
