// 남은 학점과 비교과포인트만으로 졸업 시기를 어림한다.
// 과목이 열리는 학기와 먼저 들어야 하는 과목까지 넣은 계산은 src/lib/roadmap의 draftPlan이 한다.
import type { Report } from './evaluate';
import type { GraduationTrace } from './trace';

export interface GraduationEstimate {
  /** 남은 요건을 채우는 데 필요한 학기 수 */
  termsNeeded: number;
  /** 졸업하는 학기의 순번(1학년 1학기 = 1) */
  graduationTerm: number;
  /** 예: "4학년 2학기" */
  label: string;
  /** 정규 학기(8학기)보다 늦어지는 학기 수 */
  delayedTerms: number;
  /** 학점만 보면 8학기보다 일찍 끝낼 수 있는지. 조기졸업은 평점 등 조건이 따로 있어 안내만 한다 */
  couldFinishEarly: boolean;
  /** 숫자마다 "왜?"(M-4): 이 값을 낸 단계 */
  trace: GraduationTrace;
}

export const NORMAL_TERMS = 8;

export function termLabel(n: number): string {
  return `${Math.ceil(n / 2)}학년 ${n % 2 === 1 ? 1 : 2}학기`;
}

export function estimateGraduation(report: Pick<Report, 'remaining' | 'extracurricular'>, completedTerms: number, termCreditCap: number, normalTerms = NORMAL_TERMS): GraduationEstimate {
  const byCredits = Math.ceil(report.remaining.credits / termCreditCap);
  const termsNeeded = Math.max(byCredits, report.extracurricular.minTermsNeeded);
  const finishTerm = completedTerms + termsNeeded;
  // 조기졸업 조건(평점 4.0 이상 등)을 채우지 않으면 8학기를 다녀야 하므로, 졸업 학기는 8학기보다 이르지 않게 둔다.
  const graduationTerm = Math.max(finishTerm, normalTerms);
  return {
    termsNeeded,
    graduationTerm,
    label: termLabel(graduationTerm),
    delayedTerms: graduationTerm - normalTerms,
    couldFinishEarly: finishTerm < normalTerms,
    trace: {
      remainingCredits: report.remaining.credits,
      termCreditCap,
      byCredits,
      extracurricularRemaining: report.extracurricular.remaining,
      perTermCap: report.extracurricular.perTermCap,
      finalTermFrom: report.extracurricular.finalTermFrom,
      finalTermCap: report.extracurricular.finalTermCap,
      byPoints: report.extracurricular.minTermsNeeded,
      termsNeeded,
      completedTerms,
      finishTerm,
      normalTerms,
      graduationTerm,
      heldToNormal: graduationTerm - finishTerm,
    },
  };
}
