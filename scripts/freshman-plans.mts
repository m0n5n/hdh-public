// 신입생 자동 계획 재기(AN-1): 모든 학부·학과의 신입생(가상)을 만들어 첫 로드맵의 졸업 시기 · 오류 · 1·2학년의 안 열린 과목 · 이른 과목 · 겹친 과목을 센다.
//   node --experimental-strip-types scripts/freshman-plans.mts --out <파일.json>               지금 코드의 값을 파일로
//   node --experimental-strip-types scripts/freshman-plans.mts --before <전.json> --write      전 → 후 표를 docs/measure/freshman-plans.md에 쓴다
// 화면과 같은 길(온보딩 buildStudent → buildInitialRoadmap)로 만들고 checkRoadmap으로 센다.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runnerImport } from 'vite';

const root = process.cwd();
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const load = async <T,>(p: string) => (await runnerImport<T>(join(root, p), { configFile: false, resolve: { alias: { '@': join(root, 'src') } }, logLevel: 'error' })).module;
const { buildInitialRoadmap, cur, directory } = await load<typeof import('../src/features/demo/data.ts')>('src/features/demo/data.ts');
const { buildStudent } = await load<typeof import('../src/lib/entry/build-student.ts')>('src/lib/entry/build-student.ts');
const { ADVISORY_PROBLEMS, checkRoadmap } = await load<typeof import('../src/lib/roadmap/check.ts')>('src/lib/roadmap/check.ts');
const { graduationCalendar } = await load<typeof import('../src/lib/roadmap/index.ts')>('src/lib/roadmap/index.ts');
const { affiliationOptions, unitsOfAffiliation, collegeOfUnit } = await load<typeof import('../src/features/entry/viewModel.ts')>('src/features/entry/viewModel.ts');
const { YEARS } = { YEARS: JSON.parse(readFileSync(join(root, 'src/data/timetable/years.json'), 'utf8')).years as Record<string, number> };

/** 올해(2026) 입학 신입생. 화면은 오늘 날짜로 정하지만 재는 값은 날짜와 상관없게 고정한다 */
const YEAR = 2026;
const CAPSTONE = /캡스톤|종합설계|졸업작품|졸업논문/;

interface Row {
  affiliation: string;
  primary: string;
  secondary: string;
  degree: string;
  /** 점검이 막는 문제(권고 제외) */
  errors: string[];
  complete: boolean;
  /** 1·2학년에 놓인 2026년에 안 열린 과목 */
  staleEarly: string[];
  /** 이수 학년보다 두 학년 이상 이르거나, 자료가 없는 캡스톤·종합설계가 1·2학년에 있거나, 자료 없는 전공필수가 1학년에 있는 과목 */
  early: string[];
  /** 이름이 같은 과목이 두 번 이상 */
  dup: string[];
  /** 학과에 확인할 과목(2026년에 안 열린 과목) 수 */
  confirm: number;
}

const rows: Row[] = [];
const NO_PARSE = { header: { admissionYear: null, affiliation: null, gradeYear: null }, terms: [], courses: [], ungraded: [], overall: null, schoolCategories: null, unitRows: [], unreadLines: [] };
function run(affiliation: string, primary: string, secondary: string | null) {
  const student = buildStudent(NO_PARSE, {
    displayName: '나',
    admissionYear: YEAR,
    affiliation,
    college: collegeOfUnit(directory, primary),
    program: secondary ? 'convergence-1' : 'deep',
    slots: { primary, ...(secondary ? { secondary } : {}) },
  });
  const r = buildInitialRoadmap('me', student, []);
  const check = checkRoadmap(student, r, cur);
  const cat = (code: string) => {
    for (const id of [primary, secondary]) {
      const hit = id ? cur.units.get(id)!.versions.at(-1)!.courses.find((c) => c.code === code) : undefined;
      if (hit) return hit.category;
    }
    return null;
  };
  const placed = r.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' ? [{ term: t.term, code: i.code, name: cur.catalog.get(i.code)?.name ?? i.code }] : [])));
  const grade = (term: number) => Math.min(4, Math.ceil(term / 2));
  const label = (p: { term: number; name: string }) => `${p.name}(${p.term}학기)`;
  const byName = new Map<string, number>();
  for (const p of placed) byName.set(p.name.replace(/\s/g, ''), (byName.get(p.name.replace(/\s/g, '')) ?? 0) + 1);
  const g = graduationCalendar(student, check.graduationTerm);
  rows.push({
    affiliation,
    primary: cur.units.get(primary)!.name,
    secondary: secondary ? cur.units.get(secondary)!.name : '-',
    degree: `${g.degree.year}.${g.degree.month}`,
    errors: check.problems.filter((p) => !ADVISORY_PROBLEMS.has(p.kind)).map((p) => p.kind),
    complete: check.complete,
    staleEarly: placed.filter((p) => p.term <= 4 && cur.catalog.get(p.code)?.recentOffering).map(label),
    early: placed.filter((p) => (YEARS[p.code] ? YEARS[p.code] - grade(p.term) >= 2 : CAPSTONE.test(p.name) ? p.term <= 4 : cat(p.code) === '전공필수' && p.term <= 2)).map(label),
    dup: [...byName].filter(([, n]) => n > 1).map(([n]) => n),
    confirm: placed.filter((p) => cur.catalog.get(p.code)?.recentOffering).length,
  });
}

