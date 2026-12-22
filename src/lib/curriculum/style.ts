// 수업 스타일(공개 수업계획서 요약, src/data/curriculum/course-style.json, scripts/course-style.mts가 만든다)의 형식과 계산.
// 교수가 적은 계획이라 분반마다 다르고 실제 수업과 다를 수 있다. 요건 계산에는 쓰지 않고, 과목을 고를 때 순서와 표시에만 쓴다.
// 문장은 만들지 않는다(features/courseStyle/viewModel.ts가 만든다). data만 가져온다.
import { z } from 'zod';

/** 평가 항목(데이터 grading 배열의 순서) */
export const GRADING_PARTS = ['attendance', 'midterm', 'final', 'assignment', 'presentation', 'attitude'] as const;
export type GradingPart = (typeof GRADING_PARTS)[number];
/** 핵심역량(데이터 competencies 배열의 순서). id는 비교과 programs.json의 역량 id와 같다 */
export const STYLE_COMPETENCIES = ['creativity', 'convergence', 'self-management', 'interpersonal', 'global-communication', 'global-citizenship'] as const;
export type StyleCompetency = (typeof STYLE_COMPETENCIES)[number];

/** 태그(data-sources/school/수업스타일/README.md "스타일 태그 기준"). pbl-tbl은 교수법에 PBL·TBL을 적었다는 뜻일 뿐 팀 과제가 있다는 뜻이 아니다 */
export const STYLE_TAGS = ['exam-heavy', 'work-heavy', 'pbl-tbl', 'hands-on', 'discussion', 'flipped', 'online-mix', 'ai', 'english', 'capstone', 'industry'] as const;
export type StyleTag = (typeof STYLE_TAGS)[number];
export const METHOD_IDS = ['lecture', 'practice', 'studio', 'discussion', 'presentation'] as const;
export const PEDAGOGY_IDS = ['lecture', 'pbl', 'pbl-problem', 'pbl-field-problem', 'pbl-field-review', 'pbl-field-integrated', 'flipped', 'tbl', 'discussion'] as const;
export const DELIVERY_IDS = ['offline', 'blended', 'online', 'flipped', 'remote'] as const;

const Triple = z.tuple([z.number().min(0).max(100), z.number().min(0).max(100), z.number().min(0).max(100)]).nullable();
const Code = z.string().regex(/^[A-Z][A-Z0-9]{2,9}$/);
const Term = z.string().regex(/^\d{4}-[12]$/);

export const RawCourseStyleSchema = z.object({
  code: Code,
  sections: z.number().int().min(1),
  terms: z.array(Term).min(1),
  grading: z.array(Triple).length(GRADING_PARTS.length),
  examShare: z.number().min(0).max(100),
  workShare: z.number().min(0).max(100),
  methods: z.array(z.enum(METHOD_IDS)),
  pedagogy: z.array(z.enum(PEDAGOGY_IDS)),
  delivery: z.array(z.enum(DELIVERY_IDS)),
  sectionsWith: z.array(z.number().int().min(0)).length(5),
  competencies: z.array(z.number().min(0).max(100)).length(STYLE_COMPETENCIES.length).nullable(),
  tags: z.array(z.enum(STYLE_TAGS)),
  varies: z.boolean().default(false),
});
export const CourseStyleFileSchema = z.object({
  _source: z.array(z.string().url()).min(1),
  collected: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  terms: z.array(Term).min(1),
  /** 평가 비율 평균의 합이 100이 아닌 과목(값은 바꾸지 않았다) */
  warnings: z.array(z.object({ code: Code, sum: z.number() })),
  courses: z.array(RawCourseStyleSchema),
});

export type Range = { min: number; max: number; avg: number };
export interface CourseStyle {
  code: string;
  /** 조사한 분반 수(과목당 최대 3분반) */
  sections: number;
  terms: string[];
  /** 평가 비율(%). 수업계획서에 칸이 비어 있으면 null */
  grading: Record<GradingPart, Range | null>;
  /** 중간+기말 평균(%) */
  examShare: number;
  /** 과제+발표 평균(%) */
  workShare: number;
  methods: (typeof METHOD_IDS)[number][];
  pedagogy: (typeof PEDAGOGY_IDS)[number][];
  delivery: (typeof DELIVERY_IDS)[number][];
  /** 그런 분반 수 */
  sectionsWith: { ai: number; english: number; capstone: number; industry: number; teamTeaching: number };
  /** 역량 비율 평균(%). 적지 않았으면 null */
  competencies: Record<StyleCompetency, number> | null;
  tags: StyleTag[];
  /** 분반마다 크게 다름(시험 비중 차이 20%p 이상이거나 교수법이 3가지 이상) */
  varies: boolean;
}
export interface CourseStyles {
  source: string;
  collected: string;
  terms: string[];
  /** 자료가 있는 수업계획서의 마지막 연도(화면의 "수업계획서 기준(2026)") */
  year: number;
  byCode: Map<string, CourseStyle>;
  warnings: { code: string; sum: number }[];
}

