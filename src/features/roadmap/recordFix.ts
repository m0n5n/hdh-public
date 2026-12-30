// 들은 과목 고치기의 값(결정 78): 학기 하나의 과목을 옮기고 · 빼고 · 더한 결과로 새 학생 값과 로드맵을 만든다. 화면은 components/RecordFix.tsx가 그린다.
import type { Curriculum } from '../../lib/curriculum/load';
import type { Area, CourseRecord, Grade, Student } from '../../lib/curriculum/schema';
import { rebuildStudent } from '../../lib/entry/edit-records';
import { NORMAL_TERMS } from '../../lib/engine';
import { isKmooc, type InProgressCourse, type PlanTerm, type Roadmap } from '../../lib/roadmap';
import { buildInitialRoadmap } from '../demo/data';
import type { MyInfo } from '../demo/appContext';
import { claimable, guessArea, majorOf } from '../entry/viewModel';

/** 옮길 곳: 학기("2026-1") · 그 학기 뒤 계절학기("2026-1:s") · 이번 학기 수강 중 · 빼기 */
export type FixTo = string | 'now' | 'drop';
export interface RecordFix {
  /** 고치는 과목: 기록의 열쇠(recordKey) */
  rows: readonly string[];
  /** 과목코드 → 옮길 곳. 없으면 그대로 */
  moves: Readonly<Record<string, FixTo>>;
  /** 과목코드 → 고친 이수 자리 */
  areas?: Readonly<Record<string, Area>>;
  added: readonly { code: string; grade: Grade; to: string }[];
}

/**
 * 아직 짜는 중인 내 로드맵(D-079): 앞으로 다닐 정규 학기 가운데 비어 있는 학기가 있다.
 * 자동으로 채우는 것은 학생이 단추를 눌렀을 때뿐이라, 기록을 고쳐도 남은 학기를 대신 채우지 않는다
 */
function stillBuilding(student: Pick<Student, 'completedTerms'>, roadmap: Roadmap): boolean {
  if (!roadmap.chosen) return false;
  const studied = new Set(roadmap.terms.filter((t) => t.items.some((i) => i.kind === 'course' || i.kind === 'credits' || i.kind === 'custom' || i.kind === 'overseas')).map((t) => t.term));
  return Array.from({ length: Math.max(0, NORMAL_TERMS - student.completedTerms) }, (_, i) => student.completedTerms + 1 + i).some((term) => !studied.has(term));
}

export interface FixResult {
  info: MyInfo;
  roadmap: Roadmap;
  /** 다닌 학기 수가 달라져 남은 학기를 다시 채웠는지 */
  refilled: boolean;
}

