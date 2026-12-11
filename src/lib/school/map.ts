// 변환: 학교 응답(schema.ts) → 연결 자리 값(ports.ts) → 학생 값(Student, lib/curriculum/schema.ts).
// 계산(lib/engine)은 Student만 받으므로, 학교 API가 와도 엔진은 바꾸지 않는다.
// 결과에는 문장 대신 종류와 값(MapIssue)을 담는다. 학생에게 보여 줄 문장은 viewModel이 content/ko.ts로 만든다.
import type { Curriculum } from '../curriculum/load';
import { StudentSchema, type Area, type CourseRecord, type Student } from '../curriculum/schema';
import type { EnrollmentEntry, ExtracurricularSummary, StudentProfile, TranscriptEntry } from './ports';
import type { SchoolEnrollments, SchoolExtracurricular, SchoolMe, SchoolRecord, SchoolUnitRef } from './schema';

export type MapIssue =
  /** 우리 교육과정 단위에서 찾지 못한 트랙·학과 */
  | { kind: 'unknown-unit'; slot: string; name: string }
  | { kind: 'unknown-program'; program: string }
  /** 과목 사전(catalog.json)에 없는 과목. 계산에서 빼고, 학생이 직접 입력 과목으로 넣을 수 있게 안내한다 */
  | { kind: 'unknown-course'; code: string; term: string }
  /** 학교 학점과 과목 사전 학점이 다름. 계산은 과목 사전 학점으로 한다(규칙 데이터 대조 필요) */
  | { kind: 'credit-mismatch'; code: string; school: number; catalog: number }
  /** 계절학기 기록을 정규 학기에 붙임 */
  | { kind: 'seasonal-moved'; code: string; from: string; to: string };

const norm = (s: string) =>
  s
    .replace(/[ㆍ·・•]/g, '·')
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .replace(/Ⅰ/g, 'I')
    .replace(/Ⅱ/g, 'II')
    .toLowerCase();

/**
 * 학교 단위 표기 → 우리 단위 id. code가 우리 id와 같으면 그대로, 아니면 이름으로 찾는다.
 * 같은 이름이 여러 학부에 있으면 소속(affiliation)이 같은 쪽을 고른다. 못 찾으면 null.
 */
export function resolveUnitId(cur: Curriculum, ref: SchoolUnitRef, affiliation?: string): string | null {
  if (ref.code && cur.units.has(ref.code)) return ref.code;
  const name = norm(ref.name);
  const hits = [...cur.units.values()].filter((u) => norm(u.name) === name);
  if (hits.length === 0) return null;
  return (hits.find((u) => affiliation && u.affiliation === affiliation) ?? hits[0]).id;
}

/** 학교 이수 과정 표기("융합전공 I", "심화전공") 또는 우리 id → 우리 id */
export function resolveProgramId(cur: Curriculum, program: string): string | null {
  const key = norm(program);
  const p = cur.programs.find((v) => v.id === program || norm(v.name) === key);
  return p?.id ?? null;
}

/** GET /me → 학적 프로필 */
export function mapSchoolProfile(me: SchoolMe, cur: Curriculum): { profile: StudentProfile | null; issues: MapIssue[] } {
  const issues: MapIssue[] = [];
  const program = resolveProgramId(cur, me.program);
  if (!program) issues.push({ kind: 'unknown-program', program: me.program });
  const unit = (slot: string, ref?: SchoolUnitRef) => {
    if (!ref) return undefined;
    const id = resolveUnitId(cur, ref, me.affiliation);
    if (!id) issues.push({ kind: 'unknown-unit', slot, name: ref.name });
    return id ?? undefined;
  };
  const primary = unit('primary', me.units.primary);
  const secondary = unit('secondary', me.units.secondary);
  const minor = unit('minor', me.units.minor);
  const additions = me.additions.flatMap((a) => {
    const id = unit(a.type, a.unit);
    return id ? [{ type: a.type, unit: id }] : [];
  });
  if (!program || !primary) return { profile: null, issues };
  return {
    profile: {
      userId: me.userId,
      displayName: me.displayName,
      admissionYear: me.admissionYear,
      affiliation: me.affiliation,
      college: me.college,
      program,
      slots: { primary, ...(secondary ? { secondary } : {}), ...(minor ? { minor } : {}) },
      additions,
      gradeYear: me.gradeYear,
      status: me.status,
      completedTerms: me.completedTerms,
      entrySemester: me.entrySemester,
      upcomingTerm: me.upcomingTerm,
      pastLeaves: me.pastLeaves,
    },
    issues,
  };
}

