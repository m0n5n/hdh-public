// 첫 화면 화면 조각 값 한 번 세기(AA). 체험 학생 한 명(LANDING_STUDENT)의 실제 계산이라 느린 휴대폰에서는 수백 ms가 걸린다.
// 그래서 브라우저에서는 워커(./landing.worker.ts)가 이 함수를 돌리고, 워커를 못 쓰는 곳에서만 화면 쪽이 직접 부른다(./view.ts).
// React·화면 상태(features/demo/state)를 가져오지 않는다(워커 묶음에 들어가지 않게). 학년 글자는 인자로 받는다.
import { loadCalendar, sessionTermOf } from '@/lib/calendar';
import { loadConsultData } from '@/lib/consult';
import { assess } from '@/lib/engine';
import { demoStudents } from '@/lib/school';
import { buildInitialRoadmap, cur } from '@/features/demo/data';
import { LANDING_STUDENT, buildLandingFragments, type LandingFragments } from './viewModel';

/** today: 오늘(YYYY-MM-DD, 학교 날짜). 같은 날·같은 학년 글자면 같은 값 */
export function computeLandingView(today: string, gradeLabel: string): LandingFragments {
  const student = demoStudents()[LANDING_STUDENT];
  const calendar = loadCalendar();
  const isDept = assess(student, cur).report.slots[0]?.unitKind === 'department';
  return buildLandingFragments(
    { student, stored: buildInitialRoadmap(LANDING_STUDENT, student, undefined, today), cur, isDept, today, calendar, consultData: loadConsultData(), inSession: sessionTermOf(calendar, today) },
    gradeLabel,
  );
}
