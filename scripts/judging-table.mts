// 심사 전 전체 점검(T-4) 결과 표: npm run judging이 남긴 test-results/judging/*.json을 읽어 docs/judging-checklist.md에 붙일 표를 찍는다.
//   npm run judging && node --experimental-strip-types scripts/judging-table.mts
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

interface Row {
  student: string;
  screen: string;
  problems: string[];
}
const dir = join(process.cwd(), 'test-results', 'judging');
if (!existsSync(dir)) {
  console.error('test-results/judging이 없어요. 먼저 npm run judging');
  process.exit(1);
}
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
const lines: string[] = [];
lines.push('| 크기 | 묶음 | 연 화면 | 문제 있는 화면 | 모은 링크 | 죽은 링크 |', '|---|---|---|---|---|---|');
const problems: string[] = [];
for (const f of files.filter((f) => !f.includes('numbers')).sort()) {
  const [project, group] = f.replace('.json', '').split('-');
  const d = JSON.parse(readFileSync(join(dir, f), 'utf8')) as { rows: Row[]; links: string[]; dead: string[] };
  const bad = d.rows.filter((r) => r.problems.length);
  lines.push(`| ${project === 'pc' ? 'PC 1440' : '휴대폰 375'} | ${group} | ${d.rows.length} | ${bad.length} | ${d.links.length} | ${d.dead.length} |`);
  for (const r of bad) problems.push(`- ${project} · ${r.student} · ${r.screen}: ${r.problems.join(' / ')}`);
  for (const l of d.dead) problems.push(`- ${project} · ${group}: 죽은 링크 ${l}`);
}
lines.push('', '| 학생 | 크기 | 홈(언제 졸업) | 이수 현황 | 졸업 내비 | 같은가 |', '|---|---|---|---|---|---|');
for (const f of files.filter((f) => f.includes('numbers')).sort()) {
  const project = f.split('-')[0];
  const rows = JSON.parse(readFileSync(join(dir, f), 'utf8')) as { student: string; home: string | null; status: string | null; navigate: string | null; same: boolean }[];
  for (const r of rows) lines.push(`| #${r.student} | ${project === 'pc' ? 'PC' : '휴대폰'} | ${r.home ?? '-'} | ${r.status ?? '-'} | ${r.navigate ?? '-'} | ${r.same ? '같음' : '다름'} |`);
}
lines.push('', problems.length ? '문제:' : '문제: 없음', ...problems);
console.log(lines.join('\n'));