const RECOGNITION_AREA: Record<NonNullable<SchoolRecord['recognition']>, Area> = { first: 'primary', second: 'secondary', minor: 'minor', liberal: 'liberal', general: 'free' };

/**
 * 계절학기 → 정규 학기. 여름은 그해 1학기, 겨울은 그해 2학기에 붙인다.
 * 확인 필요: 학교 성적표가 계절학기 학점을 어느 학기 합계에 넣는지(docs/verified-facts.md에 아직 없음)
 */
function regularTerm(term: string): string {
  const [y, t] = term.split('-');
  if (t === 'summer') return `${y}-1`;
  if (t === 'winter') return `${y}-2`;
  return term;
}

/** GET /me/records → 성적표 줄(계절학기는 정규 학기에 붙이고, 트랙 인정을 영역으로 바꾼다) */
export function mapSchoolTranscript(records: SchoolRecord[]): { entries: TranscriptEntry[]; issues: MapIssue[] } {
  const issues: MapIssue[] = [];
  const entries = records.map((r): TranscriptEntry => {
    const term = regularTerm(r.term);
    if (term !== r.term) issues.push({ kind: 'seasonal-moved', code: r.code, from: r.term, to: term });
    return { term, code: r.code, credits: r.credits, grade: r.grade, category: r.category, retake: r.retake, area: r.recognition ? RECOGNITION_AREA[r.recognition] : undefined };
  });
  return { entries, issues };
}

/** GET /me/enrollments → 이번 학기 수강 과목 */
export function mapSchoolEnrollments(e: SchoolEnrollments): EnrollmentEntry[] {
  return e.courses.map((c) => ({ code: c.code, area: c.recognition ? RECOGNITION_AREA[c.recognition] : undefined }));
}

/** GET /me/extracurricular → 비교과 요약 */
export function mapSchoolExtracurricular(x: SchoolExtracurricular): ExtracurricularSummary {
  return {
    totalPoints: x.totalPoints,
    byTerm: x.byTerm,
    carryOverPoints: x.carryOverPoints,
    competencyPoints: x.competencyPoints,
    completedPrograms: x.completedPrograms.map((p) => p.id),
    currentTermPoints: undefined,
  };
}

/** 트랙 인정이 비어 있을 때 이수구분과 소속 단위 과목표로 영역을 어림한다 */
function guessArea(cur: Curriculum, profile: StudentProfile, e: TranscriptEntry): Area {
  if (e.category.startsWith('교양')) return 'liberal';
  if (/일반선택|자유선택/.test(e.category)) return 'free';
  const inUnit = (id?: string) => !!id && !!cur.units.get(id)?.versions.some((v) => v.courses.some((c) => c.code === e.code));
  if (inUnit(profile.slots.primary)) return 'primary';
  if (inUnit(profile.slots.secondary)) return 'secondary';
  if (inUnit(profile.slots.minor)) return 'minor';
  // 확인 필요: 전공 이수구분인데 어느 단위 과목표에도 없으면 제1전공으로 둔다(학교 응답의 트랙 인정이 있으면 그 값을 쓴다)
  return 'primary';
}

/** 성적표 줄 → 계산용 이수 기록. 과목 사전에 없는 과목은 빼고 MapIssue로 알린다 */
export function toCourseRecords(cur: Curriculum, profile: StudentProfile, entries: TranscriptEntry[]): { records: CourseRecord[]; issues: MapIssue[] } {
  const issues: MapIssue[] = [];
  const records: CourseRecord[] = [];
  for (const e of entries) {
    const course = cur.catalog.get(e.code);
    if (!course) {
      issues.push({ kind: 'unknown-course', code: e.code, term: e.term });
      continue;
    }
    if (course.credits !== e.credits) issues.push({ kind: 'credit-mismatch', code: e.code, school: e.credits, catalog: course.credits });
    records.push({ term: e.term, code: e.code, grade: e.grade, area: e.area ?? guessArea(cur, profile, e), ...(e.retake ? { retake: true } : {}) });
  }
  return { records, issues };
}

