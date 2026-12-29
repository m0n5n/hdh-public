// 단위(트랙 · 학과 등) 하나의 과목표를 표로 꺼내고, 고친 표를 단위 파일과 과목 사전으로 되돌린다(운영 대시보드의 자료 관리).
// 줄을 읽는 규칙은 table.ts 하나다(명령 npm run curriculum:import와 같다).
import { check, toRows, type Course, type Unit, type UnitVersion } from './table';

export const UNIT_HEADERS = ['과목코드', '과목명', '학점', '이수구분', '개설학기', '선수과목'];

export type UnitFile = Unit & Record<string, unknown>;

/** 그 적용 학번 판의 과목표. 수업계획서에서 읽은 선수과목(source가 있는 것)은 표에 넣지 않는다(고쳐도 그대로 남는다) */
export function unitTable(unit: UnitFile, courses: ReadonlyMap<string, Course>, from: number): string[][] {
  const v = unit.versions.find((x) => x.years.from === from) ?? unit.versions[unit.versions.length - 1];
  return [
    UNIT_HEADERS,
    ...v.courses.map((c) => {
      const k = courses.get(c.code);
      const pre = v.prerequisites?.find((p) => p.course === c.code && !p.source);
      return [c.code, k?.name ?? '', String(k?.credits ?? ''), c.category, k?.offered.join('·') ?? '', pre?.requires.join(' ') ?? ''];
    }),
  ];
}

export interface UnitUpdate {
  errors: string[];
  warnings: string[];
  /** 저장소에 그대로 넣을 단위 파일. 고칠 곳이 있으면 null */
  file: UnitFile | null;
  /** 새로 생기거나 값이 바뀐 과목 */
  courses: Course[];
  /** 과목 사전 전체(새 과목은 뒤에 붙인다) */
  catalog: Course[];
  added: string[];
  removed: string[];
  changed: { code: string; from: string; to: string }[];
}

/** 과목의 값을 칸마다: 이름 · 학점 · 이수구분 · 학기 */
const parts = (c: Course | undefined, category: string): string[] => (c ? [c.name, `${c.credits}학점`, category, `${c.offered.join('·')}학기`] : [category]);
/** 바뀐 칸만 */
const differ = (before: string[], after: string[]) => {
  const at = after.flatMap((x, i) => (x === before[i] ? [] : [i]));
  return { from: at.map((i) => before[i] ?? '').join(' '), to: at.map((i) => after[i]).join(' ') };
};

/**
 * 고친 표 → 새 단위 파일. from이 지금 있는 판의 첫 학번이면 그 판을 고치고, 그보다 뒤면 그 학번부터의 새 판을 더하며 앞 판을 닫는다.
 */
export function updateUnit(table: string[][], unit: UnitFile, courses: readonly Course[], from: number): UnitUpdate {
  const none: UnitUpdate = { errors: [], warnings: [], file: null, courses: [], catalog: [...courses], added: [], removed: [], changed: [] };
  const known = new Map(courses.map((c) => [c.code, c]));
  const same = unit.versions.find((v) => v.years.from === from);
  const last = unit.versions[unit.versions.length - 1];
  const base = same ?? last;
  if (!same && from <= last.years.from) return { ...none, errors: [`새 과목표는 ${last.years.from}학번보다 뒤에서 시작해야 해요.`] };
  const [head = [], ...body] = table;
  const fixed: [string, string][] = [
    ['단위ID', unit.id],
    ['단위이름', unit.name],
    ['종류', unit.kind],
    ['소속', unit.affiliation],
    ['단과대학', unit.college ?? ''],
    ['적용학번시작', String(from)],
    ['적용학번끝', same?.years.to ? String(same.years.to) : ''],
  ];
  // 단위 칸은 화면에서 고른 값으로 채운다. 표에 같은 머리글이 있어도 고른 값을 쓴다
  const keep = head.map((h, i) => ({ h: h.trim(), i })).filter(({ h }) => h !== '' && !fixed.some(([k]) => k === h));
  let rows;
  try {
    rows = toRows([[...fixed.map(([k]) => k), ...keep.map(({ h }) => h)], ...body.map((r) => [...fixed.map(([, v]) => v), ...keep.map(({ i }) => r[i] ?? '')])]);
  } catch (e) {
    return { ...none, errors: [(e as Error).message] };
  }
  if (rows.length === 0) return { ...none, errors: ['과목이 한 줄도 없어요.'] };
  const r = check(rows, { courses: [...courses], units: [unit] });
  if (r.errors.length > 0) return { ...none, errors: r.errors, warnings: r.warnings };

  const fresh: UnitVersion = r.units[0].versions[0];
  const before = new Map(base.courses.map((c) => [c.code, c.category]));
  const after = new Map(fresh.courses.map((c) => [c.code, c.category]));
  // 표에 없는 것(과목마다 적어 둔 메모, 수업계획서에서 읽은 선수과목)은 과목이 남아 있으면 그대로 둔다
  const old = new Map(base.courses.map((c) => [c.code, c]));
  const typed = new Map(fresh.prerequisites.map((p) => [p.course, p]));
  const kept = (base.prerequisites ?? []).flatMap((p) => {
    if (typed.has(p.course)) return [typed.get(p.course)!];
    return p.source && after.has(p.course) && p.requires.every((c) => after.has(c)) ? [p] : [];
  });
  const keptFor = new Set(kept.map((p) => p.course));
  const content = {
    courses: fresh.courses.map((c) => ({ ...old.get(c.code), ...c })),
    prerequisites: [...kept, ...fresh.prerequisites.filter((p) => !keptFor.has(p.course))],
  };
  // 고치는 판의 다른 칸(트랙 선택 조건 등)은 그대로, 새 판에는 옮기지 않는다(다시 확인해서 적는다)
  const versions: UnitVersion[] = same
    ? unit.versions.map((v) => (v === same ? { ...v, ...content } : v))
    : [...unit.versions.map((v) => (v === last ? { ...v, years: { ...v.years, to: from - 1 } } : v)), { years: { from }, ...content }];
  const warnings = [...r.warnings];
  if (!same && 'entryConditions' in last) warnings.push(`${from}학번부터의 과목표에는 트랙 선택 조건을 옮기지 않았어요. 학부에 확인한 뒤 단위 파일에 적어 주세요.`);
  const sources = [...new Set([...(unit._source ?? []), ...(r.units[0]._source ?? [])])];
  const catalog = new Map(r.courses.map((c) => [c.code, c]));
  return {
    errors: [],
    warnings,
    file: { ...unit, ...(sources.length > 0 ? { _source: sources } : {}), versions },
    courses: r.courses.filter((c) => JSON.stringify(known.get(c.code)) !== JSON.stringify(c)),
    catalog: r.courses,
    added: [...after.keys()].filter((c) => !before.has(c)),
    removed: [...before.keys()].filter((c) => !after.has(c)),
    changed: [...after.entries()]
      .filter(([code]) => before.has(code))
      .map(([code, category]) => ({ code, ...differ(parts(known.get(code), before.get(code)!), parts(catalog.get(code), category)) }))
      .filter((c) => c.from !== c.to),
  };
}

/** 단위 파일 → 저장소 파일 글(명령과 같은 모양) */
export const unitText = (file: UnitFile): string => `${JSON.stringify(file, null, 2)}\n`;
