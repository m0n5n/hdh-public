// 홈 맨 위 시기별 할 일 카드(V-3)의 화면 값. 어느 시기인지는 lib/calendar currentMoment가 정하고, 여기서는 학생 값을 모아 넘기고 문장을 만든다.
// 이번 학기 과목 "들었어요/못 들었어요" 한 번에 바꾸기(성적 발표 뒤 카드)도 여기서 로드맵 값을 바꾼다(화면은 그리기만).
// 상대 경로만 쓴다(테스트가 바로 가져온다).
import { ko } from '../../content/ko';
import { currentMoment, type Calendar, type Moment, type MomentKind, type MomentStudent } from '../../lib/calendar';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { termLabel } from '../../lib/engine/graduation';
import type { ExCatalog, MatchedRecruit } from '../../lib/extracurricular';
import type { PlanItem, Roadmap } from '../../lib/roadmap';
import { calendarProfile, myRecruits, recruitsToTell } from '../calendar/viewModel';
import { isRetired, type Destination } from '../demo/screens';

const m = ko.comeBack.moment;

const period = (start: string, end: string) => ko.calendar.period(start, end);
const dotted = (d: string) => period(d, d);

/** 계획한 교과(계획·수강 중). 접은 것과 학점 칸은 세지 않는다 */
const isPlannedCourse = (it: PlanItem): it is Extract<PlanItem, { kind: 'course' }> => it.kind === 'course' && (it.status === 'planned' || it.status === 'enrolled');

export interface MomentCourse {
  code: string;
  name: string;
  credits: number;
}

/** 그 학기의 계획 교과(과목명·코드·학점). 학점은 교과목 사전 값 */
export function termCourses(roadmap: Pick<Roadmap, 'terms'>, term: number, cur: Curriculum): MomentCourse[] {
  return (roadmap.terms.find((t) => t.term === term)?.items ?? []).filter(isPlannedCourse).map((it) => ({ code: it.code, name: cur.catalog.get(it.code)?.name ?? it.code, credits: cur.catalog.get(it.code)?.credits ?? 0 }));
}

/** 학생·대표 로드맵·맞는 비교과 → currentMoment 입력 */
export function momentStudent(student: Student, roadmap: Pick<Roadmap, 'terms'>, cur: Curriculum, recruits: readonly MatchedRecruit[]): MomentStudent {
  const r = recruits[0];
  return {
    profile: calendarProfile(student, cur),
    plan: roadmap.terms.map((t) => ({ term: t.term, courses: t.items.filter(isPlannedCourse).length })),
    recruit: r ? { id: r.item.no, name: r.item.name, start: r.item.applyPeriod.from, end: r.item.applyPeriod.to } : null,
  };
}

export interface MomentCardView {
  kind: MomentKind;
  /** 카드 문장(결론 한 줄) */
  title: string;
  /** "할 일"의 한 줄로 보일 때의 이름(AM-3) */
  row: string;
  /** 날짜·남은 날 같은 보조 줄 */
  lines: string[];
  /** 마지막 기회처럼 놓치면 안 되는 줄(경고 색) */
  warn: string | null;
  /** 수강신청: 다음 학기 계획 과목(과목명·코드·학점)과 복사할 글 */
  courses: MomentCourse[];
  copyText: string | null;
  /** 주요 버튼 하나. grades면 화면이 표시 시트를 연다 */
  action: { label: string; to: Destination | 'grades-sheet' };
  /** 보조 링크(성적표 붙여넣기) */
  secondary: { label: string; to: Destination } | null;
  /** 성적 카드: 표시할 학기 */
  gradesTerm: number | null;
  /** 카드 아래 작게: 근거 데이터와 날짜 */
  basis: string;
  /** 맨 위 "지금 할 일"이 같은 일을 말할 때 카드 대신 그 안에 보일 한 줄(AL-5). 합칠 수 없는 카드는 null */
  merged: string | null;
}

export interface MomentInput {
  student: Student;
  roadmap: Pick<Roadmap, 'terms'>;
  cur: Curriculum;
  cal: Calendar;
  catalog: ExCatalog;
  /** 기준 날짜 YYYY-MM-DD(화면이 넘긴다) */
  today: string;
}

