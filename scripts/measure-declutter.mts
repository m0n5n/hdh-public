// 덜어내기(D-016) 전·후 측정: 휴대폰 375×812(기본)에서 화면마다 "첫 화면"(스크롤 전)을 잰다. 계산과 상관없는 화면 점검이라 npm test에는 넣지 않는다.
//   ① 글자 수: main 안에서 첫 화면에 보이는 글자(공백 뺌)
//   ② 설명 글자: ①에서 숫자·기호, 누를 것의 이름(숫자·기호를 뺀 글자가 20자 이하인 button·a·summary·label 글자), 과목명([data-course-name]), 과목 줄([data-course-row]의 이수구분 짧은 글자·이유 칩·학점)을 뺀 것
//   ③ 버튼 수: main 안에서 첫 화면에 보이는 누를 것(button, a[href], [role=button], summary, select, input). 목록 항목(li, [data-list-row]) 안의 것은 버튼이 아니라 목록으로 보고 뺀다
//   ④ 카드 수: main 안에서 첫 화면에 보이는 가장 바깥 카드(class에 rounded-card)
//   ⑤ 첫 주요 내용까지 스크롤: [data-main-content](없으면 화면 머리 다음 첫 카드)가 화면 아래에서 120px 이상 보이려면 내려야 하는 길이(px)
// 화면 표시: 각 화면의 첫 주요 내용에 data-main-content, 과목명에 data-course-name, 과목 한 줄에 data-course-row를 단다(없는 옛 화면은 위의 대신 규칙으로 잰다).
//
// 사람이 다시 돌릴 명령(브라우저는 설치된 Playwright Chromium, 내려받지 않음):
//   # 1) "전" 값: P-1 전 main(1f938c3, PR #42 머지)을 따로 빌드해 3400에 띄우고 잰다
//   git worktree add ../hdh-main 1f938c3 && (cd ../hdh-main && npm ci && npm run build && npx next start -p 3400 &)
//   node --experimental-strip-types scripts/measure-declutter.mts --base http://localhost:3400 --json docs/measure/before.json
//   # 2) "후" 값: 이 브랜치를 빌드해 3300에 띄우고 잰다
//   npm run build && (npx next start -p 3300 &)
//   node --experimental-strip-types scripts/measure-declutter.mts --base http://localhost:3300 --json docs/measure/after.json --compare docs/measure/before.json --md docs/measure/table.md
//   # 3) 정리: 서버를 끄고 git worktree remove --force ../hdh-main
// 선택: 학생 --students song,kim,park, 폭 --width 375(1024 이상이면 높이 900).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from '@playwright/test';

export const SCREENS = [
  { id: 'home', name: '홈', path: '' },
  { id: 'plan', name: '계획', path: 'plan' },
  { id: 'roadmap', name: '진로 로드맵', path: 'roadmap' },
  { id: 'check', name: '현황', path: 'check' },
  { id: 'status', name: '이수 현황', path: 'status' },
  { id: 'navigate', name: '졸업 내비', path: 'navigate' },
  { id: 'act', name: '활동', path: 'act' },
  { id: 'activities', name: '비교과', path: 'activities' },
  { id: 'help', name: '도움', path: 'help' },
  { id: 'compare', name: '만약에 비교함', path: 'compare' },
] as const;

export interface Measure {
  chars: number;
  descChars: number;
  buttons: number;
  cards: number;
  scroll: number;
}
export type Result = Record<string, Record<string, Measure>>; // 학생 → 화면 → 값

const arg = (name: string, fallback?: string): string | undefined => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
};

