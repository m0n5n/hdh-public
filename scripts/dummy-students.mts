// 더미 학생 생성기(S-2): npm run dummy:generate  (미리보기)
//   npm run dummy:generate -- --write              src/data/dummy/students.json과 docs/dummy-data.md의 요약 표를 다시 쓴다
//   npm run dummy:generate -- --count 1000          (메모리에서만 만들고 요약만 본다. --write와 함께 쓰지 않는다)
//   --seed 20261130 --upcoming 2026-2               (기본값. 같은 값이면 언제나 같은 결과)
// 계산 모듈은 vite의 runnerImport로 TypeScript 그대로 불러온다(src 아래의 JSON·경로를 그대로 쓰려고).
// 생성 규칙은 src/lib/school/dummyGen.ts, 설명은 docs/dummy-data.md. 모든 학생은 가상이고 _dummy: true다.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const count = Number(arg('count', '60'));
const seed = Number(arg('seed', '20261130'));
const upcomingTerm = arg('upcoming', '2026-2');
const write = process.argv.includes('--write');
if (write && count !== 60) console.warn('주의: 저장하는 더미는 60명이 기본이에요(docs/dummy-data.md).');

const load = async <T,>(p: string) => (await runnerImport<T>(join(root, p), { configFile: false, resolve: { alias: { '@': join(root, 'src') } }, logLevel: 'error' })).module;
const { loadCurriculum } = await load<typeof import('../src/lib/curriculum/load.ts')>('src/lib/curriculum/load.ts');
const { generateDummyStudents, checkDummyRules } = await load<typeof import('../src/lib/school/dummyGen.ts')>('src/lib/school/dummyGen.ts');
const { buildDummyStats, share } = await load<typeof import('../src/features/admin/dummyStats.ts')>('src/features/admin/dummyStats.ts');
const { autoPlan, criticalPath, RoadmapSchema } = await load<typeof import('../src/lib/roadmap/index.ts')>('src/lib/roadmap/index.ts');

const cur = loadCurriculum();
const t0 = performance.now();
const records = generateDummyStudents(cur, { count, seed, upcomingTerm });
const genMs = Math.round(performance.now() - t0);

const violations = records.flatMap((r) => checkDummyRules(cur, r));
let planErrors = 0;
let navErrors = 0;
for (const { student } of records) {
  try {
    autoPlan(student, cur);
  } catch {
    planErrors += 1;
  }
  try {
    criticalPath(student, RoadmapSchema.parse({ id: 'r-dummy', title: '더미', program: student.program, slots: student.slots, additions: student.additions, terms: [] }), cur);
  } catch {
    navErrors += 1;
  }
}
const stats = buildDummyStats(cur, records);
const n = stats.count;

const md = [
  `생성: \`npm run dummy:generate -- --write\` (시드 ${seed}, 기준 학기 ${upcomingTerm}, ${n}명). 이 표는 생성기가 다시 쓴다.`,
  '',
  '| 항목 | 값 |',
  '|---|---|',
  `| 트랙제(융합전공 I) / 학과(심화전공) | ${stats.trackStudents}명 / ${stats.departmentStudents}명 |`,
  `| 입학년도 | ${stats.byYear.map((y) => `${y.year} ${y.count}`).join(', ')} |`,
  `| 휴학 경험 | ${stats.withLeave}명(${share(stats.withLeave, n)}%) |`,
  `| 재수강 기록 | ${stats.withRetake}명(${share(stats.withRetake, n)}%) |`,
  `| 평점 평균(4.5 만점) | ${stats.gpaMean ?? '-'} |`,
  `| 정규 8학기 안에 졸업 가능 | ${stats.outlook.onTime}명(${share(stats.outlook.onTime, n)}%) |`,
  `| 한 학기 늦어짐 | ${stats.outlook.oneLate}명(${share(stats.outlook.oneLate, n)}%) |`,
  `| 두 학기 이상 늦어짐 | ${stats.outlook.twoOrMoreLate}명(${share(stats.outlook.twoOrMoreLate, n)}%) |`,
  `| 늦어지는 이유: 학점 / 비교과 포인트 | ${stats.lateBy.credits}명 / ${stats.lateBy.extracurricular}명 |`,
  `| 서로 다른 조합 | ${stats.combos.length}개 |`,
  `| 규칙 위반(개설 학기·선수과목·학기 한도·폐지 과목·중복 이수·학번) | ${violations.length}건 |`,
  `| 판정 오류 / 자동 배치 오류 / 졸업 내비 오류 | ${stats.errors} / ${planErrors} / ${navErrors} |`,
  '',
  '많은 조합 5개:',
  '',
  '| 조합 | 학생 |',
  '|---|---|',
  ...stats.combos.slice(0, 5).map((c) => `| ${c.primary}${c.secondary ? ` + ${c.secondary}` : ''} | ${c.count} |`),
].join('\n');

console.log(md);
console.log(`\n만든 시간 ${genMs}ms`);
if (violations.length) console.log(violations.slice(0, 20));

if (write) {
  const file = {
    _dummy: true,
    _note: '더미 학생(모두 가상). 실제 학생 정보가 아니다. 학교 공개 교육과정·시간표·비교과 목록 위에서 scripts/dummy-students.mts가 시드를 고정해 만들었다. 손으로 고치지 않는다(docs/dummy-data.md).',
    seed,
    upcomingTerm,
    count: n,
    students: records,
  };
  // 한 학생이 한 줄(검토할 때 차이를 보기 쉽게)
  const body = `{\n${Object.entries(file)
    .filter(([k]) => k !== 'students')
    .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`)
    .join('\n')}\n  "students": [\n${records.map((r) => `    ${JSON.stringify(r)}`).join(',\n')}\n  ]\n}\n`;
  writeFileSync(join(root, 'src/data/dummy/students.json'), body);
  const doc = join(root, 'docs/dummy-data.md');
  const text = readFileSync(doc, 'utf8');
  const next = text.replace(/(<!-- dummy-summary:start -->\n)[\s\S]*?(\n<!-- dummy-summary:end -->)/, `$1${md}$2`);
  writeFileSync(doc, next);
  console.log('썼다: src/data/dummy/students.json, docs/dummy-data.md(요약 표)');
}
if (violations.length || stats.errors || planErrors || navErrors) process.exit(1);
