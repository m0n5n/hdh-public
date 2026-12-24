// "트랙 바꾸면 어떻게 돼?" 화면 값. 계산은 lib/change의 checkChange가 하고, 여기서는 문장과 표시 상태만 만든다.
import { ko } from '../../content/ko';
import { creditFillPlan, type ChangeCheck, type Condition, type ConditionStatus, type GraduationOutlook, type OutlookVerdict } from '../../lib/change';
import type { Student } from '../../lib/curriculum/schema';
import { NORMAL_TERMS } from '../../lib/engine/graduation';
import { graduationCalendar } from '../../lib/roadmap';
import type { Reassignment } from '../../lib/engine/reassign';
import type { Curriculum } from '../../lib/curriculum/load';
import { termLabel } from '../../lib/engine/graduation';
import { courseName } from '../names';
import { loadCalendar, nextPeriod, type Calendar, type CalendarKind } from '../../lib/calendar';

export type Tone = 'ok' | 'warn' | 'stop';

export interface ChangeViewModel {
  /** 예: "경제금융투자트랙 → 빅데이터트랙" */
  title: string;
  route: string;
  verdict: { tone: Tone; text: string };
  conditions: { status: ConditionStatus; text: string; source: string | null }[];
  credits: {
    lines: string[];
    convertedCourses: string[];
    newRequiredCourses: string[];
    pendingCourses: string[];
  } | null;
  numbers: { remainingBefore: number; remainingAfter: number; graduationBefore: string; graduationAfter: string; ifDenied: string | null } | null;
  /** 학사일정의 가장 가까운 신청 기간(예: "다음 트랙 변경 신청: 2027.1.18~1.22"). 기준 날짜를 주지 않았거나 마이크로디그리면 null */
  nextWindow: string | null;
  error: string | null;
}

/** 변경 경로 → 학사일정의 신청 기간 종류 */
const ROUTE_PERIOD: Record<ChangeCheck['route'], CalendarKind | null> = { 'track-change': 'track-change', transfer: 'transfer', 'extra-unit': 'extra-unit', md: null };

let calendar: Calendar | null = null;
/** 기준 날짜(today, YYYY-MM-DD) 뒤의 가장 가까운 신청 기간 문장. 학사일정에 없으면 "학사공지에서 확인해요" */
/** 트랙변경 신청 달(change-rules.json trackChange.applicationMonths, 전공트랙제도 6213: 1월·7월) */
const TRACK_CHANGE_MONTHS = [1, 7] as const;

export function nextApplicationText(kind: CalendarKind, today: string, cal: Calendar = (calendar ??= loadCalendar())): string {
  const label = ko.change.period[kind] ?? kind;
  const p = nextPeriod(cal, kind, today);
  if (p) return ko.change.nextWindow(label, p.start, p.end, p.ongoing);
  // 학사일정에 아직 없는 신청(예: 2027년 7월 트랙변경): 날짜를 지어내지 않고 달만 적는다(AE-1)
  if (kind === 'track-change') {
    const last = cal.events.filter((e) => e.kind === kind).reduce((m, e) => (e.end > m ? e.end : m), today);
    const from = last > today ? last : today;
    const [y, m] = from.split('-').map(Number);
    const month = TRACK_CHANGE_MONTHS.find((x) => x > m);
    return ko.change.expectedWindow(label, month ? y : y + 1, month ?? TRACK_CHANGE_MONTHS[0]);
  }
  return ko.change.noWindow(label);
}

function conditionText(c: Condition, cur: Curriculum): string {
  switch (c.kind) {
    case 'enrolled-term':
      return ko.change.condition.enrolledTerm(c.from, c.to, c.current);
    case 'count-limit':
      return ko.change.condition.countLimit(c.limit);
    case 'same-admission-unit':
      return ko.change.condition.sameUnit(c.from, c.to);
    case 'application-window':
      return ko.change.condition.window(c.months);
    case 'curriculum':
      return ko.change.condition.curriculum(c.unitName, c.admissionYear, c.status === 'met', c.usedYear);
    case 'reclassify':
      return ko.change.condition.reclassify(c.credits, c.codes.map((code) => courseName(cur, code)));
    case 'selection':
    case 'quota':
    case 'self-check':
    case 'warning':
      return c.text;
  }
}

