// 자격증 시험 × 학사일정 충돌: 고른 자격증의 회차(접수 기간, 시험일)를 학사일정의 중간고사·기말고사(보강 주 포함),
// 학년별 수강신청, 수강 포기, 계절학기와 견준다. 오늘 날짜(today)와 학생의 학기 정보(CalendarProfile)는 인자로 받는다.
// 자격증 회차는 형태만 받는다(lib/certifications를 가져오지 않는다). 문장은 만들지 않는다(features/calendar/certViewModel.ts).
import type { Calendar, CalendarEvent } from './index';
import { calendarLastDate, dayDiff, gradeOfTerm, termAtDate, type CalendarProfile } from './alerts';

/** 시험 한 회차(lib/certifications의 ExamSession과 같은 모양) */
export interface CertSessionInput {
  round: string;
  year: number;
  applyFrom: string;
  applyTo: string;
  examDate: string;
  examTo?: string;
}
export interface CertPick {
  certId: string;
  /** 그 자격증의 모든 회차(공고된 것) */
  sessions: readonly CertSessionInput[];
}

/** 시험일이 시험 기간 앞뒤 이 날 수 안이면 "겹쳐요"로 본다 */
export const EXAM_NEAR_DAYS = 3;

type Period = { name: string; start: string; end: string };
export type CertConflict =
  /** 시험일이 중간고사·기말고사(보강 주) 기간과 겹치거나 앞뒤 3일 안. gapDays 0이면 겹침 */
  | { kind: 'exam-period'; severity: 'warn'; period: 'midterm' | 'final'; event: Period; gapDays: number }
  /** 접수 기간에 그 학생 학년의 수강신청 날이 있다 */
  | { kind: 'apply-registration'; severity: 'info'; event: Period; grade: number }
  /** 고른 다른 자격증 시험과 같은 주(월~일) */
  | { kind: 'same-week'; severity: 'info'; withCert: string; withRound: string; withDate: string }
  /** 접수 기간이나 시험일이 수강 포기 기간과 겹친다 */
  | { kind: 'drop'; severity: 'info'; event: Period }
  /** 시험일이 계절학기 수업 기간(개강~종강) 안 */
  | { kind: 'seasonal'; severity: 'info'; event: Period };

/**
 * judged: 학사일정과 견줬다. calendar-unannounced: 시험일이 학사일정 자료 밖이라 판단하지 않는다("학사일정 미공고").
 * estimate: 그 해 회차가 아직 공고되지 않아 지난해 회차 날짜를 "지난해 기준 예상"으로만 보인다(판단하지 않는다).
 */
export type CertSessionStatus = 'judged' | 'calendar-unannounced' | 'estimate';

export interface CertSessionCheck {
  /** certId|year|round|examDate */
  id: string;
  certId: string;
  round: string;
  /** 이 회차가 속한 해(예상이면 예상하는 해) */
  year: number;
  applyFrom: string;
  applyTo: string;
  examDate: string;
  /** 여러 날 시험이면 마지막 날, 아니면 examDate */
  examTo: string;
  status: CertSessionStatus;
  /** estimate일 때 날짜를 가져온 해 */
  basisYear: number | null;
  /** 접수 기간이 학사일정 자료 안에 있어 수강신청과 견줬는지 */
  applyJudged: boolean;
  conflicts: CertConflict[];
  /** 시험 기간과 겹치는 회차면, 같은 해에 겹치지 않는 다른 회차 */
  alternative: { round: string; examDate: string } | null;
}

export interface CertCheckOptions {
  /** 오늘이 속한 해부터 몇 해 뒤까지 볼지(기본 1: 올해와 내년) */
  yearsAhead?: number;
}

const overlaps = (a1: string, a2: string, b1: string, b2: string) => a1 <= b2 && b1 <= a2;

/** 그 날짜가 든 주의 월요일(YYYY-MM-DD). 달력 계산만 하고 시계를 읽지 않는다 */
export function weekOf(date: string): string {
  const d = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))));
  const back = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}

/** 계절학기 수업 기간: "…계절학기… 개강" 일정부터 다음 "…종강" 일정까지 */
function seasonalSpans(events: readonly CalendarEvent[]): Period[] {
  const seasonal = events.filter((e) => e.kind === 'seasonal').sort((a, b) => a.start.localeCompare(b.start));
  const out: Period[] = [];
  seasonal.forEach((e, i) => {
    if (!e.name.includes('개강')) return;
    const close = seasonal.slice(i + 1).find((x) => x.name.includes('종강'));
    if (close) out.push({ name: e.name.replace(/\s*개강$/, ''), start: e.start, end: close.end });
  });
  return out;
}

const period = (e: CalendarEvent): Period => ({ name: e.name, start: e.start, end: e.end });

/**
 * 고른 자격증 회차마다 학사일정과 견준 결과(시험일 순).
 * 오늘 뒤에 시험이 끝나는 회차만 보고, 아직 공고되지 않은 해(올해~yearsAhead해 뒤)는 지난해 회차를 예상으로만 둔다.
 */
