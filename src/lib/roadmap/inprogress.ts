// 이번 학기에 듣고 있는 과목(로드맵의 지금 학기에 "수강 중"으로 넣은 과목)을 마쳤다고 본 학생.
// 성적이 아직 없으므로 P로 넣는다(평점에는 들어가지 않는다). "이번 학기를 다 마치면 남는 것"을 셀 때 쓴다.
import type { Area, Student } from '../curriculum/schema';
import type { Curriculum } from '../curriculum/load';
import type { Roadmap } from './schema';
import { calendarLabel, calendarOf, shift } from './terms';

export interface InProgressCourse {
  code: string;
  /** 비우면 판정이 지금 조합에서 그 과목을 인정하는 첫 자리로 정한다(evaluate.ts inferred-area) */
  area?: Area;
}

/** 로드맵의 지금 학기(completedTerms + 1)에 수강 중(enrolled)으로 넣은 과목 */
export function inProgressOf(student: Pick<Student, 'completedTerms'>, roadmap: Pick<Roadmap, 'terms'>): InProgressCourse[] {
  const now = roadmap.terms.find((t) => t.term === student.completedTerms + 1);
  return (now?.items ?? []).flatMap((i) => (i.kind === 'course' && i.status === 'enrolled' ? [{ code: i.code, area: i.area }] : []));
}

/**
 * 수강 중인 과목을 마친 학생(성적 P). 다닌 학기가 하나 늘고, 다음 학기는 그다음 달력 학기가 된다.
 * 수강 중인 과목이 없으면 학생을 그대로 돌려준다.
 */
export function withInProgress(student: Student, courses: InProgressCourse[], cur: Curriculum): Student {
  if (courses.length === 0) return student;
  const now = calendarOf(student, student.completedTerms + 1);
  const term = calendarLabel(now);
  const credits = courses.reduce((a, c) => a + (cur.catalog.get(c.code)?.credits ?? 0), 0);
  return {
    ...student,
    records: [...student.records, ...courses.map((c) => ({ term, code: c.code, grade: 'P' as const, ...(c.area ? { area: c.area } : {}) }))],
    completedTerms: student.completedTerms + 1,
    upcomingTerm: calendarLabel(shift(now, 1)),
    previousTermRegisteredCredits: credits,
    // 앞으로 쉴 학기는 순번 기준이라 그대로 둔다
  };
}
