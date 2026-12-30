// 로드맵 칸 하나를 다른 학기로 옮기기(AM-2 짜는 보드): 학기마다 갈 수 있는지, 갈 수 없으면 왜인지, 학점이 꽉 찼으면 누구와 자리를 바꾸는지.
// 학기 학점과 한도는 로드맵 점검(checkRoadmap)의 값을 그대로 쓰고 여기서는 옮긴 뒤의 차이만 더한다. 문장은 만들지 않는다(features/roadmap/board.ts).
import type { Curriculum } from '../curriculum/load';
import { selectBundle } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { courseYearOf, gradeOfTerm } from '../curriculum/course-year';
import { hasPassed, passedCodes } from '../engine/evaluate';
import { NORMAL_TERMS } from '../engine/graduation';
import { withCombination, type RoadmapCheck } from './check';
import { layoutOverseas } from './overseas-data';
import type { PlanItem, PlanTerm, Roadmap } from './schema';
import { isOffered, semesterOf, unmetPrerequisites } from './terms';

export type MoveBlock =
  /** 지난 학기 */
  | { kind: 'past' }
  /** 수강신청이 끝난 이번 학기(수강 중 과목이 있음) */
  | { kind: 'in-session' }
  /** 그 학기에 열리지 않음. semester는 열리는 학기 */
  | { kind: 'semester'; semester: 1 | 2 }
  /** 넣으면 학기 한도를 넘고 바꿀 상대도 없음 */
  | { kind: 'cap'; credits: number; cap: number }
  /** 먼저 들을 과목이 그 학기까지 끝나지 않음 */
  | { kind: 'prerequisite'; code: string }
  /** 이 과목을 먼저 들어야 하는 과목이 그 학기나 앞에 있음 */
  | { kind: 'dependent'; code: string }
  /** 해외에서 보내는 학기 */
  | { kind: 'abroad' };

export type MoveOption =
  | { term: number; state: 'same' }
  | { term: number; state: 'ok' }
  /** 그 학기의 index번째 칸과 자리를 바꾸면 두 학기 모두 한도와 열리는 학기를 지킨다 */
  | { term: number; state: 'swap'; index: number }
  | { term: number; state: 'blocked'; reason: MoveBlock };

export interface MovePlan {
  options: MoveOption[];
  /** 갈 수 있는 학기가 하나도 없을 때 한 학기 더 다니면 갈 수 있는 학기 순번. 없으면 null */
  extraTerm: number | null;
}

const isCourse = (i: PlanItem): i is Extract<PlanItem, { kind: 'course' }> => i.kind === 'course' && i.status !== 'dropped';

/** 학기 한도(수강신청 학점)에 들어가는 학점. 상상더학기(여름) · 한도 밖 출처 · 교과 밖 항목은 0 */
export function capCredits(item: PlanItem, cur: Curriculum): number {
  if (item.kind === 'course') return item.season || item.source === 'imagine-summer' || item.status === 'dropped' ? 0 : (cur.catalog.get(item.code)?.credits ?? 0);
  if (item.kind === 'credits') return item.credits;
  return 0;
}

/** 이번 학기 수강신청이 끝났는지: 지금 학기에 수강 중인 과목이 있으면 그 학기에는 새로 넣거나 빼지 않는다 */
export function inSession(student: Pick<Student, 'completedTerms'>, roadmap: Pick<Roadmap, 'terms'>): boolean {
  return (roadmap.terms.find((t) => t.term === student.completedTerms + 1)?.items ?? []).some((i) => i.kind === 'course' && i.status === 'enrolled' && !i.season);
}

interface Context {
  student: Student;
  roadmap: Roadmap;
  cur: Curriculum;
  check: RoadmapCheck;
}

