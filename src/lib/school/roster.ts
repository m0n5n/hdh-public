// 학생 값 목록(Student)을 연결 자리(ports.ts)로 내보내는 공통 구현. demo(체험 학생)와 dummy(더미 학생)가 같이 쓴다.
// 브라우저 안에서 그대로 돌고, 네트워크를 쓰지 않는다. 통합 로그인은 없다(startLogin → not-connected).
import { loadCurriculum, inYears, type Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { entriesFromStudent, extracurricularFromStudent, profileFromStudent } from './map';
import { SchoolUserNotFoundError, type EnrollmentEntry, type SchoolDataSource, type SourceContext } from './ports';

export interface Roster {
  /** 사용자 id → 학생 값 */
  students: Record<string, Student>;
  /** 사용자 id → 이번 학기 수강 과목(term은 학생의 다음 학기) */
  enrollments?: Record<string, EnrollmentEntry[]>;
}

export function createRosterSource(kind: 'demo' | 'dummy', roster: Roster, cur: () => Curriculum = loadCurriculum): SchoolDataSource {
  const find = (ctx: SourceContext): Student => {
    const s = roster.students[ctx.userId];
    if (!s) throw new SchoolUserNotFoundError(ctx.userId);
    return s;
  };
  return {
    kind,
    profile: { getProfile: async (ctx) => profileFromStudent(find(ctx), ctx.userId) },
    transcript: { getRecords: async (ctx) => entriesFromStudent(cur(), find(ctx)) },
    enrollment: {
      getEnrollments: async (ctx, term) => {
        const s = find(ctx);
        // 이번 학기(다음에 다닐 학기)만 안다. 다른 학기를 물으면 빈 목록
        return !s.upcomingTerm || s.upcomingTerm === term ? (roster.enrollments?.[ctx.userId] ?? []) : [];
      },
    },
    curriculum: {
      current: () => cur(),
      getCurriculum: async () => cur(),
      getUnitIds: async (year) => [...cur().units.values()].filter((u) => u.versions.some((v) => inYears(v.years, year))).map((u) => u.id),
    },
    extracurricular: { getSummary: async (ctx) => extracurricularFromStudent(find(ctx)) },
    auth: {
      kind,
      startLogin: async () => ({ kind: 'not-connected', reason: 'demo' }),
      currentUserId: async () => null,
      signOut: async () => {},
    },
  };
}
