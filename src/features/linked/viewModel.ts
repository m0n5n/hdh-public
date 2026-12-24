// SW연계전공 화면 값: 내 트랙 · 학과와 이어지는 과정만 카드(트랙 조합 · 전공 설계)와 홈 할 일 한 줄로 만든다.
// 겹치는 과목과 신청 기간은 lib/linked가 세고 여기서는 문장을 만든다. 상대 경로만 쓴다(테스트가 바로 가져온다).
import { koLinked } from '../../content/ko-linked';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { applyState, canStart, linkedFor, loadLinked, type LinkedData, type LinkedMatch } from '../../lib/linked';
import type { HomeTodo } from '../home/viewModel';

const t = koLinked;
const DATA = loadLinked();

const day = (ymd: string) => `${Number(ymd.slice(5, 7))}월 ${Number(ymd.slice(8, 10))}일`;

/** 학생의 전공 자리(제1 · 제2트랙 또는 학과 전공 · 제2전공). 부전공은 넣지 않는다 */
export const ownUnits = (s: Pick<Student, 'slots'>): string[] => [s.slots.primary, s.slots.secondary].filter((x): x is string => !!x);

function applyLine(data: LinkedData, today: string): string {
  const { from, to, toHour } = data.apply;
  const state = applyState(data.apply, today).kind;
  return state === 'closed' ? t.closed(day(to)) : state === 'open' ? t.open(day(to), t.hour(toHour)) : t.before(day(from), day(to), t.hour(toHour));
}

/** "비즈니스애널리틱스트랙 과목 17개가 이 과정 과목이에요. 그중 5개를 이미 들었어요" */
const overlapLine = (m: LinkedMatch, cur: Curriculum): string => [t.overlap(cur.units.get(m.unit)?.name ?? m.unit, m.shared.length), t.passed(m.passed.length)].filter(Boolean).join('. ');

export interface LinkedCard {
  id: string;
  name: string;
  /** 이번 신청 학년도에 새로 연 과정이면 "2027학년도 신설" */
  tag: string | null;
  overlap: string;
  apply: string;
  /** SW 전공일 수 있는 트랙이 섞였을 때 먼저 물어보라는 한 줄 */
  ask: string | null;
  details: string[];
  url: string;
}

export interface LinkedInput {
  cur: Curriculum;
  units: readonly string[];
  admissionYear: number;
  /** 들은 과목을 셀 학생. 기록이 없으면 null */
  student: Student | null;
  /** 기준 날짜 YYYY-MM-DD(화면이 넘긴다) */
  today: string;
  /** 트랙 · 학과 → 학부 이름 */
  affiliationOf: (unitId: string) => string | null | undefined;
}

export function buildLinkedCards(input: LinkedInput, data: LinkedData = DATA): LinkedCard[] {
  const { cur, units, today } = input;
  const sw = units.map(input.affiliationOf).find((a) => !!a && data.swAffiliations.includes(a));
  return linkedFor(data, cur, units, input.admissionYear, input.student).map((m) => ({
    id: m.major.id,
    name: t.name(m.major.name),
    tag: m.major.since === data.apply.year ? t.isNew(m.major.since) : null,
    overlap: overlapLine(m, cur),
    apply: applyLine(data, today),
    ask: sw ? t.askSw(sw, data.contact) : null,
    details: [t.need(data.need.credits, data.need.전공기초, data.need.전공필수), t.who(data.minTerms), t.how, t.count, t.checked(day(data.updatedAt))],
    url: data.url,
  }));
}

/** 홈 "지금 할 일"에 더할 한 줄. 신청 기간이고, 내 트랙과 이어지고, 지금 시작할 수 있는 학생에게만(가장 많이 겹치는 과정 하나) */
export function linkedTodo(student: Student, cur: Curriculum, today: string, data: LinkedData = DATA): HomeTodo[] {
  const state = applyState(data.apply, today);
  if (state.kind !== 'open' || !canStart(data, student)) return [];
  const [m] = linkedFor(data, cur, ownUnits(student), student.admissionYear, student);
  if (!m) return [];
  const dept = cur.units.get(student.slots.primary)?.kind === 'department';
  return [{ id: `linked:${m.major.id}`, title: t.todo(m.major.name), reason: `${overlapLine(m, cur)}. ${applyLine(data, today)}`, to: dept ? 'design' : 'explore', urgent: false, daysLeft: state.daysLeft }];
}
