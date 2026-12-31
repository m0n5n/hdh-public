// 로드맵 진단(RM-2) "이 로드맵, 잘 짰을까요?": 규칙으로만 판단한다. 근거를 설명할 수 없는 점수·등급은 만들지 않는다.
// 항목마다 { 상태(good 좋아요 / look 살펴봐요 / fix 고쳐야 해요), 이유에 쓸 값, 고치는 동작 }을 돌려준다. 문장은 만들지 않는다(viewModel이 content/ko.ts로 만든다).
// 계산은 새로 하지 않는다: 졸업요건·학기 학점·비교과는 로드맵 점검(checkRoadmap), 놓치면 밀리는 과목은 졸업 내비(criticalPath) 결과를 그대로 읽는다.
// 목표 연결(lib/career)과 학사제도 신청 시기(학사일정·신청 기준)는 이 모듈보다 위에 있어, 부르는 쪽이 센 값을 인자로 넘긴다. 자료가 없는 항목은 끈다(off).
import type { Area, Student } from '../curriculum/schema';
import { courseYearOf, EARLY_YEARS, gradeOfTerm, yearsEarly } from '../curriculum/course-year';
import { REQUIRED_PER_TERM, SENIOR_LIGHTER } from './balance';
import { ADVISORY_PROBLEMS, type RoadmapCheck } from './check';
import type { CriticalPath } from './critical-path';
import type { Roadmap } from './schema';

export type ReviewStatus = 'good' | 'look' | 'fix';
export const REVIEW_IDS = ['graduation', 'load', 'early', 'critical', 'open', 'points', 'goal', 'timing', 'after'] as const;
export type ReviewId = (typeof REVIEW_IDS)[number];

/** 학기 부담: 남은 학기의 학점 차이가 이만큼 벌어지면 "살펴봐요"(예: 한 학기 21, 다른 학기 12) */
export const LOAD_SPREAD = 9;
/** 학기 부담: 한 학기에 전공기초·전공필수가 이만큼 몰리면 "살펴봐요". 자동 배치가 지키는 상한(4과목, balance.ts)을 넘을 때다(AM-1) */
export const REQUIRED_HEAVY = REQUIRED_PER_TERM + 1;
/** 졸업 뒤: 취업 준비를 보는 학기(4학년 = 7번째 학기부터) */
export const SENIOR_FROM = 7;

/**
 * 아직 과목을 고르지 않은 칸(학점만 정한 칸). 로드맵의 고칠 점과 홈의 "과목 n칸 고르기"가 함께 센다.
 * 이번 학기에 수강 중 과목이 있으면 수강신청이 끝났으므로 다음 학기부터 센다
 */
export function openSlots(current: number, roadmap: Pick<Roadmap, 'terms'>): { term: number; credits: number }[] {
  const enrolled = roadmap.terms.some((t) => t.term === current && t.items.some((i) => i.kind === 'course' && i.status === 'enrolled'));
  return roadmap.terms.filter((t) => t.term >= (enrolled ? current + 1 : current)).flatMap((t) => t.items.flatMap((i) => (i.kind === 'credits' && !i.practicum ? [{ term: t.term, credits: i.credits }] : [])));
}

/** 고르지 않은 칸 가운데 과목표에 고를 전공기초 · 전공필수가 없는 칸. 학생이 채울 수 없고 학과에 확인해야 한다 */
export function confirmSlots(check: Pick<RoadmapCheck, 'problems'>): { term: number; credits: number }[] {
  return check.problems.flatMap((p) => (p.kind === 'required-confirm' ? [{ term: p.term, credits: p.credits }] : []));
}

/** 고치는 동작(화면이 실행한다. 모두 되돌리기 가능한 로드맵 편집이거나 다른 구역 열기) */
export type ReviewAction =
  /** 자동 배치 제안을 펼친다(남은 학기를 규칙에 맞게 다시 채운 안) */
  | { kind: 'auto-fill' }
  /** 그 학기 상세를 연다 */
  | { kind: 'open-term'; term: number }
  /** 과목을 그 학기에 넣는다 */
  | { kind: 'add-course'; term: number; code: string; area: Area }
  /** 비교과를 졸업 기준까지 모자란 만큼 채운다(lib/roadmap autoPlanActivities 'fill') */
  | { kind: 'fill-points' }
  /** 목표에 맞춰 로드맵 정리하기(목표 패키지 놓아 보기) */
  | { kind: 'fit-goal' }
  /** 트랙 바꾸면? 화면(신청 자격·시기) */
  | { kind: 'check-change' }
  /** 졸업 뒤 길 고르기 */
  | { kind: 'edit-after' };

interface Base {
  status: ReviewStatus;
  /** 지도에서 강조할 학기(없으면 빈 배열) */
  terms: number[];
  action: ReviewAction | null;
}