export function certScheduleCheck(cal: Calendar, profile: CalendarProfile, picks: readonly CertPick[], today: string, opts: CertCheckOptions = {}): CertSessionCheck[] {
  const first = cal.events.reduce((m, e) => (e.start < m ? e.start : m), cal.events[0].start);
  const last = calendarLastDate(cal);
  const covered = (from: string, to: string) => from >= first && to <= last;
  const exams = cal.events.filter((e) => e.kind === 'midterm' || e.kind === 'final');
  const registrations = cal.events.filter((e) => e.kind === 'registration' || e.kind === 'freshman-registration');
  const drops = cal.events.filter((e) => e.kind === 'drop');
  const seasons = seasonalSpans(cal.events);
  const thisYear = Number(today.slice(0, 4));
  const years = Array.from({ length: (opts.yearsAhead ?? 1) + 1 }, (_, i) => thisYear + i);

  const out: CertSessionCheck[] = [];
  for (const pick of picks) {
    for (const year of years) {
      const own = pick.sessions.filter((s) => s.year === year);
      const prior = pick.sessions.filter((s) => s.year === year - 1);
      const estimate = own.length === 0 && prior.length > 0;
      const list = estimate ? prior : own.filter((s) => (s.examTo ?? s.examDate) >= today);
      for (const s of list) {
        const examTo = s.examTo ?? s.examDate;
        const base = { id: `${pick.certId}|${year}|${s.round}|${s.examDate}`, certId: pick.certId, round: s.round, year, applyFrom: s.applyFrom, applyTo: s.applyTo, examDate: s.examDate, examTo, alternative: null };
        if (estimate) {
          out.push({ ...base, status: 'estimate', basisYear: year - 1, applyJudged: false, conflicts: [] });
          continue;
        }
        const conflicts: CertConflict[] = [];
        const examJudged = covered(s.examDate, examTo);
        const applyJudged = covered(s.applyFrom, s.applyTo);
        if (examJudged) {
          for (const e of exams) {
            const gapDays = examTo < e.start ? dayDiff(examTo, e.start) : s.examDate > e.end ? dayDiff(e.end, s.examDate) : 0;
            if (gapDays <= EXAM_NEAR_DAYS) conflicts.push({ kind: 'exam-period', severity: 'warn', period: e.kind as 'midterm' | 'final', event: period(e), gapDays });
          }
          for (const sp of seasons) if (overlaps(s.examDate, examTo, sp.start, sp.end)) conflicts.push({ kind: 'seasonal', severity: 'info', event: sp });
        }
        if (applyJudged) {
          for (const e of registrations) {
            if (!overlaps(s.applyFrom, s.applyTo, e.start, e.end)) continue;
            const term = termAtDate(profile, e.start);
            if (e.kind === 'freshman-registration') {
              if (term === 1) conflicts.push({ kind: 'apply-registration', severity: 'info', event: period(e), grade: 1 });
              continue;
            }
            const grade = Number(/^([1-4])학년/.exec(e.name)?.[1] ?? 0);
            if (term >= 1 && grade === gradeOfTerm(term)) conflicts.push({ kind: 'apply-registration', severity: 'info', event: period(e), grade });
          }
        }
        for (const e of drops) {
          const apply = applyJudged && overlaps(s.applyFrom, s.applyTo, e.start, e.end);
          const exam = examJudged && overlaps(s.examDate, examTo, e.start, e.end);
          if (apply || exam) conflicts.push({ kind: 'drop', severity: 'info', event: period(e) });
        }
        out.push({ ...base, status: examJudged ? 'judged' : 'calendar-unannounced', basisYear: null, applyJudged, conflicts });
      }
    }
  }

  // 고른 자격증끼리 같은 주에 시험이 있으면 알린다(공고된 회차만)
  const real = out.filter((c) => c.status !== 'estimate');
  for (const a of real) {
    for (const b of real) {
      if (a === b || a.certId === b.certId || weekOf(a.examDate) !== weekOf(b.examDate)) continue;
      a.conflicts.push({ kind: 'same-week', severity: 'info', withCert: b.certId, withRound: b.round, withDate: b.examDate });
    }
  }
  // 시험 기간과 겹치면 같은 해의 겹치지 않는 다른 회차를 제안한다
  const warned = (c: CertSessionCheck) => c.conflicts.some((x) => x.severity === 'warn');
  for (const c of real) {
    if (!warned(c)) continue;
    const alt = real.find((o) => o !== c && o.certId === c.certId && o.year === c.year && o.status === 'judged' && !warned(o));
    if (alt) c.alternative = { round: alt.round, examDate: alt.examDate };
  }
  return out.sort((x, y) => x.examDate.localeCompare(y.examDate) || x.certId.localeCompare(y.certId) || x.round.localeCompare(y.round));
}
