// 학기 중 점검(RM-3): 지도의 "지금 여기" 학기를 누르면 먼저 나오는 이번 학기 점검과, 지난 학기의 "계획과 달라진 점" 한 줄.
// 계획한 과목·비교과·할 일 가운데 한 것 / 하는 중 / 아직인 것, 달성률, 이번 학기에 못 하면 뒤로 밀리는 것(졸업 내비 결과).
// 이수 여부는 성적(이수 내역), 수강 중·신청함·마침은 로드맵 항목의 상태를 그대로 읽는다. 계산은 하지 않고 나눠 담아 문장만 만든다.
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import type { CriticalPath, PlanItem, Roadmap } from '../../lib/roadmap';
import { courseLabel, courseName } from '../names';

const q = ko.roadmapTerm;

export type TermItemState = 'done' | 'doing' | 'todo';
export interface TermCheckGroup {
  id: TermItemState;
  label: string;
  items: { key: string; name: string; kind: string }[];
}

export interface TermCheckView {
  /** "이번 학기 계획 9개 가운데 2개를 마쳤고 7개를 하는 중이에요" */
  lead: string;
  /**
   * text: 학기 중(하는 중인 것이 하나라도 있음)에는 상태 개수("하는 중 8"), 다 끝난 뒤(하는 중 0 = 성적 반영 뒤)에만 "달성률 n%"(AC-1).
   * 학기 중에는 다 "하는 중"이라 달성률이 늘 0%로 보여 잘못한 것처럼 읽혔다. final이 false면 화면은 막대도 그리지 않는다
   */
  rate: { done: number; doing: number; todo: number; total: number; percent: number; text: string; final: boolean };
  groups: TermCheckGroup[];
  /** 이번 학기에 못 하면 뒤로 밀리는 것(문장) */
  slips: string[];
}

const live = (i: PlanItem) => i.kind === 'credits' || i.status !== 'dropped';
const nameOf = (i: PlanItem, cur: Curriculum): string => (i.kind === 'course' ? courseLabel(cur, i.code) : i.kind === 'credits' ? (i.label ?? q.credits(i.credits)) : i.name);
const KIND: Record<PlanItem['kind'], string> = { course: '교과', credits: '교과', custom: '교과', activity: '비교과', program: '학사제도', external: '교외활동', overseas: '해외' };

/** 항목의 지금 상태: 과목은 성적이 있으면 한 것·수강 중이면 하는 중, 그 밖은 마침·신청함 */
export function itemState(i: PlanItem, passed: ReadonlySet<string>): TermItemState {
  if (i.kind === 'course') return passed.has(i.code) ? 'done' : i.status === 'enrolled' ? 'doing' : 'todo';
  if (i.kind === 'credits') return 'todo';
  return i.status === 'done' ? 'done' : i.status === 'enrolled' ? 'doing' : 'todo';
}

/** 이번 학기 점검. term은 지금 학기(마친 학기 + 1) */
export function buildTermCheck(input: { student: Pick<Student, 'completedTerms'>; roadmap: Pick<Roadmap, 'terms'>; cur: Curriculum; path: CriticalPath | null; /** 이수한 과목(lib/engine passedCodes) */ passed: ReadonlySet<string> }): TermCheckView {
  const { student, roadmap, cur, path, passed } = input;
  const term = student.completedTerms + 1;
  const items = (roadmap.terms.find((t) => t.term === term)?.items ?? []).filter(live);
  const groups: TermCheckGroup[] = (['done', 'doing', 'todo'] as const).map((id) => ({
    id,
    label: q.state[id],
    items: items.flatMap((i, n) => (itemState(i, passed) === id ? [{ key: `${id}:${n}`, name: nameOf(i, cur), kind: KIND[i.kind] }] : [])),
  }));
  const done = groups[0].items.length;
  const doing = groups[1].items.length;
  const total = items.length;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  // 이번 학기에 못 하면 뒤로 밀리는 것: 이번 학기에 넣은 꼭 들어야 하는 과목 가운데 여유가 없는 것, 넣지 않았지만 이번 학기가 마지막 기회인 것
  const slips = (path?.nodes ?? [])
    .filter((n) => (n.planned === term && n.slack !== null && n.slack <= 0) || (n.planned === null && path?.mustNow.includes(n.id)))
    .map((n) => (n.oneYear ? q.slipYear(courseName(cur, n.code)) : q.slip(courseName(cur, n.code))));
  const todo = groups[2].items.length;
  const final = total > 0 && doing === 0;
  return { lead: total === 0 ? q.empty : q.lead(total, done, doing), rate: { done, doing, todo, total, percent, text: final ? q.rate(percent) : q.counts(done, doing, todo), final }, groups, slips };
}

export interface TermRecordView {
  /** "계획한 6과목 가운데 5과목을 마쳤어요" 또는 "계획대로 6과목을 마쳤어요" */
  text: string;
  /** 계획과 달라진 점(못 들은 과목 이름). 없으면 빈 배열 */
  missed: string[];
  same: boolean;
}

/** 지난 학기가 "마침"으로 바뀐 뒤 남기는 한 줄: 계획한 과목 가운데 마친 것과 못 들은 것. 계획이 없던 학기는 null */
export function termRecord(passed: ReadonlySet<string>, roadmap: Pick<Roadmap, 'terms'>, cur: Curriculum, term: number): TermRecordView | null {
  const courses = (roadmap.terms.find((t) => t.term === term)?.items ?? []).flatMap((i) => (i.kind === 'course' && i.status !== 'dropped' ? [i.code] : []));
  if (courses.length === 0) return null;
  const missed = courses.filter((c) => !passed.has(c)).map((c) => courseName(cur, c));
  const done = courses.length - missed.length;
  return { text: missed.length === 0 ? q.recordSame(done) : q.recordDiff(courses.length, done, missed), missed, same: missed.length === 0 };
}
