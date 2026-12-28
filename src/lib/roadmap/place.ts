// 과목 하나를 로드맵의 알맞은 학기에 넣는다(이수 현황판의 "로드맵에 넣기").
// 그 과목이 열리고, 먼저 들을 과목이 앞에 있고, 학기 한도를 넘지 않는 가장 이른 학기를 고른다.
import { fillSlot } from './move';
import { selectBundle, type Curriculum } from '../curriculum/load';
import type { Area, Student } from '../curriculum/schema';
import { hasPassed, passedCodes } from '../engine/evaluate';
import { NORMAL_TERMS } from '../engine/graduation';
import { withCombination } from './check';
import { layoutOverseas } from './overseas-data';
import type { PlanItem, Roadmap } from './schema';
import { isOffered, semesterOf, unmetPrerequisites } from './terms';

export type Placement =
  | { ok: true; term: number }
  /**
   * passed: 이미 들은 과목. planned: 앞으로의 학기에 이미 계획한 과목(term).
   * no-term: 남은 학기 가운데 열리고 선수과목·학기 한도가 맞는 학기가 없음. unknown: 교과목 사전에 없음
   */
  | { ok: false; reason: 'passed' | 'no-term' | 'unknown' }
  | { ok: false; reason: 'planned'; term: number };

const isPlannedCourse = (i: PlanItem): i is Extract<PlanItem, { kind: 'course' }> => i.kind === 'course' && i.status !== 'dropped';

/** 앞으로의 학기(지금 학기 포함)에 계획한 과목 → 학기 순번. 같은 과목이 여러 번 있으면 가장 이른 학기 */
export function plannedTerms(student: Pick<Student, 'completedTerms'>, roadmap: Pick<Roadmap, 'terms'>): Map<string, number> {
  const out = new Map<string, number>();
  for (const t of [...roadmap.terms].sort((a, b) => a.term - b.term)) {
    if (t.term <= student.completedTerms) continue;
    for (const i of t.items) if (isPlannedCourse(i) && !out.has(i.code)) out.set(i.code, t.term);
  }
  return out;
}

/** 이 과목을 넣을 수 있는 가장 이른 학기. 계획의 마지막 학기(적어도 8학기)까지만 본다. 해외에서 보내는 학기는 건너뛴다. */
export function earliestTermFor(student: Student, roadmap: Roadmap, code: string, cur: Curriculum, /** 학기 한도 대신 볼 자리(기본: 학기 한도) */ fits?: (term: number) => boolean): Placement {
  const course = cur.catalog.get(code);
  if (!course) return { ok: false, reason: 'unknown' };
  const s = withCombination(student, roadmap);
  const bundle = selectBundle(cur, s);
  const passed = passedCodes(cur, s);
  if (hasPassed(cur, passed, code)) return { ok: false, reason: 'passed' };
  const planned = plannedTerms(s, roadmap);
  const already = planned.get(code);
  if (already !== undefined) return { ok: false, reason: 'planned', term: already };

  const versions = [...bundle.slots.map((x) => x.version), ...bundle.additions.map((x) => x.version)];
  const cap = bundle.common.termCreditCap;
  const first = s.completedTerms + 1;
  const last = Math.max(first, NORMAL_TERMS, ...roadmap.terms.map((t) => t.term));
  const overseas = layoutOverseas(roadmap, s.completedTerms).flatMap((x) => x.terms);
  const abroad = new Set(overseas.filter((x) => x.abroad).map((x) => x.term));
  const creditsIn = (term: number): number =>
    overseas.filter((x) => x.term === term).reduce((a, x) => a + x.total, 0) +
    (roadmap.terms.find((t) => t.term === term)?.items ?? []).reduce(
      (a, i) => a + (i.kind === 'credits' ? i.credits : isPlannedCourse(i) && !hasPassed(cur, passed, i.code) ? (cur.catalog.get(i.code)?.credits ?? 0) : 0),
      0,
    );
  for (let term = first; term <= last; term++) {
    if (abroad.has(term)) continue;
    if (!isOffered(cur, code, semesterOf(s, term))) continue;
    const earlier = new Set([...planned].filter(([, t]) => t < term).map(([c]) => c));
    if (unmetPrerequisites(cur, versions, code, passed, earlier).length > 0) continue;
    // 권장 선수과목(수업계획서)은 막지 않지만, 로드맵에 이미 계획해 둔 것이 있으면 그 뒤 학기에 넣는다.
    if (unmetPrerequisites(cur, versions, code, passed, earlier, 'recommended').some((r) => planned.has(r))) continue;
    if (fits ? !fits(term) : creditsIn(term) + course.credits > cap) continue;
    return { ok: true, term };
  }
  return { ok: false, reason: 'no-term' };
}

/** 아직 과목을 고르지 않은 일반선택 칸을 이 과목으로 채운다(총학점은 그대로). 칸이 과목 학점보다 작거나 들을 수 있는 학기가 아니면 null */
export function fillFreeSlot(student: Student, roadmap: Roadmap, code: string, cur: Curriculum): { roadmap: Roadmap; term: number } | null {
  const credits = cur.catalog.get(code)?.credits ?? 0;
  const free = (term: number) => (roadmap.terms.find((t) => t.term === term)?.items ?? []).flatMap((i, index) => (i.kind === 'credits' && i.area === 'free' && !i.practicum ? [{ index, credits: i.credits }] : []));
  const p = earliestTermFor(student, roadmap, code, cur, (term) => credits > 0 && free(term).reduce((n, x) => n + x.credits, 0) >= credits);
  if (!p.ok) return null;
  const slots = free(p.term);
  // 학점이 똑같은 칸이 있으면 그 칸을 먼저 쓴다
  const at = (slots.find((x) => x.credits === credits) ?? slots[0]).index;
  return { roadmap: fillSlot(roadmap, p.term, at, code, cur), term: p.term };
}

/** 과목을 그 학기에 '계획함'으로 넣은 새 로드맵(원본은 바꾸지 않는다). retake면 재수강으로 넣는다(AK-3) */
export function withCourse(roadmap: Roadmap, term: number, code: string, area: Area, retake = false): Roadmap {
  const item: PlanItem = { kind: 'course', code, area, status: 'planned', ...(retake ? { retake: true } : {}) };
  const terms = roadmap.terms.some((t) => t.term === term)
    ? roadmap.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, item] } : t))
    : [...roadmap.terms, { term, items: [item] }].sort((a, b) => a.term - b.term);
  return { ...roadmap, terms };
}
