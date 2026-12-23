// 트랙 기준 바꿔 보기(M-0): 같은 로드맵을 "지금 트랙"과 "바꿀 트랙" 두 조합으로 다시 세어 본다.
// 학생 기록(records)과 계산 엔진은 그대로 두고, 로드맵의 조합과 앞으로 들을 과목의 자리(area)만 바꾼 새 로드맵을 만든다.
// - 바꿀 단위의 과목표에 있는 과목을 일반선택(free)으로 계획해 두었으면 그 자리(slot)로 옮긴다(트랙을 바꾸면 그 단위 전공으로 센다).
// - 그 자리에 계획했지만 바꿀 단위의 과목표에 없는 과목은 일반선택으로 옮긴다(트랙을 바꾸면 이전 트랙 과목은 일반선택, 전공트랙제도 안내).
// 지난 학기 기록이 일반선택으로 넘어가는 것(예: 경제원론I)은 엔진(evaluate)의 converted-to-free가 알려 준다.
import { BundleError, matchInVersion, selectBundle, type Curriculum } from '../curriculum/load';
import type { Area, Student } from '../curriculum/schema';
import { withCombination } from './check';
import type { Roadmap } from './schema';

export type SlotRole = 'primary' | 'secondary';

/** 바꿔 볼 대상. planned-change: 학생이 마음먹은 바꾸기(Student.plannedChange), roadmap-courses: 로드맵에 다른 단위 과목이 많음 */
export interface BasisTarget {
  slot: SlotRole;
  /** 지금 그 자리의 단위. 로드맵이 이미 다른 단위로 바뀌었으면(자동 배치를 받은 뒤) 로드맵의 단위: 홈·졸업요건과 같은 조합으로 센다 */
  from: string;
  /** 바꿀 단위 */
  to: string;
  source: 'planned-change' | 'roadmap-courses';
  /** roadmap-courses일 때 그 단위 과목표에 있는 계획 과목 수 */
  courses: number;
}

/** 다른 단위 과목이 이만큼(과목 수) 넘게 계획돼 있으면 "바꿀 트랙 기준"을 보여 준다(내가 정한 값: 3과목, 9학점 정도) */
export const OTHER_UNIT_MIN_COURSES = 3;

const futureCourses = (student: Pick<Student, 'completedTerms'>, roadmap: Pick<Roadmap, 'terms'>) =>
  roadmap.terms.filter((t) => t.term > student.completedTerms).flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.status !== 'dropped' ? [i] : [])));

/**
 * 바꿔 볼 대상. 학생에게 바꾸기 계획이 있으면 그것, 없으면 로드맵에서 지금 조합 밖 단위(트랙·학과) 과목을 가장 많이 계획한 단위(OTHER_UNIT_MIN_COURSES 이상).
 * 그 자리를 바꾼 조합을 계산할 수 없으면 null.
 */
export function basisTarget(student: Student, roadmap: Roadmap, cur: Curriculum): BasisTarget | null {
  const p = student.plannedChange;
  if (p) {
    const from = student.slots[p.slot] && (roadmap.slots[p.slot] ?? student.slots[p.slot]);
    if (!from || from === p.to) return null;
    return { slot: p.slot, from, to: p.to, source: 'planned-change', courses: 0 };
  }
  const slot: SlotRole | null = roadmap.slots.secondary ? 'secondary' : null;
  const from = slot && student.slots[slot] ? roadmap.slots[slot] : undefined;
  if (!slot || !from) return null;
  const inCombo = new Set([roadmap.slots.primary, roadmap.slots.secondary, roadmap.slots.minor, ...roadmap.additions.map((a) => a.unit), from].filter(Boolean));
  // 지금 조합의 과목표에 있는 과목은 세지 않는다(두 트랙이 함께 쓰는 과목이 많아서)
  let versions;
  try {
    const b = selectBundle(cur, withCombination(student, roadmap));
    versions = [...b.slots.map((x) => x.version), ...b.additions.map((x) => x.version)];
  } catch (e) {
    if (e instanceof BundleError) return null;
    throw e;
  }
  const codes = futureCourses(student, roadmap)
    .filter((i) => (i.area === 'free' || i.area === slot) && !versions.some((v) => matchInVersion(cur, v, i.code)))
    .map((i) => i.code);
  if (codes.length < OTHER_UNIT_MIN_COURSES) return null;
  let best: { unit: string; n: number } | null = null;
  for (const unit of [...cur.units.values()].sort((a, b) => a.id.localeCompare(b.id))) {
    if (unit.kind === 'md' || inCombo.has(unit.id)) continue;
    const all = new Set(unit.versions.flatMap((v) => v.courses.map((c) => c.code)));
    const n = codes.filter((c) => all.has(c)).length;
    if (n >= OTHER_UNIT_MIN_COURSES && (!best || n > best.n)) best = { unit: unit.id, n };
  }
  if (!best) return null;
  try {
    selectBundle(cur, withCombination(student, { ...roadmap, slots: { ...roadmap.slots, [slot]: best.unit } }));
  } catch (e) {
    if (e instanceof BundleError) return null;
    throw e;
  }
  return { slot, from, to: best.unit, source: 'roadmap-courses', courses: best.n };
}

/** 자리를 옮긴 과목(학기·그 학기 안의 순번은 원래 로드맵 그대로) */
export interface MovedItem {
  term: number;
  index: number;
  code: string;
  from: Area;
  to: Area;
}

/**
 * 로드맵의 slot 자리를 unit으로 바꾼 새 로드맵과 자리를 옮긴 과목. 원본은 바꾸지 않는다.
 * 로드맵이 이미 그 단위면 그대로 돌려준다. 조합을 계산할 수 없으면 자리만 바꾼다(점검이 combinationError를 낸다).
 */
export function rebaseRoadmap(student: Student, roadmap: Roadmap, cur: Curriculum, slot: SlotRole, unit: string): { roadmap: Roadmap; moved: MovedItem[] } {
  if (roadmap.slots[slot] === unit) return { roadmap, moved: [] };
  const next: Roadmap = { ...roadmap, slots: { ...roadmap.slots, [slot]: unit } };
  let version;
  try {
    version = selectBundle(cur, withCombination(student, next)).slots.find((x) => x.role === slot)?.version;
  } catch (e) {
    if (e instanceof BundleError) return { roadmap: next, moved: [] };
    throw e;
  }
  if (!version) return { roadmap: next, moved: [] };
  const moved: MovedItem[] = [];
  const terms = roadmap.terms.map((t) => {
    if (t.term <= student.completedTerms) return t;
    return {
      ...t,
      items: t.items.map((item, index) => {
        if (item.kind !== 'course' || item.status === 'dropped') return item;
        const hit = !!matchInVersion(cur, version, item.code);
        const to: Area | null = item.area === 'free' && hit ? slot : item.area === slot && !hit ? 'free' : null;
        if (!to) return item;
        moved.push({ term: t.term, index, code: item.code, from: item.area, to });
        return { ...item, area: to };
      }),
    };
  });
  return { roadmap: { ...next, terms }, moved };
}
