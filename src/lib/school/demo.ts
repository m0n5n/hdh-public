// demo 구현: 지금 체험 학생(src/data/scenarios)과 그 학생이 이번 학기 듣는 과목. 기존 체험 모드 동작 그대로다.
// 체험 모드의 입력(내 정보, 로드맵)은 계속 브라우저 저장소에만 둔다(features/demo/state.tsx, docs/decisions.md 8).
import limJson from '../../data/scenarios/lim-gaon.json';
import choiJson from '../../data/scenarios/choi-dami.json';
import hanJson from '../../data/scenarios/han-daon.json';
import kimJson from '../../data/scenarios/kim-sangsang.json';
import leeJson from '../../data/scenarios/lee-saeroi.json';
import parkJson from '../../data/scenarios/park-boan.json';
import ohJson from '../../data/scenarios/oh-nuri.json';
import songJson from '../../data/scenarios/song-bareum.json';
import { StudentSchema, type Student } from '../curriculum/schema';
import type { EnrollmentEntry, SchoolDataSource } from './ports';
import { createRosterSource } from './roster';

/** 체험 학생(가상 학생 여덟 명) */
export const DEMO_STUDENT_IDS = ['kim', 'park', 'lee', 'han', 'choi', 'song', 'oh', 'lim'] as const;
export type DemoStudentId = (typeof DEMO_STUDENT_IDS)[number];

let students: Record<DemoStudentId, Student> | null = null;
/** 체험 학생 값(StudentSchema를 통과한 값). 처음 부를 때 한 번만 검사한다 */
export function demoStudents(): Record<DemoStudentId, Student> {
  students ??= {
    kim: StudentSchema.parse(kimJson),
    park: StudentSchema.parse(parkJson),
    lee: StudentSchema.parse(leeJson),
    han: StudentSchema.parse(hanJson),
    choi: StudentSchema.parse(choiJson),
    /** 가상 학생. docs/scenarios.md "송바름" */
    song: StudentSchema.parse(songJson),
    /** 가상 학생. docs/scenarios.md "오누리" */
    oh: StudentSchema.parse(ohJson),
    /** 가상 학생. docs/scenarios.md "임가온" */
    lim: StudentSchema.parse(limJson),
  };
  return students;
}

/**
 * 지금 실제로 듣고 있는 과목(성적 전, 가상 값).
 * 송바름: 2026-2 수강 중 7과목 21학점(직전 학기 12학점 신청 → 학점이월 3학점). SAS데이터분석·화폐금융론은 두 트랙 모두 전공선택이라 제1트랙에 둔다.
 * K-MOOC 데이터 시각화 기초(자율교양 P/F, 인정 학점은 학교 심의 뒤)는 과목코드가 없어 직접 입력 과목(features/demo/data.ts IN_PROGRESS_CUSTOM)으로 넣는다.
 */
export const DEMO_ENROLLMENTS: Partial<Record<DemoStudentId, EnrollmentEntry[]>> = {
  song: [
    { code: 'R01F004', area: 'primary' },
    { code: 'R013014', area: 'primary' },
    { code: 'R010012', area: 'primary' },
    { code: 'R010090', area: 'primary' },
    { code: 'R013009', area: 'secondary' },
    { code: 'Y040005', area: 'free' },
    { code: 'Y040004', area: 'free' },
  ],
  /** 오누리의 2026-2 수강 중 5과목 15학점 */
  oh: [
    { code: 'Y040012', area: 'primary' },
    { code: 'Y040023', area: 'primary' },
    { code: 'Y040033', area: 'primary' },
    { code: 'Y040013', area: 'primary' },
    { code: 'Y040036', area: 'primary' },
  ],
};

export function createDemoSource(): SchoolDataSource {
  return createRosterSource('demo', { students: demoStudents(), enrollments: DEMO_ENROLLMENTS });
}
