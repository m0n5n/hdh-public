// 학교 데이터 연결 자리(S-1, src/lib/school): 세 구현(demo·dummy·schoolApi)이 같은 인터페이스를 지키는지,
// 학교 응답이 스키마를 통과해야만 학생 값으로 바뀌는지, 학교 API 코드가 브라우저 번들에 들어가지 않는지.
// 학교 응답 예시는 모두 지어낸 값이다(실제 학생 아님).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assess } from '../src/lib/engine';
import { StudentSchema } from '../src/lib/curriculum/schema';
import {
  assembleStudent,
  check,
  createDemoSource,
  createDummySource,
  DEMO_STUDENT_IDS,
  demoStudents,
  mapSchoolProfile,
  mapSchoolTranscript,
  resolveProgramId,
  resolveServerSourceKind,
  resolveUnitId,
  SchoolMeSchema,
  SchoolNotConnectedError,
  SchoolRecordsSchema,
  toCourseRecords,
  type SchoolDataSource,
} from '../src/lib/school';
import { createSchoolApiSource, SchoolResponseError } from '../src/lib/school/schoolApi';
import { cur, kim, song } from './fixtures';

/** 지어낸 학교 응답(김상상 가상 학생과 같은 조합). docs/api/school-data-api.yaml의 예시와 같다 */
const ME = {
  userId: 'sso-0001',
  admissionYear: 2024,
  affiliation: '사회과학부',
  college: null,
  program: '융합전공 Ⅰ',
  units: { primary: { name: '기업ㆍ경제분석트랙' }, secondary: { name: '경제금융투자트랙' } },
  gradeYear: 3,
  status: 'enrolled',
  completedTerms: 5,
};
const RECORDS = {
  records: kim.records.map((r) => ({ term: r.term, code: r.code, credits: cur.catalog.get(r.code)!.credits, grade: r.grade, category: '전공선택', retake: false, recognition: ({ primary: 'first', secondary: 'second', liberal: 'liberal', free: 'general', minor: 'minor' } as const)[r.area!] })),
};
const EXTRA = { totalPoints: 520, byTerm: [{ term: '2026-1', points: 120 }], completedPrograms: [{ id: 'p26-b38aeea6' }] };

function mockFetch(routes: Record<string, unknown>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    const key = url.pathname.replace(/^\/api/, '') + url.search;
    const body = routes[key] ?? routes[url.pathname.replace(/^\/api/, '')];
    return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 404 });
  }) as typeof fetch;
}

const dummyRecords = DEMO_STUDENT_IDS.map((id) => ({ _dummy: true as const, student: { ...demoStudents()[id], id: `dummy-${id}`, name: `더미 ${id}` }, enrolled: [] }));
const implementations: [string, SchoolDataSource, string][] = [
  ['demo', createDemoSource(), 'kim'],
  ['dummy', createDummySource(dummyRecords), 'dummy-kim'],
  ['schoolApi(가짜 응답)', createSchoolApiSource({ baseUrl: 'https://school.invalid/api', fetchImpl: mockFetch({ '/me': ME, '/me/records': RECORDS, '/me/extracurricular': EXTRA, '/me/enrollments?term=2026-2': { term: '2026-2', courses: [] } }) }), 'sso-0001'],
];

describe('세 구현이 같은 연결 자리를 지킨다', () => {
  it.each(implementations)('%s: 프로필·성적표·수강·비교과·교육과정·로그인', async (_name, src, userId) => {
    const ctx = { userId, accessToken: 'test-token' };
    const profile = await src.profile.getProfile(ctx);
    expect(profile).toMatchObject({ admissionYear: 2024, affiliation: '사회과학부', program: 'convergence-1', slots: { primary: 'track-biz-econ', secondary: 'track-econ-fin' } });
    const entries = await src.transcript.getRecords(ctx);
    expect(entries.length).toBe(kim.records.length);
    expect(Array.isArray(await src.enrollment.getEnrollments(ctx, '2026-2'))).toBe(true);
    const extracurricular = await src.extracurricular.getSummary(ctx);
    expect(extracurricular.totalPoints).toBe(520);
    expect(src.curriculum.current()).toBe(cur);
    expect(await src.curriculum.getUnitIds(2024)).toContain('track-biz-econ');
    expect((await src.auth.startLogin()).kind).toBe('not-connected');
    expect(await src.auth.currentUserId()).toBeNull();
    // 세 구현 모두 같은 학생 값으로 모여 같은 판정이 나온다
    const { student, issues } = assembleStudent({ id: 'x', cur, profile, entries, extracurricular, fallbackName: '학생' });
    expect(issues.filter((i) => i.kind !== 'credit-mismatch')).toEqual([]);
    expect(assess(student, cur).report.total).toEqual(assess(kim, cur).report.total);
  });
});