/** 브라우저 안에서 도는 측정(문자열로 넘긴다) */
const MEASURE = `(() => {
  const vh = window.innerHeight, vw = window.innerWidth;
  const main = document.querySelector('main');
  if (!main) return { chars: 0, descChars: 0, buttons: 0, cards: 0, scroll: 0 };
  const visible = (el) => {
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) return false;
    if (el.closest('[aria-hidden="true"],[hidden],[inert]')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
  };
  let chars = 0, desc = 0;
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = (n.textContent || '').replace(/\\s+/g, '');
    if (!t) continue;
    const p = n.parentElement;
    if (!p || !visible(p)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= vh) continue;
    chars += t.length;
    if (p.closest('[data-course-name],[data-course-row],select,.sr-only')) continue;
    // 누를 것의 이름(짧은 라벨, 20자 이하)은 설명 글자로 세지 않는다. 링크 안에 든 설명 문장은 센다
    // 이름 길이는 숫자·기호를 뺀 글자로 잰다(할 일 제목의 날짜 "(2027.1.18~1.22)" 때문에 버튼 이름이 설명으로 잡히지 않게)
    const btn = p.closest('button,a,[role=button],summary,label');
    if (btn && (btn.textContent || '').replace(/\\s+/g, '').replace(/[0-9.,·/%+\\-~()]/g, '').length <= 20) continue;
    desc += t.replace(/[0-9.,·/%+\\-~()]/g, '').length;
  }
  const btns = [...main.querySelectorAll('button,a[href],[role=button],summary,select,input:not([type=hidden])')].filter((b) => visible(b) && !b.closest('.sr-only,li,[data-list-row]'));
  const cardEls = [...main.querySelectorAll('[class*="rounded-card"]')].filter((c) => visible(c) && !c.parentElement.closest('[class*="rounded-card"]'));
  let target = main.querySelector('[data-main-content]');
  if (!target) {
    const all = [...main.querySelectorAll('[class*="rounded-card"]')].filter((c) => !c.parentElement.closest('[class*="rounded-card"]') && c.getBoundingClientRect().height > 0);
    target = all[0] || null;
  }
  let scroll = 0;
  if (target) {
    const r = target.getBoundingClientRect();
    scroll = Math.max(0, Math.round(r.top + window.scrollY + Math.min(120, r.height) - vh));
  }
  return { chars, descChars: desc, buttons: btns.length, cards: cardEls.length, scroll };
})()`;

async function run() {
  const base = arg('--base', 'http://localhost:3100')!;
  const width = Number(arg('--width', '375'));
  const height = width < 1024 ? 812 : 900;
  const students = arg('--students', 'song,kim,park')!.split(',');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width < 1024, hasTouch: width < 1024, deviceScaleFactor: 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul', reducedMotion: 'reduce' });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('hdh-intro-seen', '1');
      localStorage.setItem('hdh-install-hint', '1');
    } catch {
      /* 저장이 막힌 브라우저 */
    }
  });
  const result: Result = {};
  for (const s of students) {
    result[s] = {};
    for (const sc of SCREENS) {
      const page = await ctx.newPage();
      // 막 띄운 서버는 첫 요청이 늦을 때가 있어 한 번 더 열어 본다
      for (let attempt = 0; ; attempt++) {
        try {
          await page.goto(`${base}/${sc.path}#${s}/${sc.path || 'home'}`);
          await page.locator('main').first().waitFor({ timeout: 20_000 });
          break;
        } catch (e) {
          if (attempt >= 1) throw e;
        }
      }
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(800);
      result[s][sc.id] = (await page.evaluate(MEASURE)) as Measure;
      await page.close();
    }
  }
  await browser.close();
  const json = arg('--json');
  if (json) {
    mkdirSync(dirname(json), { recursive: true });
    writeFileSync(json, JSON.stringify({ width, measuredAt: new Date().toISOString(), result }, null, 2) + '\n');
  }
  const cmp = arg('--compare');
  const before: Result | null = cmp ? JSON.parse(readFileSync(cmp, 'utf8')).result : null;
  const md = table(result, before, students);
  console.log(md);
  const mdOut = arg('--md');
  if (mdOut) {
    mkdirSync(dirname(mdOut), { recursive: true });
    writeFileSync(mdOut, md + '\n');
  }
}

const pair = (b: number | undefined, a: number) => (b === undefined ? `${a}` : `${b} → ${a}`);

/** 측정표(마크다운). 전 값이 있으면 "전 → 후" */
export function table(after: Result, before: Result | null, students: string[]): string {
  const lines: string[] = [];
  for (const s of students) {
    lines.push(`#${s} (휴대폰 첫 화면)`, '', '| 화면 | 글자 수 | 설명 글자 | 버튼 | 카드 | 첫 주요 내용까지 스크롤(px) |', '|---|---|---|---|---|---|');
    for (const sc of SCREENS) {
      const a = after[s]?.[sc.id];
      if (!a) continue;
      const b = before?.[s]?.[sc.id];
      lines.push(`| ${sc.name} | ${pair(b?.chars, a.chars)} | ${pair(b?.descChars, a.descChars)} | ${pair(b?.buttons, a.buttons)} | ${pair(b?.cards, a.cards)} | ${pair(b?.scroll, a.scroll)} |`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

if (process.argv[1]?.endsWith('measure-declutter.mts')) await run();
