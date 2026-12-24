// AC-1 겹침·가림: 주요 화면을 스크롤해 가며 ① 위에 붙는(sticky)·떠 있는(fixed) 요소끼리 사각형이 겹치지 않는지
// ② 머리가 불투명해 아래로 지나가는 글자가 메뉴와 섞여 보이지 않는지 ③ 떠 있는 것(맨 위로 버튼·알림·코치 말풍선·홈 화면에 추가 안내)이
// 화면 맨 위와 맨 아래에서 내용 버튼을 가리지 않는지 본다. PC·휴대폰 두 크기에서 돈다.
import { test, expect, type Page } from '@playwright/test';
import { DEMO_NOW, ready } from './helpers';

const SCREENS = ['/', '/roadmap', '/status', '/status?tab=requirements', '/navigate', '/change', '/activities', '/consult', '/todo', '/career', '/notices', '/compare', '/settings', '/help', '/how-to-use', '/roadmap/compare', '/whatif', '/lab', '/retake'];

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(DEMO_NOW);
  // 홈 화면에 추가 안내가 뜨는 조건(두 번째 방문)을 만들어 둔다: 예전에는 모든 화면 오른쪽 아래에 떠서 내용을 가렸다
  await page.addInitScript(() => {
    try {
      localStorage.setItem('hdh-intro-seen', '1');
      localStorage.setItem('hdh-where-first', '1');
      localStorage.setItem('hdh-visits-v1', JSON.stringify({ visits: 3, last: '2026-12-01', prev: '2026-11-30', dismissed: null }));
    } catch {
      // 저장이 막힌 브라우저
    }
  });
});

interface Box {
  name: string;
  position: string;
  x: number;
  y: number;
  w: number;
  h: number;
  path: number[];
}

/** 화면에 보이는 sticky·fixed 요소(전체를 덮는 막·대화상자·화면 밖·보이지 않는 것은 뺀다) */
async function pinned(page: Page): Promise<Box[]> {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const out: { name: string; position: string; x: number; y: number; w: number; h: number; path: number[] }[] = [];
    const pathOf = (el: Element): number[] => {
      const p: number[] = [];
      for (let e: Element | null = el; e && e.parentElement; e = e.parentElement) p.unshift([...e.parentElement.children].indexOf(e));
      return p;
    };
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      const cs = getComputedStyle(el);
      if (cs.position !== 'sticky' && cs.position !== 'fixed') continue;
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0 || cs.pointerEvents === 'none') continue;
      if (el.closest('[role="dialog"], [aria-hidden="true"]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
      // sticky 요소는 실제로 붙어 있을 때만 본다(제자리에 있을 때는 글 흐름 안이라 머리 밑으로 지나가는 보통 내용과 같다)
      if (cs.position === 'sticky') {
        const top = parseFloat(cs.top);
        if (Number.isNaN(top) || Math.abs(r.top - top) > 1) continue;
      }
      if (r.width >= vw && r.height >= vh) continue;
      out.push({ name: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${[...el.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}]`).join('')}`, position: cs.position, x: r.left, y: r.top, w: r.width, h: r.height, path: pathOf(el) });
    }
    return out;
  });
}

