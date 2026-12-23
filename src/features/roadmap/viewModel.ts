// 로드맵 화면 값. 점검은 lib/roadmap의 checkRoadmap이 하고, 여기서는 문장과 표시 상태만 만든다.
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import { unitHues, unitOrder, type CategoryHue } from '../../lib/curriculum/hues';
import type { Area, Student } from '../../lib/curriculum/schema';
import { hasPendingKmooc, type CourseOption, type PlanItem, type PlanProblem, type Roadmap, type RoadmapCheck } from '../../lib/roadmap';
import { areaName, courseName } from '../names';
import { offeringNote } from '../courseNotes';
import type { CourseStyles } from '../../lib/curriculum/style';
import { termExamView } from '../courseStyle/viewModel';
import { sourceName, sourceProblemText } from '../creditSources/viewModel';
import { sourceRule } from '../../lib/curriculum/credit-sources';

export interface RoadmapViewModel {
  lead: { tone: 'ok' | 'warn'; tag: string; text: string; detail: string | null };
  terms: {
    term: number;
    label: string;
    past: boolean;
    credits: string;
    points: string;
    carry: string | null;
    over: boolean;
    problems: string[];
    /** 그 학기 과목의 시험 비중 평균과 "시험이 몰린 학기예요" 안내(수업계획서 기준). 자료가 있는 과목이 없으면 null */
    exam: { text: string; crowded: string | null; detail: string | null } | null;
    /** 학기 한도 막대: 수강신청 학점(한도 안), 한도 밖 인정(K-MOOC), 계절학기 */
    bar: { inCap: number; cap: number; outCap: number; seasonal: number; seasonalCap: number; imagine: number; text: string };
    /** 출처별 학점 칩(K-MOOC 3학점 등) */
    sourceChips: string[];
    /** 내가그린학기로 설계한 학기면 그 과정 이름 */
    mySemester: string | null;
    /** 학기 머리의 "확인 N" 배지(D-015): 경고 수(학기 칸 경고 + 시험 몰림). urgent는 학점 한도를 넘는 것처럼 꼭 알아야 하는 것(빨강 계열) */
    badge: { count: number; urgent: boolean };
  }[];
  /** 계획을 다 마쳐도 모자란 것 */
  shortfall: string[];
}

/**
 * 로드맵 과목 칸의 왼쪽 띠 색: 과목이 들어간 자리(제1트랙·제2트랙·부전공)의 단위 색. 교양·일반선택은 띠가 없다(null).
 * 색은 이수 현황판과 같게 학생의 지금 조합 순서로 정한다(lib/curriculum/hues).
 */
export function areaHues(student: Pick<Student, 'slots' | 'additions'>, roadmap: Pick<Roadmap, 'slots' | 'additions'>): Record<Area, CategoryHue | null> {
  const hues = unitHues(student, unitOrder(roadmap));
  const of = (unit: string | undefined) => (unit ? (hues.get(unit) ?? null) : null);
  const minor = roadmap.slots.minor ?? roadmap.additions.find((a) => a.type === 'minor')?.unit;
  return { primary: of(roadmap.slots.primary), secondary: of(roadmap.slots.secondary), minor: of(minor), liberal: null, free: null };
}

/** 몇 번째 학기가 몇 학년인지(1~4). 5학년 이상 다니는 학기도 4학년 바탕을 쓴다 */
export const yearOfTerm = (term: number): 1 | 2 | 3 | 4 => Math.min(4, Math.max(1, Math.ceil(term / 2))) as 1 | 2 | 3 | 4;

