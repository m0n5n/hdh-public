// 이수 현황의 "기준 학기"(K-5): 숫자가 어느 학기까지를 센 것인지.
//   graded  성적이 나온 마지막 학기(completedTerms번째)
//   current 지금 다니는 학기(completedTerms + 1번째). 그 학기 과목을 수강 중으로 표시했거나, 오늘이 그 학기의 수업 기간이면 다니는 중으로 본다
// 오늘이 어느 학기의 수업 기간인지는 학사일정으로 화면 쪽(viewModel)이 정해 인자로 넘긴다(계산 모듈은 날짜를 읽지 않는다).
import type { Student } from '../curriculum/schema';
import type { PlanItem, Roadmap } from './schema';
import { isKmooc, kmoocCountsIn, kmoocStepOf } from './kmooc';
import { calendarOf, type CalendarTerm } from './terms';

export interface TermBasis {
  /** 성적이 나온 마지막 학기. 아직 성적이 없으면(신입생 첫 학기) null */
  graded: { term: number; calendar: CalendarTerm } | null;
  /** 다음에 다닐(또는 지금 다니는) 학기 */
  next: { term: number; calendar: CalendarTerm };
  /** 지금 다니는 학기. 휴학 중이거나 방학이고 수강 중 표시도 없으면 null */
  current: { term: number; calendar: CalendarTerm } | null;
  /** 지금 학기에 수강 중으로 표시한 과목코드(대표 로드맵의 enrolled 과목) */
  enrolledCodes: string[];
  /** 지금 학기에 수강 중으로 표시한 직접 입력 과목(과목코드 없음) id */
  enrolledCustomIds: string[];
  /** 학생 칩에 보일 재학 학기 순번. 다니는 중이면 그 학기, 아니면 다음에 다닐 학기 */
  standing: { term: number; attending: boolean };
}

const sameTerm = (a: CalendarTerm, b: CalendarTerm) => a.year === b.year && a.semester === b.semester;

const isEnrolled = (i: PlanItem) => (i.kind === 'course' || i.kind === 'custom') && i.status === 'enrolled';

/**
 * inSession: 오늘이 수업 기간(개강~종강)인 달력 학기. 방학이면 null.
 * 휴학 학기는 학기 순번에 들어가지 않으므로(terms.ts), 복학한 학생의 순번도 다닌 학기만 센다.
 */
export function termBasis(student: Student, roadmap: Pick<Roadmap, 'terms'> | null, inSession: CalendarTerm | null): TermBasis {
  const done = student.completedTerms;
  const n = done + 1;
  const nextCal = calendarOf(student, n);
  const items = roadmap?.terms.find((t) => t.term === n)?.items ?? [];
  const enrolled = items.filter(isEnrolled);
  const attending = enrolled.length > 0 || (inSession !== null && sameTerm(inSession, nextCal));
  return {
    graded: done > 0 ? { term: done, calendar: calendarOf(student, done) } : null,
    next: { term: n, calendar: nextCal },
    current: attending ? { term: n, calendar: nextCal } : null,
    enrolledCodes: attending ? enrolled.flatMap((i) => (i.kind === 'course' ? [i.code] : [])) : [],
    enrolledCustomIds: attending ? enrolled.flatMap((i) => (i.kind === 'custom' ? [i.id] : [])) : [],
    standing: { term: n, attending },
  };
}

/** 지금 학기의 수강 중 과목만 남긴 로드맵(이번 학기 포함 보기). 지금 다니는 학기가 없으면 학기가 빈 로드맵 */
export function enrolledOnly<R extends Pick<Roadmap, 'terms'>>(roadmap: R, basis: TermBasis): R {
  if (!basis.current) return { ...roadmap, terms: [] };
  const term = basis.current.term;
  // K-MOOC는 단계로 센다(AF-5, lib/roadmap/kmooc.ts): 이수증 · 심의 중 · 인정이면 이번 학기 포함에 넣고, 신청 · 수강 중이면 로드맵대로에만
  const counts = (i: PlanItem) => (isKmooc(i) ? i.status !== 'dropped' && kmoocCountsIn(kmoocStepOf(i), 'current') : isEnrolled(i));
  // 마친 학기에 넣은 K-MOOC도 같은 단계 규칙으로 센다(결정 81)
  const at = (t: R['terms'][number]) => (t.term === term ? t.items.filter(counts) : t.items.filter((i) => isKmooc(i) && counts(i)));
  return { ...roadmap, terms: roadmap.terms.filter((t) => t.term === term || (t.term < term && at(t).length > 0)).map((t) => ({ ...t, items: at(t) })) };
}
