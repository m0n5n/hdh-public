// 교양 빙고판 화면 값. 판정은 엔진(liberalDetailOf → liberalBingo), 계획 반영은 checkRoadmap, 넣을 학기는 earliestTermFor가 하고
// 여기서는 칸·줄 문장과 "이 칸을 채우는 과목" 목록(개설 여부, 그 학기의 영역, 학점, 수업 스타일 칩)을 만든다.
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Area, Student } from '../../lib/curriculum/schema';
import { styleFit, type CourseStyles, type StudyStyle } from '../../lib/curriculum/style';
import { areaAt, assess, hasPassed, liberalBingo, liberalRulesFor, passedCodes, termLabel, type BingoCell, type BingoCellKind, type BingoLineId, type BingoState, type LiberalBingo } from '../../lib/engine';
import { calendarLabel, calendarOf, checkRoadmap, earliestTermFor, isOffered, plannedTerms, recentOfferingOf, semesterOf, withCombination, type Roadmap } from '../../lib/roadmap';
import { offeringNote } from '../courseNotes';
import { styleChips } from '../courseStyle/viewModel';
import { courseName } from '../names';

const b = ko.bingo;

export interface BingoCellView {
  id: string;
  kind: BingoCellKind;
  state: BingoState;
  line: BingoLineId | null;
  /** 칸 제목(묶음·영역 이름, "영역 합계 15학점", "일반교양(자유)" …). 빈칸은 '' */
  title: string;
  /** 휴대폰 칸에 보일 짧은 이름(D-012, 예: "영어 독해·작문"). 자세한 이름은 title */
  short: string;
  /** 칸 아래 한 줄(센 과목, 학점, 면제) */
  sub: string | null;
  stateText: string;
  /** 눌러서 "이 칸을 채우는 과목"을 볼 수 있는 칸(아직 이수하지 않은 요건 칸) */
  pickable: boolean;
  /** 화면 읽기 프로그램용 */
  aria: string;
}

export interface BingoLineView {
  id: BingoLineId;
  label: string;
  done: boolean;
  plannedDone: boolean;
  stateText: string;
  cells: string[];
}

export interface BingoViewModel {
  title: string;
  basis: string;
  headline: string;
  size: number;
  cells: BingoCellView[];
  lines: BingoLineView[];
  /** 다 찬 줄의 칸 id(그 줄만 한 번 옅게 빛난다) */
  bingoCells: string[];
  oneCourse: string;
  caution: string;
  complete: boolean;
  /** 엔진 결과(테스트와 "채우는 과목" 찾기에 쓴다) */
  board: LiberalBingo;
}

export interface BingoInput {
  student: Student;
  roadmap: Roadmap;
  cur: Curriculum;
}

/** 학번에 교양 세부 요건이 없으면 null(화면은 noRules 문장을 보인다) */
export function buildBingoViewModel({ student, roadmap, cur }: BingoInput): BingoViewModel | null {
  const report = assess(student, cur).report;
  const now = report.liberalDetail;
  const rules = cur.commons.find((c) => c.liberalRules?.label === now?.label)?.liberalRules;
  if (!now || !rules) return null;
  const check = checkRoadmap(student, roadmap, cur);
  // 로드맵의 조합이 지금과 다르면 계획을 지금 판에 얹지 않는다(이수 현황판과 같은 기준)
  const same = JSON.stringify(withCombination(student, roadmap).slots) === JSON.stringify(student.slots) && student.program === roadmap.program;
  const after = same ? (check.projected?.report.liberalDetail ?? null) : null;
  const board = liberalBingo(now, after, rules);
  const freeNote = liberalRulesFor(rules, student).rules.freeNote;
  const names = (codes: string[]) => codes.map((c) => courseName(cur, c));

  const cells: BingoCellView[] = board.cells.map((c) => {
    const title = cellTitle(c);
    const sub = cellSub(c, names, freeNote);
    const stateText = c.exempt ? b.exempt : b.state[c.state];
    return {
      id: c.id,
      kind: c.kind,
      state: c.state,
      line: c.line,
      title,
      short: shortTitle(title),
      sub,
      stateText,
      pickable: c.kind !== 'blank' && c.kind !== 'english-exemption' && c.kind !== 'variant' && c.state !== 'done',
      aria: c.kind === 'blank' ? '' : [title, stateText, sub].filter(Boolean).join(', '),
    };
  });
  const lines: BingoLineView[] = board.lines.map((l) => ({
    id: l.id,
    label: l.id === 'areas' ? b.line.areas(l.needAreas ?? 0, board.cells.filter((c) => c.kind === 'area').length) : b.line[l.id],
    done: l.done,
    plannedDone: l.plannedDone,
    stateText: l.done ? b.lineDone : l.plannedDone ? b.linePlanned : b.lineLeft,
    cells: l.cells,
  }));
  const doneLines = lines.filter((l) => l.done).length;
  return {
    title: b.title,
    basis: b.basis(board.label),
    headline: !board.complete && board.plannedComplete ? b.headlinePlanned : b.headline(doneLines, lines.length),
    size: board.size,
    cells,
    lines,
    bingoCells: lines.filter((l) => l.done).flatMap((l) => l.cells),
    oneCourse: b.oneCourse,
    caution: b.caution,
    complete: board.complete,
    board,
  };
}

