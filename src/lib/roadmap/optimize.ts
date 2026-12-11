// 로드맵의 비교과 계획을 "최적 조합"(lib/extracurricular/optimize.ts)으로 바꿔 보고, 지금 계획과 나란히 견준다.
// - 앞으로 학기의 '계획함' 비교과(프로그램을 정하지 않은 칸 포함)만 다시 고른다. 신청했거나 마친 것, 교과목·교외활동은 그대로 둔다.
// - 학기 인정 한도(200, 8학기 차부터 400)와 이월(carry.ts)은 pointRecognition과 같은 규칙으로 센다. 넘어온 포인트는 그 학기 인정분을 먼저 채운다.
// - 로드맵 교외활동에 자격증이 있으면(부르는 쪽이 externalPointsOf로 포인트를 알려 줌) 그 포인트를 먼저 센다. 교외 포인트도 학기 인정 한도 안에서 센다(확인 필요).
// - 졸업 포인트·시간 아끼기 목표만 고르면, plan.ts의 계획이 회차가 더 적을 때 그 계획을 그대로 쓴다(최적 조합이 지금 방식보다 나빠지지 않게).
// - 휴학 판(roadmap.leaves)이어도 휴학 중 활동은 로드맵에 넣을 칸이 없어 계획하지 않는다(휴학 중 한도 200포인트는 화면에서 안내).
import { selectBundle, type Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { evaluate } from '../engine/evaluate';
import { NORMAL_TERMS } from '../engine/graduation';
import {
  areaShare,
  consecutiveTerms,
  contextOf,
  examOverlapIn,
  gradeOf,
  loadExCatalog,
  loadSessions,
  optimizeActivities,
  planPoints,
  programCandidates,
  rankPrograms,
  recognizePoints,
  talentProgress,
  termCap,
  weakestCompetencies,
  type ExCatalog,
  type FutureTerm,
  type OptCandidate,
  type OptimizeGoal,
  type OptPick,
  type OptTerm,
  type Period,
  type SessionData,
  type TermRecognition,
} from '../extracurricular';
import { withCombination } from './check';
import { GENERIC_ACTIVITY, plannedPoints, pointsGoalFromNow, programIdsOf, type PointNeed } from './draft';
import type { PlanItem, PlanTerm, Roadmap } from './schema';
import { calendarOf, semesterOf } from './terms';

export interface ActivityTalentRow {
  id: string;
  points: number;
  pointsNeeded: number;
  programs: number;
  programsNeeded: number;
  done: boolean;
}

export interface ActivitySummary {
  /** 앞으로 할 프로그램의 회차 합(회차 정보가 없는 프로그램은 1회로 셈) */
  sessions: number;
  /** 회차 정보가 없는 비교과 칸 수(프로그램을 정하지 않은 칸 포함) */
  unknownSessions: number;
  /** 앞으로 할 프로그램 수 */
  programs: number;
  /** 포인트를 세는 자격증 수 */
  certs: number;
  /** 지금까지 받은 포인트 + 앞으로 인정될 포인트 */
  projected: number;
  target: number;
  /** 졸업 기준에 닿는 학기 순번. 이미 닿았으면 지금까지 다닌 학기, 닿지 못하면 null */
  reachTerm: number | null;
  /** 한성인재인증 영역(역량별 포인트가 없는 학생이면 빈 배열) */
  talent: ActivityTalentRow[];
  /** 역량별 비교과 포인트(지금 + 계획, 어림) */
  competencies: Record<string, number>;
  /** 시험 기간과 운영 기간이 겹치는 프로그램 수 */
  examOverlaps: number;
}

export interface OptimizeRoadmapOptions {
  goals: ReadonlySet<OptimizeGoal>;
  /** 오늘(YYYY-MM-DD) */
  today: string;
  /** 달력 학기의 시험 기간(학사일정). 없으면 겹침을 보지 않는다 */
  examPeriodsOf?: (calendar: { year: number; semester: 1 | 2 }) => Period[];
  /** 로드맵 교외활동 이름 → 자격증 포인트(자격증이 아니거나 등급을 모르면 null) */
  externalPointsOf?: (name: string) => number | null;
  /** 프로그램만으로 모자랄 때 넣을 수 있는 자격증(포인트가 하나로 정해진 것) */
  certCandidates?: { id: string; name: string; points: number }[];
  /** 교과 역량 지도에서 낮은 역량 id */
  courseWeak?: string[];
  catalog?: ExCatalog;
  sessions?: SessionData;
}

export interface OptimizeRoadmapResult {
  current: ActivitySummary;
  optimal: ActivitySummary;
  picks: OptPick[];
  /** 최적 조합을 반영한 로드맵(지금 로드맵은 바꾸지 않는다) */
  roadmap: Roadmap;
  left: number;
  talentUnmet: string[];
  /** plan.ts 계획이 회차가 적어 그대로 썼는지 */
  usedPlan: boolean;
  /** 채우려 한 부족한 역량 */
  weak: string[];
  /** 휴학 판이라 휴학 중 활동은 계획하지 않았는지 */
  leaveNote: boolean;
  /** 지킨 인정 규칙 */
  rules: { perTermCap: number; finalTermCap: number | null };
}

const copyTerms = (terms: PlanTerm[]): PlanTerm[] => terms.map((t) => ({ ...t, items: t.items.map((i) => ({ ...i })) }));
const isReplaceable = (i: PlanItem): boolean => i.kind === 'activity' && i.status === 'planned';

function recognition(terms: PlanTerm[], first: number, last: number, need: PointNeed, ext: (t: PlanTerm) => number): TermRecognition[] {
  const byTerm = new Map(terms.map((t) => [t.term, t]));
  return recognizePoints(
    consecutiveTerms(first, last, (term) => {
      const t = byTerm.get(term);
      return t ? plannedPoints(t) + ext(t) : 0;
    }),
    need,
    need.carriedIn,
  );
}

export function optimizeRoadmapActivities(roadmap: Roadmap, student: Student, cur: Curriculum, opts: OptimizeRoadmapOptions): OptimizeRoadmapResult {
  const catalog = opts.catalog ?? loadExCatalog();
  const sessions = opts.sessions ?? loadSessions();
  const s = withCombination(student, roadmap);
  const report = evaluate(cur, selectBundle(cur, s), s);
  const need: PointNeed = report.extracurricular;
  const first = s.completedTerms + 1;
  const last = Math.max(first, NORMAL_TERMS, ...roadmap.terms.map((t) => t.term));
  const extOf = (t: PlanTerm) =>
    t.term < first ? 0 : t.items.reduce((a, i) => a + (i.kind === 'external' && i.status !== 'dropped' ? (opts.externalPointsOf?.(i.name) ?? 0) : 0), 0);
  const ctx = contextOf(s, cur, catalog);
  const candidates = [
    ...programCandidates(catalog, sessions, ctx.units),
    ...(opts.certCandidates ?? [])
      .filter((c) => c.points > 0)
      .map((c): OptCandidate => ({ id: `cert:${c.id}`, name: c.name, kind: 'cert', points: c.points, sessions: 0, sessionsKnown: false, weights: {}, designated: {} }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  ];
  const byId = new Map(candidates.map((c) => [c.id, c]));

  // 앞으로 학기의 '계획함' 비교과를 비운 바탕
  const base = copyTerms(roadmap.terms).map((t) => (t.term < first ? t : { ...t, items: t.items.filter((i) => !isReplaceable(i)) }));
  const baseRec = recognition(base, first, last, need, extOf);
  const byTerm = new Map(base.map((t) => [t.term, t]));
  const examOf = (term: number) => opts.examPeriodsOf?.(calendarOf(s, term)) ?? [];
  const optTerms: OptTerm[] = baseRec.map((r) => {
    const t = byTerm.get(r.term);
    const cal = calendarOf(s, r.term);
    return {
      term: r.term,
      semester: semesterOf(s, r.term),
      grade: gradeOf(r.term),
      cap: termCap(need, r.term),
      filled: Math.min(termCap(need, r.term), r.carriedIn + r.earned),
      keptIds: t ? programIdsOf(t) : [],
      calendar: { year: cal.year, semester: cal.semester },
      examPeriods: examOf(r.term),
    };
  });
  const used = new Set([...s.completedPrograms, ...base.flatMap(programIdsOf)]);
  const left = Math.max(0, pointsGoalFromNow(need) - baseRec.reduce((a, r) => a + r.recognized, 0));

  // 한성인재인증 바탕: 지금 진행 + 그대로 두는 앞으로 계획
  const baseTalent = talentProgress(s, catalog);
  const keptFuture = base.filter((t) => t.term >= first).flatMap(programIdsOf);
  const talent = baseTalent.map((a) => {
    const area = catalog.talent.areas.find((x) => x.id === a.id)!;
    const matched = new Set(a.matched);
    let points = a.points;
    for (const id of keptFuture) {
      const c = byId.get(id);
      if (!c) continue;
      points += areaShare(c, a.competencies);
      if (c.designated[a.id]) matched.add(c.designated[a.id]);
    }
    return { id: a.id, competencies: area.competencies, points, pointsNeeded: a.pointsNeeded, matched: [...matched], programsNeeded: a.programsNeeded };
  });
  const order = catalog.competencies.map((c) => c.id);
  const weak = [...new Set([...weakestCompetencies(catalog, s.competencyPoints), ...(opts.courseWeak ?? [])])].sort((a, b) => order.indexOf(a) - order.indexOf(b));

  const result = optimizeActivities({ candidates, terms: optTerms, need: left, goals: opts.goals, used, talent, weak, today: opts.today });
  let picks = result.picks;
  let usedPlan = false;
  const onlyPoints = [...opts.goals].every((g) => g === 'points' || g === 'time') && opts.goals.has('points');
  if (onlyPoints) {
    const future: FutureTerm[] = optTerms.map((t) => ({ term: t.term, semester: t.semester, grade: t.grade, planned: t.filled, programIds: t.keptIds }));
    const ranked = rankPrograms(catalog, ctx).filter((r) => byId.has(r.program.id));
    const plan = planPoints(ranked, future, left, (term) => termCap(need, term), used);
    const planSessions = plan.picks.reduce((a, p) => a + (byId.get(p.programId)?.sessions ?? 1), 0);
    const ours = picks.reduce((a, p) => a + p.sessions, 0);
    const oursCerts = picks.some((p) => p.kind === 'cert');
    if (plan.left <= result.left && (planSessions < ours || (oursCerts && planSessions <= ours))) {
      usedPlan = true;
      picks = plan.picks.map((p) => {
        const c = byId.get(p.programId)!;
        const t = optTerms.find((x) => x.term === p.term)!;
        return { term: p.term, id: c.id, name: c.name, kind: 'program', points: p.points, sessions: c.sessions, sessionsKnown: c.sessionsKnown, examOverlap: examOverlapIn(c, t), reasons: [{ kind: 'points' }] };
      });
    }
  }

  const next = copyTerms(base);
  for (const p of picks) {
    let t = next.find((x) => x.term === p.term);
    if (!t) {
      t = { term: p.term, items: [] };
      next.push(t);
    }
    t.items.push(p.kind === 'cert' ? { kind: 'external', name: p.name, status: 'planned' } : { kind: 'activity', name: p.name, points: p.points, programId: p.id, status: 'planned' });
  }
  next.sort((a, b) => a.term - b.term);
  const optimalRoadmap: Roadmap = { ...roadmap, terms: next.filter((t) => t.term < first || t.items.length > 0 || t.goal) };
  const certNames = new Set(picks.filter((p) => p.kind === 'cert').map((p) => p.name));
  const extWith = (t: PlanTerm) =>
    t.term < first ? 0 : t.items.reduce((a, i) => a + (i.kind === 'external' && i.status !== 'dropped' ? (opts.externalPointsOf?.(i.name) ?? (certNames.has(i.name) ? (picks.find((p) => p.name === i.name)?.points ?? 0) : 0)) : 0), 0);

  const summarize = (terms: PlanTerm[]): ActivitySummary => {
    const rec = recognition(terms, first, last, need, extWith);
    const future = terms.filter((t) => t.term >= first);
    const acts = future.flatMap((t) => t.items.flatMap((i) => (i.kind === 'activity' && i.status !== 'dropped' && i.status !== 'done' ? [{ term: t.term, item: i }] : [])));
    let sessionsSum = 0;
    let unknown = 0;
    let overlaps = 0;
    const competencies: Record<string, number> = { ...(s.competencyPoints ?? {}) };
    const talentRows = baseTalent.map((a) => ({ id: a.id, competencies: a.competencies, points: a.points, matched: new Set(a.matched), pointsNeeded: a.pointsNeeded, programsNeeded: a.programsNeeded }));
    for (const { term, item } of acts) {
      if (item.kind !== 'activity') continue;
      const c = item.programId ? byId.get(item.programId) : undefined;
      if (!c) {
        unknown++;
        sessionsSum += 1;
        continue;
      }
      sessionsSum += c.sessions;
      if (!c.sessionsKnown) unknown++;
      const t = optTerms.find((x) => x.term === term);
      if (t && examOverlapIn(c, t)) overlaps++;
      for (const [k, w] of Object.entries(c.weights)) competencies[k] = Math.round(((competencies[k] ?? 0) + (item.points * w) / 100) * 10) / 10;
      for (const a of talentRows) {
        a.points += areaShare({ points: item.points, weights: c.weights }, a.competencies);
        if (c.designated[a.id]) a.matched.add(c.designated[a.id]);
      }
    }
    let cum = s.extracurricularPoints;
    let reach: number | null = need.remaining <= 0 ? s.completedTerms : null;
    if (reach === null) {
      const target = s.extracurricularPoints + pointsGoalFromNow(need);
      for (const r of rec) {
        cum += r.recognized;
        if (cum >= target) {
          reach = r.term;
          break;
        }
      }
    }
    const projected = s.extracurricularPoints + rec.reduce((a, r) => a + r.recognized, 0);
    const certs = future.reduce((a, t) => a + t.items.filter((i) => i.kind === 'external' && i.status !== 'dropped' && extWith({ term: t.term, items: [i] }) > 0).length, 0);
    return {
      sessions: sessionsSum,
      unknownSessions: unknown,
      programs: acts.filter((a) => a.item.kind === 'activity' && (a.item.programId || a.item.name !== GENERIC_ACTIVITY)).length,
      certs,
      projected,
      target: report.extracurricular.target,
      reachTerm: reach,
      talent: talentRows.map((a) => {
        const points = Math.floor(a.points);
        return { id: a.id, points, pointsNeeded: a.pointsNeeded, programs: a.matched.size, programsNeeded: a.programsNeeded, done: points >= a.pointsNeeded && a.matched.size >= a.programsNeeded };
      }),
      competencies,
      examOverlaps: overlaps,
    };
  };

  return {
    current: summarize(roadmap.terms),
    optimal: summarize(optimalRoadmap.terms),
    picks,
    roadmap: optimalRoadmap,
    left: usedPlan ? Math.max(0, left - picks.reduce((a, p) => a + p.points, 0)) : result.left,
    talentUnmet: result.talentUnmet,
    usedPlan,
    weak,
    leaveNote: (roadmap.leaves?.length ?? 0) > 0 || (s.plannedLeaves?.length ?? 0) > 0,
    rules: { perTermCap: need.perTermCap, finalTermCap: need.finalTermCap ?? null },
  };
}
