// 첫 화면 "숫자로 보면"의 숫자(T-2 → AA). 무엇을 어떻게 세는지는 docs/measure/numbers.md에 적어 둔다(README·발표 요약도 같은 정의).
// 순수 함수만 둔다. 파일을 읽는 일(테스트 실행 결과)은 stats.server.ts가 빌드 때(첫 화면 page.tsx가 정적 생성될 때) 한다.
import sources from '../../data/sources/sources.json';
import { DEMO_STUDENT_IDS } from '../../lib/school';
import { featureCount } from './features';

export interface LandingStats {
  /** 학교 공개 자료 종류: 자료 신뢰 목록(src/data/sources/sources.json) 가운데 학교 출처 주소가 있는 자료 */
  sources: number;
  /** 교육과정 규칙: 졸업요건·이수과정 규칙 판 수 + 트랙·학과·부전공·마이크로디그리 교육과정 단위 수 */
  rules: number;
  /**
   * 자동 테스트 수: 빌드 때 npm test(vitest: 계산·데이터·화면 값)를 실제로 돌려 통과한 테스트 수. 끝-끝 테스트(Playwright)는 넣지 않는다.
   * 실행 결과 파일이 없거나 실패한 테스트가 있으면 null(첫 화면은 그 칸을 숨긴다. 숫자를 지어내지 않는다)
   */
  tests: number | null;
  /** 체험 학생 수: 체험 학생 목록(lib/school DEMO_STUDENT_IDS) */
  students: number;
  /** 전체 기능 수(메뉴·묶음 화면의 기능 이름 수) */
  features: number;
}

interface Dataset {
  id: string;
  count: number;
  links: string[];
  moreLinks?: number;
}

/** 자료 목록 → 학교 공개 자료 종류 수와 규칙 수 */
export function sourceNumbers(datasets: readonly Dataset[]): Pick<LandingStats, 'sources' | 'rules'> {
  const count = (id: string) => datasets.find((d) => d.id === id)?.count ?? 0;
  return { sources: datasets.filter((d) => d.links.length + (d.moreLinks ?? 0) > 0).length, rules: count('rules') + count('units') };
}

/** scripts/test-count.mts가 남기는 파일(.test-count.json)의 모양 */
export interface TestCountFile {
  /** 통과한 테스트 수 */
  passed: number;
  /** 실패한 테스트 수(0이어야 숫자를 쓴다) */
  failed: number;
  /** 테스트 파일 수 */
  files: number;
}

/** 남겨 둔 실행 결과 → 첫 화면에 쓸 테스트 수. 파일이 없거나(null) 모양이 다르거나 실패가 있거나 0이면 null */
export function passedTests(file: unknown): number | null {
  if (typeof file !== 'object' || file === null) return null;
  const f = file as Partial<TestCountFile>;
  if (typeof f.passed !== 'number' || !Number.isInteger(f.passed) || f.passed <= 0) return null;
  if (f.failed !== 0) return null;
  return f.passed;
}

/** 자료 목록과 테스트 수로 첫 화면 숫자 */
export function landingStatsOf(tests: number | null, datasets: readonly Dataset[] = sources.datasets): LandingStats {
  return { ...sourceNumbers(datasets), tests, students: DEMO_STUDENT_IDS.length, features: featureCount() };
}
