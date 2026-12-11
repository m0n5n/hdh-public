// 화면 배치 점검(D-012): 헤드리스 Chrome으로 학생 × 화면 × 화면 폭을 열어
//   ① 가로 스크롤이 생기는지(document.scrollingElement.scrollWidth ≤ 화면 폭)
//   ② (--shots 폴더를 주면) 화면 이미지를 남긴다.
//   ③ 문서 높이(scrollHeight, 첫 화면에서 스크롤해야 하는 길이 = 문서 높이 - 화면 높이)를 기록한다. --json 파일을 주면 결과를 적는다(K-5 전·후 비교).
// 먼저 개발 서버나 프로덕션 서버를 띄운다(npm run dev). 계산과는 상관없는 화면 점검이라 npm test에는 넣지 않는다.
//   node --experimental-strip-types scripts/layout-check.mts --base http://localhost:3000
//   node --experimental-strip-types scripts/layout-check.mts --base http://localhost:3000 --shots design/screens/D-012/after --widths 375,1440
// Chrome 위치는 CHROME_PATH 환경 변수로 바꿀 수 있다. 넘치는 화면이 하나라도 있으면 끝 코드 1.
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const STUDENTS = ['kim', 'park', 'han', 'lee', 'choi', 'song'] as const;
export const SCREENS = ['status', 'roadmap', 'navigate', 'change', 'liberal-bingo', 'wrapped', 'activities', 'consult', 'grad', 'notices'] as const;
export const WIDTHS = [1440, 1180, 375, 360] as const;

/** 가로로 넘친 화면인지: 문서 폭이 화면 폭보다 1px 넘게 크면 넘친 것(소수점 반올림 차이는 봐준다) */
export function overflows(scrollWidth: number, viewport: number): boolean {
  return scrollWidth > viewport + 1;
}

const arg = (argv: string[], name: string): string | undefined => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};

function chromePath(): string {
  const env = process.env.CHROME_PATH;
  if (env) return env;
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  const found = candidates.find((c) => existsSync(c));
  if (!found) throw new Error('Chrome을 찾지 못했다. CHROME_PATH를 정해 준다.');
  return found;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Chrome DevTools Protocol 한 페이지 연결 */
class Page {
  private id = 0;
  private pending = new Map<number, (v: unknown) => void>();
  private ws: WebSocket;
  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.onmessage = (e) => {
      const msg = JSON.parse(String(e.data)) as { id?: number; result?: unknown; error?: unknown };
      if (msg.id && this.pending.has(msg.id)) {
        this.pending.get(msg.id)!(msg.error ? Promise.reject(new Error(JSON.stringify(msg.error))) : msg.result);
        this.pending.delete(msg.id);
      }
    };
  }
  static async open(port: number): Promise<Page> {
    const res = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
    const { webSocketDebuggerUrl } = (await res.json()) as { webSocketDebuggerUrl: string };
    const ws = new WebSocket(webSocketDebuggerUrl);
    await new Promise((r, j) => {
      ws.onopen = r;
      ws.onerror = j;
    });
    return new Page(ws);
  }
  send<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = ++this.id;
    return new Promise<T>((resolve) => {
      this.pending.set(id, resolve as (v: unknown) => void);
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval<T>(expression: string): Promise<T> {
    const r = await this.send<{ result: { value: T } }>('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    return r.result.value;
  }
  close() {
    this.ws.close();
  }
}

async function startChrome(): Promise<{ proc: ChildProcess; port: number }> {
  const port = 9300 + Math.floor((process.pid % 500) + 1);
  const dir = mkdtempSync(join(tmpdir(), 'hdh-layout-'));
  const proc = spawn(chromePath(), ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--hide-scrollbars', '--force-device-scale-factor=1', 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/json/version`);
      return { proc, port };
    } catch {
      await wait(200);
    }
  }
  proc.kill();
  throw new Error('Chrome이 뜨지 않았다');
}

export interface Measure {
  student: string;
  screen: string;
  width: number;
  scrollWidth: number;
  /** 문서 높이(px) */
  scrollHeight: number;
  /** 첫 화면에서 아래로 스크롤해야 하는 길이(문서 높이 - 화면 높이) */
  scrollBelow: number;
  ok: boolean;
}

async function main(argv: string[]) {
  const base = (arg(argv, '--base') ?? 'http://localhost:3000').replace(/\/$/, '');
  const shots = arg(argv, '--shots');
  const widths = (arg(argv, '--widths') ?? WIDTHS.join(',')).split(',').map(Number);
  const students = (arg(argv, '--students') ?? STUDENTS.join(',')).split(',');
  const screens = (arg(argv, '--screens') ?? SCREENS.join(',')).split(',');
  const full = argv.includes('--full');
  const json = arg(argv, '--json');
  if (shots) mkdirSync(shots, { recursive: true });
  const { proc, port } = await startChrome();
  const page = await Page.open(port);
  const out: Measure[] = [];
  try {
    await page.send('Page.enable');
    await page.send('Runtime.enable');
    for (const width of widths) {
      const height = width < 768 ? 800 : 900;
      await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
      for (const student of students) {
        for (const screen of screens) {
          await page.send('Page.navigate', { url: 'about:blank' });
          await page.send('Page.navigate', { url: `${base}/#${student}/${screen}` });
          // 체험 데이터는 브라우저에서 읽은 뒤 그린다. 화면 전환·숫자 올라가기가 끝날 때까지 기다린다
          await page.eval(`new Promise((r) => { const t = Date.now(); const f = () => (document.querySelector('main h1') || Date.now() - t > 15000) ? r(true) : setTimeout(f, 100); f(); })`);
          await wait(900);
          const scrollWidth = await page.eval<number>('document.scrollingElement.scrollWidth');
          const scrollHeight = await page.eval<number>('document.scrollingElement.scrollHeight');
          const m = { student, screen, width, scrollWidth, scrollHeight, scrollBelow: Math.max(0, scrollHeight - height), ok: !overflows(scrollWidth, width) };
          out.push(m);
          console.log(`${m.ok ? '  ' : '✗ '}${String(width).padStart(4)}px  ${student.padEnd(5)} ${screen.padEnd(14)} scrollWidth ${scrollWidth}  height ${scrollHeight}`);
          if (shots) {
            // 개발 서버의 Next.js 표시(왼쪽 아래 동그라미)는 화면 이미지에서 뺀다
            await page.eval(`document.querySelectorAll('nextjs-portal').forEach((e) => e.remove())`);
            let clip: Record<string, number> | undefined;
            if (full) {
              const h = await page.eval<number>('document.scrollingElement.scrollHeight');
              clip = { x: 0, y: 0, width, height: Math.min(h, 6000), scale: 1 };
            }
            const r = await page.send<{ data: string }>('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full, ...(clip ? { clip } : {}) });
            writeFileSync(join(shots, `${screen}-${student}-${width}.png`), Buffer.from(r.data, 'base64'));
          }
        }
      }
    }
  } finally {
    page.close();
    proc.kill();
  }
  if (json) writeFileSync(json, JSON.stringify(out, null, 2));
  const bad = out.filter((m) => !m.ok);
  console.log(bad.length === 0 ? `화면 ${out.length}개 모두 가로로 넘치지 않는다.` : `가로로 넘친 화면 ${bad.length}개`);
  if (bad.length > 0) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
