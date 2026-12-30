// 숫자마다 "왜?"(M-4): 계산하면서 남긴 설명용 기록(trace). 계산 결과(Report·GraduationEstimate)는 바꾸지 않고 옆에 함께 담는다.
// 화면은 이 기록만 읽어 "어떤 기록과 어떤 규칙으로 이 숫자가 나왔는지"를 단계별로 보여 준다(features/explain/viewModel.ts).
// 문장은 여기서 만들지 않는다. 종류와 값만 담는다.
import type { Category } from '../curriculum/schema';

/** 학점이 들어간 곳 */
export type TraceTarget =
  | { area: 'slot'; index: number; category: Category }
  | { area: 'minor'; category: Category }
  | { area: 'liberal' }
  | { area: 'free'; reason: 'free' | 'converted' };

/** 졸업 학점에 들어간 기록 한 줄 */
export interface TraceEntry {
  /** record: 성적표 과목, custom: 과목코드 없이 직접 넣은 과목, adjustment: 로드맵의 학점 칸 등 코드 없이 더한 학점 */
  kind: 'record' | 'custom' | 'adjustment';
  /** 과목코드(record) 또는 직접 넣은 과목 이름(custom). adjustment는 null */
  code: string | null;
  term: string | null;
  credits: number;
  to: TraceTarget;
  /** 대체 과목 표로 다른 과목(as)의 요건으로 인정 */
  as?: string;
}

/** 졸업 학점에 넣지 않은 기록(F·NP, 교과목 사전에 없음) */
export interface TraceSkip {
  code: string;
  term: string;
  reason: 'failed' | 'unknown-course';
}

/** 남은 학점 = max(총 학점 모자람, 전공 + 교양 + 일반선택 모자람) */
export interface RemainingTrace {
  totalRequired: number;
  totalEarned: number;
  /** 총 학점 기준 모자람(0 아래면 0) */
  totalGap: number;
  /** 자리(제1·제2전공 등)마다 더 들어야 할 전공 학점과 부전공 */
  major: { index: number | 'minor'; remaining: number }[];
  majorGap: number;
  liberalGap: number;
  /** 교양 총학점은 채웠지만 세부 요건(필수 묶음·분야)이 남아 더한 학점 */
  liberalDetailGap: number;
  freeGap: number;
  areasGap: number;
  /** 어느 쪽이 남은 학점이 됐는지 */
  decidedBy: 'total' | 'areas';
  credits: number;
}

/** 자리 하나의 전공 학점 소계: 이수구분별 들은 학점과 모자람, 넘친 전공기초·전공필수를 전공선택으로 돌린 양 */
export interface SlotTrace {
  index: number;
  byCategory: { category: Category; earned: number; required: number; gap: number }[];
  /** 전공기초·전공필수를 최소 학점보다 더 들어 전공선택으로 인정한 학점 */
  overflowToElective: number;
  remaining: number;
}

export interface ReportTrace {
  entries: TraceEntry[];
  skipped: TraceSkip[];
  remaining: RemainingTrace;
  slots: SlotTrace[];
}

/** 예상 졸업 시기 = max(남은 학점 ÷ 학기 한도, 비교과 남은 포인트 ÷ 학기 인정 한도) 학기 뒤, 단 정규 학기보다 이르지 않게 */
export interface GraduationTrace {
  remainingCredits: number;
  termCreditCap: number;
  byCredits: number;
  extracurricularRemaining: number;
  perTermCap: number;
  /** 이 학기 순번부터는 finalTermCap까지 인정한다 */
  finalTermFrom?: number;
  finalTermCap?: number;
  byPoints: number;
  termsNeeded: number;
  completedTerms: number;
  finishTerm: number;
  normalTerms: number;
  graduationTerm: number;
  /** 정규 학기 때문에 늦춘 학기 수(학점만으로는 더 일찍 끝남) */
  heldToNormal: number;
}
