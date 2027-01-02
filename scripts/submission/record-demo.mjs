// 제출용 시연 영상을 만든다: 실제 앱(next start)을 누르며 화면을 그대로 받아(CDP screencast) 자막 띠와 붙인다. 소리 없음.
// 쓰는 법: npm run build && npx next start -p 3100 → node scripts/submission/record-demo.mjs <저장할 폴더>
// 장면을 나눠 동시에 녹화한다. 장면 하나만: ONLY=input node scripts/submission/record-demo.mjs <폴더>
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const BASE = process.env.BASE ?? 'http://localhost:3100';
const OUT = resolve(process.argv[2] ?? 'test-results/demo');
const W = 1280, H = 640, SCALE = 1.5, BAR = 120; // 앱 1920×960 + 자막 띠 120 = 1920×1080
const SONG = readFileSync('tests/transcript/song-tab.txt', 'utf8'); // 가상 성적표(홍길동)
const CSS = `${readFileSync('src/styles/fonts.css', 'utf8').replaceAll("url('/", `url('${BASE}/`).replaceAll('url(/', `url(${BASE}/`).replaceAll('url("/', `url("${BASE}/`)}*{box-sizing:border-box;margin:0}body{font-family:'Pretendard Variable',Pretendard;word-break:keep-all}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 장면 하나를 누르는 도구: 자막 바꾸기, 커서 옮겨 누르기, 글 넣기 */
function tools(page, caps) {
  let at = { x: W / 2, y: H / 2 };
  const t = {
    page,
    main: page.locator('main').first(),
    say: (text) => caps.push({ at: Date.now(), text }),
    wait: sleep,
    async open(path) {
      await page.goto(BASE + path);
      await t.settle();
    },
    async settle() {
      await page.waitForFunction(() => document.querySelector('main') && !/화면을 준비하고/.test(document.body.innerText));
      await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
    },
    async move(loc) {
      // 아래 고정 단추에 가려지지 않게, 화면 가장자리에 있으면 가운데로 옮긴다
      await loc.waitFor({ timeout: 15000 });
      await loc.evaluate((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < 90 || r.bottom > innerHeight - 110) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
      // 부드럽게 내려가는 동안 누르면 옆의 것이 눌린다. 자리가 멈출 때까지 기다린다
      let b = await loc.boundingBox();
      for (let same = 0; same < 3; ) {
        await sleep(100);
        const n = await loc.boundingBox();
        same = n.y === b.y && n.x === b.x ? same + 1 : 0;
        b = n;
      }
      const to = { x: b.x + Math.min(b.width / 2, 260), y: b.y + Math.min(b.height / 2, 60) };
      await page.mouse.move(to.x, to.y, { steps: 18 });
      at = to;
      await sleep(300);
    },
    async click(loc) {
      await t.move(loc);
      await page.mouse.down();
      await sleep(90);
      await page.mouse.up();
      await sleep(650);
    },
    async drag(loc, to) {
      await t.move(loc);
      const b = await to.boundingBox();
      await page.mouse.down();
      await page.mouse.move(at.x + 20, at.y + 10, { steps: 4 });
      await page.mouse.move(b.x + b.width / 2, b.y + 80, { steps: 28 });
      await sleep(350);
      await page.mouse.up();
      await sleep(700);
    },
    async type(loc, text) {
      await t.click(loc);
      await loc.pressSequentially(text, { delay: 75 });
      await sleep(500);
    },
    /** 그 자리가 화면 위쪽에 오게 부드럽게 내린다 */
    async show(loc, gap = 90) {
      await loc.evaluate((el, g) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - g, behavior: 'smooth' }), gap);
      await sleep(900);
    },
    async pickStart(id) {
      const o = page.locator(`[data-start-pick="${id}"]`);
      const group = page.locator('section', { has: o }).locator('[data-pick-group][aria-expanded="false"]');
      if (await group.count()) await t.click(group.first());
      await t.click(o);
    },
    startAt: (id) => page.locator(`[data-start="${id}"]`).waitFor({ timeout: 15000 }),
    next: () => t.click(page.locator('[data-start-go]')),
  };
  return t;
}

const SCENES = {
  /** 신입생: 질문에 답하고 1학년 두 학기를 맞춘 뒤, 이어서 2~4학년을 끝까지 맞춘다 */
  async freshman(t) {
    const { page, main } = t;
    await t.open('/');
    t.say('[1학년] 첫 화면에서 "내 로드맵 짜기"를 눌러요.');
    await t.wait(2200);
    await t.click(page.locator('[data-landing-hero]').getByRole('link', { name: '내 로드맵 짜기' }));
    await t.startAt('who');
    t.say('[1학년] 신입생은 소속 학부, 트랙 두 개, 하고 싶은 일만 고르면 돼요.');
    await t.pickStart('freshman');
    await t.startAt('school');
    await t.pickStart('컴퓨터공학부');
    await t.startAt('first');
    await t.pickStart('track-bigdata');
    await t.startAt('second');
    await t.pickStart('track-biz-econ');
    await t.startAt('job');
    await t.click(page.locator('[data-job-group]').first().getByRole('button').first());
    await t.startAt('done');
    await t.wait(1800);
    await t.next();
    await page.waitForURL(/roadmap/);
    await t.settle();
    t.say('[1학년] 학기 하나가 퍼즐 조각 하나예요. 고를 것이 없는 필수 교양은 미리 들어 있어요.');
    await t.wait(3800);
    t.say('[1학년] 추천 과목을 학기 상자로 끌어 놓고, 듣고 싶은 과목을 골라요.');
    await t.drag(page.locator('[data-tray-item]').first(), page.locator('[data-board-term="1"]'));
    const dialog = page.getByRole('dialog');
    if (await dialog.count()) {
      await t.wait(1400);
      await t.click(dialog.locator('[data-pick-course]').first());
    }
    await t.wait(1200);
    t.say('[1학년] 남은 추천 과목은 한 번에 넣을 수 있어요. 학점이 차면 조각이 맞춰져요.');
    await t.click(page.locator('[data-tray-all]'));
    await t.wait(1800);
    await t.click(page.locator('[data-term-next]'));
    await t.wait(900);
    if (await page.locator('[data-tray-all]').count()) await t.click(page.locator('[data-tray-all]'));
    await t.wait(1500);
    const YEAR = { 2: '[2학년] 전공필수가 들어와요. 개설 학기와 선수과목, 학점 한도는 앱이 지켜 줘요.', 3: '[3학년] 두 트랙의 전공선택을 채워요. 트랙마다 더 넣을 학점이 옆에 보여요.', 4: '[4학년] 모자란 요건을 마저 채우면 마지막 조각이 맞춰져요.' };
    let year = 1;
    const step = page.locator('[data-tray-all], [data-term-next], [data-finish-fix], [data-finish="complete"]').first();
    for (let i = 0; i < 24; i++) {
      await step.waitFor();
      if (await page.locator('[data-finish="complete"]').count()) break;
      const before = await main.innerText();
      await t.click(step);
      await page.waitForFunction((b) => document.querySelector('main').innerText !== b, before);
      const tray = await page.locator('[data-tray]').first().getAttribute('data-tray', { timeout: 300 }).catch(() => null);
      const now = tray ? Math.ceil(Number(tray) / 2) : year;
      if (now > year && YEAR[now]) {
        year = now;
        t.say(YEAR[now]);
        await t.wait(1800);
      }
      await t.wait(500);
    }
    t.say('[4학년] 로드맵이 완성됐어요. 이 계획으로 언제 졸업하는지 바로 나와요.');
    await t.show(page.locator('[data-finish="complete"]'));
    await t.wait(3200);
    const full = page.locator('[data-view-full]');
    if (await full.count()) {
      await t.click(full.first());
      t.say('[1~4학년] 여덟 학기를 한눈에 보고, 과목을 다른 학기로 옮길 수도 있어요.');
      await t.wait(3500);
      await page.mouse.wheel(0, 450);
      await t.wait(3000);
    }
  },
  /** 재학생: 성적표를 붙여 넣으면 마친 학기는 채워져 있고 남은 학기만 짠다 */
  async current(t) {
    const { page } = t;
    await t.open('/input');
    await t.startAt('who');
    t.say('[2~4학년] 재학생은 학번과 소속, 트랙을 고르고 성적표를 붙여 넣어요.');
    await t.pickStart('current');
    await t.startAt('year');
    await t.pickStart('2021');
    await t.startAt('school');
    await t.pickStart('사회과학부');
    await t.startAt('first');
    await t.pickStart('track-sclscn-5290');
    await t.startAt('second');
    await t.pickStart('track-biz-econ');
    await t.startAt('job');
    await t.pickStart('none');
    await t.startAt('paste');
    t.say('[2~4학년] 학생 포털의 성적 화면을 복사해 붙여요. 이름과 학번은 버려요. (가상 성적표)');
    const box = page.locator('[data-guide="entry-paste"]');
    await t.click(box);
    await box.fill(SONG);
    await t.wait(1800);
    await t.click(page.locator('[data-guide="entry-read"]'));
    await t.startAt('read');
    t.say('[2~4학년] 읽은 과목과 학점을 보여 주고, 학교 화면의 합계와 맞는지 검산해요.');
    await t.wait(900);
    await t.click(page.locator('[data-start-fold="read-details"]'));
    await t.wait(2200);
    await t.next();
    await t.startAt('now');
    await t.next();
    await t.startAt('points');
    await t.next();
    await t.startAt('done');
    await t.next();
    await page.waitForURL(/roadmap/);
    await t.settle();
    t.say('[2~4학년] 마친 학기는 이미 맞춰져 있어요. 남은 학기만 짜면 돼요.');
    await t.wait(3800);
    await t.click(page.locator('[data-tray-all]').first());
    await t.wait(1500);
    t.say('[2~4학년] 직접 고르거나, 남은 학기를 한 번에 채울 수 있어요. 마친 학기는 바뀌지 않아요.');
    await t.click(page.locator('[data-tray-fill]').first());
    await t.wait(2500);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await t.wait(3000);
    await t.click(page.locator('[data-view-full]').first());
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    t.say('[2~4학년] 들은 과목과 앞으로 들을 과목, 졸업 시기를 한 판에서 봐요.');
    await t.wait(3000);
    await page.mouse.wheel(0, 420);
    await t.wait(3000);
  },
  async need(t) {
    const { page, main } = t;
    await t.open('/#song/requirements');
    t.say('[기능] 가상 학생 송바름의 졸업요건이에요. 무엇이, 왜 모자란지와 다음에 갈 곳을 알려 줘요.');
    await t.wait(4500);
    await page.mouse.wheel(0, 380);
    await t.wait(3200);
    t.say('[기능] 트랙을 바꾸면 남은 학점과 졸업 시기가 어떻게 달라지는지 신청 전에 봐요.');
    await t.open('/change');
    await main.locator('select').filter({ has: page.locator('option[value="dept-convergence-security"]') }).first().selectOption('dept-convergence-security');
    await t.wait(4000);
    await page.mouse.wheel(0, 380);
    await t.wait(3500);
  },
  async table(t) {
    const { main, page } = t;
    await t.open('/#song/timetable');
    t.say('[기능] 다음 학기 과목은 시간표로 짜 봐요. 지난해 같은 학기 시간으로 예상한 추천이 나와요.');
    await t.wait(3000);
    await t.click(main.getByRole('button', { name: '이대로 쓰기' }));
    t.say('겹치는 과목과 공강을 확인하고, 마음에 드는 시간표만 로드맵에 넣어요.');
    await t.wait(4000);
    t.say('[기능] 비교과 800포인트를 얼마나 채웠는지, 나에게 맞는 프로그램은 무엇인지 봐요.');
    await t.open('/activities');
    await t.wait(3200);
    await page.mouse.wheel(0, 380);
    await t.wait(3000);
  },
  async ask(t) {
    const { page, main } = t;
    await t.open('/#song/consult');
    t.say('[기능] 궁금한 것은 물어보기에서 찾아요. 학교 원문의 줄을 출처와 함께 그대로 보여 줘요.');
    await t.click(main.getByRole('button', { name: '재수강은 몇 학점까지 돼요?' }));
    await main.locator('[data-ask-answer="source"]').waitFor();
    await t.wait(4200);
    await t.type(main.locator('#ask-input'), '노동경제학은 두 트랙 다 인정돼요?');
    await t.click(main.getByRole('button', { name: '보내기' }));
    await main.locator('[data-ask-answer="none"] [data-ask-draft]').waitFor();
    t.say('원문에 없으면 없다고 말하고, 학과에 보낼 글을 대신 써 줘요.');
    await t.wait(4500);
  },
  async admin(t) {
    const { page } = t;
    await t.open('/admin#admin');
    t.say('[기능] 센터용 화면이에요. 학생들의 로드맵을 모아 과목 수요와 비어 있는 비교과를 봐요.');
    await t.wait(4200);
    await page.mouse.wheel(0, 420);
    t.say('지금은 가상 학생 60명으로 센 값이고, 5명 미만은 숫자를 가려요.');
    await t.wait(4000);
  },
};

const card = (inner) => `<style>${CSS}body{width:1920px;height:1080px;background:#fff;color:#10213f;display:flex;flex-direction:column;justify-content:center;padding:0 200px}h1{font-size:150px;font-weight:800;letter-spacing:-.02em}p{font-size:46px;line-height:1.5;margin-top:28px;font-weight:500}small{font-size:32px;color:#56637a;margin-top:56px;line-height:1.6}</style>${inner}`;
const TITLE = card('<h1>HDH</h1><p>한성대 학생의 진로 로드맵과 졸업 계획을<br>한 곳에서 짜는 웹앱</p><small>HSU 진로로드맵 e-Advisor 웹앱 개발 공모전 · 시연 영상<br>화면 속 학생과 성적은 모두 가상이에요</small>');
const END = card('<h1 style="font-size:96px">hdh-red.vercel.app</h1><p>로그인 없이 바로 써 볼 수 있어요</p><small>결과는 참고용이에요. 최종 확인은 학교 학사 안내로 해요.</small>');
const bar = (text) => `<style>${CSS}body{width:1920px;height:${BAR}px;background:#10213f;color:#fff;display:flex;align-items:center;justify-content:center;font-size:40px;font-weight:600;letter-spacing:-.01em}</style><div>${text}</div>`;

const CURSOR = () => {
  const mount = () => {
    if (!document.body || document.getElementById('demo-cursor')) return;
    const c = document.createElement('div');
    c.id = 'demo-cursor';
    c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:rgba(255,145,0,.55);border:2px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.45);transform:translate(640px,320px);transition:scale .12s';
    document.documentElement.append(c);
    addEventListener('mousemove', (e) => (c.style.transform = `translate(${e.clientX}px,${e.clientY}px)`), true);
    addEventListener('mousedown', () => (c.style.scale = '1.7'), true);
    addEventListener('mouseup', () => (c.style.scale = '1'), true);
  };
  addEventListener('DOMContentLoaded', () => setTimeout(mount, 300));
  try {
    localStorage.setItem('hdh-intro-seen', '1');
    localStorage.setItem('hdh-install-hint', '1');
    localStorage.setItem('hdh-where-first', '1');
  } catch {}
};

const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
const X264 = ['-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-threads', '2'];

async function still(browser, html, file, h = 1080) {
  const p = await browser.newPage({ viewport: { width: 1920, height: h } });
  // 앱과 같은 주소에서 그려야 글꼴을 받을 수 있다
  await p.route('**/__card', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html>${html}` }));
  await p.goto(`${BASE}/__card`);
  await p.waitForLoadState('networkidle');
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: file });
  await p.close();
}

async function scene(browser, name) {
  const dir = join(OUT, 'work', name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(CURSOR);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const caps = [], frames = [];
  const cdp = await ctx.newCDPSession(page);
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = join(dir, `${String(frames.length).padStart(5, '0')}.jpg`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push({ file, at: metadata.timestamp * 1000 });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W * SCALE, maxHeight: H * SCALE });
  try {
    await SCENES[name](tools(page, caps));
  } catch (e) {
    await page.screenshot({ path: join(OUT, `fail-${name}.png`) });
    throw new Error(`${name}: ${e.message}`);
  }
  const end = Date.now();
  await cdp.send('Page.stopScreencast');
  await ctx.close();
  // 첫 자막이 나오는 때부터 쓴다(그 앞은 화면을 여는 시간)
  const start = caps[0].at;
  const list = (items) => items.map((x) => `file '${x.file}'\nduration ${(x.ms / 1000).toFixed(3)}`).join('\n') + `\nfile '${items.at(-1).file}'\n`;
  const first = Math.max(0, frames.findLastIndex((f) => f.at <= start));
  const used = frames.slice(first).map((f, i, a) => ({ file: f.file, ms: Math.max(1, (a[i + 1]?.at ?? end) - Math.max(f.at, start)) }));
  writeFileSync(join(dir, 'frames.txt'), list(used));
  const strips = [];
  for (const [i, c] of caps.entries()) {
    const file = join(dir, `cap-${i}.png`);
    await still(browser, bar(c.text), file, BAR);
    strips.push({ file, ms: (caps[i + 1]?.at ?? end) - c.at });
  }
  writeFileSync(join(dir, 'caps.txt'), list(strips));
  ff('-f', 'concat', '-safe', '0', '-i', join(dir, 'frames.txt'), '-f', 'concat', '-safe', '0', '-i', join(dir, 'caps.txt'),
    '-filter_complex', `[0:v]fps=30,scale=1920:960:flags=lanczos,setsar=1[a];[1:v]fps=30,setsar=1[b];[a][b]vstack=inputs=2:shortest=1`, ...X264, '-t', String((end - start) / 1000), join(OUT, 'work', `${name}.mp4`));
  return { name, seconds: Math.round((end - start) / 1000), frames: used.length, errors };
}

mkdirSync(join(OUT, 'work'), { recursive: true });
const browser = await chromium.launch();
const names = process.env.ONLY ? process.env.ONLY.split(',') : Object.keys(SCENES);
// 화면을 받는 일이 밀리지 않게 둘씩 녹화한다
for (let i = 0; i < names.length; i += 2) for (const r of await Promise.all(names.slice(i, i + 2).map((n) => scene(browser, n)))) console.log(JSON.stringify(r));
if (!process.env.ONLY || process.env.JOIN) {
  for (const [n, html, sec] of [['title', TITLE, 4], ['end', END, 4]]) {
    const png = join(OUT, 'work', `${n}.png`);
    await still(browser, html, png);
    ff('-loop', '1', '-t', String(sec), '-i', png, ...X264, join(OUT, 'work', `${n}.mp4`));
  }
  writeFileSync(join(OUT, 'work', 'all.txt'), ['title', ...Object.keys(SCENES), 'end'].map((n) => `file '${join(OUT, 'work', `${n}.mp4`)}'`).join('\n'));
  ff('-f', 'concat', '-safe', '0', '-i', join(OUT, 'work', 'all.txt'), '-c', 'copy', '-movflags', '+faststart', join(OUT, 'HDH_시연영상.mp4'));
}
await browser.close();
