// 휴학 타임머신 화면 값: 계산(lib/roadmap/leave.ts) → 문장.
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import { calendarLabel, parseCalendar, semestersBetween, shift, type LeaveComparison, type LeaveIssue, type LeaveKind } from '../../lib/roadmap';
import { degreeText } from '../navigate/viewModel';

const t = ko.timemachine;

export interface LeaveViewModel {
  lead: string;
  changed: boolean;
  leaveText: string | null;
  issues: string[];
  graduation: { before: string; after: string };
  military: { returnText: string; maybe: string | null; midterm: string | null; apply: string } | null;
  apply: { leave: string | null; ret: string | null };
  notes: string[];
  critical: { id: string; name: string; before: string; after: string; returnMatch: string | null; tone: 'ok' | 'warn' }[];
  moved: string[];
  loads: { term: number; before: string; after: string; changed: boolean }[];
  points: { before: string; after: string; leave: string | null };
  windows: { label: string; before: string; after: string }[];
  eLearning: string | null;
  curriculumNote: string;
  sources: string[];
  basis: string;
}

const issueText = (i: LeaveIssue): string => {
  switch (i.kind) {
    case 'per-time':
      return t.issues.perTime(i.allowed);
    case 'over-total':
      return t.issues.overTotal(i.used, i.terms, i.total, t.kinds[i.leave]);
    case 'freshman-year':
      return t.issues.freshmanYear(i.year);
    case 'not-calculated':
      return t.issues.notCalculated;
    case 'start-in-past':
      return t.issues.startInPast(t.termText(i.upcoming));
    case 'bad-service':
      return t.issues.badService;
    case 'leave-points-cap':
      return t.issues.leavePointsCap(i.cap);
  }
};

const periodText = (p: { start: string; end: string } | null) => (p ? t.period(p.start, p.end) : null);

