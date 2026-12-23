// 기준 학기 표시(K-5): 숫자가 어느 학기까지를 센 것인지 화면 곳곳(맨 위 요약, 학생 칩, 졸업 내비)에 붙일 문장.
// 학기 판정은 lib/roadmap/basis(termBasis), 학점은 엔진 결과(report)를 그대로 쓴다. 오늘이 수업 기간인지(inSession)는 인자로 받는다.
import { ko, termCreditsText } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { termLabel, type Report } from '../../lib/engine';
import { calendarLabel, hasPendingKmooc, isKmooc, kmoocEstimate, termBasis, type CalendarTerm, type Roadmap, type TermBasis } from '../../lib/roadmap';

export interface BasisView {
  basis: TermBasis;
  /** 학생 칩(예: "3학년 2학기", 휴학 중이면 "3학년 2학기 예정") */
  standing: string;
  /** 예: "2026-1학기(3학년 1학기)까지 성적" */
  graded: string;
  /** 맨 위 요약 문장. 예: "2026-1학기까지 75학점 · 이번 학기 21학점 수강 중 · 졸업까지 55학점" */
  headline: string;
  /** 지금 학기에 수강 중으로 표시한 과목의 학점 합 */
  enrolledCredits: number;
  /** 졸업 내비 숫자 옆 기준(예: "2026-1학기(3학년 1학기)까지 성적 · 이번 학기 수강 중 21학점 포함 계산") */
  navText: string;
}

export function buildBasisView(student: Student, roadmap: Pick<Roadmap, 'terms'> | null, report: Pick<Report, 'total' | 'remaining' | 'extracurricular'>, inSession: CalendarTerm | null, cur: Curriculum): BasisView {
  const basis = termBasis(student, roadmap, inSession);
  const t = ko.termBasis;
  const enrolledCredits = basis.enrolledCodes.reduce((sum, code) => sum + (cur.catalog.get(code)?.credits ?? 0), 0);
  // 이번 학기 K-MOOC는 합치지 않고 "+ K-MOOC 1(예상)"로 따로 적는다(한 장 지도와 같은 표기)
  const kmooc = basis.current ? (roadmap?.terms.find((x) => x.term === basis.current!.term)?.items ?? []).filter((i) => isKmooc(i) && !i.season && i.status !== 'dropped') : [];
  const kmoocCredits = kmooc.reduce((sum, i) => sum + (isKmooc(i) ? kmoocEstimate(i).credits : 0), 0);
  const graded = basis.graded ? t.graded(calendarLabel(basis.graded.calendar), termLabel(basis.graded.term)) : t.noGrade;
  const parts = [
    basis.graded ? t.earnedAt(calendarLabel(basis.graded.calendar), report.total.earned) : t.earnedNone(report.total.earned),
    ...(enrolledCredits > 0 ? [t.enrolled(termCreditsText(enrolledCredits, kmoocCredits, hasPendingKmooc(kmooc)))] : []),
    t.toGraduate(report.remaining.credits),
    ...(report.extracurricular.remaining > 0 ? [t.pointsLeft(report.extracurricular.remaining)] : []),
  ];
  return {
    basis,
    standing: t.standing(termLabel(basis.standing.term), basis.standing.attending),
    graded,
    headline: t.headline(parts),
    enrolledCredits,
    navText: t.navBasis(graded, enrolledCredits > 0 ? enrolledCredits : null),
  };
}
