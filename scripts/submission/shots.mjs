// 매뉴얼에 넣을 화면을 찍는다(가상 학생). npx next start -p 3100을 켠 뒤: node scripts/submission/shots.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const BASE = process.env.BASE ?? 'http://localhost:3100';
const OUT = 'docs/submission/img';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();

async function shot(name, path, act = async () => {}, size = { width: 1180, height: 740 }) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1.5, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(() => {
    for (const k of ['hdh-intro-seen', 'hdh-install-hint', 'hdh-where-first']) localStorage.setItem(k, '1');
  });
  const page = await ctx.newPage();
  const settle = async () => {
    await page.waitForFunction(() => document.querySelector('main') && !/화면을 준비하고/.test(document.body.innerText));
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(900);
  };
  await page.goto(BASE + path);
  await settle();
  await act(page, settle);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${name}.jpg`, quality: 82, type: 'jpeg' });
  await ctx.close();
  console.log(name);
}

const pick = async (page, id) => {
  const o = page.locator(`[data-start-pick="${id}"]`);
  const g = page.locator('section', { has: o }).locator('[data-pick-group][aria-expanded="false"]');
  if (await g.count()) await g.first().click();
  await o.click();
};
const at = (page, id) => page.locator(`[data-start="${id}"]`).waitFor();
const next = (page) => page.locator('[data-start-go]').click();
const toPaste = async (page) => {
  for (const [q, v] of [['who', 'current'], ['year', '2021'], ['school', '사회과학부'], ['first', 'track-sclscn-5290'], ['second', 'track-biz-econ'], ['job', 'none']]) {
    await at(page, q);
    await pick(page, v);
  }
  await at(page, 'paste');
  await page.locator('[data-guide="entry-paste"]').fill(readFileSync('tests/transcript/song-tab.txt', 'utf8'));
};
const blank = async (page, settle) => {
  await page.locator('[data-pair-make] button').last().click();
  await page.waitForURL(/roadmap/);
  await settle();
};
const finish = async (page) => {
  const step = page.locator('[data-tray-all], [data-term-next], [data-finish-fix], [data-finish="complete"]').first();
  for (let i = 0; i < 24 && !(await page.locator('[data-finish="complete"]').count()); i++) {
    const before = await page.locator('main').innerText();
    await step.click();
    await page.waitForFunction((b) => document.querySelector('main').innerText !== b, before);
  }
};
const PAIR = '/explore?a=track-bigdata&b=track-biz-econ';

const jobs = [
  () => shot('landing', '/'),
  () => shot('start', '/input'),
  () => shot('paste', '/input', toPaste),
  () => shot('read', '/input', async (p) => { await toPaste(p); await p.locator('[data-guide="entry-read"]').click(); await at(p, 'read'); await p.locator('[data-start-fold="read-details"]').click(); }),
  () => shot('explore', '/explore', async (p) => { await p.getByLabel('진로 · 학과 · 트랙 이름으로 찾기').fill('데이터'); }),
  () => shot('first-term', PAIR, blank),
  () => shot('complete', PAIR, async (p, s) => { await blank(p, s); await finish(p); await p.evaluate(() => scrollTo(0, 0)); }),
  () => shot('full-view', PAIR, async (p, s) => { await blank(p, s); await finish(p); await p.locator('[data-view-full]').first().click(); await p.waitForTimeout(600); await p.evaluate(() => scrollTo(0, 0)); }, { width: 1180, height: 1000 }),
  () => shot('current-roadmap', '/input', async (p, s) => { await toPaste(p); await p.locator('[data-guide="entry-read"]').click(); for (const q of ['read', 'now', 'points', 'done']) { await at(p, q); await next(p); } await p.waitForURL(/roadmap/); await s(); }),
  () => shot('home', '/#song'),
  () => shot('requirements', '/#song/requirements'),
  () => shot('change', '/#song/change', async (p) => { await p.locator('main select').filter({ has: p.locator('option[value="dept-convergence-security"]') }).first().selectOption('dept-convergence-security'); }),
  () => shot('timetable', '/#song/timetable', async (p) => { await p.getByRole('button', { name: '이대로 쓰기' }).click(); }),
  () => shot('activities', '/#song/activities'),
  () => shot('ask', '/#song/consult', async (p) => { await p.getByRole('button', { name: '재수강은 몇 학점까지 돼요?' }).click(); await p.locator('[data-ask-answer="source"]').waitFor(); await p.waitForTimeout(600); await p.evaluate(() => scrollTo(0, 0)); }),
  () => shot('consult-card', '/#song/consult-card'),
  () => shot('login', '/login', async (p) => { await p.locator('[data-trial-others] summary').click(); }),
  () => shot('admin', '/admin#admin'),
  () => shot('my-data', '/#song/my-data'),
  () => shot('phone', '/#song', undefined, { width: 390, height: 780 }),
];
// 넷씩
await Promise.all([0, 1, 2, 3].map(async (k) => { for (let i = k; i < jobs.length; i += 4) await jobs[i](); }));
await browser.close();
