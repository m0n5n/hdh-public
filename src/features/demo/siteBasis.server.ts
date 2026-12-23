// 화면 기준 값을 빌드 때 센다(AF-1). src/app/layout.tsx(서버 컴포넌트)만 가져온다. 브라우저 묶음에는 들어가지 않는다.
// 값은 체험 상태(./state.tsx)가 로그인 전에 쓰는 기본 학생과 같은 계산이다(tests/site-basis.test.ts가 확인).
import { loadCurriculum } from '@/lib/curriculum/load';
import { demoStudents } from '@/lib/school/demo';
import { assess } from '@/lib/engine';
import { DEFAULT_STUDENT } from './defaults';
import { BASIS_DATE } from '@/features/sources/basisDate';
import type { SiteBasis } from './siteBasis';

export function siteBasis(): SiteBasis {
  const cur = loadCurriculum();
  const report = assess(demoStudents()[DEFAULT_STUDENT], cur).report;
  return {
    updatedAt: BASIS_DATE.latest,
    mixedDates: BASIS_DATE.mixed,
    fromYear: Math.min(...cur.commons.map((c) => c.years.from)),
    admissionYear: report.admissionYear,
    isDept: report.slots[0]?.unitKind === 'department',
  };
}
