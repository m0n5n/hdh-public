// 결과보고서 사진 9장(AL-6, AN-6에서 물어보기를 더함): design/report/에 2880×1800 PNG. 모두 가상 학생이고, 화면 위에 떠 있는 것(맨 위로 · 설치 안내 · 알림 글)은 숨긴다.
//   npm run build && (npx next start -p 3100 &)
//   node --experimental-strip-types scripts/report-shots.mts --base http://localhost:3100
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';

const at = process.argv.indexOf('--base');
const base = at >= 0 ? process.argv[at + 1] : 'http://localhost:3100';
const out = 'design/report';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const HIDE = '[data-top-button], [data-layout-fab], [data-install-hint], [data-toast], [role="status"][data-loading-slow] { display: none !important; }';

async function open(page: Page, student: string, path: string) {
  await page.clock.setFixedTime(new Date('2027-01-11T03:00:00Z')); // 경진대회 날. 찍는 날마다 달라지지 않게
  await page.addInitScript(() => {
    localStorage.setItem('hdh-intro-seen', '1');
    localStorage.setItem('hdh-install-hint', '1');
    localStorage.setItem('hdh-guide-seen', '1');
  });
  if (student) {
    await page.goto(`${base}/#${student}`);
    await page.locator('[data-answer="when"], [data-admin-demand], main').first().waitFor();
    await page.waitForTimeout(800);
  }
  if (path !== '/' || !student) await page.goto(`${base}${path}`);
  await page.locator('main').first().waitFor();
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => console.log('  (연결이 남아 있어 그대로 찍음)', path));
  await page.addStyleTag({ content: HIDE });
  await page.waitForTimeout(900);
}

/** 위 메뉴 아래로 구역의 맨 위가 오게 */
const toTop = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 96);
  });

/** 시연 순서와 같은 조합: 글로벌비즈니스트랙 + 산업공학트랙 */
const PAIR = '/explore?a=track-sclscn-5269&b=track-engineering-4994';

const PC: { name: string; student: string; path: string; act?: (page: Page) => Promise<void> }[] = [
  { name: '1-landing', student: '', path: '/' },
  { name: '2-track-pair', student: '', path: PAIR },
  {
    name: '3-board',
    student: '',
    path: PAIR,
    act: async (page) => {
      await page.getByRole('button', { name: '이 조합으로 4년 계획 만들기' }).click();
      await page.locator('[data-roadmap-board]').waitFor();
    },
  },
  {
    name: '4-requirements',
    student: 'han',
    path: '/status?tab=requirements',
    act: async (page) => {
      const more = page.locator('[data-gap-more]');
      if (await more.count()) await more.click();
      await page.getByRole('button', { name: /2027-1에 넣기/ }).first().click();
      await page.locator('[data-gap-done]').waitFor();
      await toTop(page, '[data-gap-list]');
    },
  },
  {
    name: '5-track-change',
    student: 'song',
    path: '/change',
    act: async (page) => {
      await page.locator('main select').filter({ has: page.locator('option[value="dept-convergence-security"]') }).first().selectOption('dept-convergence-security');
    },
  },
  {
    name: '6-ask',
    student: 'song',
    path: '/consult',
    act: async (page) => {
      await page.getByRole('button', { name: '재수강은 몇 학점까지 돼요?' }).click();
      await page.locator('[data-ask-answer="source"]').waitFor();
      await page.locator('#ask-input').fill('노동경제학은 두 트랙 다 인정돼요?');
      await page.getByRole('button', { name: '보내기' }).click();
      await page.locator('[data-ask-answer="none"] [data-ask-draft]').waitFor();
      await toTop(page, '[data-ask-turn]');
    },
  },
  { name: '7-timetable', student: 'song', path: '/timetable', act: (page) => page.getByRole('button', { name: '이대로 쓰기' }).click() },
  { name: '8-admin-demand', student: 'admin', path: '/admin#admin' },
];

for (const s of PC) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await open(page, s.student, s.path);
  await s.act?.(page);
  await page.waitForTimeout(6000); // 누른 뒤 뜨는 알림 글이 사라질 때까지
  await page.screenshot({ path: `${out}/${s.name}.png` });
  console.log(s.name);
  await ctx.close();
}

// 휴대폰: 휴대폰 화면(390×760) 세 장을 나란히. 처음 화면 · 1학년 로드맵 · 복학생 홈
const phones: string[] = [];
for (const [student, path] of [['', '/'], ['lee', '/roadmap'], ['song', '/']] as const) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await open(page, student, path);
  await page.waitForTimeout(500);
  phones.push((await page.screenshot()).toString('base64'));
  await ctx.close();
}
const sheet = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await sheet.setContent(
  `<body style="margin:0;height:900px;display:flex;align-items:center;justify-content:center;gap:48px;background:#eef2fb">${phones
    .map((p) => `<img src="data:image/png;base64,${p}" style="width:390px;height:760px;border-radius:28px;border:1px solid #cdd6ea">`)
    .join('')}</body>`,
);
await sheet.waitForTimeout(300);
await sheet.screenshot({ path: `${out}/9-phone.png` });
console.log('9-phone');
await browser.close();
