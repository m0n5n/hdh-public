// 더미 학생 60명의 통계(S-2). 만드는 스크립트와 시험이 졸업 시기와 조합이 고르게 섞였는지 볼 때 쓴다(운영 대시보드는 D-059부터 과목 수요와 같은 학생을 센다). 더미 학생(모두 가상, _dummy: true)을 계산 모듈로 판정해 모아 센다.
// 실제 사용 기록(usage_events, 체험 사용 기록)과 섞지 않는다. 숫자는 모두 엔진(assess) 결과를 센 것이다.
import type { Curriculum } from '../../lib/curriculum/load';
import { assess } from '../../lib/engine';
import { regularTermsLeft } from '../../lib/roadmap/regular';
import type { DummyRecord } from '../../lib/school/dummy';

export interface DummyStats {
  count: number;
  /** 조합(제1 + 제2, 학과는 한 자리) 많은 순 */
  combos: { primary: string; secondary: string | null; count: number }[];
  /** 학과(심화전공) 소속 비율이 아닌 트랙제 학생 수 */
  trackStudents: number;
  departmentStudents: number;
  byYear: { year: number; count: number }[];
  /** 정규 8학기 안에 졸업할 수 있는 학생 / 한 학기 늦어짐 / 두 학기 이상 */
  outlook: { onTime: number; oneLate: number; twoOrMoreLate: number };
  /** 늦어지는 이유: 학점이 남은 학기에 다 안 들어감, 비교과 포인트가 모자람(둘 다면 둘 다 센다) */
  lateBy: { credits: number; extracurricular: number };
  /** 평점 평균(더미 전체, 소수 둘째 자리) */
  gpaMean: number | null;
  /** 휴학 경험, 재수강 기록이 있는 학생 수 */
  withLeave: number;
  withRetake: number;
  /** 판정 중 오류가 난 학생 수(0이어야 한다) */
  errors: number;
}

export function buildDummyStats(cur: Curriculum, records: readonly DummyRecord[], unitName: (id: string) => string = (id) => cur.units.get(id)?.name ?? id): DummyStats {
  const combos = new Map<string, { primary: string; secondary: string | null; count: number }>();
  const years = new Map<number, number>();
  const outlook = { onTime: 0, oneLate: 0, twoOrMoreLate: 0 };
  const lateBy = { credits: 0, extracurricular: 0 };
  let gpaSum = 0;
  let gpaN = 0;
  let errors = 0;
  for (const { student: s } of records) {
    const key = `${s.slots.primary}|${s.slots.secondary ?? ''}`;
    const c = combos.get(key) ?? { primary: unitName(s.slots.primary), secondary: s.slots.secondary ? unitName(s.slots.secondary) : null, count: 0 };
    c.count += 1;
    combos.set(key, c);
    years.set(s.admissionYear, (years.get(s.admissionYear) ?? 0) + 1);
    try {
      const { report, graduation } = assess(s, cur);
      if (graduation.delayedTerms <= 0) outlook.onTime += 1;
      else if (graduation.delayedTerms === 1) outlook.oneLate += 1;
      else outlook.twoOrMoreLate += 1;
      if (graduation.delayedTerms > 0) {
        // 더미 학생은 로드맵(수강 중 학기)이 없어 다닌 학기만 뺀다(엔진 어림과 같은 기준)
        const remainingTerms = regularTermsLeft(s.completedTerms, false);
        if (graduation.trace.byCredits > remainingTerms) lateBy.credits += 1;
        if (graduation.trace.byPoints > remainingTerms) lateBy.extracurricular += 1;
      }
      if (report.gpaExact !== null) {
        gpaSum += report.gpaExact;
        gpaN += 1;
      }
    } catch {
      errors += 1;
    }
  }
  return {
    count: records.length,
    combos: [...combos.values()].sort((a, b) => b.count - a.count || a.primary.localeCompare(b.primary, 'ko')),
    trackStudents: records.filter((r) => r.student.program !== 'deep').length,
    departmentStudents: records.filter((r) => r.student.program === 'deep').length,
    byYear: [...years.entries()].sort((a, b) => a[0] - b[0]).map(([year, count]) => ({ year, count })),
    outlook,
    lateBy,
    gpaMean: gpaN ? Math.round((gpaSum / gpaN) * 100) / 100 : null,
    withLeave: records.filter((r) => (r.student.pastLeaves?.length ?? 0) > 0).length,
    withRetake: records.filter((r) => r.student.records.some((x) => x.retake)).length,
    errors,
  };
}

/** 비율(%) 정수 */
export const share = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);
