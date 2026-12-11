// 졸업요건의 기준(Y-1): [직전 학기까지 / 이번 학기 포함 / 로드맵대로]. 기본은 "이번 학기 포함"(수강 중 과목을 이수한 것으로 셈).
// 새 계산을 만들지 않는다: 기준 학기(K-5, lib/roadmap/basis.ts termBasis·enrolledOnly)와 로드맵 점검(checkRoadmap)이 센 판정을 그대로 쓴다.
// 이수 현황판(boardViewModel)·졸업요건 화면·홈 3문장이 같은 기본값을 쓴다. 상대 경로만 쓴다(테스트가 바로 가져온다).
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { assess, type Assessment } from '../../lib/engine';
import { checkRoadmap, enrolledOnly, termBasis, withCombination, withRecognizedKmooc, type CalendarTerm, type Roadmap, type TermBasis } from '../../lib/roadmap';

export type BasisMode = 'now' | 'current' | 'plan';

/** 기본 기준: 지금 다니는 학기가 있으면 "이번 학기 포함", 없으면(방학·휴학) "직전 학기까지" */
export const defaultBasisMode = (modes: readonly BasisMode[]): BasisMode => (modes.includes('current') ? 'current' : 'now');

export interface BasisAssessment {
  mode: BasisMode;
  modes: BasisMode[];
  /** 고른 기준으로 센 판정 */
  assessment: Assessment;
  /** 직전 학기까지(성적 나온 것만)의 판정: 막대에서 수강 중 부분을 나눠 그릴 때 쓴다 */
  graded: Assessment;
  /** 이번 학기 수강 중 과목코드(기준이 "이번 학기 포함"·"로드맵대로"일 때 "수강 중" 칩) */
  enrolledCodes: string[];
  basis: TermBasis;
}

/**
 * mode를 주지 않으면 기본 기준. 고른 기준을 쓸 수 없으면(지금 학기가 없는데 current, 로드맵 조합을 계산할 수 없는데 plan) 직전 학기까지로 돌아간다.
 * 이번 학기 포함 = 지금 학기의 수강 중 항목만 남긴 로드맵을 점검한 판정(이수 현황판의 "이번 학기 포함"과 같은 값)
 */
export function basisAssessment(student: Student, roadmap: Roadmap, cur: Curriculum, mode: BasisMode | null = null, inSession: CalendarTerm | null = null): BasisAssessment {
  const basis = termBasis(student, roadmap, inSession);
  const full = checkRoadmap(student, roadmap, cur);
  const modes: BasisMode[] = basis.current ? ['now', 'current', 'plan'] : ['now', 'plan'];
  const want = mode ?? defaultBasisMode(modes);
  // 직전 학기까지: 성적 기록 + 인정 단계의 K-MOOC(AF-5, lib/roadmap/kmooc.ts)
  const graded = assess(withRecognizedKmooc(student, roadmap), cur);
  let picked: BasisMode = 'now';
  let assessment: Assessment = graded;
  if (want === 'plan' && full.projected) {
    picked = 'plan';
    assessment = full.projected;
  } else if (want === 'current' && basis.current) {
    const mine = { ...roadmap, program: student.program, slots: student.slots, additions: student.additions };
    const projected = checkRoadmap(student, enrolledOnly(mine, basis), cur).projected;
    if (projected) {
      picked = 'current';
      assessment = projected;
    }
  }
  return { mode: picked, modes, assessment, graded: picked === 'plan' ? assess(withCombination(student, roadmap), cur) : graded, enrolledCodes: picked === 'now' ? [] : basis.enrolledCodes, basis };
}

/** 필수 과목 칩 나누기: 아직 남은 필수(고른 기준의 판정)와, 이번 학기에 듣고 있어 남은 필수에서 뺀 과목("수강 중" 칩) */
export function requiredChips(graded: readonly string[], now: readonly string[], enrolled: readonly string[]): { missing: string[]; enrolled: string[] } {
  const still = new Set(now);
  const taking = new Set(enrolled);
  return { missing: [...now], enrolled: graded.filter((c) => !still.has(c) && taking.has(c)) };
}
