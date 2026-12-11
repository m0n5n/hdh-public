// 서버 전용 입구. 학교 API 구현(schoolApi.ts)은 이 파일로만 가져온다. 'server-only'가 브라우저 쪽에서 가져오면 빌드를 멈춘다.
// 지금 모든 화면은 정적 페이지라 이 파일을 부르는 곳이 없다. 채택 뒤 학교 API를 붙일 때 라우트 핸들러(src/app/api/...)에서 부른다.
import 'server-only';
import { resolveServerSourceKind } from './config';
import { createDemoSource } from './demo';
import type { SchoolDataSource } from './ports';
import { createSchoolApiSource, SCHOOL_ENV } from './schoolApi';

/** env: process.env를 넘긴다(lib 안에서는 환경을 직접 읽지 않는다) */
export function createServerSchoolData(env: Record<string, string | undefined>, redirectUri?: string): SchoolDataSource {
  const kind = resolveServerSourceKind(env);
  if (kind === 'schoolApi')
    return createSchoolApiSource({ baseUrl: env[SCHOOL_ENV.baseUrl], ssoAuthorizeUrl: env[SCHOOL_ENV.ssoAuthorizeUrl], ssoClientId: env[SCHOOL_ENV.ssoClientId], redirectUri });
  // dummy는 서버 시연에서 쓰지 않는다(더미는 운영자 통계·성능 시험용). demo로 돌린다
  return createDemoSource();
}
