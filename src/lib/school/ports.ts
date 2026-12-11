// 학교 데이터 연결 자리(ports). 학교 API가 오면 이 인터페이스를 지키는 구현 하나만 더하면 된다(docs/api/README.md).
// 지금 구현은 세 가지다: demo(체험 학생 JSON), dummy(더미 학생 생성 데이터), schoolApi(채택 후 연결, 서버 전용).
// 모두 읽기 전용이고 "본인 것만" 묻는다. 계산(lib/engine)은 이 값을 lib/school/map.ts로 Student 모양으로 바꾼 뒤에만 받는다.
// 이름·연락처·주민번호·주소는 받지 않는다(최소 수집). 이름(displayName)은 화면 인사에만 쓰는 선택 값이다.
import type { Curriculum } from '../curriculum/load';
import type { Area, Grade } from '../curriculum/schema';

/** 어느 구현인지. 화면에는 보이지 않고 설정(config.ts)과 테스트가 쓴다 */
export type SchoolSourceKind = 'demo' | 'dummy' | 'schoolApi';

/** 한 번의 요청에 필요한 것. 사용자 id는 통합 로그인이 준 고유 id(학번이 아니어도 된다), 토큰은 schoolApi만 쓴다 */
export interface SourceContext {
  userId: string;
  /** 통합 로그인 접근 토큰. 서버에서만 다루고 브라우저 저장소에 두지 않는다 */
  accessToken?: string;
}

/** 학적 상태(학교 표현이 달라도 이 다섯 가지로 맞춘다) */
export type EnrollmentStatus = 'enrolled' | 'on-leave' | 'completed' | 'graduated' | 'withdrawn';

/** 이수 과정 안의 한 자리(제1트랙·제2트랙·학과 전공·부전공)에 해당하는 교육과정 단위 id(src/data/curriculum/units) */
export interface UnitSlots {
  primary: string;
  secondary?: string;
  minor?: string;
}

/** 학적 프로필: 입학년도·소속·이수 과정·트랙/학과·학년·학적 상태·지난 휴학 학기 */
export interface StudentProfile {
  userId: string;
  /** 화면 인사에만 쓴다. 없으면 "학생"으로 부른다(선택) */
  displayName?: string;
  admissionYear: number;
  affiliation: string;
  college: string | null;
  /** 이수 과정 id(programs.json: convergence-1, convergence-2, deep 등) */
  program: string;
  slots: UnitSlots;
  additions: { type: 'minor' | 'md'; unit: string }[];
  /** 학년(1~4, 초과학기는 4) */
  gradeYear: number;
  status: EnrollmentStatus;
  /** 다닌(성적이 나온) 정규 학기 수 */
  completedTerms: number;
  /** 1번째 학기가 몇 학기였는지(후기 입학·엇학기 복학이면 2) */
  entrySemester: 1 | 2;
  /** 다음에 다닐 학기(YYYY-1|2). 휴학 중이면 복학 학기 */
  upcomingTerm?: string;
  pastLeaves: { from: string; terms: number; kind: 'general' | 'military' | 'startup' | 'maternity' }[];
}

/** 성적표 한 줄: 학기·교과코드·학점·성적·이수구분·재수강·트랙 인정 */
export interface TranscriptEntry {
  /** YYYY-1 | YYYY-2 (계절학기는 map.ts가 정규 학기에 붙인다) */
  term: string;
  code: string;
  credits: number;
  grade: Grade;
  /** 성적표의 이수구분 그대로(전공기초·전공필수·전공선택·교양필수·교양선택·일반선택 등) */
  category: string;
  retake: boolean;
  /** 트랙 인정(어느 자리 학점으로 셌는지). 없으면 이수구분으로 어림한다 */
  area?: Area;
}

/** 이번 학기 수강 과목 */
export interface EnrollmentEntry {
  code: string;
  area?: Area;
}