/**
 * 연결 자리 값 세 가지 → 학생 값. StudentSchema를 통과한 값만 돌려준다(엔진 입구).
 * id는 화면·저장 키에 쓰는 값이라 사용자 id를 그대로 쓰지 않고 호출하는 쪽이 정한다.
 */
export function assembleStudent(input: {
  id: string;
  cur: Curriculum;
  profile: StudentProfile;
  entries: TranscriptEntry[];
  extracurricular: ExtracurricularSummary;
  /** 화면 인사 이름이 없을 때 */
  fallbackName: string;
}): { student: Student; issues: MapIssue[] } {
  const { profile, extracurricular: x } = input;
  const { records, issues } = toCourseRecords(input.cur, profile, input.entries);
  const student = StudentSchema.parse({
    id: input.id,
    name: profile.displayName ?? input.fallbackName,
    admissionYear: profile.admissionYear,
    affiliation: profile.affiliation,
    college: profile.college,
    program: profile.program,
    slots: profile.slots,
    additions: profile.additions,
    completedTerms: profile.completedTerms,
    entrySemester: profile.entrySemester,
    ...(profile.upcomingTerm ? { upcomingTerm: profile.upcomingTerm } : {}),
    ...(profile.pastLeaves.length ? { pastLeaves: profile.pastLeaves } : {}),
    extracurricularPoints: x.totalPoints,
    carryOverPoints: x.carryOverPoints,
    ...(x.competencyPoints ? { competencyPoints: x.competencyPoints } : {}),
    completedPrograms: x.completedPrograms,
    ...(x.currentTermPoints !== undefined ? { currentTermPoints: x.currentTermPoints } : {}),
    records,
  });
  return { student, issues };
}

// ── 거꾸로: 지금 학생 값 → 연결 자리 값(demo·dummy 구현이 쓴다) ──

/** 학년: 다닌 학기 수로 어림(다음 학기 기준, 4학년까지). features/demo/state.tsx gradeLabelOf와 같은 규칙 */
export const gradeYearOf = (s: Pick<Student, 'completedTerms'>): number => Math.min(4, Math.floor(s.completedTerms / 2) + 1);

export function profileFromStudent(s: Student, userId: string): StudentProfile {
  return {
    userId,
    displayName: s.name,
    admissionYear: s.admissionYear,
    affiliation: s.affiliation,
    college: s.college,
    program: s.program,
    slots: s.slots,
    additions: s.additions,
    gradeYear: gradeYearOf(s),
    // 체험·더미 학생은 모두 재학생으로 본다(휴학 중인 학생도 복학 학기 upcomingTerm으로 다룬다)
    status: 'enrolled',
    completedTerms: s.completedTerms,
    entrySemester: s.entrySemester,
    upcomingTerm: s.upcomingTerm,
    pastLeaves: s.pastLeaves ?? [],
  };
}

/** 이수구분 원문: 학생 단위 과목표에서 찾고, 없으면 영역으로 */
function categoryOf(cur: Curriculum, s: Student, r: CourseRecord): string {
  if (r.area === 'liberal') return '교양';
  if (r.area === 'free') return '일반선택';
  const unitId = r.area === 'secondary' ? s.slots.secondary : r.area === 'minor' ? (s.slots.minor ?? s.additions.find((a) => a.type === 'minor')?.unit) : s.slots.primary;
  const c = unitId ? cur.units.get(unitId)?.versions.flatMap((v) => v.courses).find((x) => x.code === r.code) : undefined;
  return c?.category ?? '전공선택';
}

export function entriesFromStudent(cur: Curriculum, s: Student): TranscriptEntry[] {
  return s.records.map((r) => ({
    term: r.term,
    code: r.code,
    credits: cur.catalog.get(r.code)?.credits ?? 3,
    grade: r.grade,
    category: categoryOf(cur, s, r),
    retake: r.retake ?? false,
    area: r.area,
  }));
}

export function extracurricularFromStudent(s: Student): ExtracurricularSummary {
  return {
    totalPoints: s.extracurricularPoints,
    byTerm: [],
    carryOverPoints: s.carryOverPoints,
    currentTermPoints: s.currentTermPoints,
    competencyPoints: s.competencyPoints,
    completedPrograms: s.completedPrograms,
  };
}
