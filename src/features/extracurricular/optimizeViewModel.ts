// 비교과 "지금 계획 vs 최적 조합" 화면 값. 고르기는 lib/roadmap/optimize.ts가 하고, 여기서는 학사일정·자격증·교과 역량을 이어 주고 문장만 만든다.
import { ko } from '../../content/ko';
import type { Calendar } from '../../lib/calendar';
import { certificationsForUnits, loadCertCatalog, type CertCatalog } from '../../lib/certifications';
import { certPoints, loadOutsidePoints, type OutsidePoints } from '../../lib/certifications/points';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { STYLE_COMPETENCIES, type CourseStyles } from '../../lib/curriculum/style';
import { loadCourseStyles } from '../../lib/curriculum/style-data';
import { termLabel } from '../../lib/engine/graduation';
import { calendarTermOf, loadExCatalog, loadSessions, type ExCatalog, type OptimizeGoal, type OptPick, type Period, type SessionData } from '../../lib/extracurricular';
import { courseCompetency, optimizeRoadmapActivities, type ActivitySummary, type OptimizeRoadmapResult, type Roadmap } from '../../lib/roadmap';

const o = ko.optimize;
export const DEFAULT_GOALS: readonly OptimizeGoal[] = ['points', 'time'];

export interface CompareRow {
  id: 'sessions' | 'programs' | 'reach' | 'talent' | 'overlap';
  label: string;
  now: string;
  best: string;
  /** 최적 조합이 더 나으면 true, 같으면 null, 나쁘면 false */
  better: boolean | null;
}

export interface OptimizeViewModel {
  goals: { id: OptimizeGoal; label: string; on: boolean }[];
  rows: CompareRow[];
  competencies: { id: string; name: string; now: number; best: number }[];
  competencyMax: number;
  picks: { key: string; name: string; meta: string; reason: string; examOverlap: boolean; sessionsUnknown: boolean; cert: boolean }[];
  notes: string[];
  /** 바꿀 것이 있는지(최적 조합이 지금 계획과 다름) */
  canApply: boolean;
  result: OptimizeRoadmapResult | null;
  /** 바닥 안내(규칙, 출처) */
  basis: string[];
}

/** 학사일정의 중간·기말고사 기간(그 달력 학기에 시작하는 것) */
export function examPeriodsFrom(cal: Calendar): (c: { year: number; semester: 1 | 2 }) => Period[] {
  const exams = cal.events.filter((e) => e.kind === 'midterm' || e.kind === 'final').map((e) => ({ from: e.start, to: e.end }));
  return (c) =>
    exams.filter((e) => {
      const t = calendarTermOf(e.from);
      return t.year === c.year && t.semester === c.semester;
    });
}

/** 교과 역량 지도에서 낮은 두 역량(자료가 있는 과목이 없으면 빈 배열). 같으면 학교가 정한 순서 */
export function courseWeakOf(student: Student, roadmap: Roadmap, cur: Curriculum, styles: CourseStyles = loadCourseStyles()): string[] {
  const p = courseCompetency(student, roadmap, cur, { styles });
  if (p.coveredCourses === 0) return [];
  return STYLE_COMPETENCIES.map((id, i) => ({ id, v: p.byId[id], i }))
    .sort((a, b) => a.v - b.v || a.i - b.i)
    .slice(0, 2)
    .map((x) => x.id);
}

const fixedPoints = (cert: Parameters<typeof certPoints>[0], table: OutsidePoints): number | null => {
  const p = certPoints(cert, table);
  return p.kind === 'fixed' && !p.upToGrade ? p.points : null;
};

export interface OptimizeInput {
  student: Student;
  roadmap: Roadmap;
  cur: Curriculum;
  goals: ReadonlySet<OptimizeGoal>;
  today: string;
  cal?: Calendar;
  catalog?: ExCatalog;
  sessions?: SessionData;
  certs?: CertCatalog;
  points?: OutsidePoints;
}

const reachText = (s: ActivitySummary, completed: number) => (s.reachTerm === null ? o.reachNever : s.reachTerm <= completed ? o.reachAlready : termLabel(s.reachTerm));
const cmp = (now: number, best: number, lowerIsBetter: boolean): boolean | null => (now === best ? null : lowerIsBetter ? best < now : best > now);

