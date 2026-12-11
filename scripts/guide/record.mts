// 가이드 내보내기(G-3): npm run guide:record
// 사용 가이드의 장마다 재생 화면을 1080p 영상(.webm)과 단계별 그림(.png)으로 뽑는다(발표 자료·안내문용).
// 결과는 guide-output/에 쌓이고 저장소에 올리지 않는다(.gitignore). 영상·그림은 실제 화면을 그대로 찍은 것이라 체험 학생(#song) 값만 들어 있다.
//   npm run build && npx next start -p 3100   (다른 창에서 서버를 띄운 뒤)
//   npm run guide:record                      모든 장
//   npm run guide:record -- --only change     한 장만     --base http://localhost:3300   --out 폴더   --phone(휴대폰 390×844)
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const take = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const base = take('base', 'http://localhost:3100');
const out = take('out', 'guide-output');
const only = take('only', '');
const phone = args.includes('--phone');
const size = phone ? { width: 390, height: 844 } : { width: 1920, height: 1080 };

interface Chapter {
  id: string;
  title: string;
  steps: { id: string; caption: string }[];
}
const dir = join(process.cwd(), 'src/data/guide/scenes');
// 장 순서는 src/features/guide/scenes.ts와 같다
const ORDER = ['start', 'transcript', 'quick', 'roadmap', 'timetable', 'change', 'status', 'activities', 'consult'];
const chapters = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Chapter)
  .sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id))
  .filter((c) => !only || c.id === only);
if (chapters.length === 0) {
  console.error(`장을 찾지 못했어요: ${only}`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const made: { file: string; kb: number }[] = [];
const note = (file: string) => made.push({ file, kb: Math.round(statSync(join(out, file)).size / 1024) });

for (const [n, c] of chapters.entries()) {
  const name = `${String(ORDER.indexOf(c.id) + 1).padStart(2, '0')}-${c.id}${phone ? '-phone' : ''}`;
  const tmp = join(out, `.tmp-${name}`);
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul', recordVideo: { dir: tmp, size } });
  await context.addInitScript(() => {
    try {
      localStorage.setItem('hdh-intro-seen', '1');
      localStorage.setItem('hdh-install-hint', '1');
    } catch {
      // 저장이 막힌 브라우저
    }
  });
  const page = await context.newPage();
  await page.goto(`${base}/guide?c=${c.id}&auto=1`);
  const player = page.locator(`[data-guide-player="${c.id}"]`);
  await player.waitFor({ timeout: 30_000 });
  await player.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector('[data-guide-chapter-title]')?.scrollIntoView({ block: 'start' }));
  // 단계가 끝날 때마다(동작을 다 한 뒤의 모습) 그림 한 장
  let shot = 0;
  const began = Date.now();
  for (;;) {
    const played = Number(await player.getAttribute('data-played'));
    if (played > shot) {
      shot = played;
      await page.waitForTimeout(350);
      const file = `${name}-step${shot}.png`;
      await player.screenshot({ path: join(out, file) });
      note(file);
    }
    if ((await player.getAttribute('data-status')) === 'done' || Date.now() - began > 120_000) break;
    await page.waitForTimeout(100);
  }
  const missing = await player.getAttribute('data-missing');
  await page.waitForTimeout(800);
  const video = page.video();
  await context.close();
  if (video) {
    renameSync(await video.path(), join(out, `${name}.webm`));
    note(`${name}.webm`);
  }
  rmSync(tmp, { recursive: true, force: true });
  console.log(`${n + 1}/${chapters.length} ${c.title}: 단계 ${shot}/${c.steps.length}${missing ? ` · 화면에 없는 대상 ${missing}` : ''}`);
  if (shot !== c.steps.length || missing) process.exitCode = 1;
}
await browser.close();

// 결과 목록(자막 포함): 안내문에 그대로 옮겨 쓸 수 있게
const lines = ['# 가이드 내보내기 결과', '', `기준: ${base} · ${phone ? '휴대폰 390×844' : 'PC 1920×1080'}`, ''];
for (const c of chapters) {
  lines.push(`## ${ORDER.indexOf(c.id) + 1}장 ${c.title}`, '');
  c.steps.forEach((s, i) => lines.push(`${i + 1}. ${s.caption}`));
  lines.push('');
}
lines.push('## 파일', '', ...made.map((m) => `- ${m.file} (${m.kb}KB)`), '');
writeFileSync(join(out, 'README.md'), lines.join('\n'));
console.log(`\n${out}/ 에 ${made.length}개 파일을 만들었어요(영상 ${made.filter((m) => m.file.endsWith('.webm')).length}개, 그림 ${made.filter((m) => m.file.endsWith('.png')).length}장)`);