const nested = (a: Box, b: Box) => {
  const n = Math.min(a.path.length, b.path.length);
  return a.path.slice(0, n).join() === b.path.slice(0, n).join();
};
const overlapArea = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** 떠 있는 것(fixed, 머리 제외)이 내용(main) 안의 버튼·링크 가운데를 가리는 것 */
async function covered(page: Page, atBottom: boolean): Promise<string[]> {
  return page.evaluate((atBottom) => {
    const vh = window.innerHeight;
    const bad: string[] = [];
    const main = document.querySelector('main');
    if (!main) return bad;
    for (const el of main.querySelectorAll<HTMLElement>('button, a[href], [role="button"], input, select')) {
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.top < 0 || r.bottom > vh) continue;
      if (getComputedStyle(el).visibility === 'hidden') continue;
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!top || el.contains(top) || top.contains(el)) continue;
      let floating: HTMLElement | null = null;
      for (let e: Element | null = top; e; e = e.parentElement) if (getComputedStyle(e).position === 'fixed') floating = e as HTMLElement;
      // 열린 시트·대화상자와 그 바탕막(화면 전체)은 일부러 내용을 덮는 것이라 뺀다
      const fr = floating?.getBoundingClientRect();
      const modal = !!floating && (!!floating.closest('[role="dialog"]') || !!floating.querySelector('[role="dialog"]') || (fr!.width >= window.innerWidth && fr!.height >= vh));
      // 아래 고정 탭(AC-2)은 스크롤 중에는 내용 위를 지나간다. 더 내릴 수 없는 맨 아래에서만 가림으로 센다
      if (floating?.hasAttribute('data-bottom-tabs') && !atBottom) continue;
      if (floating && !modal && !floating.closest('header')) bad.push(`${(el.innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 30)} ← ${floating.tagName.toLowerCase()}${[...floating.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}]`).join('')}`);
    }
    return bad;
  }, atBottom);
}

test('붙는 요소·떠 있는 요소가 서로 겹치지 않고, 내용 버튼을 가리지 않는다(#song, 주요 화면)', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/#song');
  await ready(page);
  await expect(page.locator('[data-site-header]')).toBeVisible();
  const problems: string[] = [];
  for (const path of SCREENS) {
    if (path !== '/') await page.goto(path);
    // 화면이 그려지면 본다. 뒤에서 이어지는 요청(미리 받기)이 길어도 8초 넘게 기다리지 않는다
    await expect(page.locator('main').first()).toBeVisible();
    await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => {});
    // 주소로 열면 시트가 함께 열리는 화면(예: /career → 목표 시트)은 닫고 본다
    if ((await page.getByRole('dialog').count()) > 0) await page.keyboard.press('Escape');
    const height = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    const stops = [...new Set([0, 300, 700, 1400, Math.max(0, height)].filter((y) => y <= Math.max(0, height)))];
    for (const y of stops) {
      await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' as ScrollBehavior }), y);
      await page.waitForTimeout(150);
      const boxes = await pinned(page);
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          if (nested(boxes[i], boxes[j])) continue;
          const area = overlapArea(boxes[i], boxes[j]);
          if (area > 16) problems.push(`${path} @${y}: ${boxes[i].name} × ${boxes[j].name} (${Math.round(area)}px²)`);
        }
      // 맨 위와 맨 아래(더 내릴 수 없는 곳)에서는 떠 있는 것이 내용 버튼을 가리면 안 된다
      if (y === 0 || y === Math.max(0, height)) for (const c of await covered(page, y === Math.max(0, height))) problems.push(`${path} @${y}: 가림 ${c}`);
    }
    // 스크롤한 머리는 불투명: 아래로 지나가는 글자가 메뉴 글자와 섞여 보이지 않는다
    if (height > 200) {
      await page.evaluate(() => window.scrollTo({ top: 200, behavior: 'instant' as ScrollBehavior }));
      await page.waitForTimeout(350);
      const header = await page.locator('[data-site-header]').evaluate((el) => {
        const cs = getComputedStyle(el);
        return { bg: cs.backgroundColor, blur: cs.backdropFilter };
      });
      const alpha = header.bg.startsWith('rgba') || header.bg.includes('/') ? Number(header.bg.match(/[\d.]+(?=\)$)/)?.[0] ?? 1) : 1;
      if (alpha < 1) problems.push(`${path}: 머리 바탕이 반투명이에요(${header.bg})`);
    }
  }
  expect(problems, problems.join('\n')).toEqual([]);
});

test('"홈 화면에 추가"는 떠 있는 상자가 아니다: 홈 맨 아래 한 줄과 설정에만', async ({ page }) => {
  // 설치 제안(beforeinstallprompt)을 흉내 낸다
  await page.goto('/#song');
  await ready(page);
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt') as Event & { prompt?: () => Promise<void> };
    e.prompt = () => Promise.resolve();
    window.dispatchEvent(e);
  });
  const hint = page.locator('[data-install-hint]');
  await expect(hint).toBeVisible();
  // 글 흐름 안(떠 있지 않음), 홈의 다른 내용 뒤
  expect(await hint.evaluate((el) => getComputedStyle(el).position)).not.toBe('fixed');
  expect(await hint.evaluate((el) => !!el.closest('main'))).toBe(true);
  await hint.getByRole('button', { name: '닫기' }).click();
  await expect(hint).toHaveCount(0);
  // 다른 화면에는 뜨지 않는다
  await page.goto('/roadmap');
  await ready(page);
  await expect(page.locator('[data-install-hint]')).toHaveCount(0);
  // 설정에는 언제나 한 줄
  await page.goto('/settings');
  await ready(page);
  await expect(page.locator('[data-install-row]')).toContainText('홈 화면에 추가');
});