export function buildOptimizeViewModel(input: OptimizeInput): OptimizeViewModel {
  const { student, roadmap, cur, goals, today } = input;
  const catalog = input.catalog ?? loadExCatalog();
  const sessions = input.sessions ?? loadSessions();
  const certs = input.certs ?? loadCertCatalog();
  const table = input.points ?? loadOutsidePoints();
  const goalList = (Object.keys(o.goal) as OptimizeGoal[]).map((id) => ({ id, label: o.goal[id], on: goals.has(id) }));
  const areaName = (id: string) => catalog.talent.areas.find((a) => a.id === id)?.name ?? id;
  const compName = (id: string) => catalog.competencies.find((c) => c.id === id)?.name ?? id;
  const basis = [o.keep, o.basis(sessions.asOf.replaceAll('-', '.'))];
  if (goals.size === 0)
    return { goals: goalList, rows: [], competencies: [], competencyMax: 1, picks: [], notes: [o.noGoal], canApply: false, result: null, basis };

  const units = [student.slots.primary, student.slots.secondary, student.slots.minor, ...student.additions.map((a) => a.unit)].filter((u): u is string => !!u);
  const verified = certs.certifications.filter((c) => c.status === 'verified');
  const result = optimizeRoadmapActivities(roadmap, student, cur, {
    goals,
    today,
    examPeriodsOf: input.cal ? examPeriodsFrom(input.cal) : undefined,
    externalPointsOf: (name) => {
      const cert = verified.find((c) => c.name === name.trim());
      return cert ? fixedPoints(cert, table) : null;
    },
    certCandidates: certificationsForUnits(certs, units).flatMap(({ certification: c }) => {
      const p = fixedPoints(c, table);
      return p ? [{ id: c.id, name: c.name, points: p }] : [];
    }),
    courseWeak: courseWeakOf(student, roadmap, cur),
    catalog,
    sessions,
  });
  const { current: now, optimal: best } = result;
  const doneCount = (s: ActivitySummary) => s.talent.filter((a) => a.done).length;
  const reachNum = (s: ActivitySummary) => s.reachTerm ?? 99;
  const rows: CompareRow[] = [
    { id: 'sessions', label: o.row.sessions, now: o.sessions(now.sessions), best: o.sessions(best.sessions), better: cmp(now.sessions, best.sessions, true) },
    { id: 'programs', label: o.row.programs, now: o.programs(now.programs), best: o.programs(best.programs), better: cmp(now.programs, best.programs, true) },
    { id: 'reach', label: o.row.reach(now.target), now: reachText(now, student.completedTerms), best: reachText(best, student.completedTerms), better: cmp(reachNum(now), reachNum(best), true) },
    ...(now.talent.length > 0
      ? [{ id: 'talent' as const, label: o.row.talent, now: o.talentCount(doneCount(now), now.talent.length), best: o.talentCount(doneCount(best), best.talent.length), better: cmp(doneCount(now), doneCount(best), false) }]
      : []),
    { id: 'overlap', label: o.row.overlap, now: o.overlapCount(now.examOverlaps), best: o.overlapCount(best.examOverlaps), better: cmp(now.examOverlaps, best.examOverlaps, true) },
  ];
  const competencies = student.competencyPoints
    ? catalog.competencies.map((c) => ({ id: c.id, name: c.name, now: Math.round(now.competencies[c.id] ?? 0), best: Math.round(best.competencies[c.id] ?? 0) }))
    : [];
  const reasonOf = (p: OptPick): string => {
    const [first, ...rest] = p.reasons;
    const extra = rest.flatMap((r) => (r.kind === 'talent-program' || r.kind === 'talent-points' ? [o.reason.plus(areaName(r.area))] : [])).join('');
    switch (first?.kind) {
      case 'talent-program':
        return o.reason.talentProgram(areaName(first.area), first.designated) + extra;
      case 'talent-points':
        return o.reason.talentPoints(areaName(first.area)) + extra;
      case 'competency':
        return o.reason.competency(first.competencies.map(compName));
      case 'cert':
        return o.reason.cert;
      default:
        return o.reason.points;
    }
  };
  const picks = result.picks.map((p, i) => ({
    key: `${p.term}-${p.id}-${i}`,
    name: p.name,
    meta: o.pickMeta(termLabel(p.term), p.points, p.kind === 'cert' ? o.certSessions : p.sessionsKnown ? o.sessions(p.sessions) : o.sessionsUnknown),
    reason: reasonOf(p),
    examOverlap: p.examOverlap,
    sessionsUnknown: p.kind === 'program' && !p.sessionsKnown,
    cert: p.kind === 'cert',
  }));
  const sameAsNow = JSON.stringify(result.roadmap.terms) === JSON.stringify(roadmap.terms);
  const notes = [
    ...(sameAsNow ? [o.same] : []),
    ...(result.usedPlan ? [o.usedPlan] : []),
    ...(goals.has('points') && result.left > 0 ? [o.left(result.left)] : []),
    ...(result.talentUnmet.length > 0 ? [o.talentUnmet(result.talentUnmet.map(areaName))] : []),
    ...(result.leaveNote ? [o.leave] : []),
    ...(best.unknownSessions > 0 ? [o.unknownSessions(best.unknownSessions)] : []),
  ];
  return {
    goals: goalList,
    rows,
    competencies,
    competencyMax: Math.max(1, ...competencies.flatMap((c) => [c.now, c.best])),
    picks,
    notes,
    canApply: !sameAsNow,
    result,
    basis: [o.rule(result.rules.perTermCap, result.rules.finalTermCap), ...basis],
  };
}
