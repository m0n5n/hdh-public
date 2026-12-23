// 카드 화면(비교하기 · 만약에)의 "내 결과 한 줄"(AL-2). 새 계산을 만들지 않고 그 화면이 쓰는 함수를 그대로 부른다:
// 트랙 바꾸면? = lib/change checkChangeWith + change/viewModel buildChangeImpact, 졸업 내비 = criticalPath + buildNavViewModel, 재수강 = buildRetakeViewModel.
// 값이 없으면(바꾸려는 트랙이 없거나 재수강할 과목이 없음) 지어내지 않고 없다고 적는다. 무거우므로 CardPage가 화면을 그린 뒤에 부른다.
import { selectBundle } from '../../lib/curriculum/load';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import type { Assessment } from '../../lib/engine';
import { checkChangeWith } from '../../lib/change';
import { criticalPath, isAttending, type Roadmap } from '../../lib/roadmap';
import { ko } from '../../content/ko';
import { buildChangeImpact } from '../change/viewModel';
import { buildNavViewModel } from '../navigate/viewModel';
import { buildRetakeViewModel } from '../retake/viewModel';

export interface CardResultInput {
  student: Student;
  representative: Roadmap;
  assessment: Assessment;
  cur: Curriculum;
}
export type CardResultId = 'change' | 'navigate' | 'retake';
const t = ko.cardPages.result;

export function cardResult(id: CardResultId, { student, representative, assessment, cur }: CardResultInput): string {
  if (id === 'change') {
    const plan = student.plannedChange;
    if (!plan) return t.none;
    const check = checkChangeWith(student, representative, { type: 'slot', role: plan.slot, unit: plan.to }, cur);
    const row = buildChangeImpact(check, student)?.find((r) => r.id === 'remaining');
    return row ? t.change(cur.units.get(plan.to)?.name ?? plan.to, row.before, row.after) : t.none;
  }
  if (id === 'navigate') return t.navigate(buildNavViewModel(criticalPath(student, representative, cur), student, representative, cur).oneYearCount);
  const vm = buildRetakeViewModel({
    cur,
    bundle: selectBundle(cur, student),
    student,
    report: assessment.report,
    roadmap: representative,
    expected: {},
    picked: [],
    target: '',
    from: student.completedTerms + (isAttending(student, representative) ? 2 : 1),
  });
  return vm?.best.after ? t.retake(vm.now, vm.best.after) : t.retakeNone;
}