/** 다시 만든 학기들에 학생이 넣은 K-MOOC와 아직 성적이 없는 계절학기 과목(last학기까지)을 돌려놓는다. 성적표에 없는 칸이라 기록으로는 되살아나지 않는다(결정 81) */
function keepKmooc(old: Pick<Roadmap, 'terms'>, terms: PlanTerm[], last: number): PlanTerm[] {
  const has = new Set(terms.flatMap((t) => t.items.flatMap((i) => (isKmooc(i) ? [i.id] : []))));
  const codes = new Set(terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' ? [i.code] : []))));
  let out = terms;
  for (const t of old.terms) {
    const mine = t.term <= last ? t.items.filter((i) => (isKmooc(i) ? !has.has(i.id) : i.kind === 'course' && !!i.season && i.status !== 'done' && !codes.has(i.code))) : [];
    if (mine.length === 0) continue;
    out = out.some((x) => x.term === t.term) ? out.map((x) => (x.term === t.term ? { ...x, items: [...x.items, ...mine] } : x)) : [...out, { term: t.term, items: mine }].sort((a, b) => a.term - b.term);
  }
  return out;
}

export const recordKey = (r: Pick<CourseRecord, 'term' | 'code' | 'season'>): string => `${placeOf(r)}|${r.code}`;
/** 기록이 놓인 곳: "2026-1" 또는 "2026-1:s" */
export const placeOf = (r: Pick<CourseRecord, 'term' | 'season'>): string => (r.season ? `${r.term}:s` : r.term);
const at = (place: string): Pick<CourseRecord, 'term' | 'season'> => (place.endsWith(':s') ? { term: place.slice(0, 6), season: place[5] === '1' ? 'summer' : 'winter' } : { term: place, season: undefined });

/** 이번 학기의 수강 중 과목에 성적을 넣어 마친 학기로 만든다 */
export function finishTerm(me: MyInfo, student: Student, roadmap: Roadmap, term: string, grades: Readonly<Record<string, Grade>>): FixResult | null {
  const items = roadmap.terms.find((t) => t.term === student.completedTerms + 1)?.items ?? [];
  const taking = items.flatMap((i) => (i.kind === 'course' && i.status === 'enrolled' && !i.season ? [i] : []));
  if (taking.length === 0 || taking.some((i) => !grades[i.code])) return null;
  const next = rebuildStudent(student, [...student.records, ...taking.map((i): CourseRecord => ({ term, code: i.code, grade: grades[i.code], area: i.area, ...(i.retake ? { retake: true } : {}) }))]);
  const info: MyInfo = { ...me, student: next, enrolled: [], readCourses: next.records.length + next.customRecords.length };
  const fresh = buildInitialRoadmap('me', next, []);
  // 앞으로의 학기는 짠 그대로 둔다. 마친 학기에 있던 비교과 · 계절학기 칸도 지킨다
  const rest = items.filter((i) => !(i.kind === 'course' && taking.includes(i)));
  const past = fresh.terms.filter((t) => t.term <= next.completedTerms).map((t) => (t.term === next.completedTerms ? { ...t, items: [...t.items, ...rest] } : t));
  const terms = keepKmooc(roadmap, roadmap.chosen ? [...past, ...roadmap.terms.filter((t) => t.term > next.completedTerms)] : fresh.terms, student.completedTerms + 1);
  return { info, refilled: !roadmap.chosen, roadmap: { ...roadmap, terms } };
}

export function applyRecordFix(me: MyInfo, student: Student, roadmap: Roadmap, cur: Curriculum, fix: RecordFix): FixResult | null {
  const mine = new Set(fix.rows);
  const here = student.records.filter((r) => mine.has(recordKey(r)));
  const to = (r: CourseRecord): FixTo => fix.moves[r.code] ?? placeOf(r);
  const kept = student.records.flatMap((r) => {
    if (!mine.has(recordKey(r))) return [r];
    const t = to(r);
    return t === 'now' || t === 'drop' ? [] : [{ ...r, ...at(t), ...(fix.areas?.[r.code] ? { area: fix.areas[r.code], claimed: r.claimed || (r.area === 'free' && fix.areas[r.code] !== 'free' && fix.areas[r.code] !== 'liberal') || undefined } : {}) }];
  });
  // 같은 학기에 같은 과목이 이미 있으면 하나만 둔다
  const seen = new Set<string>();
  const records = [...kept, ...fix.added.map((a): CourseRecord => ({ ...at(a.to), code: a.code, grade: a.grade, area: majorOf(cur, student, a.code) ?? guessArea(cur, student, a.code) }))].filter((r) => {
    const id = recordKey(r);
    return !seen.has(id) && !!seen.add(id);
  });
  if (records.length === 0) return null;
  const current = student.completedTerms + 1;
  // 수강 중: 지금 로드맵에 있는 것 + 이번에 옮긴 것
  const taking = new Map<string, InProgressCourse>();
  for (const i of roadmap.terms.find((t) => t.term === current)?.items ?? []) if (i.kind === 'course' && i.status === 'enrolled' && !i.season) taking.set(i.code, { code: i.code, area: i.area });
  for (const r of here) if (to(r) === 'now') taking.set(r.code, { code: r.code, area: r.area });
  return withRecords(me, student, roadmap, records, [...taking.values()]);
}

/** 성적표에 일반선택으로 적힌 내 전공 과목을 전공으로 센다. 다시 누르면(on=false) 성적표대로 */
export function claimMajors(me: MyInfo, student: Student, roadmap: Roadmap, cur: Curriculum, on: boolean): FixResult {
  const area = new Map(claimable(cur, student).map((c) => [`${c.term}:${c.code}`, c.area]));
  const records = student.records.map((r): CourseRecord => {
    if (!on) return r.claimed ? { ...r, area: 'free', claimed: undefined } : r;
    const to = area.get(`${r.term}:${r.code}`);
    return to ? { ...r, area: to, claimed: true } : r;
  });
  const enrolled = (roadmap.terms.find((t) => t.term === student.completedTerms + 1)?.items ?? []).flatMap((i): InProgressCourse[] => (i.kind === 'course' && i.status === 'enrolled' && !i.season ? [{ code: i.code, area: i.area }] : []));
  // 전공 학점이 달라지므로 다 짠 계획은 남은 학기를 다시 채운다. 아직 짜는 중이면 추천 과목이 새 학점으로 바뀐다
  return withRecords(me, student, stillBuilding(student, roadmap) ? roadmap : { ...roadmap, chosen: false }, records, enrolled);
}

function withRecords(me: MyInfo, student: Student, roadmap: Roadmap, records: CourseRecord[], enrolled: InProgressCourse[]): FixResult {
  const next = rebuildStudent(student, records);
  const info: MyInfo = { ...me, student: next, enrolled, readCourses: records.length + next.customRecords.length };
  const fresh = buildInitialRoadmap('me', next, enrolled);
  const refilled = !stillBuilding(student, roadmap) && (next.completedTerms !== student.completedTerms || !roadmap.chosen);
  // 듣는 과목이 없으면 다음에 다닐 학기부터 학생이 짠 그대로다
  const last = enrolled.length > 0 ? next.completedTerms + 1 : next.completedTerms;
  const done = new Set([...records.map((r) => r.code), ...enrolled.map((c) => c.code)]);
  // 다닌 학기 수가 그대로면 앞으로의 학기는 학생이 짠 그대로 두고, 이미 들은 것으로 바뀐 과목만 뺀다
  const ahead: PlanTerm[] = roadmap.terms.filter((t) => t.term > last).map((t) => ({ ...t, items: t.items.filter((i) => !(i.kind === 'course' && ((!i.retake && done.has(i.code)) || (i.status === 'enrolled' && !i.season)))) }));
  const terms = keepKmooc(roadmap, refilled ? fresh.terms : [...fresh.terms.filter((t) => t.term <= last), ...ahead], student.completedTerms + 1);
  return { info, refilled, roadmap: { ...roadmap, terms: terms.filter((t) => t.items.length > 0 || t.goal), chosen: !refilled } };
}
