// 판정(evaluate)과 졸업 시기 어림을 묶어 화면이 쓰기 쉬운 형태로 내보낸다.
import { loadCurriculum, selectBundle, type Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { evaluate, type CreditAdjustment, type Report } from './evaluate';
import { estimateGraduation, type GraduationEstimate } from './graduation';

export interface Assessment {
  report: Report;
  graduation: GraduationEstimate;
}

/** 학생 한 명의 졸업요건 판정과 졸업 시기 어림을 한 번에 구한다. */
export function assess(student: Student, cur: Curriculum = loadCurriculum(), adjustments: CreditAdjustment[] = []): Assessment {
  const bundle = selectBundle(cur, student);
  const report = evaluate(cur, bundle, student, adjustments);
  return { report, graduation: estimateGraduation(report, student.completedTerms, bundle.common.termCreditCap) };
}

export interface Change {
  program?: string;
  slots?: Partial<Student['slots']>;
  additions?: Student['additions'];
}

/** 트랙 변경, 이수 과정 변경, 부전공·마이크로디그리 더하기를 적용한 가상의 학생을 만든다(원본은 바꾸지 않는다). */
export function applyChange(student: Student, change: Change): Student {
  return {
    ...student,
    program: change.program ?? student.program,
    slots: { ...student.slots, ...change.slots },
    additions: change.additions ?? student.additions,
  };
}

export interface Comparison {
  a: Assessment;
  b: Assessment;
  /** b가 a보다 더 들어야 하는 학점(음수면 줄어든다) */
  extraCredits: number;
  /** b가 a보다 늦어지는 학기 수 */
  extraTerms: number;
}

/** 조합 비교 화면의 계산. 지금 조합(a)과 바꾼 조합(b)을 나란히 판정한다. */
export function compare(student: Student, change: Change, cur: Curriculum = loadCurriculum()): Comparison {
  const a = assess(student, cur);
  const b = assess(applyChange(student, change), cur);
  return {
    a,
    b,
    extraCredits: b.report.remaining.credits - a.report.remaining.credits,
    extraTerms: b.graduation.graduationTerm - a.graduation.graduationTerm,
  };
}
