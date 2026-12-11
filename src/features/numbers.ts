// 여러 화면이 함께 쓰는 숫자 표기(D-016 P-2 "숫자 불일치 고치기"). 같은 이름에는 모든 화면에서 같은 값과 같은 글자가 나오게 여기 한 곳에서 만든다.
// 계산은 하지 않는다: 엔진 report, 졸업 내비 criticalPath, 남은 정규 학기(lib/roadmap/regular)의 값을 그대로 받아 글자만 만든다(tests/numbers.test.ts).
import { ko } from '../content/ko';
import type { CriticalPath, RegularTerms } from '../lib/roadmap';

/** 학점 "들은 / 필요" 한 가지 표기와 진행률. 넘게 들었으면 필요 학점에서 멈추고 초과분을 붙인다(예: 교양 36 / 28 → "28 / 28 (+8)", 100%) */
export interface CreditPair {
  /** 필요 학점에서 멈춘 들은 학점 */
  shown: number;
  required: number;
  /** 필요보다 더 들은 학점(없으면 0) */
  over: number;
  /** 0~100(반올림, 100에서 멈춤). 필요 학점이 0이면 100 */
  percent: number;
  text: string;
}

export function creditPair(earned: number, required: number): CreditPair {
  const shown = Math.min(earned, required);
  const over = Math.max(0, earned - required);
  const percent = required <= 0 ? 100 : Math.min(100, Math.round((shown / required) * 100));
  return { shown, required, over, percent, text: over > 0 ? ko.numbers.over(shown, required, over) : ko.progress(shown, required) };
}

/**
 * "예상 졸업"(D-016 P-2에서 정함): 대표 로드맵대로 졸업 내비(criticalPath)가 잡은 학위수여 연월 하나.
 * 정규 마지막 학기(lib/roadmap/regular, 8번째 학기)보다 늦으면 "정규보다 n학기 늦어요"를 덧붙인다. 학년·학기 표현(termLabel)은 보조로만 쓴다.
 * 엔진의 어림(Assessment.graduation, 지금 기록만으로 센 학기)은 "예상 졸업"이라 부르지 않는다.
 */
export interface ExpectedGraduation {
  /** "2029년 2월" */
  degree: string;
  /** "예상 졸업 2029년 2월" */
  label: string;
  /** "2029년 2월 졸업" */
  sentence: string;
  /** 정규 마지막 학기보다 늦은 학기 수(같거나 이르면 0) */
  lateTerms: number;
  /** "정규보다 2학기 늦어요". 늦지 않으면 null */
  note: string | null;
  /** 정규 마지막 학기의 학위수여 연월("2028년 2월") */
  regular: string;
}

export function expectedGraduation(nav: Pick<CriticalPath, 'graduation'>, regular: Pick<RegularTerms, 'graduation'>): ExpectedGraduation {
  const degree = ko.nav.degree(nav.graduation.degree.year, nav.graduation.degree.month);
  const lateTerms = Math.max(0, nav.graduation.term - regular.graduation.term);
  return {
    degree,
    label: ko.numbers.expected(degree),
    sentence: ko.numbers.graduateAt(degree),
    lateTerms,
    note: lateTerms > 0 ? ko.numbers.late(lateTerms) : null,
    regular: ko.nav.degree(regular.graduation.degree.year, regular.graduation.degree.month),
  };
}
