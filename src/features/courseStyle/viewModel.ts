// 수업 스타일 화면 값: 과목 자세히 보기의 "수업 스타일" 구역, 과목 고르기의 작은 칩·필터, 로드맵 학기 균형, 교과 역량 지도.
// 계산(시험 비중 구분, 필터, 가중 평균)은 lib/curriculum/style.ts가 하고, 여기서는 문장과 막대 길이만 만든다.
import { ko } from '../../content/ko';
import {
  GRADING_PARTS,
  STYLE_COMPETENCIES,
  byExamShare,
  examBalance,
  examLevel,
  matchesFilters,
  type CompetencyProfile,
  type CourseStyle,
  type CourseStyles,
  type ExamLevel,
  type GradingPart,
  type StyleCompetency,
  type StyleFilter,
  type StyleTag,
} from '../../lib/curriculum/style';

const s = ko.courseStyle;

export interface StylePart {
  id: GradingPart;
  /** 막대 칸 길이(평균, %) */
  percent: number;
  /** "기말 30~40%" */
  text: string;
}
export interface CourseStyleView {
  code: string;
  /** "수업계획서 기준(2026), 분반마다 다를 수 있어요. 수강신청 전에 …" */
  caution: string;
  link: { label: string; url: string };
  /** 자료가 없으면 나머지 값은 비어 있다 */
  missing: boolean;
  missingText: string;
  parts: StylePart[];
  gradingAria: string;
  exam: { level: ExamLevel; text: string } | null;
  /** 수업 방식·교수법 칩 */
  methods: string[];
  pedagogy: string[];
  /** AI 활용·영어 강의·캡스톤·산업체 연계·온라인 섞임 */
  flags: string[];
  competencies: { id: StyleCompetency; name: string; value: number; text: string }[];
  competencyMissing: string | null;
  sections: string;
  varies: string | null;
}

/** 과목 자세히 보기의 "수업 스타일" 구역 */
export function courseStyleView(code: string, styles: CourseStyles): CourseStyleView {
  const st = styles.byCode.get(code) ?? null;
  const base = { code, caution: s.cautionLong(styles.year), link: { label: s.timetableLink, url: styles.source }, missingText: s.missing };
  if (!st) {
    return { ...base, missing: true, parts: [], gradingAria: '', exam: null, methods: [], pedagogy: [], flags: [], competencies: [], competencyMissing: null, sections: '', varies: null };
  }
  const parts = GRADING_PARTS.flatMap((id) => {
    const g = st.grading[id];
    return g && g.max > 0 ? [{ id, percent: g.avg, text: s.partText(s.part[id], g.min, g.max) }] : [];
  });
  const w = st.sectionsWith;
  const flags = [
    ...(w.ai > 0 ? [s.flags.ai(w.ai, st.sections)] : []),
    ...(w.english > 0 ? [s.flags.english(w.english, st.sections)] : []),
    ...(w.capstone > 0 ? [s.flags.capstone(w.capstone, st.sections)] : []),
    ...(w.industry > 0 ? [s.flags.industry(w.industry, st.sections)] : []),
    ...(st.tags.includes('online-mix') ? [s.flags.online] : []),
  ];
  const level = examLevel(st);
  return {
    ...base,
    missing: false,
    parts,
    gradingAria: s.gradingAria(parts.map((p) => `${s.part[p.id]} ${p.percent}%`)),
    exam: { level, text: `${s.examLevel[level]} · ${s.examShare(st.examShare)}` },
    methods: st.methods.map((m) => s.method[m]),
    pedagogy: st.pedagogy.map((p) => s.pedagogy[p]),
    flags,
    competencies: st.competencies ? STYLE_COMPETENCIES.filter((k) => st.competencies![k] > 0).map((k) => ({ id: k, name: s.competency[k], value: st.competencies![k], text: s.mapValue(st.competencies![k]) })) : [],
    competencyMissing: st.competencies ? null : s.competencyMissing,
    sections: s.sections(st.sections, st.terms),
    varies: st.varies ? s.varies : null,
  };
}