describe('demo 구현은 지금 체험 학생 그대로다', () => {
  it('체험 학생 8명이 학생 스키마를 통과한다', () => {
    expect(Object.keys(demoStudents())).toEqual([...DEMO_STUDENT_IDS]);
    for (const s of Object.values(demoStudents())) expect(StudentSchema.safeParse(s).success).toBe(true);
    expect(demoStudents().song).toEqual(song);
  });
  it.each(DEMO_STUDENT_IDS)('%s: 연결 자리를 거쳐 다시 모아도 판정이 같다', async (id) => {
    const src = createDemoSource();
    const ctx = { userId: id };
    const original = demoStudents()[id];
    const { student } = assembleStudent({ id, cur, profile: await src.profile.getProfile(ctx), entries: await src.transcript.getRecords(ctx), extracurricular: await src.extracurricular.getSummary(ctx), fallbackName: '학생' });
    expect(assess(student, cur).report).toEqual(assess({ ...original, plannedChange: undefined }, cur).report);
  });
  it('송바름의 이번 학기 수강 과목 7개(2026-2)', async () => {
    expect(await createDemoSource().enrollment.getEnrollments({ userId: 'song' }, '2026-2')).toHaveLength(7);
    expect(await createDemoSource().enrollment.getEnrollments({ userId: 'song' }, '2025-1')).toEqual([]);
  });
});

describe('schoolApi: 채택 후 연결', () => {
  const none = createSchoolApiSource();
  it('SCHOOL_API_BASE_URL이 없으면 "채택 후 연결" 오류', async () => {
    await expect(none.profile.getProfile({ userId: 'u', accessToken: 't' })).rejects.toBeInstanceOf(SchoolNotConnectedError);
    await expect(none.transcript.getRecords({ userId: 'u', accessToken: 't' })).rejects.toMatchObject({ code: 'school-api-not-connected', missing: 'SCHOOL_API_BASE_URL' });
    expect(await none.auth.startLogin()).toEqual({ kind: 'not-connected', reason: 'awaiting-adoption' });
  });
  it('토큰 없이 부르면 막는다', async () => {
    const src = createSchoolApiSource({ baseUrl: 'https://school.invalid/api', fetchImpl: mockFetch({ '/me': ME }) });
    await expect(src.profile.getProfile({ userId: 'u' })).rejects.toBeInstanceOf(SchoolNotConnectedError);
  });
  it('형식이 맞지 않는 응답은 엔진에 들어가지 않는다(칸 이름만 알리고 값은 담지 않는다)', async () => {
    const src = createSchoolApiSource({ baseUrl: 'https://school.invalid/api', fetchImpl: mockFetch({ '/me/records': { records: [{ term: '2024-1', code: 'GEN0925', credits: 3, grade: 'Z' }] } }) });
    const err = await src.transcript.getRecords({ userId: 'u', accessToken: 't' }).catch((e) => e);
    expect(err).toBeInstanceOf(SchoolResponseError);
    expect(err.paths).toContain('records.0.grade');
    expect(err.message).not.toContain('Z');
  });
  it('통합 로그인 설정이 있으면 학교 로그인 화면으로 보낸다(비밀번호는 받지 않는다)', async () => {
    const src = createSchoolApiSource({ ssoAuthorizeUrl: 'https://sso.invalid/authorize', ssoClientId: 'hdh', redirectUri: 'https://hdh.invalid/login/callback' });
    const start = await src.auth.startLogin();
    expect(start.kind).toBe('redirect');
    if (start.kind === 'redirect') {
      const u = new URL(start.url);
      expect(u.searchParams.get('response_type')).toBe('code');
      expect(start.url).not.toMatch(/password/i);
    }
  });
  it('서버 구현 고르기: 환경 변수가 없으면 demo', () => {
    expect(resolveServerSourceKind({})).toBe('demo');
    expect(resolveServerSourceKind({ HDH_SCHOOL_SOURCE: 'schoolApi' })).toBe('schoolApi');
    expect(resolveServerSourceKind({ HDH_SCHOOL_SOURCE: 'rm -rf' })).toBe('demo');
  });
});