/** today(YYYY-MM-DD)를 주면 학사일정에서 가장 가까운 신청 기간을 붙인다(계산 모듈은 날짜를 읽지 않으므로 화면이 넘긴다) */
export function buildChangeViewModel(check: ChangeCheck, cur: Curriculum, today?: string): ChangeViewModel {
  const period = ROUTE_PERIOD[check.route];
  const nextWindow = today && period ? nextApplicationText(period, today) : null;
  const verdictText =
    check.verdict === 'possible-later' ? ko.change.verdict['possible-later'](check.graduation?.extraTerms ?? 1) : ko.change.verdict[check.verdict];
  const tone: Tone = check.verdict === 'possible' ? 'ok' : check.verdict === 'not-now' ? 'stop' : 'warn';
  return {
    title: check.fromUnit ? `${check.fromUnit.name} → ${check.toUnit.name}` : `+ ${check.toUnit.name}`,
    route: ko.change.route[check.route],
    verdict: { tone, text: verdictText },
    conditions: check.conditions.map((c) => ({ status: c.status, text: conditionText(c, cur), source: 'source' in c ? c.source : null })),
    credits: check.credits && {
      lines: [
        ko.change.credits.recognized(check.credits.recognizedCredits),
        ...(check.credits.pendingCredits > 0 ? [ko.change.credits.pending(check.credits.pendingCredits)] : []),
        ...(check.credits.convertedCredits > 0 ? [ko.change.credits.converted(check.credits.convertedCredits)] : []),
        ko.change.credits.newRequired(check.credits.newRequired.length, check.credits.newRequiredCredits),
      ],
      convertedCourses: check.credits.converted.map((c) => courseName(cur, c)),
      newRequiredCourses: check.credits.newRequired.map((c) => courseName(cur, c)),
      pendingCourses: check.credits.pending.map((p) => courseName(cur, p.code)),
    },
    numbers:
      check.before && check.after && check.graduation
        ? {
            remainingBefore: check.before.report.remaining.credits,
            remainingAfter: check.after.report.remaining.credits,
            graduationBefore: termLabel(check.graduation.before),
            graduationAfter: check.graduation.label,
            ifDenied: check.graduation.afterIfDenied !== check.graduation.after ? ko.change.ifDenied(termLabel(check.graduation.afterIfDenied)) : null,
          }
        : null,
    nextWindow,
    error: check.error,
  };
}

export interface ChangeImpactRow {
  id: 'graduation' | 'remaining';
  label: string;
  before: string;
  after: string;
  /** "한 학기 늦어져요" · "9학점 더 들어요" · "그대로예요" */
  delta: string;
  tone: 'ok' | 'warn' | 'same';
}

/** 맨 위 결론(지금 → 바꾸면): 졸업 연월과 남은 학점. 숫자는 checkChange 그대로다. 계산하지 못했으면 null */
export function buildChangeImpact(check: ChangeCheck, student: Student): ChangeImpactRow[] | null {
  if (!check.before || !check.after || !check.graduation) return null;
  const m = ko.change.impact;
  const degree = (term: number) => {
    const d = graduationCalendar(student, term).degree;
    return ko.nav.degree(d.year, d.month);
  };
  const late = check.graduation.after - check.graduation.before;
  const from = check.before.report.remaining.credits;
  const to = check.after.report.remaining.credits;
  const tone = (n: number): ChangeImpactRow['tone'] => (n > 0 ? 'warn' : n < 0 ? 'ok' : 'same');
  return [
    { id: 'graduation', label: m.graduation, before: degree(check.graduation.before), after: degree(check.graduation.after), delta: late > 0 ? m.later(late) : late < 0 ? m.earlier(-late) : m.same, tone: tone(late) },
    { id: 'remaining', label: m.remaining, before: ko.change.outlook.remainingValue(from), after: ko.change.outlook.remainingValue(to), delta: to > from ? m.more(to - from) : to < from ? m.less(from - to) : m.same, tone: tone(to - from) },
  ];
}

/** 결과 줄의 셋째 칸: 계절학기를 더하면 정규 학기 안에 끝나고 그때가 자동 배치보다 빠를 때만(lib/change graduationOutlook) */
export function seasonFigure(after: GraduationOutlook, check: ChangeCheck, student: Student): { label: string; value: string } | null {
  if (after.verdict !== 'seasonal' || !check.graduation || check.graduation.after <= NORMAL_TERMS) return null;
  const d = graduationCalendar(student, NORMAL_TERMS).degree;
  return { label: ko.change.impact.season(after.seasonalCredits), value: ko.nav.degree(d.year, d.month) };
}

export interface ChangeCheckLine {
  id: 'unmet' | 'pending' | 'converted' | 'dept' | 'self';
  title: string;
  text: string;
}