/** 과목 고르기 한 줄에 붙일 짧은 칩(시험 비중 + 태그 최대 limit개). 자료가 없으면 "수업계획서 자료 없음" 하나 */
export function styleChips(code: string, styles: CourseStyles, limit = 3): { text: string; tone: 'gray' | 'blue' }[] {
  const st = styles.byCode.get(code);
  if (!st) return [{ text: s.missing, tone: 'gray' }];
  const tags = st.tags.filter((t) => t !== 'exam-heavy').slice(0, Math.max(0, limit - 1));
  return [{ text: `${s.examLevel[examLevel(st)]} ${st.examShare}%`, tone: 'blue' as const }, ...tags.map((t: StyleTag) => ({ text: s.tag[t], tone: 'gray' as const }))];
}

export type StyleSort = 'default' | 'exam-low';

/** 과목 고르기의 수업 스타일 필터와 정렬. 고른 필터를 모두 맞는 과목만, 정렬은 "시험 비중 낮은 순"을 고르면 그 순서 */
export function filterByStyle<T extends { code: string }>(items: readonly T[], styles: CourseStyles, filters: readonly StyleFilter[], sort: StyleSort): { items: T[]; count: string } {
  const kept = items.filter((o) => matchesFilters(styles.byCode.get(o.code), filters));
  const sorted = sort === 'exam-low' ? byExamShare(kept, (o) => styles.byCode.get(o.code)) : kept;
  return { items: sorted, count: s.filterCount(sorted.length, items.length) };
}

/** 로드맵 학기 칸의 시험 균형. 자료가 있는 과목이 없으면 null */
export function termExamView(codes: readonly string[], styles: CourseStyles): { text: string; crowded: string | null; detail: string | null } | null {
  const b = examBalance(codes, styles);
  if (b.average === null) return null;
  return { text: s.termExam(b.average), crowded: b.crowded ? s.termCrowded : null, detail: b.crowded ? s.termCrowdedDetail(b.examHeavy) : null };
}

/** 교과 역량 지도: 6개 역량 막대(비교과 역량과 따로) */
export function competencyMapView(p: CompetencyProfile, styles: CourseStyles): {
  rows: { id: StyleCompetency; name: string; value: number; text: string }[];
  max: number;
  covered: string;
  empty: string | null;
  caution: string;
} {
  const rows = STYLE_COMPETENCIES.map((k) => ({ id: k, name: s.competency[k], value: p.byId[k], text: s.mapValue(p.byId[k]) }));
  return {
    rows,
    max: Math.max(1, ...rows.map((r) => r.value)),
    covered: s.mapCovered(p.coveredCredits, p.totalCredits),
    empty: p.coveredCourses === 0 ? s.mapEmpty : null,
    caution: s.caution(styles.year),
  };
}

export type { CourseStyle };

/**
 * 역량 6개를 교과·비교과 두 줄로 나란히(D-014, 방사형 대신). 재는 방법이 달라 합치지 않고 각자 가장 큰 값을 1로 본 비율(ratio)만 더한다.
 * course: competencyMapView의 rows, ex: 비교과 역량 행(포인트). 비교과에 없는 역량은 0
 */
export function competencyPairView(
  course: { id: string; name: string; value: number; text: string }[],
  ex: { id: string; points: number }[],
): { id: string; name: string; course: { value: number; text: string; ratio: number }; ex: { value: number; text: string; ratio: number } }[] {
  const courseMax = Math.max(1, ...course.map((r) => r.value));
  const exMax = Math.max(1, ...ex.map((r) => r.points));
  return course.map((r) => {
    const points = ex.find((e) => e.id === r.id)?.points ?? 0;
    return { id: r.id, name: r.name, course: { value: r.value, text: r.text, ratio: r.value / courseMax }, ex: { value: points, text: `${points}점`, ratio: points / exMax } };
  });
}