/** 공부 스타일을 골랐는데 자료를 넘기지 않았으면 조용히 다른 순서를 내지 않고 멈춘다 */
export function requireStyles(styles: CourseStyles | undefined): CourseStyles {
  if (!styles) throw new Error('공부 스타일(studyStyle)을 쓰려면 수업 스타일 자료(styles)를 함께 넘겨야 한다.');
  return styles;
}

export function parseCourseStyles(raw: unknown): CourseStyles {
  const r = CourseStyleFileSchema.safeParse(raw);
  if (!r.success) throw new Error(`수업 스타일 데이터 형식 오류: curriculum/course-style.json\n${z.prettifyError(r.error)}`);
  const byCode = new Map<string, CourseStyle>();
  for (const c of r.data.courses) {
    if (byCode.has(c.code)) throw new Error(`course-style.json: 과목코드가 두 번 나온다(${c.code}).`);
    const [ai, english, capstone, industry, teamTeaching] = c.sectionsWith;
    byCode.set(c.code, {
      code: c.code,
      sections: c.sections,
      terms: c.terms,
      grading: Object.fromEntries(GRADING_PARTS.map((p, i) => [p, c.grading[i] ? { min: c.grading[i]![0], max: c.grading[i]![1], avg: c.grading[i]![2] } : null])) as CourseStyle['grading'],
      examShare: c.examShare,
      workShare: c.workShare,
      methods: c.methods,
      pedagogy: c.pedagogy,
      delivery: c.delivery,
      sectionsWith: { ai, english, capstone, industry, teamTeaching },
      competencies: c.competencies ? (Object.fromEntries(STYLE_COMPETENCIES.map((k, i) => [k, c.competencies![i]])) as Record<StyleCompetency, number>) : null,
      tags: c.tags,
      varies: c.varies,
    });
  }
  return {
    source: r.data._source[0],
    collected: r.data.collected,
    terms: r.data.terms,
    year: Math.max(...r.data.terms.map((t) => Number(t.slice(0, 4)))),
    byCode,
    warnings: r.data.warnings,
  };
}

/** 평가 비율 평균의 합(비어 있는 칸은 0) */
export const gradingSum = (s: CourseStyle): number => GRADING_PARTS.reduce((a, p) => a + (s.grading[p]?.avg ?? 0), 0);

// ---------- 시험 비중 ----------
/** 시험 비중 낮음 기준(이하), 높음 기준(이상). 높음은 README의 "시험 중심" 기준(중간+기말 평균 70% 이상)과 같다 */
export const EXAM_LOW_MAX = 50;
export const EXAM_HIGH_MIN = 70;
export type ExamLevel = 'low' | 'mid' | 'high';
export const examLevel = (s: Pick<CourseStyle, 'examShare'>): ExamLevel => (s.examShare <= EXAM_LOW_MAX ? 'low' : s.examShare >= EXAM_HIGH_MIN ? 'high' : 'mid');

// ---------- 필터 ----------
export const STYLE_FILTERS = ['exam-low', 'exam-mid', 'exam-high', 'work-heavy', 'hands-on', 'discussion', 'pbl-tbl', 'ai', 'english', 'online-mix', 'capstone'] as const;
export type StyleFilter = (typeof STYLE_FILTERS)[number];

/** 고른 필터를 모두 맞는지. 시험 비중 셋(exam-*)은 같은 칸이라 그 가운데 하나만 맞으면 된다. 자료가 없는 과목은 필터를 하나라도 고르면 뺀다 */
export function matchesFilters(s: CourseStyle | null | undefined, filters: readonly StyleFilter[]): boolean {
  if (filters.length === 0) return true;
  if (!s) return false;
  const exam = filters.filter((f) => f.startsWith('exam-'));
  if (exam.length > 0 && !exam.includes(`exam-${examLevel(s)}` as StyleFilter)) return false;
  return filters.filter((f) => !f.startsWith('exam-')).every((f) => s.tags.includes(f as StyleTag));
}

/** "시험 비중 낮은 순" 정렬. 자료가 없는 과목은 뒤로, 같으면 원래 순서 */
export function byExamShare<T>(items: readonly T[], styleOf: (item: T) => CourseStyle | null | undefined): T[] {
  return items
    .map((item, i) => ({ item, i, v: styleOf(item)?.examShare ?? Number.POSITIVE_INFINITY }))
    .sort((a, b) => a.v - b.v || a.i - b.i)
    .map((x) => x.item);
}