/** 확인할 것: 많아야 세 줄, 급한 것부터. 같은 주의는 여기 한 번만 나온다(AN-4) */
export function buildChangeChecks(check: ChangeCheck, vm: ChangeViewModel, deptNote: string | null): ChangeCheckLine[] {
  const c = ko.change.checks;
  const credits = check.credits;
  const unmet = vm.conditions.filter((x) => x.status === 'unmet');
  const self = check.conditions.filter((x) => x.status === 'self-check' && x.kind !== 'reclassify').length;
  const denied = check.graduation && check.graduation.afterIfDenied !== check.graduation.after ? termLabel(check.graduation.afterIfDenied) : null;
  const lines: (ChangeCheckLine | false | null | undefined)[] = [
    unmet.length > 0 && { id: 'unmet', title: c.unmet, text: unmet.map((x) => x.text).join(' · ') },
    credits && credits.pendingCredits > 0 && { id: 'pending', title: c.pending(credits.pendingCredits), text: c.pendingSub(denied) },
    credits && credits.convertedCredits > 0 && { id: 'converted', title: c.converted(credits.convertedCredits), text: check.fromUnit ? c.convertedSub(check.fromUnit.name) : '' },
    deptNote !== null && { id: 'dept', title: c.dept, text: deptNote },
    self > 0 && { id: 'self', title: c.self(self), text: c.selfSub },
  ];
  return lines.filter((x): x is ChangeCheckLine => !!x).slice(0, 3);
}

export interface ReassignViewModel {
  tone: Tone;
  headline: string;
  /** 옮기면 무엇이 나아지는지. 옮길 것이 없으면 null */
  detail: string | null;
  /** 두 트랙이 함께 인정하는 과목. 학교 포털의 "현재트랙(변경시)" 칸과 같은 정보다 */
  rows: { course: string; now: string; ifMoved: string; recommended: boolean }[];
  notes: string[];
}

/** "트랙 사이 과목 옮기기" 화면 값. 계산은 lib/engine의 suggestReassignment가 한다. */
export function buildReassignViewModel(r: Reassignment, cur: Curriculum): ReassignViewModel {
  const label = (role: 'primary' | 'secondary') => ko.slotLabel.track[role];
  if (r.movable.length === 0) return { tone: 'ok', headline: ko.reassign.none, detail: null, rows: [], notes: [] };
  const rows = r.movable.map((m) => ({
    course: courseName(cur, m.code),
    now: `${label(m.current.role)} ${m.current.category}`,
    ifMoved: `${label(m.other.role)} ${m.other.category}`,
    recommended: r.moves.some((x) => x.code === m.code),
  }));
  const notes = [ko.reassign.how, ...(r.mdFormNeeded ? [ko.reassign.mdForm] : [])];
  if (!r.improved) return { tone: 'ok', headline: ko.reassign.keep, detail: null, rows, notes };
  const fixed = r.before.unfillable - r.after.unfillable;
  const saved = r.before.remaining - r.after.remaining;
  const detail = [...(fixed > 0 ? [ko.reassign.unfillable(fixed)] : []), ...(saved > 0 ? [ko.reassign.gain(saved)] : [])].join('. ') || null;
  return { tone: 'warn', headline: r.moves.map((m) => ko.reassign.move(courseName(cur, m.code), label(m.to), m.toCategory)).join(' · '), detail, rows, notes };
}

export interface OutlookViewModel {
  title: string;
  rows: { label: string; now: string; after: string }[];
  /** 남은 학기·학기당 한도·계절학기로 채울 수 있는지 한 줄씩 */
  feasibility: { now: { text: string; tone: Tone }; after: { text: string; tone: Tone } };
  /** 졸업 내비(과목 개설 학기까지 넣은 초안)의 예상 졸업 */
  nav: { now: string; after: string } | null;
  /** 학점 채우는 방법(계절학기·K-MOOC 등, lib/change/fill.ts)을 썼을 때의 예상 졸업. 정규 학기로 채워지면 "-" */
  fill: { now: string; after: string };
  /** 바꾼 뒤 남은 전공기초·전공필수 후보와 열리는 학기 */
  required: { unitName: string; groups: { label: string; courses: string[] }[] }[];
  pendingNote: string | null;
  basis: string;
}

export const OUTLOOK_TONE: Record<OutlookVerdict, Tone> = { regular: 'ok', seasonal: 'ok', extended: 'warn', later: 'stop' };

