// 운영 대시보드 "자료 관리"(D-060)의 계산: 붙여 넣은 표 → 고칠 곳, 바뀐 점, 적용하면 달라지는 것, 저장소에 올릴 파일. 화면 없이 계산만.
// 줄을 읽는 규칙은 변환 명령(npm run curriculum:import 등)과 같은 함수이고, 적용 전에 학생 화면이 쓰는 검사(load*)를 그대로 한 번 더 통과시킨다.
import catalogJson from '@/data/curriculum/catalog.json';
import { unitFiles } from '@/data/curriculum/units';
import { adminText } from '@/content/admin';
import { CALENDAR_FILES, nextPeriod, parseCalendar, type Calendar, type CalendarKind } from '@/lib/calendar';
import { calendarFileText, readCalendar, type TableEvent } from '@/lib/calendar/table';
import { parseTable } from '@/lib/center/csv';
import type { CenterData } from '@/lib/center/override';
import { curriculumFrom, type Curriculum } from '@/lib/curriculum/load';
import { catalogText, type Course } from '@/lib/curriculum/table';
import { unitTable, unitText, updateUnit, UNIT_HEADERS, type UnitFile } from '@/lib/curriculum/unitTable';
import type { Student } from '@/lib/curriculum/schema';
import { assess } from '@/lib/engine/assess';
import { openRecruiting, parseExCatalog, PROGRAMS_FILE } from '@/lib/extracurricular';
import { matchRecruit, programsText, readRecruit, RECRUIT_HEADERS, withRecruiting, COMPETENCY_IDS, type RecruitFile, type RecruitItem } from '@/lib/extracurricular/recruitTable';

const t = adminText.data;

export type DataKind = keyof CenterData;
export const DATA_KINDS: readonly DataKind[] = ['calendar', 'recruiting', 'curriculum'];

export interface Preview {
  /** 읽은 줄 수(머리글 빼고) */
  rows: number;
  errors: string[];
  warnings: string[];
  added: string[];
  changed: { name: string; from: string; to: string }[];
  removed: string[];
  /** 적용하면 학생 화면에서 달라지는 것 */
  effects: string[];
  /** 적용할 값. 고칠 곳이 있거나 바뀐 것이 없으면 null */
  data: unknown;
  /** 저장소에 올릴 파일 */
  files: { path: string; text: string }[];
}
const fail = (rows: number, errors: string[]): Preview => ({ rows, errors, warnings: [], added: [], changed: [], removed: [], effects: [], data: null, files: [] });