/** 휴대폰 칸의 짧은 이름: ko.bingo.short의 바꾸기를 차례로 한다(뜻은 그대로, 글자만 줄인다) */
export function shortTitle(title: string): string {
  return b.short.reduce((t, [from, to]) => t.split(from).join(to), title).trim();
}

function cellTitle(c: BingoCell): string {
  switch (c.kind) {
    case 'required':
    case 'area':
      return c.label;
    case 'area-credits':
      return b.cell.areaCredits(c.credits!.required!);
    case 'free':
      return b.cell.free;
    case 'english-exemption':
      return b.cell.englishExemption;
    case 'variant':
      return b.cell.variant(c.label);
    case 'blank':
      return '';
  }
}

function cellSub(c: BingoCell, names: (codes: string[]) => string[], freeNote: string | null): string | null {
  switch (c.kind) {
    case 'required':
      return c.exempt ? null : c.courses.length > 0 ? names(c.courses).join(', ') : null;
    case 'area':
      return c.courses.length > 0 ? names(c.courses).join(', ') : null;
    case 'area-credits':
    case 'free': {
      const cr = c.credits!;
      if (cr.required === null) return b.freeRange(cr.earned, freeNote ?? '');
      return cr.planned > cr.earned && c.state !== 'done' ? `${b.credits(cr.earned, cr.required)} · ${b.creditsPlanned(cr.planned, cr.required)}` : b.credits(cr.earned, cr.required);
    }
    case 'english-exemption':
      return c.state === 'done' ? b.englishDone : b.englishInfo;
    case 'variant':
      return b.variantInfo;
    case 'blank':
      return null;
  }
}

export interface BingoPick {
  code: string;
  name: string;
  credits: number;
  /** "2027-1 열려요" / "2027-1에는 안 열려요(2학기)" */
  offered: string;
  offeredNext: boolean;
  /** 넣을 학기(또는 다음 학기)에 들으면 들어가는 영역 */
  areaText: string | null;
  /** 이 칸과 다른 영역으로 들어가면 안내 */
  areaWarn: string | null;
  recent: string | null;
  chips: { text: string; tone: 'gray' | 'blue' }[];
  /** 로드맵에 넣을 수 있으면 넣을 학기와 버튼 글자 */
  addTo: { term: number; area: Area; label: string; toast: string } | null;
  /** 이미 계획했거나 넣을 학기가 없을 때의 표시 */
  status: string | null;
}

export interface BingoPicks {
  title: string;
  picks: BingoPick[];
  more: string | null;
  empty: string | null;
}

