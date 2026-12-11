// 한성 Wrapped(학기 결산)의 숫자: 그 학기에 들은 과목·학점, 졸업까지 진행률 변화(학기 전 → 후), 그 학기 몫의 교과 역량,
// 수업 스타일 개수, 비교과(그 학기에 마친 로드맵 비교과). 문장은 만들지 않는다(features/wrapped/viewModel.ts).
// - 학기 전 = 그 학기 성적을 뺀 이수 내역, 학기 후 = 그 학기 성적까지 넣은 이수 내역으로 판정 엔진(evaluate)을 다시 돌린다.
// - 교과 역량은 그 학기 과목만 학점으로 가중 평균한다(lib/curriculum/style.ts competencyProfile, I-2 교과 역량 지도와 같은 셈).
// - 학기별 비교과포인트 기록은 학생 데이터에 없다. 로드맵 그 학기에 '마침'으로 둔 비교과가 있을 때만 그 합을 보이고, 없으면 null.
// - 다른 학생과 견주는 값(상위 ○% 등)은 만들지 않는다.
import { selectBundle, type Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { STYLE_COMPETENCIES, competencyProfile, type CompetencyProfile, type CourseStyles, type StyleCompetency, type StyleTag } from '../curriculum/style';
import { evaluate } from '../engine/evaluate';
import type { Roadmap } from './schema';
import { calendarLabel, calendarOf, type CalendarTerm } from './terms';

export interface ProgressPoint {
  earned: number;
  required: number;
  /** 0~100(소수 버림) */
  percent: number;
}

/** 수업 스타일로 세는 태그(scripts/course-style.mts의 기준 그대로) */
export const WRAPPED_STYLE_TAGS = ['exam-heavy', 'hands-on', 'work-heavy', 'discussion', 'pbl-tbl'] as const satisfies readonly StyleTag[];
export type WrappedStyleTag = (typeof WRAPPED_STYLE_TAGS)[number];

/** 한 줄 요약의 종류: 절반 이상이 그 태그인 과목이면 그 태그, 아니면 섞임. 자료가 있는 과목이 없으면 none */
export type StyleMood = 'hands-on' | 'exam-heavy' | 'work-heavy' | 'mixed' | 'none';

export interface TermWrapped {
  term: number;
  calendar: CalendarTerm;
  /** 그 학기 성적 기록 과목 코드(교과목 사전에 있는 것, 코드 순) */
  codes: string[];
  credits: number;
  before: ProgressPoint;
  after: ProgressPoint;
  /** 그 학기 과목만의 교과 역량 */
  courseCompetency: CompetencyProfile;
  /** 그 학기 교과 역량 가운데 가장 높은 것(자료가 없으면 null, 같으면 학교가 정한 순서) */
  topCourseCompetency: StyleCompetency | null;
  style: { counts: Record<WrappedStyleTag, number>; covered: number; total: number; mood: StyleMood };
  /** 로드맵 그 학기에 마친 비교과 포인트. 기록이 없으면 null */
  activityPoints: number | null;
  /** 로드맵 그 학기에 마친 비교과 프로그램 id */
  activityIds: string[];
}

const pointOf = (earned: number, required: number): ProgressPoint => ({ earned, required, percent: required > 0 ? Math.floor((Math.min(earned, required) / required) * 100) : 0 });

/** 성적 기록이 있는 학기 순번(오래된 순). 기록이 없으면 빈 배열 */
export function recordedTermNumbers(student: Student): number[] {
  const out: number[] = [];
  for (let t = 1; t <= student.completedTerms; t++) {
    const label = calendarLabel(calendarOf(student, t));
    if (student.records.some((r) => r.term === label)) out.push(t);
  }
  return out;
}

/** term번째 학기까지만 다닌 것으로 본 학생(성적 기록과 직접 입력 과목을 그 학기까지 자른다, #80) */
export function studentThrough(student: Student, term: number): Student {
  const labels = new Set(Array.from({ length: Math.max(0, term) }, (_, i) => calendarLabel(calendarOf(student, i + 1))));
  return {
    ...student,
    completedTerms: Math.max(0, term),
    records: student.records.filter((r) => labels.has(r.term)),
    ...(student.customRecords ? { customRecords: student.customRecords.filter((r) => labels.has(r.term)) } : {}),
  };
}

/** 그 학기 기록이 없으면 null */
export function termWrapped(student: Student, roadmap: Pick<Roadmap, 'terms'> | null, cur: Curriculum, term: number, styles: CourseStyles): TermWrapped | null {
  if (term < 1 || term > student.completedTerms) return null;
  const calendar = calendarOf(student, term);
  const label = calendarLabel(calendar);
  const rows = student.records.filter((r) => r.term === label);
  if (rows.length === 0) return null;
  const codes = [...new Set(rows.map((r) => r.code))].filter((c) => cur.catalog.has(c)).sort();
  const credits = codes.reduce((a, c) => a + cur.catalog.get(c)!.credits, 0);

  const progress = (s: Student) => {
    const r = evaluate(cur, selectBundle(cur, s), s);
    return pointOf(r.total.earned, r.total.required);
  };
  const before = progress(studentThrough(student, term - 1));
  const after = progress(studentThrough(student, term));

  const courseComp = competencyProfile(
    codes.map((code) => ({ code, credits: cur.catalog.get(code)!.credits })),
    styles,
  );
  const top =
    courseComp.coveredCourses === 0
      ? null
      : STYLE_COMPETENCIES.map((id, i) => ({ id, v: courseComp.byId[id], i })).sort((a, b) => b.v - a.v || a.i - b.i)[0].id;

  const counts = Object.fromEntries(WRAPPED_STYLE_TAGS.map((t) => [t, 0])) as Record<WrappedStyleTag, number>;
  let covered = 0;
  for (const code of codes) {
    const st = styles.byCode.get(code);
    if (!st) continue;
    covered++;
    for (const t of WRAPPED_STYLE_TAGS) if (st.tags.includes(t)) counts[t]++;
  }
  const half = (n: number) => covered > 0 && n * 2 >= covered;
  const mood: StyleMood = covered === 0 ? 'none' : half(counts['hands-on']) ? 'hands-on' : half(counts['exam-heavy']) ? 'exam-heavy' : half(counts['work-heavy']) ? 'work-heavy' : 'mixed';

  const planTerm = roadmap?.terms.find((t) => t.term === term);
  const done = (planTerm?.items ?? []).flatMap((i) => (i.kind === 'activity' && i.status === 'done' ? [i] : []));
  return {
    term,
    calendar,
    codes,
    credits,
    before,
    after,
    courseCompetency: courseComp,
    topCourseCompetency: top,
    style: { counts, covered, total: codes.length, mood },
    activityPoints: done.length > 0 ? done.reduce((a, i) => a + i.points, 0) : null,
    activityIds: done.flatMap((i) => (i.programId ? [i.programId] : [])),
  };
}