/** 표 → 엑셀에 붙여 넣는 글(탭으로 나눔) */
export const tsvOf = (table: readonly (readonly string[])[]): string => table.map((r) => r.map((c) => (/[\t\n"]/.test(c) ? `"${c.replaceAll('"', '""')}"` : c)).join('\t')).join('\n');

const range = (p: { start: string; end: string }) => (p.start === p.end ? p.start : `${p.start} ~ ${p.end}`);

// ---------- 학사일정 ----------

type CalendarFile = { _note: string; _source: string[]; years: { from: number; to: number }; events: TableEvent[] };
export const calendarFile = (applied: CenterData): CalendarFile => (applied.calendar?.data ?? CALENDAR_FILES[0]) as CalendarFile;
const yearOf = (e: { start: string }) => Number(e.start.slice(0, 4));

export const calendarTable = (f: CalendarFile): string[][] => [['시작일', '끝일', '일정'], ...f.events.map((e) => [e.start, e.end, e.name])];

/** 학생 화면이 날짜를 찾는 신청 기간 */
const PERIODS: CalendarKind[] = ['registration', 'track-change', 'track-select', 'extra-unit', 'transfer', 'leave-return'];

export function previewCalendar(text: string, applied: CenterData, today: string): Preview {
  const table = parseTable(text);
  const r = readCalendar(table);
  if (r.errors.length > 0) return fail(Math.max(0, table.length - 1), r.errors);
  const now = calendarFile(applied);
  // 표에 든 해의 일정만 갈아 끼운다(다음 해 표만 넣어도 올해 일정은 남는다)
  const covered = new Set(r.events.map(yearOf));
  const kept = now.events.filter((e) => !covered.has(yearOf(e)));
  const before = now.events.filter((e) => covered.has(yearOf(e)));
  const id = (e: TableEvent) => `${e.start}|${e.end}|${e.name}`;
  const beforeIds = new Set(before.map(id));
  const afterIds = new Set(r.events.map(id));
  const added = r.events.filter((e) => !beforeIds.has(id(e)));
  const removed = before.filter((e) => !afterIds.has(id(e)));
  // 같은 해 · 같은 이름이 하나씩 사라지고 생겼으면 날짜가 바뀐 것
  const changed: Preview['changed'] = [];
  for (const a of [...added]) {
    const same = (e: TableEvent) => e.name === a.name && yearOf(e) === yearOf(a);
    const from = removed.filter(same);
    if (from.length !== 1 || added.filter(same).length !== 1) continue;
    changed.push({ name: a.name, from: range(from[0]), to: range(a) });
    added.splice(added.indexOf(a), 1);
    removed.splice(removed.indexOf(from[0]), 1);
  }
  const events = [...kept, ...r.events].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const years = { from: Math.min(...events.map(yearOf)), to: Math.max(...events.map(yearOf)) };
  const file: CalendarFile = { _note: t.calendar.note(years.from, years.to), _source: r.source ? [...new Set([...now._source, r.source])] : now._source, years, events };
  let next: Calendar;
  try {
    next = parseCalendar([file]);
  } catch (e) {
    return fail(table.length - 1, [(e as Error).message]);
  }
  const old = parseCalendar([now]);
  const say = (cal: Calendar, kind: CalendarKind) => {
    const p = nextPeriod(cal, kind, today);
    return p ? range(p) : t.calendar.none;
  };
  const effects = PERIODS.map((kind) => [kind, say(old, kind), say(next, kind)] as const)
    .filter(([, a, b]) => a !== b)
    .map(([kind, a, b]) => t.change(t.calendar.periods[kind as keyof typeof t.calendar.periods], a, b));
  const lastDay = (c: Calendar) => c.events.map((e) => e.end).sort().at(-1)!;
  if (lastDay(old) !== lastDay(next)) effects.push(t.change(t.calendar.until, lastDay(old), lastDay(next)));
  const none = added.length + removed.length + changed.length === 0;
  return {
    rows: table.length - 1,
    errors: [],
    warnings: [...(r.duplicates > 0 ? [t.duplicates(r.duplicates)] : []), ...(removed.length > before.length / 2 && before.length > 0 ? [t.manyRemoved(removed.length, before.length)] : [])],
    added: added.map((e) => `${range(e)} ${e.name}`),
    changed,
    removed: removed.map((e) => `${range(e)} ${e.name}`),
    effects: effects.length > 0 || none ? effects : [t.calendar.same],
    data: none ? null : file,
    files: none ? [] : [{ path: 'src/data/calendar/haksa-2026-2027.json', text: calendarFileText(file, events) }],
  };
}

// ---------- 모집 중 비교과 ----------

type ProgramsFile = Omit<RecruitFile, 'programs' | 'recruiting'> & { programs: (RecruitFile['programs'][number] & { name: string })[]; recruiting: { asOf: string; items: RecruitItem[] } };
const programsFile = PROGRAMS_FILE as unknown as ProgramsFile;
export const recruiting = (applied: CenterData): { asOf: string; items: RecruitItem[] } => (applied.recruiting?.data as { asOf: string; items: RecruitItem[] } | undefined) ?? programsFile.recruiting;
const dotted = (ymd: string) => ymd.replaceAll('-', '.');
const periodText = (p: { from: string; to: string }) => `${dotted(p.from)} ~ ${dotted(p.to)}`;
const competencyText = (ids: readonly string[]) => ids.map((id) => COMPETENCY_IDS.find(([, x]) => x === id)?.[0] ?? id).join('·');

export const recruitTable = (items: readonly RecruitItem[]): string[][] => [
  RECRUIT_HEADERS,
  ...items.map((i) => [i.no, i.name, i.department, String(i.points), i.applyUnit, periodText(i.applyPeriod), periodText(i.runPeriod), competencyText(i.competencies), i.category, i.certified ? 'Y' : '', i.url]),
];

export function previewRecruiting(text: string, applied: CenterData, today: string, asOf: string, cur: Curriculum): Preview {
  const table = parseTable(text);
  const now = recruiting(applied);
  const byNo = new Map(now.items.map((i) => [i.no, i]));
  const names = programsFile.programs.map((p) => ({ id: p.id, name: p.name, semesterLabel: '' }));
  const r = readRecruit(table, (row) => byNo.get(row['프로그램번호'])?.programId ?? matchRecruit(row['프로그램명'].normalize('NFC'), names));
  if (r.errors.length > 0) return fail(Math.max(0, table.length - 1), r.errors);
  const file = withRecruiting(programsFile, r.items, asOf);
  const base = withRecruiting(programsFile, now.items, now.asOf);
  let opens: [number, number];
  try {
    opens = [openRecruiting(parseExCatalog(base, cur), today).length, openRecruiting(parseExCatalog(file, cur), today).length];
  } catch (e) {
    return fail(table.length - 1, [(e as Error).message]);
  }
  const nos = new Set(r.items.map((i) => i.no));
  const line = (i: RecruitItem) => t.recruiting.line(periodText(i.applyPeriod), i.points);
  const changed = r.items
    .map((i) => ({ i, old: byNo.get(i.no) }))
    .filter(({ i, old }) => old && JSON.stringify(old) !== JSON.stringify(i))
    .map(({ i, old }) => ({ name: i.name, from: line(old!), to: line(i) === line(old!) ? t.recruiting.other : line(i) }));
  const added = r.items.filter((i) => !byNo.has(i.no)).map((i) => i.name);
  const removed = now.items.filter((i) => !nos.has(i.no)).map((i) => i.name);
  const none = added.length + removed.length + changed.length === 0 && asOf === now.asOf;
  return {
    rows: table.length - 1,
    errors: [],
    warnings: [],
    added,
    changed,
    removed,
    effects: none
      ? []
      : [
          t.change(t.recruiting.open(today), t.count(opens[0]), t.count(opens[1])),
          t.recruiting.linked(r.items.filter((i) => i.programId).length, r.items.length),
          ...(asOf !== now.asOf ? [t.change(t.recruiting.asOf, now.asOf, asOf)] : []),
        ],
    data: none ? null : { asOf, items: r.items },
    files: none ? [] : [{ path: 'src/data/extracurricular/programs.json', text: programsText(file as unknown as Record<string, unknown>) }],
  };
}

// ---------- 교육과정표 ----------

type CurriculumData = { units: Record<string, unknown>; courses: Course[] };
const curriculumData = (applied: CenterData): CurriculumData => (applied.curriculum?.data as CurriculumData | undefined) ?? { units: {}, courses: [] };

export function currentCourses(applied: CenterData): Course[] {
  const changed = new Map(curriculumData(applied).courses.map((c) => [c.code, c]));
  const base = catalogJson.courses as Course[];
  const known = new Set(base.map((c) => c.code));
  return [...base.map((c) => changed.get(c.code) ?? c), ...[...changed.values()].filter((c) => !known.has(c.code))];
}
export const unitFile = (applied: CenterData, id: string): UnitFile => (curriculumData(applied).units[`${id}.json`] ?? unitFiles[`${id}.json`]) as UnitFile;
/** 과목표를 고칠 수 있는 단위. 과목 일부만 넣은 예시 단위는 뺀다 */
export const UNIT_OPTIONS: readonly { id: string; name: string; kind: string }[] = (Object.values(unitFiles) as UnitFile[])
  .filter((u) => u.sampleOnly !== true)
  .map((u) => ({ id: u.id, name: u.name, kind: u.kind }));

export const curriculumTable = (applied: CenterData, id: string, from: number): string[][] => unitTable(unitFile(applied, id), new Map(currentCourses(applied).map((c) => [c.code, c])), from);
export { UNIT_HEADERS };

export interface ImpactInput {
  /** 졸업요건을 다시 계산해 볼 체험 학생 */
  students: readonly { name: string; student: Student }[];
  /** 과목마다 다음 학기에 계획한 학생 수(가상 학생, 5명 이상만) */
  planned: ReadonlyMap<string, number>;
}

export function previewCurriculum(text: string, applied: CenterData, id: string, from: number, impact: ImpactInput): Preview {
  const table = parseTable(text);
  const unit = unitFile(applied, id);
  const courses = currentCourses(applied);
  const u = updateUnit(table, unit, courses, from);
  if (!u.file) return { ...fail(Math.max(0, table.length - 1), u.errors), warnings: u.warnings };
  const saved = curriculumData(applied);
  const merged = new Map([...saved.courses, ...u.courses].map((c) => [c.code, c]));
  const data: CurriculumData = { units: { ...saved.units, [`${id}.json`]: u.file }, courses: [...merged.values()] };
  let now: Curriculum;
  let next: Curriculum;
  try {
    now = curriculumFrom(saved.units, saved.courses);
    next = curriculumFrom(data.units, data.courses);
  } catch (e) {
    return fail(table.length - 1, [(e as Error).message]);
  }
  const names = new Map([...courses, ...u.catalog].map((c) => [c.code, c.name]));
  const nameOf = (code: string) => names.get(code) ?? code;
  const isNew = !unit.versions.some((v) => v.years.from === from);
  const none = !isNew && u.added.length + u.removed.length + u.changed.length === 0 && u.courses.length === 0 && JSON.stringify(u.file.versions) === JSON.stringify(unit.versions);
  const moved = impact.students.flatMap(({ name, student }) => {
    const [a, b] = [now, next].map((c): Record<string, string> => {
      const { report, graduation } = assess(student, c);
      return {
        [t.curriculum.left]: t.credits(report.remaining.credits),
        [t.curriculum.major]: t.credits(report.remaining.majorCredits),
        [t.curriculum.required]: t.count(report.slots.reduce((n, x) => n + x.missingRequired.length, 0)),
        [t.curriculum.grad]: graduation.label,
      };
    });
    const diff = Object.keys(a).filter((k) => a[k] !== b[k]);
    return diff.length > 0 ? [`${name}: ${diff.map((k) => t.change(k, a[k], b[k])).join(', ')}`] : [];
  });
  const planned = u.removed.flatMap((c) => (impact.planned.has(c) ? [t.curriculum.planned(nameOf(c), impact.planned.get(c)!)] : []));
  return {
    rows: table.length - 1,
    errors: [],
    warnings: u.warnings,
    added: u.added.map(nameOf),
    changed: u.changed.map((c) => ({ name: nameOf(c.code), from: c.from, to: c.to })),
    removed: u.removed.map(nameOf),
    effects: none ? [] : [...(isNew ? [t.curriculum.fresh(from)] : []), ...(moved.length > 0 ? moved : [t.curriculum.same(impact.students.length)]), ...planned],
    data: none ? null : data,
    files: none
      ? []
      : [
          { path: `src/data/curriculum/units/${id}.json`, text: unitText(u.file) },
          ...(u.courses.length > 0 ? [{ path: 'src/data/curriculum/catalog.json', text: catalogText(catalogJson._note, u.catalog) }] : []),
        ],
  };
}