/** 빈칸을 누르면 "이 칸을 채우는 과목". 다음 학기에 열리는 과목을 먼저, 그다음 내 공부 스타일에 맞는 과목 */
export function bingoPicks(cellId: string, vm: BingoViewModel, input: BingoInput & { styles: CourseStyles; studyStyle?: StudyStyle | null; limit?: number }): BingoPicks {
  const { student, roadmap, cur, styles } = input;
  const cell = vm.board.cells.find((c) => c.id === cellId);
  const view = vm.cells.find((c) => c.id === cellId);
  if (!cell || !view) return { title: '', picks: [], more: null, empty: b.pickEmpty };
  const s = withCombination(student, roadmap);
  const passed = passedCodes(cur, s);
  const planned = plannedTerms(student, roadmap);
  const areas = new Set(vm.board.cells.filter((c) => c.kind === 'area').map((c) => c.area!));
  const requiredCodes = new Set(vm.board.cells.filter((c) => c.kind === 'required').flatMap((c) => c.options));
  const open = (code: string) => {
    const c = cur.catalog.get(code);
    return !!c && !c.retired && !hasPassed(cur, passed, code);
  };
  const libs = [...cur.catalog.values()].filter((c) => c.liberalArts && open(c.code));
  const candidates =
    cell.kind === 'required'
      ? cell.options.filter(open)
      : cell.kind === 'area'
        ? libs.filter((c) => c.liberalArea === cell.area).map((c) => c.code)
        : cell.kind === 'area-credits'
          ? libs.filter((c) => !!c.liberalArea && areas.has(c.liberalArea)).map((c) => c.code)
          : cell.kind === 'free'
            ? libs.filter((c) => !(c.liberalArea && areas.has(c.liberalArea)) && !requiredCodes.has(c.code)).map((c) => c.code)
            : [];
  const nextTerm = student.completedTerms + 1;
  const nextSem = semesterOf(student, nextTerm);
  const nextLabel = calendarLabel(calendarOf(student, nextTerm));
  const picks = candidates.map((code): BingoPick & { order: number[] } => {
    const course = cur.catalog.get(code)!;
    const at = planned.get(code);
    const place = at === undefined ? earliestTermFor(student, roadmap, code, cur) : null;
    const term = at ?? (place?.ok ? place.term : nextTerm);
    const termCal = calendarLabel(calendarOf(student, term));
    const area = areaAt(course, termCal);
    const offeredNext = isOffered(cur, code, nextSem);
    const inArea = area && areas.has(area) ? area : null;
    return {
      code,
      name: course.name,
      credits: course.credits,
      offered: offeredNext ? b.offeredNext(nextLabel) : b.notOfferedNext(nextLabel, ko.board.offered(course.offered)),
      offeredNext,
      areaText: areas.size === 0 ? null : inArea ? b.areaAt(termCal, inArea) : b.areaNone(termCal),
      areaWarn: cell.kind === 'area' && inArea !== cell.area ? b.areaOther : null,
      recent: offeringNote(recentOfferingOf(cur, code)),
      chips: styleChips(code, styles),
      addTo: place?.ok ? { term: place.term, area: 'liberal', label: b.add(termLabel(place.term)), toast: b.added(course.name, termLabel(place.term)) } : null,
      status: at !== undefined ? b.planned(termLabel(at)) : place && !place.ok ? b.noTerm : null,
      order: [at !== undefined ? 0 : 1, offeredNext ? 0 : 1, cell.kind === 'area' && inArea !== cell.area ? 1 : 0, -styleFit(styles.byCode.get(code), input.studyStyle)],
    };
  });
  picks.sort((x, y) => {
    for (let i = 0; i < x.order.length; i++) if (x.order[i] !== y.order[i]) return x.order[i] - y.order[i];
    return x.name.localeCompare(y.name, 'ko');
  });
  const limit = input.limit ?? 8;
  const shown: BingoPick[] = picks.slice(0, limit).map((p) => {
    const out: BingoPick & { order?: number[] } = { ...p };
    delete out.order;
    return out;
  });
  return {
    title: b.pickTitle(view.title),
    picks: shown,
    more: picks.length > limit ? b.pickMore(limit, picks.length) : null,
    empty: picks.length === 0 ? b.pickEmpty : null,
  };
}
