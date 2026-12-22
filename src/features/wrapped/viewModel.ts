// 한성 Wrapped(학기 결산) 화면 값. 숫자는 lib/roadmap/wrapped.ts(학기 결산), critical-path(졸업 내비), 빙고판 화면 값, 할 일·학사일정에서 받아
// 카드 문장만 만든다. 공유 이미지에 들어갈 값(share)은 이름·학번·평점 없이 카드 문장만 담는다.
import { ko } from '../../content/ko';
import { alertsFor, dayDiff, INFO_KINDS, type Calendar } from '../../lib/calendar';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import type { CourseStyles } from '../../lib/curriculum/style';
import { loadCourseStyles } from '../../lib/curriculum/style-data';
import { assess } from '../../lib/engine';
import { loadExCatalog, loadSessions, talentProgress, weightsOf, type ExCatalog } from '../../lib/extracurricular';
import { calendarOf, criticalPath, recordedTermNumbers, studentThrough, termWrapped, WRAPPED_STYLE_TAGS, type Roadmap } from '../../lib/roadmap';
import { buildBingoViewModel } from '../bingo/viewModel';
import { calendarProfile } from '../calendar/viewModel';
import { degreeText } from '../navigate/viewModel';
import { gpaText } from '../gpa';

const w = ko.wrapped;
const c = w.card;

export type WrappedCardId = 'term' | 'competency' | 'style' | 'points' | 'bingo' | 'nav' | 'todo';

/** 공유 이미지 한 칸: 카드 제목, 큰 줄, 작은 줄들. 이름·학번·평점은 넣지 않는다 */
export interface ShareCard {
  id: WrappedCardId;
  title: string;
  headline: string;
  lines: string[];
}

export interface WrappedBar {
  id: string;
  label: string;
  value: number;
  max: number;
  text: string;
}

export interface WrappedCard extends ShareCard {
  /** 올라가는 숫자(없으면 null) */
  count: { value: number; unit: string } | null;
  bars: WrappedBar[];
  /** 작은 안내(이미지에 넣지 않음) */
  notes: string[];
}

export interface WrappedViewModel {
  empty: string | null;
  term: number | null;
  termLabel: string;
  terms: { term: number; label: string }[];
  /** 지금 학기 성적이 아직 없어 지난 학기를 보여 줄 때 안내 */
  pending: string | null;
  cards: WrappedCard[];
  /** 학생이 켰을 때만(이 화면에만). 이미지에는 넣지 않는다 */
  gpa: string | null;
  basis: string;
}

export interface WrappedInput {
  student: Student;
  roadmap: Roadmap;
  cur: Curriculum;
  today: string;
  cal: Calendar;
  /** 결산할 학기 순번(없으면 성적이 있는 마지막 학기) */
  term?: number;
  showGpa?: boolean;
  /** 할 일(상담에서 정한 것 먼저, 그다음 지금 할 일) */
  todos: { title: string }[];
  styles?: CourseStyles;
  catalog?: ExCatalog;
}

const termName = (t: { year: number; semester: 1 | 2 }) => `${t.year}-${t.semester}학기`;
const dotted = (d: string) => d.replaceAll('-', '.');

/** 학기가 끝나는 때: 학사일정의 종강 날부터 days일 동안. 종강 일정이 없으면 닫힘 */
export function wrappedSeason(cal: Calendar, today: string, days = 14): { open: boolean; endDate: string | null } {
  const end = cal.events
    .filter((e) => e.name === '종강')
    .map((e) => e.end)
    .filter((d) => {
      const n = dayDiff(d, today);
      return n >= 0 && n <= days;
    })
    .sort()
    .at(-1);
  return { open: !!end, endDate: end ?? null };
}

/** 종강한 달력 학기(종강 날짜가 있는 학기). 3~8월 종강은 1학기, 9~2월은 2학기 */
export const seasonTermLabel = (endDate: string): string => {
  const [y, m] = endDate.split('-').map(Number);
  return m >= 3 && m <= 8 ? `${y}-1학기` : m >= 9 ? `${y}-2학기` : `${y - 1}-2학기`;
};