/** 오늘의 시기별 할 일 카드. 해당하는 시기가 없으면 null(홈에 카드를 그리지 않는다) */
export function buildMomentCard(input: MomentInput): { moment: Moment; view: MomentCardView } | null {
  const { student, roadmap, cur, cal, catalog, today } = input;
  const recruits = recruitsToTell(myRecruits(student, cur, catalog, today));
  const moment = currentMoment(today, cal, momentStudent(student, roadmap, cur, recruits));
  if (!moment) return null;
  const b = moment.basis;
  const basis = b.source === 'calendar' ? m.basisCalendar(cal.years.from, cal.years.to, b.name, period(b.start, b.end)) : m.basisRecruit(dotted(catalog.recruiting.asOf), period(b.start, b.end));
  const base = { kind: moment.kind, warn: null, courses: [], copyText: null, secondary: null, gradesTerm: null, basis, merged: null } satisfies Partial<MomentCardView>;
  switch (moment.kind) {
    case 'registration': {
      const when = m.registrationWhen(b.name, dotted(b.start), moment.daysToStart);
      if (moment.courses === 0) return { moment, view: { ...base, title: m.registrationNone, row: m.registrationNone, lines: [when], action: { label: m.toRoadmap, to: 'roadmap' } } };
      const courses = termCourses(roadmap, moment.term, cur);
      return {
        moment,
        view: { ...base, title: m.registration(courses.length), row: m.registration(courses.length), lines: [when], courses, copyText: courses.map((c) => m.courseLine(c.name, c.code, c.credits)).join('\n'), action: { label: m.toRoadmap, to: 'roadmap' } },
      };
    }
    case 'grades':
      return {
        moment,
        view: {
          ...base,
          title: m.grades,
          row: m.gradesRow,
          lines: [m.gradesWhat(termLabel(moment.term), moment.courses)],
          action: { label: m.gradesOpen, to: 'grades-sheet' },
          secondary: { label: m.gradesEntry, to: 'input' },
          gradesTerm: moment.term,
          basis: `${basis} · ${m.basisGrades}`,
        },
      };
    case 'track-change': {
      const dept = moment.system === 'department';
      const to = student.plannedChange ? cur.units.get(student.plannedChange.to)?.name : undefined;
      const p = period(b.start, b.end);
      return {
        moment,
        view: { ...base, title: to ? m.change(to, p, dept) : m.changeAny(p, dept), row: to ? m.change(to, p, dept) : m.changeAny(p, dept), lines: [m.changeLeft(moment.daysToStart, moment.daysToEnd)], warn: moment.lastChance ? m.lastChance() : null, action: { label: m.toChange(dept), to: 'change' }, merged: to ? m.changeMerged(to, m.changeLeft(moment.daysToStart, moment.daysToEnd)) : null },
      };
    }
    case 'term-end':
      // AN-4: 학기 돌아보기를 내린 동안에는 이 시기의 카드를 만들지 않는다
      if (isRetired('wrapped')) return null;
      return { moment, view: { ...base, title: m.termEnd, row: m.termEnd, lines: [m.termEndWhen(period(b.start, b.start), dotted(moment.until))], action: { label: m.toWrapped, to: 'wrapped' } } };
    case 'term-start':
      return { moment, view: { ...base, title: m.termStart(moment.courses), row: m.termStart(moment.courses), lines: [m.termStartWhen(dotted(moment.until))], action: { label: m.toTerm, to: 'roadmap' } } };
    case 'recruit': {
      const r = recruits[0];
      const why = r.unit ? m.recruitWhy.unit(cur.units.get(r.unit)?.name ?? r.unit) : m.recruitWhy.weak(r.weak.map((id) => catalog.competencies.find((c) => c.id === id)?.name ?? id).join('·'));
      return { moment, view: { ...base, title: m.recruit, row: m.recruit, lines: [m.recruitWhen(r.item.name, r.item.points, dotted(r.item.applyPeriod.to), moment.daysToEnd), why], action: { label: m.toRecruit, to: 'activities' } } };
    }
  }
}

// ---------- 이번 학기 과목 들었어요 / 못 들었어요 ----------

/**
 * 그 학기 계획 교과를 한 번에 표시: 못 들었어요(missed)는 접음(dropped), 나머지는 수강 중(enrolled)으로 둔다.
 * 이수 여부는 성적(이수 내역)으로 판단하므로(lib/roadmap/schema) 들었어요는 성적표 붙여넣기 전까지 수강 중으로 남는다.
 */
export function markTermCourses<R extends Pick<Roadmap, 'terms'>>(roadmap: R, term: number, missed: ReadonlySet<string>): R {
  return {
    ...roadmap,
    terms: roadmap.terms.map((t) => (t.term !== term ? t : { ...t, items: t.items.map((it): PlanItem => (isPlannedCourse(it) ? { ...it, status: missed.has(it.code) ? 'dropped' : 'enrolled' } : it)) })),
  };
}
