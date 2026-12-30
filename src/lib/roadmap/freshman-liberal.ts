// 1학년 교양필수를 듣는 학기: 학교가 단과대학마다 정해 일괄 등록한다(학업이수가이드 p.16, common.json liberalRules.offeringByCollege).
// 초안(draft.ts)과 자동 배치(auto-plan.ts)가 같은 규칙을 쓰게 한곳에 둔다.
import { collegeOf } from '../curriculum/directory';
import type { Bundle } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { offeringSemester } from '../engine/liberal';
import { semesterOf } from './terms';

/** 마지막 1학년 학기(학기 순번) */
export const FRESHMAN_LAST_TERM = 2;

/**
 * 그 과목을 듣는 1학년 학기 순번. 아직 오지 않은 1학년 학기(first부터) 가운데 정해진 학기가 있을 때만 돌려준다.
 * 1학년이 지났거나, 학교 표에 없는 단과대학이거나, 그 학기에 더 넣지 않으면(closed) undefined: 두 학기 모두 열리므로 학기를 정하지 않는다.
 */
export function freshmanLiberalTerm(student: Student, bundle: Bundle, first: number, closed: readonly number[] = []): (code: string) => number | undefined {
  const rules = bundle.common.liberalRules;
  const college = collegeOf(student);
  const termOf = new Map<1 | 2, number>();
  for (let t = first; t <= FRESHMAN_LAST_TERM; t++) if (!closed.includes(t)) termOf.set(semesterOf(student, t), t);
  return (code) => {
    const semester = rules ? offeringSemester(rules, college, code) : null;
    return semester ? termOf.get(semester) : undefined;
  };
}