export function buildWrappedViewModel(input: WrappedInput): WrappedViewModel {
  const { student, roadmap, cur, today, cal } = input;
  const styles = input.styles ?? loadCourseStyles();
  const catalog = input.catalog ?? loadExCatalog();
  const report = assess(student, cur).report;
  const basis = w.basis;
  const recorded = recordedTermNumbers(student);
  const terms = recorded.map((t) => ({ term: t, label: termName(calendarOf(student, t)) }));
  if (recorded.length === 0) return { empty: w.empty, term: null, termLabel: '', terms, pending: null, cards: [], gpa: null, basis };
  const term = input.term !== undefined && recorded.includes(input.term) ? input.term : recorded[recorded.length - 1];
  const tw = termWrapped(student, roadmap, cur, term, styles)!;
  const label = termName(tw.calendar);
  const season = wrappedSeason(cal, today);
  const nowLabel = termName(calendarOf(student, student.completedTerms + 1));
  const pending = season.open && season.endDate && seasonTermLabel(season.endDate) === nowLabel && input.term === undefined ? w.pendingNow(nowLabel, label) : null;
  const compName = (id: string) => catalog.competencies.find((x) => x.id === id)?.name ?? id;

  // 1. 이번 학기
  const termCard: WrappedCard = {
    id: 'term',
    title: c.term.title,
    headline: c.term.courses(tw.codes.length, tw.credits),
    lines: [c.term.progress(tw.before.percent, tw.after.percent), c.term.credits(tw.before.earned, tw.after.earned, tw.after.required)],
    count: { value: tw.credits, unit: '학점' },
    bars: [
      { id: 'before', label: '학기 전', value: tw.before.percent, max: 100, text: `${tw.before.percent}%` },
      { id: 'after', label: '학기 후', value: tw.after.percent, max: 100, text: `${tw.after.percent}%` },
    ],
    notes: [],
  };

  // 2. 역량: 교과(이번 학기 과목)와 비교과(이번 학기에 마친 것, 없으면 지금까지)를 따로
  const sessions = loadSessions();
  const termExtra: Record<string, number> = {};
  for (const id of tw.activityIds) {
    const p = catalog.byId.get(id);
    const done = roadmap.terms.find((t) => t.term === term)?.items.find((i) => i.kind === 'activity' && i.programId === id);
    if (!p || !done || done.kind !== 'activity') continue;
    for (const [k, v] of Object.entries(weightsOf(p, sessions))) termExtra[k] = (termExtra[k] ?? 0) + (done.points * v) / 100;
  }
  const extraSource = Object.keys(termExtra).length > 0 ? termExtra : (student.competencyPoints ?? null);
  const extraTop = extraSource
    ? catalog.competencies.map((x, i) => ({ id: x.id, v: extraSource[x.id] ?? 0, i })).sort((a, b) => b.v - a.v || a.i - b.i)[0]
    : null;
  const courseTop = tw.topCourseCompetency;
  const compCard: WrappedCard = {
    id: 'competency',
    title: c.competency.title,
    headline: courseTop ? compName(courseTop) : c.competency.courseNone,
    lines: [
      courseTop ? c.competency.course(compName(courseTop)) : c.competency.courseNone,
      extraTop && extraTop.v > 0 ? c.competency.extra(compName(extraTop.id)) : c.competency.extraNone,
    ],
    count: null,
    bars: tw.courseCompetency.coveredCourses > 0
      ? catalog.competencies.map((x) => {
          const v = tw.courseCompetency.byId[x.id as keyof typeof tw.courseCompetency.byId] ?? 0;
          return { id: x.id, label: x.name, value: v, max: 100, text: `${Math.round(v)}%` };
        })
      : [],
    notes: [c.competency.courseSub, Object.keys(termExtra).length > 0 ? c.competency.extraTerm : c.competency.extraAll, c.competency.apart],
  };

  // 3. 수업 스타일
  const st = tw.style;
  const styleLines = WRAPPED_STYLE_TAGS.filter((t) => st.counts[t] > 0).map((t) => c.style.n(c.style.count[t], st.counts[t]));
  const styleCard: WrappedCard = {
    id: 'style',
    title: c.style.title,
    headline: c.style.mood[st.mood],
    lines: styleLines,
    count: null,
    bars: [],
    notes: [c.style.covered(st.covered, st.total)],
  };

  // 4. 비교과
  const ex = report.extracurricular;
  const talent = talentProgress(student, catalog);
  const pointsCard: WrappedCard = {
    id: 'points',
    title: c.points.title,
    headline: tw.activityPoints !== null ? c.points.term(tw.activityPoints) : c.points.total(ex.earned, ex.target),
    lines: [
      ...(tw.activityPoints !== null ? [c.points.total(ex.earned, ex.target)] : [c.points.termNone]),
      ex.earned >= ex.target ? c.points.done : c.points.left(Math.max(0, ex.target - ex.earned)),
      ...(talent.length > 0 ? [c.points.talent(talent.filter((a) => a.done).length, talent.length)] : []),
    ],
    count: { value: tw.activityPoints ?? ex.earned, unit: '포인트' },
    bars: [{ id: 'points', label: c.points.title, value: Math.min(ex.earned, ex.target), max: ex.target, text: `${ex.earned} / ${ex.target}` }],
    notes: [],
  };

  // 5. 교양 빙고: 이번 학기 성적으로 새로 찬 칸
  const before = buildBingoViewModel({ student: studentThrough(student, term - 1), roadmap, cur });
  const after = buildBingoViewModel({ student: studentThrough(student, term), roadmap, cur });
  const bingoCard: WrappedCard | null = after
    ? (() => {
        const was = new Set((before?.cells ?? []).filter((x) => x.state === 'done').map((x) => x.id));
        const filled = after.cells.filter((x) => x.state === 'done' && !was.has(x.id) && x.kind !== 'blank');
        return {
          id: 'bingo' as const,
          title: c.bingo.title,
          headline: filled.length > 0 ? c.bingo.filled(filled.length) : c.bingo.none,
          lines: [...filled.map((x) => x.title), c.bingo.lines(after.lines.filter((l) => l.done).length, after.lines.length)],
          count: filled.length > 0 ? { value: filled.length, unit: '칸' } : null,
          bars: [],
          notes: [],
        };
      })()
    : null;

  // 6. 졸업 내비: 지금 로드맵 기준(다음 학기)
  const nav = criticalPath(student, roadmap, cur);
  const next = student.completedTerms + 1;
  const oneYear = nav.nodes.filter((n) => n.oneYear && n.effective === next).map((n) => n.group ?? cur.catalog.get(n.code)?.name ?? n.code);
  const navCard: WrappedCard = {
    id: 'nav',
    title: c.nav.title,
    headline: c.nav.degree(degreeText(nav.graduation)),
    lines: [oneYear.length > 0 ? c.nav.oneYear(oneYear) : c.nav.oneYearNone],
    count: null,
    bars: [],
    notes: [],
  };

  // 7. 다음 학기 할 일: 상담에서 정한 것 → 학사일정 마감 → 지금 할 일(3개)
  const deadlines = alertsFor(cal, calendarProfile(student, cur), today)
    .filter((a) => !INFO_KINDS.has(a.kind) && a.term === next)
    .slice(0, 2)
    .map((a) => ({ title: c.todo.deadline(a.name, dotted(a.end)) }));
  const [firstTodo, ...restTodos] = input.todos;
  const todoList = [...(firstTodo ? [firstTodo] : []), ...deadlines, ...restTodos].slice(0, 3).map((t) => t.title);
  const todoCard: WrappedCard = {
    id: 'todo',
    title: c.todo.title,
    headline: todoList[0] ?? c.todo.empty,
    lines: todoList.slice(1),
    count: null,
    bars: [],
    notes: [],
  };

  const gpaValue = input.showGpa ? assess(studentThrough(student, term), cur).report.gpaExact : null;
  return {
    empty: null,
    term,
    termLabel: label,
    terms,
    pending,
    cards: [termCard, compCard, styleCard, pointsCard, ...(bingoCard ? [bingoCard] : []), navCard, todoCard],
    gpa: input.showGpa ? (gpaValue !== null ? w.gpa.value(gpaText(gpaValue)) : w.gpa.none) : null,
    basis,
  };
}

/** 공유 이미지에 넣을 값: 고른 카드의 제목·큰 줄·작은 줄만(이름·학번·평점 없음) */
export function shareCards(vm: WrappedViewModel, ids: readonly WrappedCardId[]): ShareCard[] {
  return vm.cards.filter((x) => ids.includes(x.id)).map(({ id, title, headline, lines }) => ({ id, title, headline, lines: [...lines] }));
}
