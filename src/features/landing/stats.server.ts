// 첫 화면 숫자를 빌드 때 읽는다(T-2 → AA). src/app/page.tsx(서버 컴포넌트)만 가져온다: 첫 화면은 빌드 때 정적으로 만들어져
// (cacheComponents, node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md "fs.readFileSync … included in the static shell")
// 배포된 화면의 숫자는 그 빌드의 저장소 값이다. 브라우저 묶음에는 들어가지 않는다.
// 테스트 수는 빌드 직전(prebuild)에 scripts/test-count.mts가 npm test를 실제로 돌려 남긴 .test-count.json에서 읽는다(정의: docs/measure/numbers.md).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { landingStatsOf, passedTests, type LandingStats } from './stats';

/** 테스트 실행 결과 파일 이름(저장소 루트, 커밋하지 않는다) */
export const TEST_COUNT_FILE = '.test-count.json';

/** 빌드 때 남긴 실행 결과에서 통과한 테스트 수. 파일이 없거나 읽을 수 없으면 null(지어내지 않는다) */
export function readPassedTests(root: string = process.cwd()): number | null {
  try {
    return passedTests(JSON.parse(readFileSync(join(root, TEST_COUNT_FILE), 'utf8')));
  } catch {
    return null;
  }
}

export function landingStats(root?: string): LandingStats {
  return landingStatsOf(readPassedTests(root));
}
