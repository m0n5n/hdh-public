// K-MOOC·외부 강좌 빠른 입력(Y-1): 과목 이름, 이수 시간(또는 인정 학점), 학기만 받아 직접 입력 과목(K-1)으로 넣고 결과를 한 줄로.
// 규칙은 K-1 그대로다(lib/roadmap/credit-sources newKmoocItem: 이수 시간 → 학점, P/F 평점 제외, 자율교양으로만 인정, 전공 불가.
// 한도는 로드맵 점검 checkRoadmap의 source-over-limit: 과목당·학기당·재학 중). 여기서는 넣기 전·후를 같은 함수로 세어 비교만 한다.
// 졸업 시기는 기준 계획(lib/change referenceRoadmap) → 졸업 내비(criticalPath). 상대 경로만 쓴다(테스트가 바로 가져온다).
import { ko } from '../../content/ko';
import { goalCourseCodes } from '../../lib/career/goalCourses';
import { referenceRoadmap, type AutoLabels } from '../../lib/change';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { kmoocCreditsFor } from '../../lib/engine/credit-sources';
import { checkRoadmap, criticalPath, kmoocCountsIn, kmoocEstimate, kmoocStepOf, newKmoocItem, type CalendarTerm, type KmoocStep, type PlanItem, type Roadmap } from '../../lib/roadmap';
import { basisAssessment } from '../status/basis';
import { kmoocItemView } from './kmoocView';
import { sourceProblemText } from './viewModel';

const q = ko.quickKmooc;

export interface QuickKmoocInput {
  name: string;
  /** 이수 시간(시간 단위, 학습인정시간). 인정 학점을 알면 비워 둔다 */
  hours?: number;
  /** 인정 학점(알 때). 주면 이수 시간보다 먼저 쓴다 */
  credits?: number;
  /** 넣을 학기 순번(기본: 이번 학기) */
  term: number;
  /** 진행 단계(AF-5). 기본: 이번 학기면 이수증, 뒤 학기면 신청 */
  step?: KmoocStep;
}

/** 이수 시간(시간) → 인정 학점(K-1 표: 15시간 1학점 · 30시간 2학점 · 45시간 3학점, 모자라면 0) */
export const kmoocCreditsOfHours = (hours: number): number => kmoocCreditsFor({ studyHours: hours });

/** 입력 → 로드맵에 넣을 직접 입력 과목. 이번 학기에 넣으면 수강 중, 뒤 학기면 계획 */
export function quickKmoocItem(roadmap: Pick<Roadmap, 'terms'>, student: Pick<Student, 'completedTerms'>, input: QuickKmoocInput): Extract<PlanItem, { kind: 'custom' }> {
  const item = newKmoocItem(roadmap, input.term, { name: input.name.trim() || q.defaultName, ...(input.credits !== undefined ? { credits: input.credits } : {}), ...(input.hours !== undefined ? { studyHours: input.hours } : {}) });
  const now = input.term === student.completedTerms + 1;
  // 빠른 입력은 이수 시간을 아는 학생이 쓴다: 이번 학기 칸은 이수증을 받은 단계로 본다(이번 학기 포함 기준에 잡힘, AF-5 내가 정한 것). 뒤 학기는 신청
  const step = input.step ?? (now ? 'certified' : undefined);
  return { ...item, status: now ? 'enrolled' : 'planned', ...(step ? { kmoocStep: step } : {}) };
}

/** 로드맵에 항목을 더한다(원본은 바꾸지 않는다) */
export function withQuickKmooc(roadmap: Roadmap, term: number, item: PlanItem): Roadmap {
  return roadmap.terms.some((t) => t.term === term)
    ? { ...roadmap, terms: roadmap.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, item] } : t)) }
    : { ...roadmap, terms: [...roadmap.terms, { term, items: [item] }].sort((a, b) => a.term - b.term) };
}

