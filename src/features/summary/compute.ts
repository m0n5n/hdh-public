// 내 졸업 계획 3문장의 입력 모으기(T-1 → T-2). 홈(usePlanSummary)과 로그인 전 첫 화면의 화면 조각(features/landing)이 같은 함수를 써서
// 같은 학생·같은 기준 계획이면 같은 문장과 숫자가 나온다. 계산은 lib(criticalPath·assess·wayToTarget·자동 배치), 문장은 ./viewModel.ts.
// 상대 경로만 쓴다(테스트가 바로 가져온다).
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { plannedRequest, wayToTarget, type ReferencePlan } from '../../lib/change';
import { criticalPath, regularTerms, withCombination, type Roadmap } from '../../lib/roadmap';
import { buildNavViewModel } from '../navigate/viewModel';
import { basisAssessment } from '../status/basis';
import { buildAutoPlan } from '../roadmap/autoPlan';
import type { Destination } from '../demo/screens';
import { buildPlanSummary, type ChangeOutlook, type PlanSummary } from './viewModel';

export interface PlanSummaryInput {
  student: Student;
  /** 기준 계획(대표 로드맵) */
  representative: Roadmap;
  reference: Pick<ReferencePlan, 'source' | 'result' | 'roadmap'>;
  isDept: boolean;
  cur: Curriculum;
}

/** 3문장에 들어가는 엔진 값(학생·기준 계획이 같으면 다시 세지 않게 화면이 이 값을 기억해 둔다) */
export function planSummaryBase({ student, representative, isDept, cur }: PlanSummaryInput) {
  const nav = criticalPath(student, representative, cur);
  const navVm = buildNavViewModel(nav, student, representative, cur);
  const navLead = navVm.band.lead;
  const regular = regularTerms(student, representative);
  // 남은 것·총학점은 졸업요건 화면과 같은 기본 기준(Y-1: 이번 학기 수강 중 과목까지 이수한 것으로 셈, features/status/basis.ts)
  const basis = basisAssessment(withCombination(student, representative), representative, cur);
  const report = basis.assessment.report;
  // 카드에 한 번 작게 보일 기준 학기(AC-1): 이번 학기 포함이면 그 학기, 아니면 성적이 나온 마지막 학기
  const basisTerm = basis.mode === 'current' && basis.basis.current ? { calendar: basis.basis.current.calendar, current: true } : basis.basis.graded ? { calendar: basis.basis.graded.calendar, current: false } : null;
  const way = nav.graduation.term > regular.target ? wayToTarget(student, representative, cur) : null;
  let change: ChangeOutlook | null = null;
  const request = plannedRequest(student);
  if (request && cur.units.has(request.unit) && !Object.values(representative.slots).includes(request.unit)) {
    const screen = buildAutoPlan({ student, roadmap: representative, cur, isDept, basis: 'change' });
    if (screen.basis.id === 'change') change = { unit: cur.units.get(request.unit)!.name, plan: screen.plan, extras: screen.result.alternatives?.extras ?? null };
  }
  return { nav, navVm, navLead, regular, report, way, change, basisTerm };
}
export type PlanSummaryBase = ReturnType<typeof planSummaryBase>;

/** 엔진 값 + 할 일 → 3문장·자주 묻는 다섯 가지 */
export function planSummaryOf(input: PlanSummaryInput, base: PlanSummaryBase, todos: readonly { title: string; to: Destination }[] = []): PlanSummary {
  return buildPlanSummary({
    student: input.student,
    cur: input.cur,
    report: base.report,
    reference: input.reference,
    nav: base.nav,
    navLead: base.navLead,
    regular: base.regular,
    way: base.way,
    todos,
    change: base.change,
    isDept: input.isDept,
    pointsTotal: base.report.extracurricular.target,
    basisTerm: base.basisTerm,
  });
}