// ---------- 내 공부 스타일 ----------
export const STUDY_STYLES = ['exam', 'work', 'hands-on', 'any'] as const;
export type StudyStyle = (typeof STUDY_STYLES)[number];

/**
 * 과목이 공부 스타일에 맞는 정도(0~1, 클수록 맞음). any거나 자료가 없으면 0(순서를 바꾸지 않는다).
 * exam: 시험 비중, work: 과제+발표 비중, hands-on: 실습형 태그(수업 방식에 실습·실기).
 */
export function styleFit(s: CourseStyle | null | undefined, pref: StudyStyle | null | undefined): number {
  if (!s || !pref || pref === 'any') return 0;
  if (pref === 'exam') return s.examShare / 100;
  if (pref === 'work') return s.workShare / 100;
  return s.tags.includes('hands-on') ? 1 : 0;
}

/**
 * 같은 요건을 채우는 선택지끼리만 맞는 과목을 위로 올린다. bucketOf가 null인 항목(필수 과목, 영역이 없는 교양 등)은 자리를 바꾸지 않는다.
 * 같은 묶음 안에서 각 항목의 자리는 그대로 두고, 그 자리들에 맞는 순서로 다시 넣는다(같은 점수면 원래 순서).
 */
export function preferWithin<T>(items: readonly T[], bucketOf: (item: T) => string | null, fit: (item: T) => number): T[] {
  const out = [...items];
  const buckets = new Map<string, number[]>();
  items.forEach((item, i) => {
    const b = bucketOf(item);
    if (b === null) return;
    buckets.set(b, [...(buckets.get(b) ?? []), i]);
  });
  for (const slots of buckets.values()) {
    const sorted = slots.map((i) => ({ i, f: fit(items[i]) })).sort((a, b) => b.f - a.f || a.i - b.i);
    slots.forEach((slot, k) => (out[slot] = items[sorted[k].i]));
  }
  return out;
}

// ---------- 학기 균형 ----------
/** 시험 중심 과목이 이만큼 이상이면 "시험이 몰린 학기" 안내 */
export const EXAM_CROWDED_COUNT = 4;
export interface ExamBalance {
  /** 자료가 있는 과목의 시험 비중 평균(%). 자료가 있는 과목이 없으면 null */
  average: number | null;
  /** 시험 중심 과목 수 */
  examHeavy: number;
  /** 자료가 있는 과목 수 / 전체 과목 수 */
  covered: number;
  total: number;
  crowded: boolean;
}
export function examBalance(codes: readonly string[], styles: CourseStyles): ExamBalance {
  const found = codes.map((c) => styles.byCode.get(c)).filter((s): s is CourseStyle => !!s);
  const examHeavy = found.filter((s) => s.tags.includes('exam-heavy')).length;
  return {
    average: found.length > 0 ? Math.round(found.reduce((a, s) => a + s.examShare, 0) / found.length) : null,
    examHeavy,
    covered: found.length,
    total: codes.length,
    crowded: examHeavy >= EXAM_CROWDED_COUNT,
  };
}

// ---------- 교과 역량 ----------
export interface CompetencyProfile {
  /** 학점으로 가중 평균한 역량 비율(%, 소수 첫째 자리). 자료가 있는 과목이 없으면 모두 0 */
  byId: Record<StyleCompetency, number>;
  /** 역량 자료가 있는 과목의 학점 합 / 전체 학점 합 */
  coveredCredits: number;
  totalCredits: number;
  courses: number;
  coveredCourses: number;
}
/** 과목들의 역량 비율을 학점으로 가중 평균한다(같은 과목은 한 번만). 비교과 역량과 재는 방법이 달라 합치지 않는다 */
export function competencyProfile(items: readonly { code: string; credits: number }[], styles: CourseStyles): CompetencyProfile {
  const unique = [...new Map(items.map((i) => [i.code, i])).values()];
  const sum = Object.fromEntries(STYLE_COMPETENCIES.map((k) => [k, 0])) as Record<StyleCompetency, number>;
  let covered = 0;
  let coveredCourses = 0;
  for (const it of unique) {
    const c = styles.byCode.get(it.code)?.competencies;
    if (!c) continue;
    covered += it.credits;
    coveredCourses++;
    for (const k of STYLE_COMPETENCIES) sum[k] += c[k] * it.credits;
  }
  const byId = Object.fromEntries(STYLE_COMPETENCIES.map((k) => [k, covered > 0 ? Math.round((sum[k] / covered) * 10) / 10 : 0])) as Record<StyleCompetency, number>;
  return { byId, coveredCredits: covered, totalCredits: unique.reduce((a, i) => a + i.credits, 0), courses: unique.length, coveredCourses };
}
