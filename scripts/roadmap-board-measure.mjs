// 로드맵 화면 재기(AM): 화면 길이 · 글자 수 · 누를 것 · "+n"으로 숨은 과목 · 잘린 과목 이름 · 가로 넘침.
// 쓰는 법: BASE_URL=http://localhost:3000 node scripts/roadmap-board-measure.mjs [학생,학생] [저장할 그림 폴더]
// 옛 화면(한 장 지도)과 새 화면(보드)을 같은 방법으로 잰다. 글자 수는 <main>의 보이는 글(innerText, 이어진 띄어쓰기는 하나로), 누를 것은 <main>에서 보이는 단추.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const students = (process.argv[2] ?? 'lee,park,kim,han,choi,song,oh,lim').split(',');
const shots = process.argv[3];
const SIZES = (process.env.SIZES ?? '1440x900,1280x800,390x844,360x740').split(',').map((s) => s.split('x').map(Number));

const browser = await chromium.launch();
const rows = [];
await Promise.all(
  SIZES.map(async ([width, height]) => {
    for (const id of students) {
      const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: width < 768, isMobile: width < 768 });
      const page = await ctx.newPage();
      await page.goto(`${BASE}/#${id}/roadmap`);
      await page.waitForURL(/\/roadmap$/);
      await page.waitForSelector('[data-roadmap-map], [data-roadmap-board]');
      await page.waitForTimeout(1200);
      const m = await page.evaluate(() => {
        const main = document.querySelector('main');
        const seen = (el) => el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) && el.getBoundingClientRect().width > 1;
        const names = [...main.querySelectorAll('[data-roadmap-map] .truncate, [data-roadmap-board] [data-course-name]')].filter(seen);
        const more = [...main.querySelectorAll('[data-roadmap-map] span')].filter((e) => seen(e) && e.children.length === 0 && /^\+\d+/.test(e.textContent.trim()));
        const board = main.querySelector('[data-roadmap-board]') ?? main.querySelector('[data-roadmap-map]');
        return {
          px: document.documentElement.scrollHeight,
          chars: main.innerText.replace(/\s+/g, ' ').length,
          press: [...main.querySelectorAll('button, [role=button]')].filter((e) => seen(e) && !e.disabled).length,
          hidden: more.reduce((a, e) => a + Number(/\d+/.exec(e.textContent)[0]), 0),
          cut: names.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2).length,
          overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
          bottom: Math.round(board.getBoundingClientRect().bottom + scrollY),
        };
      });
      rows.push({ id, size: `${width}x${height}`, screens: (m.px / height).toFixed(1), ...m });
      if (shots) await page.screenshot({ path: `${shots}/${id}-${width}.png`, fullPage: true });
      await ctx.close();
    }
  }),
);
await browser.close();
rows.sort((a, b) => b.size.localeCompare(a.size) || students.indexOf(a.id) - students.indexOf(b.id));
console.log('| 학생 | 크기 | 길이(px) | 장 | 글자 | 누를 것 | 숨은 과목 | 잘린 이름 | 가로 넘침 | 보드 끝(px) |\n|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) console.log(`| #${r.id} | ${r.size} | ${r.px} | ${r.screens} | ${r.chars} | ${r.press} | ${r.hidden} | ${r.cut} | ${r.overflow} | ${r.bottom} |`);