describe('변환 함수', () => {
  it('이름으로 단위·이수 과정을 찾는다(가운뎃점·로마 숫자·띄어쓰기 차이)', () => {
    expect(resolveUnitId(cur, { name: '기업·경제분석트랙' })).toBe('track-biz-econ');
    expect(resolveUnitId(cur, { name: '없는트랙' })).toBeNull();
    expect(resolveProgramId(cur, '융합전공 Ⅱ')).toBe('convergence-2');
    expect(resolveProgramId(cur, 'deep')).toBe('deep');
  });
  it('모르는 트랙은 프로필을 만들지 않고 알린다', () => {
    const me = SchoolMeSchema.parse({ ...ME, units: { primary: { name: '없는트랙' } } });
    expect(mapSchoolProfile(me, cur)).toEqual({ profile: null, issues: [{ kind: 'unknown-unit', slot: 'primary', name: '없는트랙' }] });
  });
  it('계절학기는 정규 학기에 붙이고, 트랙 인정을 영역으로 바꾼다', () => {
    const { records } = SchoolRecordsSchema.parse({ records: [{ term: '2025-summer', code: 'R013013', credits: 3, grade: 'B+', category: '전공필수', recognition: 'first' }] });
    expect(mapSchoolTranscript(records)).toEqual({
      entries: [{ term: '2025-1', code: 'R013013', credits: 3, grade: 'B+', category: '전공필수', retake: false, area: 'primary' }],
      issues: [{ kind: 'seasonal-moved', code: 'R013013', from: '2025-summer', to: '2025-1' }],
    });
  });
  it('과목 사전에 없는 과목은 빼고, 학점이 다르면 알리고, 트랙 인정이 없으면 이수구분·과목표로 어림한다', () => {
    const me = mapSchoolProfile(SchoolMeSchema.parse(ME), cur).profile!;
    const { records, issues } = toCourseRecords(cur, me, [
      { term: '2024-1', code: 'ZZZ9999', credits: 3, grade: 'A0', category: '전공선택', retake: false },
      { term: '2024-1', code: 'R01F001', credits: 2, grade: 'A0', category: '전공필수', retake: true },
      { term: '2024-1', code: 'GEN0925', credits: cur.catalog.get('GEN0925')!.credits, grade: 'A0', category: '교양필수', retake: false },
    ]);
    expect(records).toEqual([
      { term: '2024-1', code: 'R01F001', grade: 'A0', area: 'primary', retake: true },
      { term: '2024-1', code: 'GEN0925', grade: 'A0', area: 'liberal' },
    ]);
    expect(issues.map((i) => i.kind)).toEqual(['unknown-course', 'credit-mismatch']);
  });
  it('check는 통과하지 못한 칸 이름을 돌려준다', () => {
    expect(check(SchoolMeSchema, { ...ME, admissionYear: 'x' })).toEqual({ ok: false, paths: ['admissionYear'] });
  });
});

describe('학교 API 코드는 서버에만', () => {
  const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
  it('schoolApi.ts는 server.ts만 가져오고, server.ts는 server-only로 막는다', () => {
    const src = join(__dirname, '..', 'src');
    const files: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : /\.tsx?$/.test(f) && files.push(join(d, f))));
    walk(src);
    const importers = files.filter((f) => /from ['"](\.\/|@\/lib\/school\/|\.\.\/school\/)schoolApi['"]/.test(readFileSync(f, 'utf8')));
    expect(importers).toEqual([join(src, 'lib', 'school', 'server.ts')]);
    expect(read('src/lib/school/server.ts')).toMatch(/^import 'server-only';$/m);
    expect(read('src/lib/school/index.ts')).not.toMatch(/from '\.\/(schoolApi|server)'/);
  });
  it('환경 변수에 NEXT_PUBLIC_을 붙이지 않는다', () => {
    expect(read('src/lib/school/schoolApi.ts')).not.toMatch(/NEXT_PUBLIC_[A-Z]/);
  });
  // 빌드 뒤에만 확인할 수 있다(CI는 scripts/check-school-bundle.mts로 빌드 뒤에 같은 검사를 한다)
  it.skipIf(!existsSync(join(__dirname, '..', '.next', 'static')))('빌드 결과(.next/static)에 학교 API 코드가 없다', async () => {
    const { findSchoolApiInBundle } = await import('../scripts/check-school-bundle.mjs');
    expect(findSchoolApiInBundle(join(__dirname, '..', '.next', 'static'))).toEqual([]);
  });
});