export function problemText(p: PlanProblem, cur: Curriculum, roadmap: Pick<Roadmap, 'slots' | 'additions'>, creditRules: RoadmapCheck['creditRules'] = null): string {
  const n = (code: string) => courseName(cur, code);
  switch (p.kind) {
    case 'over-credit-cap':
      return ko.plan.problem['over-credit-cap'](p.credits, p.cap, creditRules?.extendedCap);
    case 'under-credit-min':
      return ko.plan.problem['under-credit-min'](p.credits, p.min);
    case 'not-offered':
      return ko.plan.problem['not-offered'](n(p.code), p.semester);
    case 'prerequisite':
      return ko.plan.problem.prerequisite(n(p.code), n(p.requires));
    case 'already-passed':
      return ko.plan.problem['already-passed'](n(p.code));
    case 'duplicate':
      return ko.plan.problem.duplicate(n(p.code));
    case 'unknown-course':
      return ko.plan.problem['unknown-course'](p.code);
    case 'not-in-unit':
      return ko.plan.problem['not-in-unit'](n(p.code), areaName(cur, roadmap, p.area));
    case 'missed':
      return ko.plan.problem.missed(n(p.code));
    case 'over-point-cap':
      return ko.plan.problem['over-point-cap'](p.points, p.cap, p.carried, p.lost, p.noNextTerm);
    case 'required-placeholder':
      return ko.plan.problem['required-placeholder'](areaName(cur, roadmap, p.area), p.category, p.credits, p.noCourseLeft);
    case 'abroad-course':
      return ko.plan.problem['abroad-course'](n(p.code));
    case 'abroad-credits':
      return ko.plan.problem['abroad-credits'](p.credits);
    case 'abroad-activity':
      return ko.plan.problem['abroad-activity'](p.points);
    case 'overseas-unknown':
      return ko.plan.problem['overseas-unknown'](p.programId);
    case 'recommended-prerequisite':
      return ko.plan.problem['recommended-prerequisite'](n(p.code), n(p.requires));
    case 'not-recently-offered':
      return ko.plan.problem['not-recently-offered'](n(p.code), offeringNote(p.offering) ?? '');
    case 'seasonal-ineligible':
      return ko.plan.problem['seasonal-ineligible'](p.name, p.limit);
    case 'retake-over-term':
      return ko.plan.problem['retake-over-term'](p.credits, p.limit);
    case 'retake-over-total':
      return ko.plan.problem['retake-over-total'](p.credits, p.limit);
    case 'source-over-limit':
    case 'source-ineligible':
    case 'source-condition':
    case 'over-seasonal-cap':
      return sourceProblemText(p);
  }
}

/** styles(수업 스타일 자료)를 넘기면 학기마다 시험 몰림 줄이 붙는다. 자료가 커서 이 파일은 직접 읽지 않는다(홈도 이 파일을 쓴다) */
export function buildRoadmapViewModel(check: RoadmapCheck, roadmap: Roadmap, cur: Curriculum, styles?: CourseStyles): RoadmapViewModel {
  if (check.combinationError) {
    return { lead: { tone: 'warn', tag: '확인할 것', text: check.combinationError, detail: null }, terms: [], shortfall: [] };
  }
  const s = check.shortfall!;
  const shortfall = [
    ...s.units.filter((u) => u.credits > 0).map((u) => ko.plan.unitShort(u.unitName, u.credits)),
    ...s.units.filter((u) => u.missingRequired.length > 0).map((u) => ko.plan.missingRequired(u.unitName, u.missingRequired.map((c) => courseName(cur, c)))),
    ...(s.liberal > 0 ? [ko.plan.unitShort('교양', s.liberal)] : []),
    ...(s.liberalGroups.length > 0 ? [ko.plan.liberalGroups(s.liberalGroups)] : []),
    ...(s.liberalAreas > 0 ? [ko.plan.liberalAreas(s.liberalAreas)] : []),
    ...(s.liberalAreaCredits > 0 ? [ko.plan.liberalAreaCredits(s.liberalAreaCredits)] : []),
    ...(s.free > 0 ? [ko.plan.unitShort('일반선택', s.free)] : []),
    ...(s.points > 0 ? [`비교과 ${s.points}점`] : []),
  ];
  // 권장 선수과목·최근 미개설은 안내만 하므로 고칠 곳으로 세지 않는다
  const fixable = check.problems.filter((p) => p.kind !== 'missed' && p.kind !== 'recommended-prerequisite' && p.kind !== 'not-recently-offered' && p.kind !== 'under-credit-min').length;
  const text =
    s.credits > 0 || s.points > 0
      ? ko.plan.result.short(s.credits, s.points)
      : check.delayedTerms > 0
        ? ko.plan.result.later(check.graduationLabel, check.delayedTerms)
        : ko.plan.result.complete(check.graduationLabel);
  return {
    lead: {
      tone: check.complete ? 'ok' : 'warn',
      tag: fixable > 0 ? ko.plan.result.problems(fixable) : '한 줄 결론',
      text,
      detail: shortfall.length > 0 ? shortfall.join(' · ') : null,
    },
    terms: check.terms.map((t) => {
      const exam = styles ? termExamView(termCourseCodes(roadmap, t.term), styles) : null;
      return {
      term: t.term,
      label: t.label,
      past: t.past,
      credits: `${t.credits} / ${t.creditCap}학점`,
      points: `${t.points} / ${t.pointCap}점`,
      carry: t.past ? null : [t.carriedIn > 0 ? ko.extracurricular.carriedIn(t.carriedIn) : null, t.carriedOut > 0 ? ko.extracurricular.carriedOut(t.carriedOut) : null].filter(Boolean).join(' · ') || null,
      over: t.credits > t.creditCap,
      problems: t.problems.map((p) => problemText(p, cur, roadmap, check.creditRules)),
      exam,
      bar: {
        inCap: t.credits,
        cap: t.creditCap,
        outCap: t.outsideCapCredits,
        seasonal: t.seasonalCredits,
        seasonalCap: t.seasonalCap,
        imagine: t.imagineCredits,
        text: ko.sources.barText(t.credits, t.creditCap, t.outsideCapCredits, t.seasonalCredits, t.seasonalCap, hasPendingKmooc(roadmap.terms.find((x) => x.term === t.term)?.items ?? [])),
      },
      sourceChips: Object.entries(t.sources).map(([id, n]) => `${sourceName(id)} ${n}학점`),
      mySemester: t.mySemester ? ko.sources.mySemesterTag(TRACK_NAME[t.mySemester] ?? t.mySemester) : null,
      badge: { count: t.problems.length + (exam?.crowded ? 1 : 0), urgent: t.credits > t.creditCap || t.problems.some((p) => URGENT.has(p.kind)) },
      };
    }),
    shortfall,
  };
}

