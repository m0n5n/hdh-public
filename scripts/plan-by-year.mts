// 자동 배치가 학년을 보는지 재기(AM-1): 체험 학생 8명 + 더미 60명의 자동 배치를 졸업 시기 · 학기별 학점 · 학기별 전공기초·전공필수 수 · 두 학년 이상 이른 과목 수로 센다.
//   node --experimental-strip-types scripts/plan-by-year.mts --out <파일.json>                 지금 코드의 값을 파일로
//   node --experimental-strip-types scripts/plan-by-year.mts --before <전.json> --write       전 → 후 표를 docs/measure/plan-by-year.md에 쓴다
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runnerImport } from 'vite';

const root = process.cwd();
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const load = async <T,>(p: string) => (await runnerImport<T>(join(root, p), { configFile: false, resolve: { alias: { '@': join(root, 'src') } }, logLevel: 'error' })).module;
const { loadCurriculum } = await load<typeof import('../src/lib/curriculum/load.ts')>('src/lib/curriculum/load.ts');
const { referenceRoadmap, pickPlan } = await load<typeof import('../src/lib/change/index.ts')>('src/lib/change/index.ts');
const { RoadmapSchema } = await load<typeof import('../src/lib/roadmap/index.ts')>('src/lib/roadmap/index.ts');
const { STUDENTS, STUDENT_ORDER } = await load<typeof import('../src/features/demo/state.tsx')>('src/features/demo/state.tsx');
const { buildInitialRoadmap } = await load<typeof import('../src/features/demo/data.ts')>('src/features/demo/data.ts');
const { goalCourseCodes } = await load<typeof import('../src/lib/career/goalCourses.ts')>('src/lib/career/goalCourses.ts');
const cur = loadCurriculum();
const years = JSON.parse(readFileSync(arg('years') ?? join(root, 'src/data/timetable/years.json'), 'utf8')).years as Record<string, number>;

interface Row {
  id: string;
  name: string;
  term: number;
  degree: string;
  left: number;
  credits: [number, number][];
  required: [number, number][];
  early: string[];
}
const rows: Row[] = [];
/** 졸업에 필요한 교과를 다 들어 배치할 것이 없는 학생 */
const skipped: string[] = [];
const measure = (id: string, name: string, s: Parameters<typeof referenceRoadmap>[0], roadmap: Parameters<typeof referenceRoadmap>[1], prefer: string[]) => {
  const r = referenceRoadmap(s, roadmap, cur, undefined, prefer);
  if (!r.result) {
    skipped.push(name);
    return;
  }
  const { plan } = pickPlan(r.result);
  const g = plan.verdict.graduation;
  rows.push({
    id,
    name,
    term: g.term,
    degree: `${g.degree.year}.${g.degree.month}`,
    left: plan.verdict.remainingCredits,
    credits: plan.terms.map((t) => [t.term, t.credits]),
    required: plan.terms.map((t) => [t.term, t.items.filter((i) => i.category === '전공기초' || i.category === '전공필수').length]),
    early: plan.terms.flatMap((t) => t.items.flatMap((i) => (i.code && (years[i.code] ?? 0) - Math.min(4, Math.ceil(t.term / 2)) >= 2 ? [`${cur.catalog.get(i.code)?.name}(${years[i.code]}학년 → ${t.term}학기)`] : []))),
  });
};
for (const id of STUDENT_ORDER) {
  const s = STUDENTS[id];
  const r = buildInitialRoadmap(id, s);
  measure(id, s.name ?? id, s, r, goalCourseCodes(s, r, cur));
}
const dummy = JSON.parse(readFileSync(join(root, 'src/data/dummy/students.json'), 'utf8')) as { students: { student: Parameters<typeof referenceRoadmap>[0] }[] };
const { StudentSchema } = await load<typeof import('../src/lib/curriculum/schema.ts')>('src/lib/curriculum/schema.ts');
dummy.students.forEach((d, i) => {
  const s = StudentSchema.parse(d.student);
  const r = RoadmapSchema.parse({ id: `r-d${i}`, title: '더미', program: s.program, slots: s.slots, additions: s.additions, terms: [] });
  measure(`dummy-${i + 1}`, `더미 ${i + 1}`, s, r, []);
});