export type ReviewItem =
  /** ① 졸업: 이 로드맵대로 졸업요건이 채워지는가 */
  | (Base & { id: 'graduation'; credits: number; points: number; blocking: number; delayedTerms: number; onlyPoints: boolean })
  /** ② 학기 부담: 학점이 고른가, 전공필수가 한 학기에 몰렸는가, 마지막 학기에 필수가 남는가 */
  | (Base & {
      id: 'load';
      max: { term: number; credits: number } | null;
      min: { term: number; credits: number } | null;
      spread: number;
      uneven: boolean;
      overCap: number[];
      requiredHeavy: { term: number; count: number } | null;
      lastRequired: { term: number; codes: string[] } | null;
    })
  /** ②-1 이수 학년보다 두 학년 이상 이른 과목(2026년 시간표의 이수 학년, 권장). 이수 학년이 있는 앞으로의 과목이 없으면 끈다 */
  | (Base & { id: 'early'; courses: { code: string; term: number; year: number }[]; checked: number })
  /** ③-1 아직 과목을 고르지 않은 칸(학점만 정한 칸) */
  | (Base & { id: 'open'; slots: number; credits: number })
  /** ③ 놓치면 밀리는 과목: 한 학기에만 열리는 필수·선수과목 사슬이 제때 들어가 있는가 */
  | (Base & {
      id: 'critical';
      /** 늦게 넣어 졸업이 밀리는 과목 */
      late: { code: string; planned: number; delayTerms: number }[];
      /** 여유가 없는데(한 학기에만 열림) 아직 로드맵에 없는 과목. addTo는 넣을 수 있는 가장 이른 학기 */
      unplaced: { code: string; area: Area; latest: number | null; addTo: number | null }[];
      /** 로드맵에 제때 들어 있는 필수 과목 수 */
      onTime: number;
    })
  /** ④ 비교과: 졸업 기준까지의 계획이 있는가, 학기 한도·이월 규칙을 넘지 않는가 */
  | (Base & { id: 'points'; short: number; lost: number; lostTerms: number[] })
  /** ⑤ 목표 연결: 목표 데이터의 과목·자격증·활동 가운데 몇 개가 로드맵에 있는가 */
  | (Base & { id: 'goal'; total: number; done: number; planned: number; missing: { kind: string; key: string; name: string }[] })
  /** ⑥ 학사제도 시기: 계획한 제도의 신청 가능 학기가 로드맵 학기와 맞는가 */
  | (Base & { id: 'timing'; plans: (ReviewTiming & { ok: boolean })[] })
  /** ⑦ 졸업 뒤: 졸업 뒤 길을 골랐는가, 4학년에 취업 · 대학원 준비가 있는가 */
  | (Base & { id: 'after'; filled: number; seniorPrep: number });

/** 계획한 학사제도 하나: 신청하려는 학기와 신청할 수 있는 학기 범위(신청 기준·학사일정에 있는 것만) */
export interface ReviewTiming {
  kind: 'track-change' | 'extra-unit';
  /** 신청하려는 학기 순번 */
  term: number;
  range: { from: number; to: number };
  /** 대상 단위 이름(문장에 쓴다) */
  unitName: string;
}

export interface ReviewInput {
  student: Pick<Student, 'completedTerms'>;
  roadmap: Pick<Roadmap, 'terms' | 'afterGraduation'>;
  check: RoadmapCheck;
  path: CriticalPath | null;
  /** 목표 준비(lib/career goalLinks). 목표가 없거나 이어진 학교 자료가 없으면 null: 항목을 끈다 */
  goal?: { total: number; done: number; planned: number; missing: { kind: string; key: string; name: string }[] } | null;
  /** 계획한 학사제도와 신청 가능 학기. 없으면 항목을 끈다 */
  timing?: readonly ReviewTiming[] | null;
  /** 넣을 수 있는 가장 이른 학기(earliestTermFor). 없으면 넣기 동작을 만들지 않는다 */
  placeOf?: (code: string) => number | null;
}

export interface RoadmapReview {
  items: ReviewItem[];
  /** 자료가 없어 끈 항목 */
  off: ReviewId[];
  counts: Record<ReviewStatus, number>;
}

const uniq = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);