/** 학기 배지를 빨강 계열로 만드는 경고: 학기 한도를 넘는 것(넘으면 수강신청이 막힌다) */
const URGENT: ReadonlySet<PlanProblem['kind']> = new Set(['over-credit-cap', 'over-seasonal-cap', 'source-over-limit']);

/** 과목 카드의 이수구분 짧은 글자(D-015): 전공필수 → 전필. 학점 출처처럼 표에 없는 이름은 그대로 */
export const shortKind = (chip: string): string => ko.roadmapSimple.short[chip] ?? chip;

/** 내가그린학기 과정 이름(규칙 파일) */
const TRACK_NAME: Record<string, string> = Object.fromEntries((sourceRule('my-semester').tracks ?? []).map((t) => [t.id, t.name]));

/** 로드맵 과목 고르기의 한 과목 아래에 붙일 안내: 최근 시간표 미개설, 수업계획서에 적힌 선수과목(권장) */
export function courseOptionHints(o: Pick<CourseOption, 'recentOffering' | 'recommendedBefore'>, cur: Curriculum): string[] {
  return [offeringNote(o.recentOffering), o.recommendedBefore.length > 0 ? ko.prerequisite.recommended(o.recommendedBefore.map((c) => courseName(cur, c))) : null].filter((x): x is string => !!x);
}

/** 그 학기에 계획한 과목(접은 것 제외) */
export function termCourseCodes(roadmap: Pick<Roadmap, 'terms'>, term: number): string[] {
  return (roadmap.terms.find((t) => t.term === term)?.items ?? []).flatMap((i) => (i.kind === 'course' && i.status !== 'dropped' ? [i.code] : []));
}

/** 로드맵 과목을 끌 때 학기 칸의 표시(D-013 L-2). ok 놓을 수 있음 · over 넣으면 학기 한도를 넘음(놓을 수는 있고 점검이 알려 준다) · past 지난 학기(놓을 수 없음) · same 지금 있는 칸 */
export type DropHint = 'ok' | 'over' | 'past' | 'same';

/** 학기 한도(수강신청 학점)에 들어가는 학점: 정규 학기 과목은 과목 학점, 과목 미정 학점은 그 학점. 여름(상상더학기)·교과 밖 항목·학점 출처 과목은 0 */
export function capCreditsOf(item: PlanItem, cur: Curriculum): number {
  if (item.kind === 'course') return item.source === 'imagine-summer' ? 0 : (cur.catalog.get(item.code)?.credits ?? 0);
  if (item.kind === 'credits') return item.credits;
  return 0;
}

/**
 * 끄는 과목(from 학기, capCredits학점)을 terms의 각 학기 칸에 놓을 때의 표시. 한도는 점검 결과(bar.inCap·bar.cap)를 그대로 쓴다.
 * 점검 결과에 없는 학기(아직 아무것도 없는 칸)는 ok.
 */
export function dropHints(view: Pick<RoadmapViewModel, 'terms'>, terms: readonly number[], current: number, from: number, capCredits: number): Record<number, DropHint> {
  const out: Record<number, DropHint> = {};
  for (const term of terms) {
    const bar = view.terms.find((t) => t.term === term)?.bar;
    out[term] = term === from ? 'same' : term < current ? 'past' : capCredits > 0 && bar && bar.inCap + capCredits > bar.cap ? 'over' : 'ok';
  }
  return out;
}
