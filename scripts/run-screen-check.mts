// 화면 점검 한 줄(X-2): npm run screen-check
// 점검 도구 두 개를 한 번에 돌린다. ① scripts/screen-check.mts: 모든 화면 × 체험 학생 8명 × PC·휴대폰(오류·오류 화면·가로 넘침·깨진 내부 링크)
// ② e2e/judging/sweep.judging.ts: 빈 값·잘린 글자·죽은 링크·화면끼리 다른 졸업 시기. 서버가 떠 있지 않으면 배포 빌드를 띄웠다가 끝나면 내린다.
//   npm run build && npm run screen-check          결과표 docs/screen-check.md, 심사 점검 표는 화면에 찍힌다
// 선택: --port 3300  --external(바깥 링크도 열어 봄)  --skip-sweep(①만)  그 밖의 선택(--students, --screens …)은 ①에 그대로 넘긴다
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';

const args = process.argv.slice(2);
const take = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const [, value] = args.splice(i, 2);
  return value ?? fallback;
};
const flag = (name: string): boolean => {
  const i = args.indexOf(`--${name}`);
  if (i >= 0) args.splice(i, 1);
  return i >= 0;
};
const port = take('port', '3300');
const skipSweep = flag('skip-sweep');
const base = `http://localhost:${port}`;

const up = async (): Promise<boolean> => {
  try {
    return (await fetch(base, { signal: AbortSignal.timeout(2000) })).ok;
  } catch {
    return false;
  }
};

let server: ChildProcess | null = null;
if (!(await up())) {
  if (!existsSync('.next/BUILD_ID')) {
    console.error('배포 빌드가 없어요. 먼저 npm run build를 돌려 주세요.');
    process.exit(1);
  }
  server = spawn('npx', ['next', 'start', '-p', port], { stdio: 'ignore' });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 1000));
  if (!(await up())) {
    server.kill();
    console.error(`서버가 뜨지 않았어요(${base}).`);
    process.exit(1);
  }
}

const run = (cmd: string, argv: string[], env: Record<string, string> = {}): number => spawnSync(cmd, argv, { stdio: 'inherit', env: { ...process.env, ...env } }).status ?? 1;
let code = 0;
try {
  code = run('node', ['--experimental-strip-types', 'scripts/screen-check.mts', '--base', base, '--md', 'docs/screen-check.md', ...args]);
  if (!skipSweep) {
    const sweep = run('npx', ['playwright', 'test', '-c', 'playwright.judging.config.ts', '--trace', 'off'], { E2E_PORT: port });
    run('node', ['--experimental-strip-types', 'scripts/judging-table.mts']);
    code = code || sweep;
  }
} finally {
  server?.kill();
}
process.exit(code);