// 상상력인재학부(자유전공)는 자기 전공이 없고 다른 소속의 전공을 고르므로 두 번 세지 않는다
for (const a of affiliationOptions(directory, cur).filter((x) => x.id !== '상상력인재학부')) {
  const units = unitsOfAffiliation(directory, cur, a.id);
  units.forEach((u, i) => {
    const kind = cur.units.get(u.id)!.kind;
    if (kind === 'track') run(a.label, u.id, units[(i + 1) % units.length].id);
    else run(a.label, u.id, null);
  });
}

const out = arg('out');
if (out) writeFileSync(out, JSON.stringify(rows, null, 1));
const count = (rs: Row[]) => ({
  신입생: rs.length,
  '오류가 있는 신입생': rs.filter((r) => r.errors.length > 0 || !r.complete).length,
  '1·2학년의 안 열린 과목': rs.reduce((n, r) => n + r.staleEarly.length, 0),
  '이른 과목': rs.reduce((n, r) => n + r.early.length, 0),
  '겹친 과목': rs.reduce((n, r) => n + r.dup.length, 0),
});
const now = count(rows);
console.log(now);
for (const r of rows) if (r.errors.length || !r.complete || r.staleEarly.length || r.early.length || r.dup.length) console.log(r.affiliation, r.primary, '+', r.secondary, r.degree, r.complete ? '' : '미충족', r.errors.join(','), '| 안열림', r.staleEarly.join(', '), '| 이름', r.early.join(', '), '| 겹침', r.dup.join(', '));

// 전 → 후 표
const beforeFile = arg('before');
if (beforeFile && process.argv.includes('--write')) {
  const before = JSON.parse(readFileSync(beforeFile, 'utf8')) as Row[];
  const was = count(before);
  const key = (r: Row) => `${r.affiliation}|${r.primary}|${r.secondary}`;
  const old = new Map(before.map((r) => [key(r), r]));
  const cell = (a: number | undefined, b: number) => (a === b ? String(b) : `${a ?? '-'} → ${b}`);
  const errs = (r?: Row) => (r ? r.errors.length + (r.complete || r.errors.length ? 0 : 1) : undefined);
  const lines = [
    '# 신입생 자동 계획 (AN-1)',
    '',
    '가상 신입생 한 명씩을 모든 트랙 · 학과마다 만들어 재었어요. 트랙은 같은 학부의 다음 트랙과 짝지었고, 화면과 같은 함수(`buildStudent` → `buildInitialRoadmap` → `checkRoadmap`)를 써요.',
    '실제 학생의 자료는 없어요. 다시 재기: `node --experimental-strip-types scripts/freshman-plans.mts --out <파일>`.',
    '',
    '- 오류: 로드맵 점검이 "고쳐야 해요"로 세는 문제, 또는 8학기로 졸업요건을 못 채운 것.',
    '- 안 열린: 1 · 2학년에 놓인 과목 가운데 최근(2026학년도)에 열리지 않은 과목.',
    '- 이른: 이수 학년보다 두 학년 이상 이른 과목. 학년 자료가 없으면 1 · 2학년의 캡스톤 · 종합설계와 1학년의 전공필수.',
    '- 겹친: 이름이 같은 과목이 두 번 들어간 것.',
    '- 확인: 3학년 이후에 놓인, 최근 안 열린 과목. 화면에서 "학과에 확인할 과목"으로 알려요.',
    '',
    '## 합계',
    '',
    '| 항목 | 전 | 후 |',
    '| --- | ---: | ---: |',
    ...Object.entries(now).map(([k, v]) => `| ${k} | ${was[k as keyof typeof was]} | ${v} |`),
    '',
    '## 학부 · 학과마다',
    '',
    '| 소속 | 제1트랙(학과) | 제2트랙 | 졸업 | 오류 | 안 열린 | 이른 | 겹친 | 확인 |',
    '| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: |',
    ...rows.map((r) => {
      const b = old.get(key(r));
      return `| ${r.affiliation} | ${r.primary} | ${r.secondary} | ${b && b.degree !== r.degree ? `${b.degree} → ` : ''}${r.degree} | ${cell(errs(b), errs(r)!)} | ${cell(b?.staleEarly.length, r.staleEarly.length)} | ${cell(b?.early.length, r.early.length)} | ${cell(b?.dup.length, r.dup.length)} | ${r.confirm} |`;
    }),
    '',
  ];
  writeFileSync(join(root, 'docs/measure/freshman-plans.md'), lines.join('\n'));
}