/** 칸 하나를 옮길 수 있는 학기들. 지금 학기부터 계획의 마지막 학기(적어도 8학기)까지 */
export function movePlan({ student, roadmap, cur, check }: Context, from: number, index: number): MovePlan {
  const item = roadmap.terms.find((t) => t.term === from)?.items[index];
  const current = student.completedTerms + 1;
  const last = Math.max(current, NORMAL_TERMS, ...roadmap.terms.map((t) => t.term));
  if (!item || check.combinationError) return { options: [], extraTerm: null };

  const s = withCombination(student, roadmap);
  const bundle = selectBundle(cur, s);
  const versions = [...bundle.slots.map((x) => x.version), ...bundle.additions.map((x) => x.version)];
  const passed = passedCodes(cur, s);
  const abroad = new Set(layoutOverseas(roadmap, student.completedTerms).flatMap((x) => x.terms.filter((t) => t.abroad).map((t) => t.term)));
  const closed = inSession(student, roadmap) ? current : null;
  const itemsOf = (term: number): PlanItem[] => roadmap.terms.find((t) => t.term === term)?.items ?? [];
  const summary = (term: number) => {
    const t = check.terms.find((x) => x.term === term);
    return { credits: t?.credits ?? 0, cap: t?.creditCap ?? bundle.common.termCreditCap };
  };
  /** 과목 code를 뺀 나머지 계획에서 term보다 앞에 듣는 과목 */
  const earlier = (term: number, without: ReadonlySet<PlanItem>, added: { code: string; term: number }[] = []) =>
    new Set([...roadmap.terms.filter((t) => t.term < term).flatMap((t) => t.items.flatMap((i) => (isCourse(i) && !without.has(i) ? [i.code] : []))), ...added.filter((a) => a.term < term).map((a) => a.code)]);

  /** 이 칸을 term에 둘 수 없는 까닭(학점 한도는 빼고). moved는 함께 자리를 바꾸는 칸들 */
  const blocked = (it: PlanItem, term: number, moved: { item: PlanItem; term: number }[]): MoveBlock | null => {
    if (term < current) return { kind: 'past' };
    const academic = it.kind === 'course' || it.kind === 'credits';
    if (academic && term === closed && !(it.kind === 'course' && it.season)) return { kind: 'in-session' };
    if (academic && abroad.has(term)) return { kind: 'abroad' };
    const semester = semesterOf(s, term);
    // 계절학기 칸: 여름은 1학기 뒤, 겨울은 2학기 뒤
    if ((it.kind === 'custom' || it.kind === 'course') && it.season && (it.season === 'summer' ? 1 : 2) !== semester) return { kind: 'semester', semester: semester === 1 ? 2 : 1 };
    if (!isCourse(it)) return null;
    if (!it.season && !isOffered(cur, it.code, semester)) return { kind: 'semester', semester: semester === 1 ? 2 : 1 };
    const without = new Set(moved.map((m) => m.item));
    const added = moved.flatMap((m) => (isCourse(m.item) ? [{ code: m.item.code, term: m.term }] : []));
    const unmet = unmetPrerequisites(cur, versions, it.code, passed, earlier(term, without, added));
    if (unmet.length > 0) return { kind: 'prerequisite', code: unmet[0] };
    if (!hasPassed(cur, passed, it.code))
      for (const t of roadmap.terms) {
        if (t.term < current) continue;
        for (const other of t.items) {
          if (!isCourse(other) || without.has(other)) continue;
          const needs = versions.some((v) => v.prerequisites.some((p) => p.course === other.code && !p.source && p.requires.includes(it.code)));
          if (needs && t.term <= term) return { kind: 'dependent', code: other.code };
        }
      }
    return null;
  };

  const size = capCredits(item, cur);
  const at = (term: number): MoveOption => {
    if (term === from) return { term, state: 'same' };
    const reason = blocked(item, term, [{ item, term }]);
    if (reason) return { term, state: 'blocked', reason };
    const here = summary(term);
    if (size === 0 || here.credits + size <= here.cap) return { term, state: 'ok' };
    const there = summary(from);
    const full: MoveBlock = { kind: 'cap', credits: here.credits + size, cap: here.cap };
    // 한도를 넘으면 그 학기의 칸 하나와 자리를 맞바꾼다: 못 고른 칸 → 필수가 아닌 과목 → 전공기초 · 전공필수, 같으면 이수 학년이 옮겨 갈 학기와 가까운 것
    const rank = (i: PlanItem): number => {
      if (i.kind === 'credits') return 0;
      if (i.kind !== 'course' || (i.area !== 'primary' && i.area !== 'secondary' && i.area !== 'minor')) return 1;
      const category = bundle.slots.find((x) => x.role === i.area)?.version.courses.find((c) => c.code === i.code)?.category;
      return category === '전공기초' || category === '전공필수' ? 2 : 1;
    };
    const distance = (i: PlanItem) => (i.kind === 'course' ? Math.abs((courseYearOf(i.code) ?? gradeOfTerm(from)) - gradeOfTerm(from)) : 0);
    const partner = itemsOf(term)
      .map((it, i) => ({ it, i, size: capCredits(it, cur) }))
      .filter(({ it, size: n }) => n > 0 && !(it.kind === 'course' && (it.status === 'enrolled' || it.status === 'done')) && !(it.kind === 'credits' && it.practicum))
      .filter(({ size: n }) => here.credits - n + size <= here.cap && there.credits - size + n <= there.cap)
      .filter(({ it }) => {
        const both = [
          { item, term },
          { item: it, term: from },
        ];
        return blocked(it, from, both) === null && blocked(item, term, both) === null;
      })
      .sort((a, b) => rank(a.it) - rank(b.it) || distance(a.it) - distance(b.it) || a.i - b.i)[0];
    return partner ? { term, state: 'swap', index: partner.i } : { term, state: 'blocked', reason: full };
  };

  const options = Array.from({ length: last - current + 1 }, (_, k) => at(current + k));
  const stuck = options.every((o) => o.state === 'same' || o.state === 'blocked');
  // 막다른 길: 한 학기(또는 열리는 학기에 맞춰 두 학기) 더 다니면 둘 수 있는 학기
  const extra = stuck ? [last + 1, last + 2].filter((t) => t <= 12).find((t) => at(t).state === 'ok') : undefined;
  return { options, extraTerm: extra ?? null };
}

