// 영어 · 베트남어로 보기(D-091)
import { expect, test } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

test('첫 화면에서 언어를 고르면 바로 바뀌고, 다시 열어도 그대로이며, 한국어로 되돌아온다', async ({ page }) => {
  await prepare(page, { simple: true });
  await page.goto('/');
  await ready(page);
  const select = page.locator('header [data-language]');
  await expect(select).toHaveValue('ko');
  await expect(page.locator('[data-language-note]')).toHaveCount(0);
  await select.selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('main').getByRole('link', { name: 'Build my roadmap' }).first()).toBeVisible();
  await expect(page.locator('[data-language-note]')).toContainText('Korean text applies');
  await noHorizontalScroll(page);
  expect(await axe(page)).toEqual([]);
  await page.reload();
  await expect(page.locator('main').getByRole('link', { name: 'Build my roadmap' }).first()).toBeVisible();
  await page.locator('header [data-language]').selectOption('ko');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  await expect(page.locator('main').getByRole('link', { name: '내 로드맵 짜기' }).first()).toBeVisible();
  await expect(page.locator('main')).not.toContainText('Build my roadmap');
});

for (const lang of ['en', 'vi'] as const) {
  test(`${lang}: 화면을 옮겨도 번역되고 숫자는 한국어 화면과 같다. 휴대폰에서 탭 이름이 꺾이지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await prepare(page, { simple: true });
    await page.goto('/#song/requirements');
    await ready(page);
    const answer = page.locator('[data-req-answer] p').first();
    await expect(answer).toHaveText(/졸업까지 \d+학점 남았어요/);
    const credits = (await answer.innerText()).match(/\d+/)![0];
    await page.locator('[data-site-footer] [data-language]').selectOption(lang);
    await expect(answer).toHaveText(lang === 'en' ? `${credits} credits left to graduate` : `Còn ${credits} tín chỉ để tốt nghiệp`);
    await page.locator('[data-req-fold="international"] button').click();
    await expect(page.locator('[data-international="topik"]')).toContainText(lang === 'en' ? 'TOPIK level 4 or higher' : 'TOPIK cấp 4 trở lên');
    await noHorizontalScroll(page);
    expect(await axe(page)).toEqual([]);
    // 앱 안에서 화면을 옮긴다: 새로 그려지는 글자도 번역된다
    const tabs = page.locator('[data-bottom-tabs] a');
    const sizes = await tabs.evaluateAll((all) => all.map((e) => ({ name: e.textContent, high: e.getBoundingClientRect().height, over: e.scrollWidth - e.clientWidth })));
    expect(sizes).toHaveLength(5);
    for (const t of sizes) {
      expect(t.high, String(t.name)).toBeLessThanOrEqual(60);
      expect(t.over, String(t.name)).toBeLessThanOrEqual(0);
    }
    await tabs.filter({ hasText: lang === 'en' ? 'Roadmap' : 'Lộ trình' }).click();
    await expect(page.locator('main')).toContainText(lang === 'en' ? /All 9 pieces done/ : /Đã ghép đủ 9 mảnh/);
    await noHorizontalScroll(page);
  });
}

test('en: 로드맵 전체 보기의 안내에 한국어가 남지 않는다(D-092)', async ({ page }) => {
  await prepare(page);
  await page.addInitScript(() => localStorage.setItem('hdh-lang', 'en'));
  await page.goto('/#song/roadmap');
  await ready(page);
  const main = page.locator('main');
  await expect(main).toContainText('All courses chosen');
  await expect(main).toContainText('Regular semesters alone leave you');
  await expect(main).not.toContainText(/정했어요|모자라요|채우는 방법|아직 없음|영역을 더|학기 칸으로|다른 점|마침/);
  await noHorizontalScroll(page);
});

// 이름이 아닌 안내 문장이 남는지 본다: 이름은 "~요"로 끝나지 않는다(D-093)
for (const [screen, text] of [
  ['status', 'My progress'],
  ['requirements', 'General ed. requirements'],
  ['change', 'What changes'],
  ['navigate', 'You graduate in'],
  ['retake', 'Current GPA'],
  ['inbox', 'unread alerts'],
  ['glossary', 'Course categories'],
] as const) {
  test(`en: ${screen} 화면에 한국어 안내 문장이 남지 않는다(D-093)`, async ({ page }) => {
    await prepare(page);
    await page.addInitScript(() => localStorage.setItem('hdh-lang', 'en'));
    await page.goto(`/#song/${screen}`);
    await ready(page);
    const main = page.locator('main').first();
    await expect.poll(() => main.evaluate((m) => (m.textContent ?? '') + [...m.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' '))).toContain(text);
    const left = (await main.innerText()).split('\n').filter((l) => /(어요|아요|해요|세요|예요|에요|돼요)[.!?]?$/.test(l.trim()));
    expect(left).toEqual([]);
    await noHorizontalScroll(page);
  });
}