/** 비교과 누적·학기별 포인트와 이수 프로그램 */
export interface ExtracurricularSummary {
  totalPoints: number;
  byTerm: { term: string; points: number }[];
  /** 학기 한도를 넘겨 다음 학기로 넘어온 포인트 */
  carryOverPoints: number;
  /** 이번 학기 받은 포인트 */
  currentTermPoints?: number;
  competencyPoints?: Record<string, number>;
  /** 이수한 프로그램 id(src/data/extracurricular/programs.json) */
  completedPrograms: string[];
}

export interface StudentProfileSource {
  getProfile(ctx: SourceContext): Promise<StudentProfile>;
}
export interface TranscriptSource {
  getRecords(ctx: SourceContext): Promise<TranscriptEntry[]>;
}
export interface EnrollmentSource {
  /** term: YYYY-1 | YYYY-2 */
  getEnrollments(ctx: SourceContext, term: string): Promise<EnrollmentEntry[]>;
}
/**
 * 학번별 단위·과목표·교양 규칙·개설 학기. 교육과정의 원본은 Git의 JSON이다(CLAUDE.md "Supabase").
 * 학교 API가 와도 화면은 Git JSON을 쓰고, 학교 응답은 배포 전 대조·갱신에만 쓴다(docs/api/README.md "교육과정").
 */
export interface CurriculumSource {
  /** 화면이 쓰는 교육과정(Git JSON을 검사한 값). 모든 구현에서 같은 값이라 기다리지 않고 바로 준다 */
  current(): Curriculum;
  getCurriculum(): Promise<Curriculum>;
  /** 그 학번에 적용되는 단위 id 목록 */
  getUnitIds(admissionYear: number): Promise<string[]>;
}
export interface ExtracurricularSource {
  getSummary(ctx: SourceContext): Promise<ExtracurricularSummary>;
}

/** 로그인 시작 결과. HDH는 비밀번호를 받지 않는다: 학교 로그인 화면으로 보내거나, 아직 연결되지 않았다고 알린다 */
export type LoginStart =
  | { kind: 'redirect'; url: string }
  /** demo: 체험 모드라 통합 로그인이 없다. awaiting-adoption: 공모전 채택 뒤 학교가 연결해 줄 자리 */
  | { kind: 'not-connected'; reason: 'demo' | 'awaiting-adoption' };

/**
 * 통합 로그인(OIDC든 SAML이든) 자리. HDH가 받는 것은 "사용자 고유 id + 학번 해시(선택)"뿐이다.
 * 비밀번호는 학교 로그인 화면에서만 입력하고 HDH로 오지 않는다.
 */
export interface AuthProvider {
  kind: SchoolSourceKind;
  startLogin(): Promise<LoginStart>;
  /** 로그인한 사용자의 고유 id. 로그인 전이면 null */
  currentUserId(): Promise<string | null>;
  signOut(): Promise<void>;
}

/** 한 구현이 갖추는 연결 자리 묶음 */
export interface SchoolDataSource {
  kind: SchoolSourceKind;
  profile: StudentProfileSource;
  transcript: TranscriptSource;
  enrollment: EnrollmentSource;
  curriculum: CurriculumSource;
  extracurricular: ExtracurricularSource;
  auth: AuthProvider;
}

/** 아직 연결하지 않은 학교 API를 불렀을 때. code로 구분하고, 화면 문구는 content/ko.ts가 만든다 */
export class SchoolNotConnectedError extends Error {
  readonly code = 'school-api-not-connected' as const;
  constructor(readonly missing: string) {
    super(`학교 API가 아직 연결되지 않았어요(채택 후 연결): ${missing}`);
    this.name = 'SchoolNotConnectedError';
  }
}

/** 해당 사용자가 이 구현에 없을 때 */
export class SchoolUserNotFoundError extends Error {
  readonly code = 'school-user-not-found' as const;
  constructor(readonly userId: string) {
    super(`사용자를 찾을 수 없어요: ${userId}`);
    this.name = 'SchoolUserNotFoundError';
  }
}