const out = arg('out');
if (out) writeFileSync(out, JSON.stringify(rows, null, 1));
const sum = (rs: Row[]) => ({
  students: rs.length,
  early: rs.reduce((a, r) => a + r.early.length, 0),
  earlyStudents: rs.filter((r) => r.early.length > 0).length,
  heavy: rs.filter((r) => r.required.some(([, n]) => n > 4)).length,
  spread9: rs.filter((r) => {
    const c = r.credits.slice(0, r.credits.length > 2 ? -1 : undefined).map((x) => x[1]);
    return Math.max(...c) - Math.min(...c) >= 9;
  }).length,
});
console.log(sum(rows));
const beforePath = arg('before');
if (beforePath) {
  const before = JSON.parse(readFileSync(beforePath, 'utf8')) as Row[];
  const by = new Map(before.map((r) => [r.id, r]));
  const later = rows.filter((r) => r.term > by.get(r.id)!.term);
  const changedLeft = rows.filter((r) => r.left !== by.get(r.id)!.left);
  console.log('졸업이 늦어진 학생', later.map((r) => r.id), '남은 학점이 달라진 학생', changedLeft.map((r) => r.id));
  const list = (x: [number, number][]) => x.map(([, n]) => n).join(' · ') || '-';
  const b = sum(before);
  const a = sum(rows);
  const md = [
    '# 자동 배치가 학년을 보게(AM-1): 전 → 후',
    '',
    '만드는 법: `node --experimental-strip-types scripts/plan-by-year.mts --before <전.json> --write`. 전 값은 main baa4467의 코드에 같은 스크립트를 돌린 것이다. 학생은 모두 가상(체험 8명, 더미 60명)이다.',
    '이수 학년은 2026년 시간표의 이수 학년(`src/data/timetable/years.json`)이고 수강 제한이 아니라 권장이다. 학기별 값은 앞으로 다닐 학기를 순서대로 적었다.',
    '',
    `68명 가운데 ${skipped.length}명(${skipped.join(', ')})은 교과를 다 들어 배치할 것이 없어 표에서 뺐다.`,
    '',
    '| 합계 | 전 | 후 |',
    '|---|---|---|',
    `| 졸업 시기가 늦어진 학생 | - | ${later.length}명 |`,
    `| 남은 학점이 달라진 학생 | - | ${changedLeft.length}명 |`,
    `| 두 학년 이상 이른 과목 | ${b.early}개(${b.earlyStudents}명) | ${a.early}개(${a.earlyStudents}명) |`,
    `| 한 학기에 전공기초·전공필수 5과목 이상인 학생 | ${b.heavy}명 | ${a.heavy}명 |`,
    `| 학기 학점 차이 9학점 이상인 학생(마지막 학기 제외) | ${b.spread9}명 | ${a.spread9}명 |`,
    '',
    '| 학생 | 졸업(전 → 후) | 학기별 학점 전 | 후 | 학기별 필수 수 전 | 후 | 두 학년 이상 이른 과목 전 → 후 |',
    '|---|---|---|---|---|---|---|',
    ...rows.map((r) => {
      const p = by.get(r.id)!;
      return `| ${r.name} | ${p.degree} → ${r.degree} | ${list(p.credits)} | ${list(r.credits)} | ${list(p.required)} | ${list(r.required)} | ${p.early.length} → ${r.early.length} |`;
    }),
    '',
    ...(rows.some((r) => r.required.some(([, n]) => n > 4)) ? ['## 풀 수 없었던 몰림', '', ...rows.filter((r) => r.required.some(([, n]) => n > 4)).map((r) => `- ${r.name}: 남은 학기 ${r.required.length}개에 전공기초·전공필수 ${r.required.reduce((a, [, n]) => a + n, 0)}과목`), ''] : []),
    '## 남은 이른 과목',
    '',
    ...(rows.some((r) => r.early.length > 0) ? rows.filter((r) => r.early.length > 0).map((r) => `- ${r.name}: ${r.early.join(', ')}`) : ['없음']),
    '',
  ].join('\n');
  if (process.argv.includes('--write')) writeFileSync(join(root, 'docs/measure/plan-by-year.md'), md);
}
