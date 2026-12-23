// 성능 예산(AF-1): 배포 빌드 뒤 화면마다 "처음 받는 JS"(서버 HTML이 바로 부르는 스크립트, gzip)를 재고 예산을 넘으면 실패한다.
// 화면 안에서 나중에 받는 묶음(next/dynamic · import())은 세지 않는다. 처음 방문자 첫 화면(/)은 교육과정 자료 없이 그려야 하므로 예산이 더 작다.
// CI(.github/workflows/ci.yml)가 npm run build 뒤에 돌린다. 사람이 돌릴 때: npm run build && npm run perf-budget
// 표만 보고 실패로 끝내지 않으려면 --report
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const ROOT = process.cwd();
const APP = join(ROOT, '.next/server/app');
const STATIC = join(ROOT, '.next');
const REPORT = process.argv.includes('--report');

/**
 * 예산(KB, gzip). 목표는 처음 방문자 화면 170KB · 그 밖 250KB지만(docs/measure/mobile-perf-after.md) 아직 못 닿았다
 * (react-dom · 화면 문구 ko.ts · 데이터 검사 zod가 남은 큰 덩어리). 그래서 지금 예산은 "더 무거워지지 않게" 막는 값이다:
 * AF-1 뒤 값(처음 방문자 화면 약 330KB, 가장 무거운 화면은 D-038 뒤 742KB)에 여유 몇 %. 덩어리를 덜어 내면 이 값을 함께 낮춘다.
 */
export const TARGET_KB = { lite: 170, other: 250 } as const;
export const BUDGET_KB: Record<string, number> = { '/': 350, '/about': 350, '/guide': 350 };
const DEFAULT_BUDGET_KB = 770;

function pages(dir: string, prefix = ''): { route: string; file: string }[] {
  const out: { route: string; file: string }[] = [];
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    if (f.isDirectory()) out.push(...pages(join(dir, f.name), `${prefix}/${f.name}`));
    else if (f.name.endsWith('.html') && !f.name.startsWith('_')) {
      const name = f.name.replace(/\.html$/, '');
      out.push({ route: name === 'index' ? prefix || '/' : `${prefix}/${name}`, file: join(dir, f.name) });
    }
  }
  return out;
}

const gz = new Map<string, number>();
function gzipKb(src: string): number {
  if (!gz.has(src)) {
    const file = join(STATIC, src.replace(/^\/_next\//, ''));
    gz.set(src, existsSync(file) ? gzipSync(readFileSync(file)).length : 0);
  }
  return gz.get(src)!;
}

if (!existsSync(APP)) {
  console.error('.next/server/app이 없어요. npm run build 뒤에 돌려 주세요');
  process.exit(1);
}
const rows = pages(APP)
  .map(({ route, file }) => {
    const html = readFileSync(file, 'utf8');
    const srcs = new Set([...html.matchAll(/<script[^>]*\ssrc="(\/_next\/static\/[^"]+\.js)"/g), ...html.matchAll(/<link[^>]*as="script"[^>]*href="(\/_next\/static\/[^"]+\.js)"/g)].map((m) => m[1]));
    const bytes = [...srcs].reduce((s, src) => s + gzipKb(src), 0);
    const budget = BUDGET_KB[route] ?? DEFAULT_BUDGET_KB;
    return { route, kb: Math.round(bytes / 1024), budget, over: bytes / 1024 > budget };
  })
  .sort((a, b) => a.route.localeCompare(b.route));

for (const r of rows) console.log(`${r.over ? '넘음' : '  ok'}  ${r.route.padEnd(24)} ${String(r.kb).padStart(4)}KB / 예산 ${r.budget}KB`);
const over = rows.filter((r) => r.over);
if (over.length > 0 && !REPORT) {
  console.error(`\n처음 받는 JS가 예산을 넘은 화면 ${over.length}개: ${over.map((r) => r.route).join(', ')}`);
  console.error('무거운 부분을 next/dynamic으로 나누거나(docs/measure/mobile-perf-after.md), 꼭 필요하면 scripts/perf-budget.mts의 예산을 근거와 함께 고쳐 주세요');
  process.exit(1);
}
