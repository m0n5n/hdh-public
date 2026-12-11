// docs/demo-check.md를 다시 만든다: 체험 학생 8명 × 화면 6개에서 읽은 졸업 연월과 남은 학점.
// 쓰는 법: npm run build && npx next start -p 3100 & node --experimental-strip-types scripts/demo-check.mts --base http://localhost:3100
// 같은 값을 e2e/consistency.e2e.ts가 검사한다(다르면 실패). 이 스크립트는 사람이 볼 표만 만든다.
import { writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const base = arg('--base', 'http://localhost:3100');
const out = arg('--md', 'docs/demo-check.md');
const STUDENTS = ['kim', 'park', 'lee', 'han', 'choi', 'song', 'oh', 'lim'];
const flat = (s: string) => s.replace(/\s+/g, ' ');
const pick = (s: string, re: RegExp) => s.match(re)?.[1] ?? '-';

async function text(page: Page, path: string, selector = 'main') {
  await page.goto(base + path);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(400);
  return flat(await page.locator(selector).first().innerText());
}

const browser = await chromium.launch();
const rows: string[] = [];
const bad: string[] = [];
for (const who of STUDENTS) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('hdh-intro-seen', '1');
      localStorage.setItem('hdh-install-hint', '1');
      localStorage.setItem('hdh-where-first', '1');
    } catch {}
  });
  const page = await ctx.newPage();
  await page.goto(`${base}/#${who}`);
  await page.waitForSelector('[data-site-header]');
  await page.waitForLoadState('networkidle');
  const home = flat(await page.locator('[data-answer="when"]').innerText());
  const left = flat(await page.locator('[data-answer="left"]').innerText());
  await page.getByRole('button', { name: '왜 이렇게 나왔나요?' }).click();
  const total = flat(await page.locator('[data-plan-summary] [data-total-line]').innerText());
  const basis = flat(await page.locator('[data-plan-summary] [data-basis]').innerText());
  const roadmap = await text(page, '/roadmap', '[data-roadmap-conclusion]');
  const status = await text(page, '/status');
  const req = await text(page, '/status?tab=requirements');
  const nav = await text(page, '/navigate');
  const card = await text(page, '/consult?tab=consult-card');
  const date = /(\d{4}년 \d{1,2}월)/;
  const dates = [pick(home, date), pick(roadmap, date), pick(status, /(\d{4}년 \d{1,2}월) 졸업/), pick(req, /(\d{4}년 \d{1,2}월) 졸업/), pick(nav, /(\d{4}년 \d{1,2}월)에 졸업/)];
  const majors = [pick(left, /전공 (\d+)학점/), pick(req, /남은 \d+학점 · 전공 (\d+)학점/), pick(card, /학점 남았어요\(전공 (\d+)학점\)/)];
  const totals = [pick(total, /총학점 (\d+ \/ \d+)/), pick(status, /총 학점 (\d+ \/ \d+)/)];
  const same = (xs: string[]) => new Set(xs.filter((x) => x !== '-')).size <= 1;
  const ok = same(dates) && same(majors) && same(totals);
  if (!ok) bad.push(who);
  rows.push(`| #${who} | ${dates.join(' | ')} | ${majors.join(' | ')} | ${totals.join(' | ')} | ${basis} | ${ok ? '같음' : '**다름**'} |`);
  await ctx.close();
}
await browser.close();

const md = `# 시연 점검: 화면마다 같은 답인가

\`scripts/demo-check.mts\`가 배포 빌드에서 체험 학생 8명으로 화면을 열어 읽은 값이다(PC 1440×900). 같은 내용을 \`e2e/consistency.e2e.ts\`가 검사한다(하나라도 다르면 실패, 휴대폰은 #song · #kim).
다시 만들기: \`npm run build\` 뒤 서버를 띄우고 \`node --experimental-strip-types scripts/demo-check.mts --base http://localhost:3100\`.

기준: 졸업 시기와 남은 학점은 대표 로드맵(직접 고른 로드맵이 없으면 자동으로 짠 계획) + 이번 학기 수강 중 과목 포함. "-"는 그 화면이 그 값을 글자로 보여 주지 않는 경우다.

결과: ${bad.length === 0 ? '8명 모두 화면마다 같음' : `다른 학생 ${bad.map((w) => '#' + w).join(' · ')}`}

| 학생 | 홈 | 진로 로드맵 | 이수 현황 | 졸업요건 | 졸업 내비 | 남은 전공(홈) | 남은 전공(졸업요건) | 남은 전공(상담 카드) | 총학점(홈) | 총학점(이수 현황) | 기준(홈) | 판정 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}
`;
writeFileSync(out, md);
console.log(md);
process.exit(bad.length ? 1 : 0);
