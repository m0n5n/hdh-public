// 로그인 전 첫 화면(/, T-2) 값: "이런 걸 대신 해 줘요" 화면 조각 5개, "더 있어요" 기능 목록, 신뢰 숫자.
// 화면 조각은 그림이 아니라 체험 학생 한 명(LANDING_STUDENT)의 실제 계산 결과다. 각 화면이 쓰는 함수를 그대로 부른다:
// ① 자동 배치·② 졸업요건·③ 트랙 바꾸면?은 홈 3문장(summary/compute.ts)·이수 현황 표(status statusTable),
// ④ 놓치면 1년은 졸업 내비(navigate buildNavViewModel)·트랙변경 신청 기간(calendar plannedChangeTodo), ⑤ 상담 준비 카드(consult card.ts → buildCardViewModel).
// 오늘 날짜·학기 정보는 인자로 받는다(같은 입력 → 같은 값). 상대 경로만 쓴다(tests/landing.test.ts가 바로 가져온다).
import { ko, untilText } from '../../content/ko';
import type { Calendar } from '../../lib/calendar';
import { goalCourseCodes } from '../../lib/career/goalCourses';
import { referenceRoadmap } from '../../lib/change';
import { SHARE_SCOPES, makeSnapshot, type ConsultData } from '../../lib/consult';
import { selectBundle, type Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { assess } from '../../lib/engine';
import { termLabel } from '../../lib/engine/graduation';
import { calendarLabel, calendarOf, termBasis, type CalendarTerm, type PlanItem, type Roadmap } from '../../lib/roadmap';
import { plannedChangeTodo } from '../calendar/viewModel';
import { consultCardOf } from '../consult/card';
import { buildCardViewModel, defaultQuestions, questionText, type SignalView } from '../consult/viewModel';
import { defaultBasisMode } from '../status/basis';
import { buildCreditsBoard } from '../status/boardViewModel';
import { statusTable } from '../status/viewModel';
import { planSummaryBase, planSummaryOf } from '../summary/compute';
import { itemNames, type CourseChip } from '../summary/viewModel';

const l = ko.landing;

// 화면 조각을 그리는 체험 학생(LANDING_STUDENT)은 첫 화면 묶음이 바로 쓰므로 ./features.ts에 둔다(AF-1)

// 핵심 기능 5개·더 있어요 목록·기능 수는 첫 화면이 바로 그리는 가벼운 값이라 ./features.ts에 둔다(T-4: 첫 화면 묶음에 계산 모듈을 넣지 않는다)
export { CORE_FEATURES, LANDING_STUDENT, MORE_TOP, featureCount, moreFeatures, moreFolded, type CoreId, type MoreFolded, type MoreGroup } from './features';

export interface LandingInput {
  student: Student;
  /** 체험 모드가 처음 만드는 대표 로드맵(features/demo/data.ts buildInitialRoadmap) */
  stored: Roadmap;
  cur: Curriculum;
  isDept: boolean;
  /** 오늘(YYYY-MM-DD) */
  today: string;
  calendar: Calendar;
  consultData: ConsultData;
  /** 지금 수업 중인 학기(이수 현황 표의 기준). 방학이면 null */
  inSession: CalendarTerm | null;
}

export interface TermPeek {
  title: string;
  names: string[];
  /** 더 있는 과목 수 문장("외 2과목"). 없으면 null */
  more: string | null;
}

export interface LandingFragments {
  /** 조각 위 작은 줄: "체험 학생 송바름 · 3학년 값으로 계산했어요" */
  who: string;
  plan: { when: string; late: string | null; way: string | null; terms: TermPeek[] };
  left: { total: string; rows: { name: string; left: string; done: boolean }[] };
  change: { question: string; answer: string };
  miss: { title: string; rows: { name: string; when: string }[]; more: string | null; deadline: { title: string; dday: string } | null };
  consult: { title: string; basics: { label: string; value: string }[]; signals: SignalView[]; questions: string[] };
  /** 첫 장면의 실제 로드맵(AL-5): 졸업 시기 · 다음 학기 과목(학기 줄은 corridor와 같은 값). 날짜와 상관없는 값만이라 빌드 때 센다(hero.server.ts) */
  hero: {
    when: string;
    /** 다음 학기(홈 "다음 학기 과목"의 첫 학기와 같은 칸): 제목 · "다음 학기 6과목 · 18학점" · 과목 */
    next: string | null;
    nextTitle: string | null;
    courses: CourseChip[];
    /** AE-3 미리보기 카드의 작은 선 그래프: 학기 복도 학기마다 쌓인 학점(기준 계획 그대로)과 졸업 학점(학교 공통 요건) */
    curve: { points: number[]; goal: number };
  };
  /** 학기 복도(AD-1): 기준 계획의 학기마다 대표 과목 1~2개와 과목 수·학점. 맨 끝은 졸업 문 */
  corridor: { terms: CorridorTerm[]; door: string };
}

export interface CorridorTerm {
  term: number;
  /** "1-1" */
  short: string;
  /** "1학년 1학기(2021-1)" */
  title: string;
  state: 'done' | 'now' | 'plan';
  /** 대표 과목(앞에서 2개까지) */
  names: string[];
  /** 그 학기 과목 수(뺀 과목 제외 전 칸 그대로)와 학점 */
  courses: number;
  credits: number;
  /** 카드를 앞으로 꺼내면 보이는 한 줄: "6과목 · 18학점" */
  detail: string;
}

/** 복도 카드에 보이는 대표 과목 수 */
export const CORRIDOR_NAMES = 1;

const creditsOf = (cur: Curriculum, items: readonly PlanItem[]): number =>
  items.reduce((a, i) => a + (i.kind === 'course' ? (i.status === 'dropped' ? 0 : (cur.catalog.get(i.code)?.credits ?? 0)) : i.kind === 'credits' || i.kind === 'custom' ? i.credits : 0), 0);

/** 기준 계획의 학기들 → 복도에 걸 카드(대표 과목 2개까지). 과목이 없는 학기는 뺀다 */
export function corridorTerms(student: Student, roadmap: Pick<Roadmap, 'terms'>, cur: Curriculum, attending: number | null): CorridorTerm[] {
  return [...roadmap.terms]
    .sort((a, b) => a.term - b.term)
    .flatMap((t): CorridorTerm[] => {
      const names = itemNames(cur, t.items);
      if (names.length === 0) return [];
      const state: CorridorTerm['state'] = t.term <= student.completedTerms ? 'done' : t.term === attending ? 'now' : 'plan';
      const short = t.term > 8 ? ko.autoPlan.extraTerm : `${Math.ceil(t.term / 2)}-${t.term % 2 === 1 ? 1 : 2}`;
      const credits = creditsOf(cur, t.items);
      return [
        {
          term: t.term,
          short,
          title: ko.autoPlan.termTitle(t.term > 8 ? ko.autoPlan.extraTerm : termLabel(t.term), calendarLabel(calendarOf(student, t.term))),
          state,
          names: names.slice(0, CORRIDOR_NAMES),
          courses: names.length,
          credits,
          detail: l.corridor.detail(names.length, credits),
        },
      ];
    });
}

/** 첫 장면이 빌드 때 받아 그리는 값: 누구 · 졸업 시기 · 학기 줄 · 다음 학기 과목 */
export type HeroRoadmap = Pick<LandingFragments, 'who' | 'hero'> & { terms: Pick<CorridorTerm, 'term' | 'short' | 'title' | 'state' | 'credits' | 'courses'>[] };

export const heroRoadmapOf = (v: LandingFragments): HeroRoadmap => ({
  who: v.who,
  hero: v.hero,
  terms: v.corridor.terms.map(({ term, short, title, state, credits, courses }) => ({ term, short, title, state, credits, courses })),
});

/** 학기 과목 목록을 조각 크기로(앞 3개 + "외 n과목") */
export function peekTerm(t: { title: string; names: readonly string[] }, max = 3): TermPeek {
  const rest = t.names.length - max;
  return { title: t.title, names: t.names.slice(0, max), more: rest > 0 ? l.more(rest) : null };
}

/** 학기 복도 학기마다 쌓인 학점(앞에서부터 더한 값). 첫 장면 카드의 작은 선 그래프에 쓴다 */
export function heroCurve(terms: readonly Pick<CorridorTerm, 'credits'>[], goal: number): { points: number[]; goal: number } {
  let sum = 0;
  return { points: terms.map((t) => (sum += t.credits)), goal };
}

const dayGap = (a: string, b: string) => {
  const t = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  return Math.round((t(b) - t(a)) / 86_400_000);
};

export function buildLandingFragments(input: LandingInput, gradeLabel: string): LandingFragments {
  const { student, stored, cur, isDept, today } = input;
  const reference = referenceRoadmap(student, stored, cur, ko.autoPlan.customName, goalCourseCodes(student, stored, cur));
  const representative = reference.roadmap;
  const sumInput = { student, representative, reference, isDept, cur };
  const base = planSummaryBase(sumInput);
  const summary = planSummaryOf(sumInput, base);
  const answer = (id: string) => summary.answers.find((a) => a.id === id)!;

  // ② 졸업요건: 이수 현황 표(성적 나온 것 기준)와 같은 줄
  // 기준은 이수 현황·졸업요건의 기본값(Y-1: 지금 다니는 학기가 있으면 이번 학기 포함)
  const board = buildCreditsBoard(student, representative, cur, defaultBasisMode(termBasis(student, representative, input.inSession).current ? ['now', 'current', 'plan'] : ['now', 'plan']), undefined, input.inSession);
  const rows = statusTable(board).map((r) => ({ name: r.name, left: r.left, done: r.done }));

  // ④ 놓치면 1년 밀리는 과목(졸업 내비) + 가장 가까운 신청 마감
  const oneYear = base.navVm.rows.filter((r) => r.chips.some((c) => c.kind === 'one-year'));
  const todo = plannedChangeTodo(student, cur, input.calendar, today);

  // 첫 장면 카드: 다음 학기(홈 "다음 학기에 들을 과목"의 첫 학기와 같은 칸)
  const nextTerm = summary.terms[0] ? (representative.terms.find((t) => t.term === summary.terms[0].term) ?? null) : null;

  const corridor = corridorTerms(student, representative, cur, base.regular.attending);

  // ⑤ 상담 준비 카드: 상담 준비 화면과 같은 카드(범위 전부), 질문은 기본 질문
  const card = consultCardOf({ student, assessment: assess(student, cur), representative, cur });
  const vm = buildCardViewModel(cur, input.consultData, makeSnapshot(card, { id: 'landing', now: 0, days: 1, scopes: SHARE_SCOPES, questions: [] }));
  const questions = defaultQuestions(card.signals).map((q) => questionText(cur, q, card.signals)).filter(Boolean);

  return {
    who: l.who(student.name, gradeLabel),
    plan: { when: summary.when.text, late: summary.when.late, way: summary.when.way, terms: summary.terms.slice(0, 2).map((t) => peekTerm(t)) },
    left: { total: summary.totalLine ?? '', rows: rows.slice(0, 5) },
    change: { question: answer('change').question, answer: answer('change').answer },
    miss: {
      title: base.navVm.band.oneYear,
      rows: oneYear.slice(0, 3).map((r) => ({ name: r.name, when: r.plannedText })),
      more: oneYear.length > 3 ? l.more(oneYear.length - 3) : null,
      deadline: todo ? { title: todo.title, dday: untilText(dayGap(today, todo.start), dayGap(today, todo.due)) } : null,
    },
    consult: { title: ko.consult.cardTitle, basics: vm.basics, signals: vm.signals.slice(0, 2), questions: questions.slice(0, 2) },
    hero: {
      when: l.heroCard.when(summary.when.degree),
      next: nextTerm ? l.heroCard.next(itemNames(cur, nextTerm.items).length, creditsOf(cur, nextTerm.items)) : null,
      nextTitle: summary.terms[0]?.title ?? null,
      courses: summary.terms[0]?.courses ?? [],
      curve: heroCurve(corridor, selectBundle(cur, student).common.totalCredits),
    },
    corridor: { terms: corridor, door: l.corridor.door(summary.when.degree) },
  };
}