/** 직접 입력 과목을 지운다 */
export function withoutCustom(roadmap: Roadmap, id: string): Roadmap {
  return { ...roadmap, terms: roadmap.terms.map((t) => ({ ...t, items: t.items.filter((i) => !(i.kind === 'custom' && i.id === id)) })) };
}

export interface QuickKmoocResult {
  item: Extract<PlanItem, { kind: 'custom' }>;
  roadmap: Roadmap;
  /** 인정 학점(0이면 심의 전: 계산에 넣지 않는다) */
  credits: number;
  remaining: { before: number; after: number };
  /** 졸업 학기 순번(기준 계획) */
  graduation: { before: number; after: number; degree: string };
  /** 한도 초과 등 K-MOOC 문제(그 자리에서 알린다) */
  problems: string[];
  /** 결과 한 줄: "K-MOOC 1학점을 넣으면 남은 학점 63 → 62, 졸업은 2029년 2월 그대로예요" */
  line: string;
  /** 규정 해석이 필요한 값 표시 */
  note: string;
}

/**
 * 넣기 전·후 비교. 남은 학점은 졸업요건 화면의 기본 기준("이번 학기 포함")으로, 졸업 시기는 기준 계획으로 센다.
 * 같은 입력에는 같은 결과(오늘 날짜가 필요한 값은 inSession으로 받는다)
 */
export function quickKmoocResult(student: Student, roadmap: Roadmap, cur: Curriculum, input: QuickKmoocInput, opts: { inSession?: CalendarTerm | null; labels?: AutoLabels } = {}): QuickKmoocResult {
  const item = quickKmoocItem(roadmap, student, input);
  const next = withQuickKmooc(roadmap, input.term, item);
  const inSession = opts.inSession ?? null;
  // 이번 학기의 이수증 · 심의 중 · 인정 칸만 "이번 학기 포함"에 잡힌다(AF-5). 그 밖(수강 중 · 신청 · 뒤 학기)은 로드맵대로 기준으로 비교한다
  const mode = input.term === student.completedTerms + 1 && kmoocCountsIn(kmoocStepOf(item), 'current') ? 'current' : 'plan';
  const before = basisAssessment(student, roadmap, cur, mode, inSession).assessment.report.remaining.credits;
  const after = basisAssessment(student, next, cur, mode, inSession).assessment.report.remaining.credits;
  const gradOf = (r: Roadmap) => criticalPath(student, referenceRoadmap(student, r, cur, opts.labels, goalCourseCodes(student, r, cur)).roadmap, cur).graduation;
  const g0 = gradOf(roadmap);
  const g1 = gradOf(next);
  const degree = ko.nav.degree(g1.degree.year, g1.degree.month);
  const problems = checkRoadmap(student, next, cur)
    .problems.flatMap((p) => (p.kind === 'source-over-limit' && p.source === 'kmooc' ? [sourceProblemText(p)] : []))
    .filter((t, i, all) => all.indexOf(t) === i);
  const earlier = g0.term - g1.term;
  const credits = kmoocEstimate(item).credits;
  const line =
    credits === 0
      ? q.result.pending(degree)
      : earlier > 0
        ? q.result.earlier(credits, before, after, earlier, degree)
        : before === after
          ? q.result.unchanged(credits, before, degree)
          : q.result.same(credits, before, after, degree);
  return { item, roadmap: next, credits, remaining: { before, after }, graduation: { before: g0.term, after: g1.term, degree }, problems, line, note: q.note };
}

/** 로드맵에 있는 K-MOOC 직접 입력 과목(지울 수 있게 목록으로) */
export function kmoocItems(roadmap: Pick<Roadmap, 'terms'>): { id: string; term: number; text: string }[] {
  return roadmap.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'custom' && i.source === 'kmooc' ? [{ id: i.id, term: t.term, text: q.listed(i.name, kmoocItemView(i).right) }] : [])));
}