export function feasibilityText(o: GraduationOutlook, degree: string): string {
  const v = ko.change.outlook.verdict;
  switch (o.verdict) {
    case 'regular':
      return v.regular(degree, o.regularTerms.length, o.cap);
    case 'seasonal':
      return v.seasonal(degree, o.regularTerms.length, o.cap, o.seasonalCredits);
    case 'extended':
      return v.extended(degree, o.remainingCredits, o.regularTerms.length * o.cap + o.seasons * o.seasonalMax);
    case 'later':
      return v.later(degree, o.remainingCredits);
  }
}

/**
 * 이번 학기를 다 마친다고 볼 때 지금 조합(now)과 바꾼 조합(after)의 비교. 숫자는 lib/change graduationOutlook 그대로다.
 * check를 주면 졸업 내비(초안) 예상 졸업 시기를 두 경우 모두 붙인다.
 */
export function buildOutlookViewModel(input: { student: Student; cur: Curriculum; now: GraduationOutlook; after: GraduationOutlook; check?: ChangeCheck | null; inProgress: number }): OutlookViewModel {
  const { student, cur, now, after, check } = input;
  const o = ko.change.outlook;
  const degreeOf = (term: number) => {
    const g = graduationCalendar(student, term).degree;
    return ko.nav.degree(g.year, g.month);
  };
  const normal = degreeOf(NORMAL_TERMS);
  const fillText = (x: GraduationOutlook) => {
    const plan = creditFillPlan(x, student);
    return plan.needed ? ko.sources.changeFill(degreeOf(plan.withMethods.graduationTerm)) : '-';
  };
  const major = (x: GraduationOutlook) => {
    const slots = x.assessment.report.slots;
    return o.majorValue(
      slots.reduce((a, s) => a + s.earned, 0),
      slots.reduce((a, s) => a + s.required, 0),
      x.majorRemaining,
    );
  };
  // 트랙제 학생은 "제1트랙·제2트랙", 학과 소속 학생은 "학과 전공·제2전공"
  const labels = cur.units.get(student.slots.primary)?.kind === 'department' ? ko.slotLabel.other : ko.slotLabel.track;
  const slotRows = after.assessment.report.slots.map((s, i) => {
    const before = now.assessment.report.slots[i];
    return { label: labels[s.role], now: before ? `${before.unitName} ${before.earned} / ${before.required}` : '-', after: `${s.unitName} ${s.earned} / ${s.required}` };
  });
  const semesterLabel = (code: string) => {
    const offered = cur.catalog.get(code)?.offered ?? [1, 2];
    return offered.length === 2 ? o.everyTerm : o.semesterOnly(offered[0]);
  };
  const required = after.assessment.report.slots
    .filter((s) => s.missingRequired.length > 0)
    .map((s) => {
      const groups = new Map<string, string[]>();
      for (const code of s.missingRequired) {
        const label = semesterLabel(code);
        groups.set(label, [...(groups.get(label) ?? []), courseName(cur, code)]);
      }
      const order = [o.semesterOnly(1), o.semesterOnly(2), o.everyTerm];
      return { unitName: s.unitName, groups: [...groups.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([label, courses]) => ({ label, courses })) };
    });
  return {
    title: o.title(input.inProgress),
    rows: [
      ...slotRows,
      { label: o.major, now: major(now), after: major(after) },
      { label: o.remaining, now: o.remainingValue(now.remainingCredits), after: o.remainingValue(after.remainingCredits) },
    ],
    feasibility: {
      now: { text: feasibilityText(now, normal), tone: OUTLOOK_TONE[now.verdict] },
      after: { text: feasibilityText(after, normal), tone: OUTLOOK_TONE[after.verdict] },
    },
    nav: check?.graduation ? { now: degreeOf(check.graduation.before), after: degreeOf(check.graduation.after) } : null,
    fill: { now: fillText(now), after: fillText(after) },
    required,
    pendingNote: check?.credits && check.credits.pendingCredits > 0 ? o.pendingNote : null,
    basis: o.basis,
  };
}

/** 신청 조건을 상태별로 센다("충족 3 · 본인 확인 1 · 지금은 안 됨 0"에서 0은 뺀다). 순서: 충족 → 본인 확인 → 지금은 안 됨. 안내(info)는 조건이 아니라 세지 않는다 */
export function conditionCounts(conditions: readonly { status: ConditionStatus }[]): { status: Exclude<ConditionStatus, 'info'>; count: number }[] {
  return (['met', 'self-check', 'unmet'] as const).map((status) => ({ status, count: conditions.filter((c) => c.status === status).length })).filter((x) => x.count > 0);
}
