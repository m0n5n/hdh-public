// 넣을 과목(AO-1): 졸업까지 더 필요한 과목을 추천 학기마다 묶은 목록. 고르는 일은 lib/change restItems(자동 배치와 같은 계산)가 하고, 여기서는 이름과 한 줄만 붙인다.
import { build } from '../../content/build';
import { ko } from '../../content/ko';
import { addRest, restItems, type RestItem } from '../../lib/change';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { NORMAL_TERMS, termLabel } from '../../lib/engine';
import { shiftOpen, type ProfessorFile } from '../../lib/timetable/professors';
import { teacherView } from './teachers';
import { inSession, semesterOf, type Roadmap, type RoadmapCheck } from '../../lib/roadmap';
import { courseName } from '../names';
import { buildMove, type MoveChoice } from './board';

const t = build.tray;

export interface TrayItem {
  key: string;
  name: string;
  /** "전공필수 · 3학점 · 1학기에만 열려요" */
  line: string;
  /** 전공기초 · 전공필수 */
  required: boolean;
  /** 이름 앞에 진하게 적을 이수구분(전공기초 · 전공필수 · 전공선택). 교양 · 일반선택 · 학점 칸은 null */
  kind: string | null;
  goal: boolean;
  /** 담당 교수("이대연 교수님"). 시간표에 없으면 null */
  teacher: string | null;
  /** 과목은 나중에 고르는 학점 칸 */
  slot: boolean;
  /** 막대 · 보드와 같은 자리 색 */
  need: string;
  rest: RestItem;
}
export interface TrayTerm {
  term: number;
  label: string;
  items: TrayItem[];
}
export interface TrayView {
  terms: TrayTerm[];
  /** 더 넣을 학점 */
  credits: number;
  count: number;
}

interface TrayInput {
  student: Student;
  roadmap: Roadmap;
  cur: Curriculum;
  goalCodes: ReadonlySet<string>;
  /** 담당 교수와 주야. 받기 전이면 null */
  teachers?: ProfessorFile | null;
}

/** 졸업 학점이나 전공이 모자란 로드맵이면 넣을 과목을 보인다. 자동으로 채운 기준 계획(chosen 아님)과 비교과만 모자란 것은 뺀다(고칠 점 한 줄이 알린다) */
export function hasMissing(roadmap: Roadmap, check: RoadmapCheck): boolean {
  const s = check.shortfall;
  return !!roadmap.chosen && !check.combinationError && !!s && (s.credits > 0 || s.units.length > 0 || s.liberal > 0 || s.liberalAreas > 0);
}

/** 세 과목 넘게 모자라거나 통째로 빈 학기가 있으면 아직 짜는 중이다: 졸업 시기 · 고칠 점 대신 짜는 순서를 보인다. 거의 다 짠 계획의 한두 과목은 고칠 점으로 말한다 */
const FEW_CREDITS = 9;
export function isBuilding(student: Pick<Student, 'completedTerms'>, roadmap: Roadmap, check: RoadmapCheck): boolean {
  if (!hasMissing(roadmap, check)) return false;
  const next = student.completedTerms + (inSession(student, roadmap) ? 2 : 1);
  const ahead = Array.from({ length: Math.max(0, NORMAL_TERMS - next + 1) }, (_, k) => next + k);
  const creditsIn = (term: number) => check.terms.find((t) => t.term === term)?.credits ?? 0;
  // 학기가 다 차서 더 놓을 자리가 없으면(트랙을 늦게 바꾼 계획 등) 짜는 중이 아니라 졸업이 늦어지는 계획이다
  const room = ahead.reduce((n, term) => n + Math.max(0, (check.terms.find((t) => t.term === term)?.creditCap ?? 18) - creditsIn(term)), 0);
  const short = check.shortfall!.credits;
  return short > 0 && (ahead.some((term) => creditsIn(term) === 0) || (short > FEW_CREDITS && room > FEW_CREDITS));
}