/** 칸을 옮긴 새 로드맵. swap이면 상대 칸이 원래 자리로 온다. 옮긴 칸은 그 학기의 맨 끝(바꾸면 상대의 자리) */
export function moveItem(roadmap: Roadmap, from: number, index: number, to: number, swapIndex: number | null = null): Roadmap {
  const item = roadmap.terms.find((t) => t.term === from)?.items[index];
  if (!item || from === to) return roadmap;
  const partner = swapIndex === null ? undefined : roadmap.terms.find((t) => t.term === to)?.items[swapIndex];
  if (swapIndex !== null && !partner) return roadmap;
  const base: PlanTerm[] = roadmap.terms.some((t) => t.term === to) ? roadmap.terms : [...roadmap.terms, { term: to, items: [] }];
  return {
    ...roadmap,
    terms: base
      .map((t) => {
        if (t.term === from) return { ...t, items: partner ? t.items.map((i, k) => (k === index ? partner : i)) : t.items.filter((_, k) => k !== index) };
        if (t.term === to) return { ...t, items: partner ? t.items.map((i, k) => (k === swapIndex ? item : i)) : [...t.items, item] };
        return t;
      })
      .filter((t) => t.items.length > 0 || t.goal || t.mySemester)
      .sort((a, b) => a.term - b.term),
  };
}

type Slot = Extract<PlanItem, { kind: 'credits' }>;

/**
 * 못 고른 칸(slot)을 과목으로 채운 새 로드맵. 과목이 칸보다 작으면 남은 학점은 칸으로 남기고,
 * 크면 같은 학기 · 같은 자리의 다른 빈칸에서 모자란 만큼 덜어 낸다(그래도 모자라면 그 학기 학점이 늘어난다).
 */
export function fillSlot(roadmap: Roadmap, term: number, index: number, code: string, cur: Curriculum): Roadmap {
  const t = roadmap.terms.find((x) => x.term === term);
  const slot = t?.items[index];
  if (!t || slot?.kind !== 'credits') return roadmap;
  const credits = cur.catalog.get(code)?.credits ?? 0;
  const course: PlanItem = { kind: 'course', code, area: slot.area, status: 'planned' };
  let over = credits - slot.credits;
  const items: PlanItem[] = t.items.flatMap((i, k): PlanItem[] => {
    if (k === index) return over < 0 ? [course, { ...slot, credits: -over }] : [course];
    const same = (x: PlanItem): x is Slot => x.kind === 'credits' && x.area === slot.area && !x.practicum;
    if (over <= 0 || !same(i)) return [i];
    const take = Math.min(over, i.credits);
    over -= take;
    return i.credits - take > 0 ? [{ ...i, credits: i.credits - take }] : [];
  });
  return { ...roadmap, terms: roadmap.terms.map((x) => (x.term === term ? { ...x, items } : x)) };
}
