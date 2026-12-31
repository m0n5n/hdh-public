// 사용법(/how-to-use, AK-1) 단계 그림 네 장을 실제 앱 화면에서 찍는다: npm run build 뒤 node --experimental-strip-types scripts/how-to-shots.mts
// 체험 가상 학생(#song, 성적·이름은 지어낸 값)으로 연다. 실제 학생 정보는 없다. 결과: public/how-to-use/step-1~4.jpg(720×450)와 첫 화면 그림 public/landing
// 선택: --base http://localhost:3310(이미 떠 있는 서버) --student song
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const take = (name: string, fallback: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const port = take('port', '3310');
const base = take('base', `http://localhost:${port}`);
const student = take('student', 'song');

const SHOTS = [
  // 한 화면에 질문 하나(D-077)라 좁게 찍어야 글자가 보인다
  { file: 'step-1.jpg', path: '/input', width: 720 },
  { file: 'step-2.jpg', path: '/explore', width: 960 },
  { file: 'step-3.jpg', path: `/#${student}/roadmap`, width: 1280 },
  { file: 'step-4.jpg', path: `/#${student}/home`, width: 1280 },
];

async function waitUp(url: string) {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // 아직 뜨는 중
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`서버가 뜨지 않았어요: ${url}`);
}

const server = args.includes('--base') ? null : spawn('npx', ['next', 'start', '-p', port], { stdio: 'ignore' });
try {
  await waitUp(base);
  const browser = await chromium.launch();
  for (const s of SHOTS) {
    // 16:10 화면을 720×450 그림으로(1280×800이면 0.5625배)
    const ctx = await browser.newContext({ viewport: { width: s.width, height: s.width * 0.625 }, deviceScaleFactor: 720 / s.width, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => {
      // 처음이에요 안내 · 설치 안내가 그림을 가리지 않게
      localStorage.setItem('hdh-guide-seen', '1');
    });
    const page = await ctx.newPage();
    await page.goto(base + s.path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `public/how-to-use/${s.file}`, type: 'jpeg', quality: 72 });
    console.log(`public/how-to-use/${s.file}`);
    await ctx.close();
  }
  // 첫 화면(D-086)의 "4년이 한눈에": 정규 8학기에 끝나는 가상 학생(#kim)의 다 맞춘 로드맵을 PC 폭과 휴대폰 폭으로
  for (const s of [
    { file: 'roadmap-pc.jpg', width: 1100, height: 495, out: 1600 },
    { file: 'roadmap-phone.jpg', width: 390, height: 450, out: 780 },
  ]) {
    const ctx = await browser.newContext({ viewport: { width: s.width, height: 2400 }, deviceScaleFactor: s.out / s.width, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(`${base}/#kim/roadmap`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const fill = page.locator('[data-tray-fill]');
    if (await fill.count()) await fill.click();
    await page.locator('[data-overview]').waitFor();
    await page.waitForTimeout(800);
    const box = (await page.locator('[data-overview]').boundingBox())!;
    await page.screenshot({ path: `public/landing/${s.file}`, type: 'jpeg', quality: 76, clip: { x: 0, y: box.y - 16, width: s.width, height: s.height } });
    console.log(`public/landing/${s.file}`);
    await ctx.close();
  }
  await browser.close();
} finally {
  server?.kill();
}
