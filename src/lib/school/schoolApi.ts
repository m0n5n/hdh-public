// schoolApi 구현: 공모전 채택 뒤 학교가 주는 API(docs/api/school-data-api.yaml)에 붙는 자리. 아직 연결하지 않았다.
// 서버에서만 부른다(src/lib/school/server.ts가 'server-only'로 막는다). 브라우저 번들에 들어가지 않아야 한다(tests/school.test.ts가 빌드 결과를 검색).
// 주소·키는 환경 변수 이름만 정해 두고 값은 배포 환경에만 둔다. NEXT_PUBLIC_을 붙이지 않는다.
// 학교 응답은 schema.ts를 통과해야만 map.ts로 바뀌어 엔진에 들어간다. 응답을 저장하지 않는다(요청마다 묻고 버린다).
import { loadCurriculum, inYears, type Curriculum } from '../curriculum/load';
import { mapSchoolEnrollments, mapSchoolExtracurricular, mapSchoolProfile, mapSchoolTranscript } from './map';
import { SchoolNotConnectedError, type SchoolDataSource, type SourceContext } from './ports';
import { check, SchoolEnrollmentsSchema, SchoolExtracurricularSchema, SchoolMeSchema, SchoolRecordsSchema } from './schema';
import type { z } from 'zod';

/** 환경 변수 이름(값은 저장소에 두지 않는다) */
export const SCHOOL_ENV = {
  baseUrl: 'SCHOOL_API_BASE_URL',
  ssoAuthorizeUrl: 'SCHOOL_SSO_AUTHORIZE_URL',
  ssoClientId: 'SCHOOL_SSO_CLIENT_ID',
} as const;

export interface SchoolApiOptions {
  baseUrl?: string;
  ssoAuthorizeUrl?: string;
  ssoClientId?: string;
  /** 로그인 뒤 돌아올 HDH 주소 */
  redirectUri?: string;
  fetchImpl?: typeof fetch;
  /** 학교 API 한 번의 대기 한도(밀리초). 넘기면 화면은 체험·직접 입력으로 안내한다 */
  timeoutMs?: number;
  curriculum?: () => Curriculum;
}

/** 학교 응답이 형식에 맞지 않을 때. 어느 칸인지만 담고 값은 담지 않는다(로그에 학생 값이 남지 않게) */
export class SchoolResponseError extends Error {
  readonly code = 'school-response-invalid' as const;
  constructor(readonly endpoint: string, readonly paths: string[]) {
    super(`학교 응답 형식이 맞지 않아요: ${endpoint} (${paths.slice(0, 5).join(', ')})`);
    this.name = 'SchoolResponseError';
  }
}

export function createSchoolApiSource(opts: SchoolApiOptions = {}): SchoolDataSource {
  const cur = opts.curriculum ?? loadCurriculum;
  const doFetch = opts.fetchImpl ?? fetch;
  const get = async <S extends z.ZodType>(ctx: SourceContext | null, path: string, schema: S): Promise<z.infer<S>> => {
    if (!opts.baseUrl) throw new SchoolNotConnectedError(SCHOOL_ENV.baseUrl);
    if (ctx && !ctx.accessToken) throw new SchoolNotConnectedError('accessToken');
    const res = await doFetch(new URL(path.replace(/^\//, ''), opts.baseUrl.endsWith('/') ? opts.baseUrl : `${opts.baseUrl}/`), {
      headers: { Accept: 'application/json', ...(ctx?.accessToken ? { Authorization: `Bearer ${ctx.accessToken}` } : {}) },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 3000),
      cache: 'no-store',
    });
    if (!res.ok) throw new SchoolResponseError(path, [`HTTP ${res.status}`]);
    const checked = check(schema, await res.json());
    if (!checked.ok) throw new SchoolResponseError(path, checked.paths);
    return checked.value;
  };
  return {
    kind: 'schoolApi',
    profile: {
      getProfile: async (ctx) => {
        const { profile, issues } = mapSchoolProfile(await get(ctx, '/me', SchoolMeSchema), cur());
        if (!profile) throw new SchoolResponseError('/me', issues.map((i) => i.kind));
        return profile;
      },
    },
    transcript: { getRecords: async (ctx) => mapSchoolTranscript((await get(ctx, '/me/records', SchoolRecordsSchema)).records).entries },
    enrollment: { getEnrollments: async (ctx, term) => mapSchoolEnrollments(await get(ctx, `/me/enrollments?term=${encodeURIComponent(term)}`, SchoolEnrollmentsSchema)) },
    // 교육과정은 Git의 JSON이 원본이다. 학교 API의 교육과정은 배포 전 대조(scripts)에만 쓰고 화면에는 Git JSON을 준다
    curriculum: {
      current: () => cur(),
      getCurriculum: async () => cur(),
      getUnitIds: async (year) => [...cur().units.values()].filter((u) => u.versions.some((v) => inYears(v.years, year))).map((u) => u.id),
    },
    extracurricular: { getSummary: async (ctx) => mapSchoolExtracurricular(await get(ctx, '/me/extracurricular', SchoolExtracurricularSchema)) },
    auth: {
      kind: 'schoolApi',
      // OIDC 인가 코드 흐름을 가정한 자리. SAML이어도 "학교 로그인 화면으로 보낸다"는 모양은 같다. 비밀번호는 HDH로 오지 않는다
      startLogin: async () => {
        if (!opts.ssoAuthorizeUrl || !opts.ssoClientId || !opts.redirectUri) return { kind: 'not-connected', reason: 'awaiting-adoption' };
        const url = new URL(opts.ssoAuthorizeUrl);
        url.searchParams.set('response_type', 'code');
        url.searchParams.set('client_id', opts.ssoClientId);
        url.searchParams.set('redirect_uri', opts.redirectUri);
        url.searchParams.set('scope', 'openid hdh.profile hdh.records');
        return { kind: 'redirect', url: url.toString() };
      },
      // 세션 쿠키 확인은 학교 로그인 방식이 정해진 뒤에 만든다(docs/api/README.md "인증")
      currentUserId: async () => null,
      signOut: async () => {},
    },
  };
}