export function buildLeaveViewModel(c: LeaveComparison, cur: Curriculum, isDept: boolean): LeaveViewModel {
  const rule = c.rules.kinds[c.request.kind];
  const before = degreeText(c.before.graduation);
  const after = degreeText(c.after.graduation);
  const name = (code: string) => cur.catalog.get(code)?.name ?? code;
  const leaveStart = c.leaveTerms[0] ? parseCalendar(c.leaveTerms[0]) : null;
  const returnCal = c.returnTerm ? parseCalendar(c.returnTerm) : null;
  const leaveMonths = leaveStart && rule.applyMonths ? (rule.applyMonths[String(leaveStart.semester) as '1' | '2'] ?? []) : [];
  const returnMonths = returnCal ? (c.rules.return.applyMonths[String(returnCal.semester) as '1' | '2'] ?? []) : [];

  const notes: string[] = [];
  if (c.rules.return.mustReturnOrExtend) notes.push(t.mustReturn);
  if (rule.counselingRequired) notes.push(t.counseling);
  if (c.request.kind === 'startup' && rule.approval) notes.push(t.startupApproval);

  const critical = c.courses
    .filter((x) => x.oneYearBefore || x.oneYearAfter)
    .map((x) => {
      const node = c.before.nav.nodes.find((n) => n.id === x.id);
      const display = node?.group ? `${node.group}(${name(x.code)})` : name(x.code);
      return {
        id: x.id,
        name: display,
        before: x.before.calendar ? t.termText(x.before.calendar) : '-',
        after: x.after.calendar ? t.termText(x.after.calendar) : '-',
        returnMatch: x.returnTermMatch === null ? null : t.returnMatch(x.offered[0], x.returnTermMatch),
        tone: x.returnTermMatch === false ? ('warn' as const) : ('ok' as const),
      };
    });

  const termOf = (s: number) => {
    const l = c.loads.find((x) => x.term === s);
    return l ? l.before.calendar : String(s);
  };
  const afterTermOf = (s: number | null) => {
    if (s === null) return null;
    const l = c.loads.find((x) => x.term === s);
    return l ? t.termText(l.after.calendar) : `${s}번째 학기`;
  };

  const windows: LeaveViewModel['windows'] = [];
  if (c.windows.trackChange) {
    const w = c.windows.trackChange;
    windows.push({ label: t.windowTrack(isDept), before: t.window(w.from, w.to, t.termText(w.before.from), t.termText(w.before.to)), after: t.window(w.from, w.to, t.termText(w.after.from), t.termText(w.after.to)) });
  }
  if (c.windows.extraUnit) {
    const w = c.windows.extraUnit;
    windows.push({ label: t.windowExtra(isDept), before: t.window(w.from, w.to, t.termText(w.before.from), t.termText(w.before.to)), after: t.window(w.from, w.to, t.termText(w.after.from), t.termText(w.after.to)) });
  }

  const sources = [rule.source, c.rules.return.source, c.rules.pointsDuringLeave.source, ...(c.request.kind === 'military' ? [c.rules.militaryELearning.source] : []), c.rules.semester.source];

  return {
    lead: c.calculated ? t.lead(before, after) : t.leadNotCalculated,
    changed: before !== after,
    leaveText: c.calculated && c.returnTerm ? t.leaveTerms(c.leaveTerms.map(t.termText), t.termText(c.returnTerm)) : null,
    issues: c.issues.map(issueText),
    graduation: { before, after },
    military: c.military
      ? {
          returnText: t.militaryReturn(t.termText(c.military.term)),
          maybe: c.military.maybe ? t.militaryMaybe(t.termText(c.military.maybe.term), c.military.maybe.quarterDate.replaceAll('-', '.')) : null,
          midterm: c.military.midtermOption ? t.midterm : null,
          apply: t.enlistApply(rule.applyDaysBefore ?? 30),
        }
      : null,
    apply: {
      leave: c.request.kind === 'military' ? null : t.leaveApply(periodText(c.leavePeriod), t.months(leaveMonths)),
      ret: c.returnTerm ? t.returnApply(periodText(c.returnPeriod), t.months(returnMonths)) : null,
    },
    notes,
    critical,
    moved: c.moved.map((m) => t.movedLine(name(m.code), t.termText(termOf(m.from)), afterTermOf(m.to))),
    loads: c.loads.map((l) => ({ term: l.term, before: t.loadCell(t.termText(l.before.calendar), l.before.credits), after: t.loadCell(t.termText(l.after.calendar), l.after.credits), changed: l.before.calendar !== l.after.calendar || l.before.credits !== l.after.credits })),
    points: {
      before: t.points(c.points.before.recognized, c.points.before.lost),
      after: t.points(c.points.after.recognized + c.points.duringLeave, c.points.after.lost),
      leave: c.points.duringLeave > 0 || (c.request.leavePoints ?? 0) > 0 ? t.pointsLeave(c.points.duringLeave, c.points.cap) : null,
    },
    windows,
    eLearning: c.eLearningCredits !== null ? t.eLearning(c.eLearningCredits) : null,
    curriculumNote: t.curriculumNote,
    sources,
    basis: t.basis,
  };
}

/**
 * 휴학 시작 학기의 처음 값: 오늘(today, YYYY-MM-DD) 뒤에 시작하는 첫 학기(학기 개시일 3월 1일·9월 1일 기준). 지금 다닐 학기보다 앞이면 그 학기.
 * 오늘이 학기 중이면 그 학기는 이미 시작했으므로 다음 학기를 고른다.
 */
export function defaultLeaveStart(today: string, upcoming: string): string {
  const y = Number(today.slice(0, 4));
  const md = today.slice(5);
  const next = md < '03-01' ? `${y}-1` : md < '09-01' ? `${y}-2` : `${y + 1}-1`;
  return semestersBetween(parseCalendar(upcoming), parseCalendar(next)) >= 0 ? next : upcoming;
}

/** 시작 학기 고르기 칸: from부터 count학기 */
export const startOptions = (from: string, count = 6): string[] => Array.from({ length: count }, (_, i) => calendarLabel(shift(parseCalendar(from), i)));

export const LEAVE_KIND_LABEL: Record<LeaveKind, string> = t.kinds;
