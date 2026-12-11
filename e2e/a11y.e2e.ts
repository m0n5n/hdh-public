// 접근성(M-6): 주요 화면을 axe-core(WCAG 2.1 A·AA)로 검사한다. 위반 0이 목표. 화면마다 가로 스크롤도 본다.
import { test, expect } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

const SCREENS = ['/#kim', '/#kim/roadmap', '/#kim/compare', '/#kim/status', '/#kim/activities', '/#kim/help', '/#kim/settings', '/#kim/my-data', '/#kim/privacy', '/#kim/changes', '/#kim/sources', '/#kim/notices', '/#kim/calendar', '/#kim/consult-card', '/#kim/wrapped', '/input', '/login', '/#song', '/#song/status', '/#park/roadmap', '/#kim/glossary', '/#kim/questions', '/#kim/career', '/#song/plan-quick'];

test.beforeEach(async ({ page }) => prepare(page));

for (const path of SCREENS) {
  test(`axe ${path}`, async ({ page }) => {
    await page.goto(path);
    await ready(page);
    await page.waitForTimeout(400);
    await noHorizontalScroll(page);
    const violations = await axe(page);
    const text = violations.map((v) => `${v.id}(${v.impact}): ${v.help} → ${v.nodes.slice(0, 12).map((n) => n.target.join(' ')).join(' | ')}`).join('\n');
    expect(violations, text).toEqual([]);
  });
}
