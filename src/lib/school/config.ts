// 어떤 구현을 쓸지 정하는 한 곳. 브라우저(체험 모드)는 demo, 서버는 환경 변수 HDH_SCHOOL_SOURCE로 고른다.
// 이 파일은 schoolApi.ts를 가져오지 않는다(브라우저 번들에 학교 API 코드가 들어가지 않게). 서버 쪽은 server.ts.
import { createDemoSource } from './demo';
import type { SchoolDataSource, SchoolSourceKind } from './ports';

/** 브라우저에서 쓰는 구현. 체험 모드는 demo다. 학교 API는 브라우저에서 부르지 않고 서버(server.ts)를 거친다 */
export const CLIENT_SOURCE_KIND: Extract<SchoolSourceKind, 'demo'> = 'demo';

/** 서버 구현을 고르는 환경 변수 이름. 값: demo | schoolApi (없으면 demo) */
export const SERVER_SOURCE_ENV = 'HDH_SCHOOL_SOURCE';

export function resolveServerSourceKind(env: Record<string, string | undefined>): SchoolSourceKind {
  const v = env[SERVER_SOURCE_ENV];
  return v === 'schoolApi' || v === 'dummy' ? v : 'demo';
}

let client: SchoolDataSource | null = null;
/** 브라우저(체험 모드)의 연결 자리 */
export function clientSchoolData(): SchoolDataSource {
  client ??= createDemoSource();
  return client;
}