export function reviewRoadmap(input: ReviewInput): RoadmapReview {
  const { student, roadmap, check, path } = input;
  const items: ReviewItem[] = [];
  const off: ReviewId[] = [];
  if (check.combinationError || !check.shortfall) return { items, off: [...REVIEW_IDS], counts: { good: 0, look: 0, fix: 0 } };
  const current = student.completedTerms + 1;
  const s = check.shortfall;
  const blockingProblems = check.problems.filter((p) => p.term >= current && !ADVISORY_PROBLEMS.has(p.kind));

  // ① 졸업
  const academicShort = s.credits > 0 || s.units.some((u) => u.credits > 0 || u.missingRequired.length > 0) || s.liberal > 0 || s.liberalGroups.length > 0 || s.liberalAreas > 0 || s.liberalAreaCredits > 0 || s.free > 0;
  const onlyPoints = !check.complete && !academicShort && blockingProblems.length === 0 && s.points > 0;
  items.push({
    id: 'graduation',
    status: check.complete ? 'good' : onlyPoints ? 'look' : 'fix',
    credits: s.credits,
    points: s.points,
    blocking: blockingProblems.length,
    delayedTerms: check.delayedTerms,
    onlyPoints,
    terms: uniq(blockingProblems.map((p) => p.term)),
    action: check.complete || onlyPoints ? null : { kind: 'auto-fill' },
  });

  // ② 학기 부담
  // 전공을 다 채운 뒤 일반선택으로 듣는 과목은 놓쳐도 졸업이 밀리지 않으므로 필수로 세지 않는다(D-056)
  const elective = new Set(roadmap.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.area === 'free' ? [i.code] : []))));
  const nodes = (path?.nodes ?? []).filter((n) => !elective.has(n.code));
  const future = check.terms.filter((t) => !t.past && t.credits + t.outsideCapCredits > 0).map((t) => ({ term: t.term, credits: t.credits + t.outsideCapCredits, cap: t.creditCap, over: t.credits > t.creditCap }));
  if (future.length === 0) off.push('load');
  else {
    const lastTerm = future[future.length - 1].term;
    // 마지막 학기는 남은 학점만 듣는 일이 흔해 고르기 비교에서 뺀다(학기가 셋 이상일 때)
    const compared = future.length >= 3 ? future.slice(0, -1) : future;
    const max = compared.reduce((a, b) => (b.credits > a.credits ? b : a));
    // 4학년이 앞 학년보다 가벼운 것은 쏠린 것이 아니다(자동 배치와 같은 값, D-079)
    const light = (t: { term: number }) => (gradeOfTerm(t.term) >= 4 && gradeOfTerm(max.term) < 4 ? SENIOR_LIGHTER : 0);
    const thin = compared.reduce((a, b) => (b.credits + light(b) < a.credits + light(a) ? b : a));
    const uneven = max.credits - thin.credits - light(thin) >= LOAD_SPREAD;
    const min = uneven ? thin : compared.reduce((a, b) => (b.credits < a.credits ? b : a));
    const spread = max.credits - min.credits;
    const required = nodes.filter((n) => n.source === 'major' && n.planned !== null);
    const perTerm = new Map<number, string[]>();
    for (const n of required) perTerm.set(n.planned!, [...(perTerm.get(n.planned!) ?? []), n.code]);
    const heavy = [...perTerm.entries()].filter(([, codes]) => codes.length >= REQUIRED_HEAVY).sort((a, b) => b[1].length - a[1].length || a[0] - b[0])[0];
    const lastCodes = future.length >= 2 ? (perTerm.get(lastTerm) ?? []) : [];
    const overCap = future.filter((t) => t.over).map((t) => t.term);
    const status: ReviewStatus = overCap.length > 0 ? 'fix' : uneven || heavy || lastCodes.length > 0 ? 'look' : 'good';
    const focus = overCap[0] ?? (uneven ? max.term : (heavy?.[0] ?? (lastCodes.length > 0 ? lastTerm : null)));
    items.push({
      id: 'load',
      status,
      max: { term: max.term, credits: max.credits },
      min: { term: min.term, credits: min.credits },
      spread,
      uneven,
      overCap,
      requiredHeavy: heavy ? { term: heavy[0], count: heavy[1].length } : null,
      lastRequired: lastCodes.length > 0 ? { term: lastTerm, codes: lastCodes } : null,
      terms: uniq([...overCap, ...(uneven ? [max.term, min.term] : []), ...(heavy ? [heavy[0]] : []), ...(lastCodes.length > 0 ? [lastTerm] : [])]),
      action: focus !== null && status !== 'good' ? { kind: 'open-term', term: focus } : null,
    });
  }

  // ②-1 이수 학년보다 이른 과목: 앞으로 듣는 과목만(이미 수강 중이면 바꿀 수 없다)
  const upcoming = roadmap.terms
    .filter((t) => t.term >= current)
    .flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.status === 'planned' && !i.retake ? [{ code: i.code, term: t.term, year: courseYearOf(i.code) }] : [])))
    .flatMap((c) => (c.year === null ? [] : [{ ...c, year: c.year }]));
  if (upcoming.length === 0) off.push('early');
  else {
    const courses = upcoming.filter((c) => yearsEarly(c.code, c.term) >= EARLY_YEARS).sort((a, b) => a.term - b.term || a.code.localeCompare(b.code));
    items.push({ id: 'early', status: courses.length > 0 ? 'look' : 'good', courses, checked: upcoming.length, terms: uniq(courses.map((c) => c.term)), action: courses.length > 0 ? { kind: 'open-term', term: courses[0].term } : null });
  }

  // ③ 놓치면 밀리는 과목
  if (!path || path.combinationError || nodes.length === 0) off.push('critical');
  else {
    const late = nodes.filter((n) => n.late && n.planned !== null && n.delayTerms > 0).map((n) => ({ code: n.code, planned: n.planned!, delayTerms: n.delayTerms }));
    const unplaced = nodes
      .filter((n) => n.planned === null && n.oneYear && !n.noOffering)
      .map((n) => ({ code: n.code, area: n.area, latest: n.latest, addTo: input.placeOf?.(n.code) ?? null }));
    const onTime = nodes.filter((n) => n.planned !== null && !n.late).length;
    const firstAdd = unplaced.find((u) => u.addTo !== null);
    items.push({
      id: 'critical',
      status: late.length > 0 ? 'fix' : unplaced.length > 0 ? 'look' : 'good',
      late,
      unplaced,
      onTime,
      terms: uniq([...late.map((l) => l.planned), ...unplaced.flatMap((u) => (u.latest !== null && u.latest >= current ? [u.latest] : []))]),
      action: late.length > 0 ? { kind: 'open-term', term: late[0].planned } : firstAdd ? { kind: 'add-course', term: firstAdd.addTo!, code: firstAdd.code, area: firstAdd.area } : null,
    });
  }

  // ③-1 과목을 고르지 않은 칸
  const slots = openSlots(current, roadmap);
  items.push({
    id: 'open',
    status: slots.length > 0 ? 'look' : 'good',
    slots: slots.length,
    credits: slots.reduce((a, x) => a + x.credits, 0),
    terms: uniq(slots.map((x) => x.term)),
    action: slots.length > 0 ? { kind: 'open-term', term: Math.min(...slots.map((x) => x.term)) } : null,
  });

  // ④ 비교과
  const lostList = check.problems.flatMap((p) => (p.kind === 'over-point-cap' && p.term >= current && p.lost > 0 ? [p] : []));
  const lost = lostList.reduce((a, p) => a + p.lost, 0);
  items.push({
    id: 'points',
    status: s.points > 0 ? 'fix' : lost > 0 ? 'look' : 'good',
    short: s.points,
    lost,
    lostTerms: uniq(lostList.map((p) => p.term)),
    terms: uniq(lostList.map((p) => p.term)),
    action: s.points > 0 ? { kind: 'fill-points' } : lostList.length > 0 ? { kind: 'open-term', term: lostList[0].term } : null,
  });

  // ⑤ 목표 연결
  const goal = input.goal;
  if (!goal || goal.total === 0) off.push('goal');
  else items.push({ id: 'goal', status: goal.missing.length > 0 ? 'look' : 'good', total: goal.total, done: goal.done, planned: goal.planned, missing: goal.missing, terms: [], action: goal.missing.length > 0 ? { kind: 'fit-goal' } : null });

  // ⑥ 학사제도 시기
  const timing = input.timing ?? [];
  if (timing.length === 0) off.push('timing');
  else {
    const plans = timing.map((t) => ({ ...t, ok: t.term >= t.range.from && t.term <= t.range.to }));
    const bad = plans.filter((p) => !p.ok);
    items.push({ id: 'timing', status: bad.length > 0 ? 'fix' : 'good', plans, terms: uniq(plans.map((p) => p.term).filter((t) => t >= current)), action: bad.length > 0 ? { kind: 'check-change' } : null });
  }

  // ⑦ 졸업 뒤
  const filled = roadmap.afterGraduation.filter((a) => a.text.trim()).length;
  const seniorPrep = roadmap.terms.filter((t) => t.term >= SENIOR_FROM).reduce((a, t) => a + t.items.filter((i) => (i.kind === 'external' || (i.kind === 'custom' && i.graduate)) && i.status !== 'dropped').length, 0);
  items.push({ id: 'after', status: filled > 0 && seniorPrep > 0 ? 'good' : 'look', filled, seniorPrep, terms: [], action: filled === 0 ? { kind: 'edit-after' } : seniorPrep === 0 ? { kind: 'open-term', term: Math.max(current, SENIOR_FROM) } : null });

  const counts: Record<ReviewStatus, number> = { good: 0, look: 0, fix: 0 };
  for (const i of items) counts[i.status]++;
  return { items, off, counts };
}