export function buildTray({ student, roadmap, cur, goalCodes, teachers = null }: TrayInput): TrayView {
  // 내 학적(주간 · 야간)으로 신청할 수 없는 과목은 추천하지 않는다(결정 88)
  const rest = restItems(student, roadmap, cur, { prefer: [...goalCodes], labels: ko.autoPlan.customName }).filter((r) => r.item.kind !== 'course' || shiftOpen(r.item.code, semesterOf(student, r.term), student.shift, teachers));
  const terms: TrayTerm[] = [];
  rest.forEach((r, i) => {
    const item = r.item;
    const required = r.category === '전공기초' || r.category === '전공필수';
    const area = item.area === 'liberal' || item.area === 'free' ? item.area : 'major';
    const offered = item.kind === 'course' ? (cur.catalog.get(item.code)?.offered ?? []) : [];
    const row: TrayItem = {
      key: item.kind === 'course' ? item.code : `slot-${r.term}-${i}`,
      name: item.kind === 'course' ? courseName(cur, item.code) : (item.liberalArea ? t.slotArea(item.liberalArea) : t.slot[area]),
      line: item.kind === 'course' ? t.line(area === 'major' && r.category ? null : (r.category ?? ko.roadmapBoard.need[area === 'major' ? 'free' : area]), r.credits, offered.length === 1 ? offered[0] : null) : t.slotLine(r.credits),
      required,
      kind: item.kind === 'course' && area === 'major' ? r.category : null,
      slot: item.kind === 'credits',
      goal: item.kind === 'course' && goalCodes.has(item.code),
      teacher: item.kind === 'course' ? (teacherView(item.code, semesterOf(student, r.term), student.shift, teachers)?.text ?? null) : null,
      need: area === 'major' ? item.area : area,
      rest: r,
    };
    const at = terms.find((x) => x.term === r.term);
    if (at) at.items.push(row);
    else terms.push({ term: r.term, label: termLabel(r.term), items: [row] });
  });
  // 과목이 먼저, 나중에 고르는 학점 칸은 아래로
  for (const x of terms) x.items.sort((a, b) => Number(a.slot) - Number(b.slot) || Number(b.required) - Number(a.required));
  return { terms, credits: rest.reduce((n, r) => n + r.credits, 0), count: rest.length };
}

/** 목록의 과목을 놓을 수 있는 학기들. 아직 로드맵에 없는 과목이라 0번째 학기에 있는 것처럼 두고 옮기기와 같은 규칙으로 센다 */
export function trayChoices(input: { student: Student; roadmap: Roadmap; cur: Curriculum; check: RoadmapCheck }, r: RestItem): MoveChoice[] {
  return buildMove({ ...input, roadmap: { ...input.roadmap, terms: [{ term: 0, items: [r.item] }, ...withTerms(input.roadmap, [r.term]).terms] } }, 0, 0).choices;
}

/** 추천이 추가 학기(9학기~)까지 가면 그 빈 학기도 있는 것으로 둔다(보드의 빈칸, 놓을 수 있는 학기) */
export function withTerms(roadmap: Roadmap, terms: readonly number[]): Roadmap {
  const more = [...new Set(terms)].filter((n) => !roadmap.terms.some((t) => t.term === n));
  return more.length === 0 ? roadmap : { ...roadmap, terms: [...roadmap.terms, ...more.map((term) => ({ term, items: [] }))].sort((a, b) => a.term - b.term) };
}

/** 누르면 들어갈 학기: 추천 학기, 꽉 찼으면 놓을 수 있는 가장 가까운 학기. 없으면 null */
export function trayTarget(choices: readonly MoveChoice[], want: number): number | null {
  const ok = choices.filter((c) => c.state === 'ok').map((c) => c.term);
  return ok.sort((a, b) => Math.abs(a - want) - Math.abs(b - want) || a - b)[0] ?? null;
}

/** 목록의 과목을 고른 학기에 넣은 새 로드맵 */
export const placeRest = (roadmap: Roadmap, r: RestItem, term: number): Roadmap => addRest(roadmap, [{ ...r, term }]);

