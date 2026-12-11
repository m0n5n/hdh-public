// 트랙 이수 현황판에 보여 줄 값. 판정은 엔진(evaluate), 계획 반영은 checkRoadmap, 넣을 학기는 earliestTermFor가 계산하고
// 여기서는 그 결과를 카드·막대·칩 모양으로 옮기고 문장을 붙인다. 화면(컴포넌트)은 이 값만 받아 그린다.
import { ko } from '../../content/ko';
import { loadDirectory, needsGraduationCheck, type Directory } from '../../lib/curriculum/directory';
import { matchInVersion, selectBundle, type Curriculum } from '../../lib/curriculum/load';
import { unitHues, unitOrder, type CategoryHue } from '../../lib/curriculum/hues';
import { CATEGORIES, type Area, type Category, type Student, type UnitVersion } from '../../lib/curriculum/schema';
import { assess, hasPassed, passedCodes, suggestReassignment, termLabel, type Progress, type Report } from '../../lib/engine';
import { calendarLabel, checkRoadmap, earliestTermFor, enrolledOnly, isOffered, plannedTerms, semesterOf, termBasis, unmetPrerequisites, withCombination, type CalendarTerm, type Roadmap, type TermBasis } from '../../lib/roadmap';
import { courseName } from '../names';
import { gpaText } from '../gpa';
import { creditPair } from '../numbers';
import { courseNotes } from '../courseNotes';

/** now: 직전 학기(마지막 성적 학기까지, D-016에서 "성적 나온 것"에서 이름 바꿈) · current: 이번 학기 포함(수강 중 과목까지) · plan: 로드맵대로(졸업까지 계획 전부) */
export type BoardMode = 'now' | 'current' | 'plan';

export interface BoardBar {
  label: string;
  earned: number;
  /** 지금 학기에 수강 중인 학점 가운데 이 막대에 들어가는 만큼 */
  enrolled: number;
  /** 대표 로드맵에 계획한 학점(수강 중 빼고) 가운데 이 막대에 들어가는 만큼 */
  planned: number;
  remaining: number;
  required: number;
  /** 막대 길이(0~100). 이수 + 수강 중 + 계획은 100을 넘지 않는다 */
  earnedPercent: number;
  enrolledPercent: number;
  plannedPercent: number;
  /** 막대 끝 숫자 줄(예: "이수 3 · 수강 중 6 · 계획 6"). 이수만 있으면 null */
  partsText: string | null;
  /** 예: "9 / 15". 로드맵대로 보기에서는 계획을 더한 값 */
  text: string;
  /** 예: "계획 6". 계획한 것이 없으면 null */
  plannedText: string | null;
  done: boolean;
  /** 화면 읽기 프로그램용 한 문장 */
  aria: string;
}

export interface BoardCourse {
  code: string;
  name: string;
  /** 예: "3학점 · 2학기" */
  meta: string;
  /** 예: "2학기", "매 학기" */
  offered: string;
  /** 다음 학기에 열리고 먼저 들을 과목도 채웠는지 */
  nextTermOk: boolean;
  /** 이미 로드맵에 있으면 "3학년 2학기에 계획함", 지금 수강 중이면 "수강 중 · 3학년 2학기" */
  plannedLabel: string | null;
  /** 지금 학기에 수강 중인 과목인지 */
  enrolled: boolean;
  /** 최근 학교 시간표에 열리지 않았으면 짧은 표시(예: "최근 미개설")와 문장. 열렸으면 null */
  offering: { tag: string; text: string } | null;
  /** 과목 자세히 보기: 선수과목(학교 과목표, 수업계획서 권장), 수업계획서 원문 */
  details: string[];
  /** 로드맵에 넣을 수 있으면 넣을 학기와 버튼 글자 */
  addTo: { term: number; area: Area; label: string; /** 넣은 뒤 알림 문장 */ toast: string } | null;
}

export interface BoardNotice {
  /** shared 두 트랙이 함께 인정, to-free 일반선택으로 넘어감, check 졸업 규칙이 다를 수 있어 확인 필요 */
  kind: 'shared' | 'to-free' | 'check';
  text: string;
  /** "자세히"를 누르면 보이는 문장 */
  detail: string[];
  /** 과목 옮기기 화면으로 가는 버튼을 보일지 */
  toChange: boolean;
}

export interface BoardCard {
  id: string;
  /** 트랙·학과 색(학생이 고른 순서, lib/curriculum/hues). 카드의 왼쪽 띠·막대·남은 과목 칩 */
  hue: CategoryHue;
  /** 핵심 숫자: 지금까지 보기는 이수 학점, 로드맵대로 보기는 계획을 더한 학점(totalText의 앞 숫자) */
  shownEarned: number;
  /** 제1트랙, 제2트랙, 학과 전공, 부전공, 마이크로디그리 */
  label: string;
  unitName: string;
  /** 예: "24 / 39학점" */
  totalText: string;
  earned: number;
  enrolled: number;
  planned: number;
  required: number;
  /** 접힌 카드의 한 줄 막대(카드 전체) */
  totalBar: BoardBar;
  /** 접힌 카드의 한 줄 요약(예: "남은 전공필수 4과목") */
  collapsedText: string;
  bars: BoardBar[];
  requiredTitle: string;
  /** 남은 과목이 채워야 할 학점보다 많을 때(전공필수 15학점을 7과목 가운데에서 고르는 경우)의 안내. 다 들어야 하면 null */
  requiredHint: string | null;
  requiredLeft: BoardCourse[];
  /** 학교 안내에 과목명만 있고 과목코드를 확인하지 못한 과목(마이크로디그리). 없으면 null */
  uncoded: { text: string; names: string[] } | null;
  electives: { remaining: number; text: string; openCount: number; buttonText: string; options: BoardCourse[] };
  notices: BoardNotice[];
}

export interface BoardSummaryItem {
  id: 'liberal' | 'free' | 'total' | 'gpa' | 'extracurricular';
  label: string;
  text: string;
  sub: string | null;
  done: boolean;
  to: 'requirements' | 'activities' | null;
  /** 남은 양(D-017 R-2 이수 현황 표 "남음"): 학점·점수, 평점은 기준 넘었는지, 교양 학점은 채웠는데 영역이 남으면 areas */
  left: { n: number; unit: 'credits' | 'points' } | { gpa: 'ok' | 'low' | 'none'; min: string } | { areas: true };
}

export interface CreditsBoard {
  mode: BoardMode;
  /** 고를 수 있는 보기. 지금 다니는 학기가 없으면 "이번 학기 포함"을 뺀다 */
  modes: BoardMode[];
  /** 보기 버튼 아래 작은 글씨(예: "2026-1학기(3학년 1학기)까지 성적 · 75학점") */
  modeCaption: string;
  /** 기준 학기 판정(lib/roadmap/basis) */
  termBasis: TermBasis;
  /** 지금 학기에 수강 중으로 표시한 학점(과목 학점 합) */
  enrolledCredits: number;
  /** 예: "2024학번 교육과정 · 융합전공 I" */
  basis: string;
  /** 로드맵의 조합이 지금 조합과 다르거나 계산할 수 없을 때의 안내 */
  planNote: string | null;
  cards: BoardCard[];
  /** 과목표의 출처: 한 줄 안내와 단위별 학교 페이지 주소 */
  source: { text: string; links: { label: string; url: string }[] };
  summary: BoardSummaryItem[];
  /** 이수 현황의 핵심 숫자(총 학점). 보기 방식에 따라 계획을 더한다. summary의 total과 같은 값 */
  total: { earned: number; required: number };
  /** 진로 로드맵 위쪽의 작은 요약(트랙별 막대 하나) */
  mini: { id: string; hue: CategoryHue; label: string; unitName: string; text: string; earnedPercent: number; enrolledPercent: number; plannedPercent: number; aria: string }[];
}

const percent = (n: number, of: number): number => (of > 0 ? Math.round((n / of) * 1000) / 10 : 0);

/** 네 구간 막대: 이수함 · 수강 중 · 계획함 · 남음. current는 수강 중까지, after는 로드맵 전부를 반영한 진행 */
function bar(label: string, now: Progress, current: Progress | null, after: Progress | null, mode: BoardMode): BoardBar {
  const required = now.required;
  const earned = now.earned;
  const shownEarned = Math.min(earned, required);
  const withEnrolled = Math.max(earned, current?.earned ?? earned);
  const enrolled = Math.max(0, Math.min(withEnrolled - earned, required - shownEarned));
  const planned = Math.max(0, Math.min((after?.earned ?? withEnrolled) - withEnrolled, required - shownEarned - enrolled));
  const shown = mode === 'plan' ? earned + enrolled + planned : mode === 'current' ? earned + enrolled : earned;
  return {
    label,
    earned,
    enrolled,
    planned,
    remaining: required - shownEarned - enrolled - planned,
    required,
    earnedPercent: percent(shownEarned, required),
    enrolledPercent: percent(enrolled, required),
    plannedPercent: percent(planned, required),
    partsText: enrolled > 0 || planned > 0 ? ko.board.parts(earned, enrolled, planned) : null,
    text: ko.progress(shown, required),
    plannedText: planned > 0 && mode === 'now' ? ko.board.planned(planned) : null,
    done: shown >= required,
    aria: ko.board.barLabel(label, earned, planned, required, enrolled),
  };
}

interface UnitNow {
  id: string;
  role: Area | 'md';
  label: string;
  unitId: string;
  unitName: string;
  earned: number;
  required: number;
  remaining: number;
  missingRequired: string[];
  byCategory?: Record<Category, Progress>;
  version: UnitVersion;
  sourceUrl: string | null;
}

const sameCombination = (s: Student, r: Roadmap): boolean =>
  s.program === r.program &&
  JSON.stringify([s.slots.primary, s.slots.secondary ?? null, s.slots.minor ?? null]) === JSON.stringify([r.slots.primary, r.slots.secondary ?? null, r.slots.minor ?? null]) &&
  JSON.stringify(s.additions.map((a) => `${a.type}:${a.unit}`).sort()) === JSON.stringify(r.additions.map((a) => `${a.type}:${a.unit}`).sort());

function unitsOf(report: Report, versions: Map<string, UnitVersion>, cur: Curriculum): UnitNow[] {
  const sourceOf = (unitId: string) => cur.units.get(unitId)?._source[0] ?? null;
  const slots: UnitNow[] = report.slots.map((s) => ({
    id: `${s.role}:${s.unitId}`,
    role: s.role,
    label: (s.unitKind === 'track' ? ko.slotLabel.track : ko.slotLabel.other)[s.role],
    unitId: s.unitId,
    unitName: s.unitName,
    earned: s.earned,
    required: s.required,
    remaining: s.remaining,
    missingRequired: s.missingRequired,
    byCategory: s.byCategory,
    version: versions.get(`${s.role}:${s.unitId}`)!,
    sourceUrl: sourceOf(s.unitId),
  }));
  const additions: UnitNow[] = report.additions.map((a) => ({
    id: `${a.type}:${a.unitId}`,
    role: a.type,
    label: a.type === 'minor' ? ko.slotLabel.track.minor : ko.board.md,
    unitId: a.unitId,
    unitName: a.unitName,
    earned: a.earned,
    required: a.required,
    remaining: a.remaining,
    missingRequired: a.missingRequired,
    byCategory: a.byCategory,
    version: versions.get(`${a.type}:${a.unitId}`)!,
    sourceUrl: sourceOf(a.unitId),
  }));
  return [...slots, ...additions];
}

const DIRECTORY = loadDirectory();

/**
 * inSession: 오늘이 수업 기간인 달력 학기(lib/calendar sessionTermOf). 방학이거나 모르면 null이고,
 * 그때는 대표 로드맵에 수강 중(enrolled)으로 표시한 과목이 있어야 지금 학기로 본다.
 */
export function buildCreditsBoard(student: Student, roadmap: Roadmap, cur: Curriculum, mode: BoardMode, dir: Directory = DIRECTORY, inSession: CalendarTerm | null = null): CreditsBoard {
  const check = checkRoadmap(student, roadmap, cur);
  const same = sameCombination(student, roadmap);
  const projected = check.projected?.report ?? null;
  const basisOf = termBasis(student, roadmap, inSession);
  const modes: BoardMode[] = basisOf.current ? ['now', 'current', 'plan'] : ['now', 'plan'];
  // 로드맵대로 보기: 로드맵의 조합으로 본다. 로드맵의 조합을 계산할 수 없으면 성적 나온 것으로 돌아간다.
  const view: BoardMode = mode === 'plan' && projected ? 'plan' : mode === 'current' && basisOf.current ? 'current' : 'now';
  const s = view === 'plan' ? withCombination(student, roadmap) : student;
  const bundle = selectBundle(cur, s);
  const now = assess(s, cur).report;
  // 이번 학기 포함: 지금 학기의 수강 중 과목만 남긴 로드맵. 로드맵대로 보기가 아니면 지금 조합으로 센다
  const enrolledRoadmap = enrolledOnly(view === 'plan' ? roadmap : { ...roadmap, program: student.program, slots: student.slots, additions: student.additions }, basisOf);
  const currentReport = basisOf.current ? (checkRoadmap(student, enrolledRoadmap, cur).projected?.report ?? null) : null;
  // 성적 나온 것·이번 학기 포함 보기에서 로드맵의 조합이 다르면, 계획한 학점을 지금 조합의 막대에 얹지 않는다.
  const after = view === 'plan' || same ? projected : null;
  const enrolledSet = new Set(basisOf.enrolledCodes);

  const versions = new Map<string, UnitVersion>([
    ...bundle.slots.map((x) => [`${x.role}:${x.unit.id}`, x.version] as const),
    ...bundle.additions.map((x) => [`${x.type}:${x.unit.id}`, x.version] as const),
  ]);
  const allVersions = [...versions.values()];
  const units = unitsOf(now, versions, cur);
  const unitsAfter = after ? unitsOf(after, versions, cur) : [];
  const unitsCurrent = currentReport ? unitsOf(currentReport, versions, cur) : [];
  const passed = passedCodes(cur, s);
  const planned = after ? plannedTerms(s, roadmap) : new Map<string, number>();
  const nextSemester = semesterOf(s, s.completedTerms + 1);
  // 전공 자리에 없는 과목은 교양 과목이면 교양, 아니면 일반선택으로 넣는다(AI 활용 마이크로디그리는 교양 과목이다)
  const areaOf = (code: string): Area => bundle.slots.find((x) => matchInVersion(cur, x.version, code))?.role ?? (cur.catalog.get(code)?.liberalArts ? 'liberal' : 'free');

  const course = (code: string, area: Area): BoardCourse => {
    const c = cur.catalog.get(code);
    const offered = ko.board.offered(c?.offered ?? [1, 2]);
    const at = planned.get(code);
    const place = at === undefined && after ? earliestTermFor(student, roadmap, code, cur) : null;
    const notes = courseNotes(cur, allVersions, code);
    return {
      code,
      name: courseName(cur, code),
      meta: ko.board.courseMeta(c?.credits ?? 0, offered),
      offered,
      nextTermOk: isOffered(cur, code, nextSemester) && unmetPrerequisites(cur, allVersions, code, passed, new Set()).length === 0,
      plannedLabel: enrolledSet.has(code) && basisOf.current ? ko.board.enrolledAt(termLabel(basisOf.current.term)) : at === undefined ? null : ko.board.plannedAt(termLabel(at)),
      enrolled: enrolledSet.has(code),
      offering: notes.offering ? { tag: ko.offering.tag, text: notes.offering } : null,
      details: [notes.official, notes.recommended, notes.syllabusText].filter((x): x is string => !!x),
      addTo: place?.ok ? { term: place.term, area, label: ko.board.addAt(termLabel(place.term)), toast: ko.board.added(courseName(cur, code), termLabel(place.term)) } : null,
    };
  };

  // 두 트랙이 함께 인정하는 과목(상호 전공과목 이수구분 변경신청 대상)
  const reassign = suggestReassignment(cur, s);
  const trackLabel = (role: 'primary' | 'secondary') => units.find((u) => u.role === role)?.label ?? ko.slotLabel.track[role];
  const reassignDetail = (code: string): string[] => {
    const move = reassign.moves.find((m) => m.code === code);
    if (!move) return [ko.reassign.how];
    const gain = reassign.before.remaining - reassign.after.remaining;
    return [
      ko.reassign.move(courseName(cur, code), units.find((u) => u.role === move.to)?.unitName ?? '', move.toCategory),
      ...(reassign.before.unfillable > reassign.after.unfillable ? [ko.reassign.unfillable(reassign.before.unfillable - reassign.after.unfillable)] : []),
      ...(gain > 0 ? [ko.reassign.gain(gain)] : []),
      ko.reassign.how,
    ];
  };
  const hues = unitHues(student, unitOrder(roadmap));
  const toFree = now.issues.flatMap((i) => (i.kind === 'converted-to-free' ? [i] : []));

  const cards: BoardCard[] = units.map((u, index) => {
    const a = unitsAfter.find((x) => x.id === u.id) ?? null;
    const c = unitsCurrent.find((x) => x.id === u.id) ?? null;
    const shownUnit = view === 'plan' && a ? a : view === 'current' && c ? c : u;
    const bars = u.byCategory
      ? CATEGORIES.map((k) => bar(ko.category[k], u.byCategory![k], c?.byCategory?.[k] ?? null, a?.byCategory?.[k] ?? null, view))
      : [bar(ko.board.mdBar, { earned: u.earned, required: u.required }, c ? { earned: c.earned, required: c.required } : null, a ? { earned: a.earned, required: a.required } : null, view)];
    const totalBar = bar(`${u.label} ${u.unitName}`, { earned: u.earned, required: u.required }, c ? { earned: c.earned, required: c.required } : null, a ? { earned: a.earned, required: a.required } : null, view);
    const enrolledTotal = Math.max(0, (c?.earned ?? u.earned) - u.earned);
    const plannedTotal = Math.max(0, (a?.earned ?? u.earned + enrolledTotal) - u.earned - enrolledTotal);
    const area: Area | null = u.role === 'md' ? null : u.role;

    const requiredLeft = shownUnit.missingRequired.map((code) => course(code, area ?? areaOf(code)));
    const hasBasic = shownUnit.missingRequired.some((code) => u.version.courses.find((c) => c.code === code)?.category === '전공기초');
    // 전공필수 15학점을 7과목 가운데에서 고르는 트랙처럼, 남은 과목이 채워야 할 학점보다 많으면 "골라 듣는다"고 알린다.
    const requiredGap = shownUnit.byCategory
      ? Math.max(0, shownUnit.byCategory.전공기초.required - shownUnit.byCategory.전공기초.earned) + Math.max(0, shownUnit.byCategory.전공필수.required - shownUnit.byCategory.전공필수.earned)
      : 0;
    const requiredCredits = shownUnit.missingRequired.reduce((sum, code) => sum + (cur.catalog.get(code)?.credits ?? 0), 0);
    const requiredHint = requiredLeft.length > 0 && requiredCredits > requiredGap ? ko.board.requiredChoose(requiredGap, requiredLeft.length) : null;

    // 전공선택에서 더 채울 학점: 엔진의 "남은 전공 학점"에서 전공기초·전공필수의 모자란 만큼을 뺀 값
    const by = shownUnit.byCategory;
    const electiveRemaining = by ? shownUnit.remaining - Math.max(0, by.전공기초.required - by.전공기초.earned) - Math.max(0, by.전공필수.required - by.전공필수.earned) : shownUnit.remaining;
    const options = u.version.courses
      .filter((x) => (u.byCategory ? x.category === '전공선택' : true) && !hasPassed(cur, passed, x.code) && !(view === 'plan' && planned.has(x.code)) && !(view === 'current' && enrolledSet.has(x.code)))
      .map((x) => course(x.code, area ?? areaOf(x.code)));
    const openCount = options.filter((o) => o.plannedLabel === null).length;

    // 두 트랙이 함께 인정하는 과목: 실제 과목표는 두 트랙이 과목을 많이 나눠 쓰므로 카드마다 한 줄로 묶는다.
    // 옮기라고 권하는 과목은 옮겨 갈 트랙의 카드에 따로 한 줄, 여기 들어 있는 과목은 "○○ 등 n과목"으로 한 줄.
    const movesIn = reassign.moves.filter((m) => m.to === u.role);
    const here = reassign.movable.filter((m) => m.current.role === u.role);
    const notices: BoardNotice[] = [
      ...(needsGraduationCheck(dir, u.unitId) ? [{ kind: 'check' as const, text: ko.units.graduationCheckTitle, detail: [ko.units.graduationCheck([u.unitName])], toChange: false }] : []),
      ...movesIn.map((m): BoardNotice => ({ kind: 'shared', text: ko.board.notice.sharedThere(courseName(cur, m.code), trackLabel(m.from), m.toCategory), detail: reassignDetail(m.code), toChange: true })),
      ...(here.length === 0
        ? []
        : [
            {
              kind: 'shared' as const,
              text:
                here.length === 1
                  ? ko.board.notice.sharedHere(courseName(cur, here[0].code), trackLabel(here[0].other.role), here[0].other.category)
                  : ko.board.notice.sharedMany(courseName(cur, here[0].code), here.length, trackLabel(here[0].other.role)),
              detail: [...here.map((m) => ko.board.notice.sharedRow(courseName(cur, m.code), m.current.category, trackLabel(m.other.role), m.other.category)), ko.reassign.how],
              toChange: true,
            },
          ]),
      ...(() => {
        const mine = toFree.filter((i) => (i.unitName === null ? index === 0 : i.unitName === u.unitName));
        if (mine.length === 0) return [];
        const credits = mine.reduce((sum, i) => sum + (cur.catalog.get(i.code)?.credits ?? 0), 0);
        const notice: BoardNotice = {
          kind: 'to-free',
          text: ko.board.notice.toFree(mine.map((i) => courseName(cur, i.code)), credits),
          detail: mine.map((i) => ko.issue['converted-to-free'](courseName(cur, i.code), i.unitName)),
          toChange: false,
        };
        return [notice];
      })(),
    ];

    const shownEarned = view === 'plan' ? u.earned + enrolledTotal + plannedTotal : view === 'current' ? u.earned + enrolledTotal : u.earned;
    const requiredTitle = ko.board.requiredLeft(hasBasic);
    return {
      id: u.id,
      hue: hues.get(u.unitId) ?? 'blue',
      shownEarned,
      label: u.label,
      unitName: u.unitName,
      totalText: ko.board.credits(shownEarned, u.required),
      earned: u.earned,
      enrolled: enrolledTotal,
      planned: plannedTotal,
      required: u.required,
      totalBar,
      collapsedText: requiredLeft.length > 0 ? ko.board.requiredCount(requiredTitle, requiredLeft.length) : u.byCategory ? ko.board.allRequiredDone : ko.board.creditsLeft(electiveRemaining),
      bars,
      requiredTitle,
      requiredHint,
      requiredLeft,
      uncoded: u.version.uncodedCourses.length > 0 ? { text: ko.board.uncoded(u.version.uncodedCourses.length), names: u.version.uncodedCourses } : null,
      electives: {
        remaining: electiveRemaining,
        text: u.byCategory ? ko.board.electiveLeft(electiveRemaining) : ko.board.creditsLeft(electiveRemaining),
        openCount,
        buttonText: openCount > 0 ? ko.board.electiveOptions(openCount) : ko.board.electivePlanned(options.length),
        options,
      },
      notices,
    };
  });

  const r = view === 'plan' && after ? after : view === 'current' && currentReport ? currentReport : now;
  const q = ko.board.summary;
  const detail = r.liberalDetail;
  const liberalSub = detail
    ? [
        q.liberalGroups(detail.required.filter((g) => g.done).length, detail.required.length),
        ...(detail.distribution ? [q.liberalAreas(Math.min(detail.distribution.doneAreas, detail.distribution.minAreas), detail.distribution.minAreas)] : []),
        ...(detail.distribution?.minCredits ? [q.liberalAreaCredits(Math.min(detail.distribution.earnedCredits, detail.distribution.minCredits), detail.distribution.minCredits)] : []),
      ].join(' · ')
    : null;
  const summary: BoardSummaryItem[] = [
    {
      id: 'liberal',
      label: q.liberal,
      text: creditPair(r.liberal.earned, r.liberal.required).text,
      sub: liberalSub,
      done: r.liberal.earned >= r.liberal.required && (detail?.done ?? true),
      to: 'requirements',
      left: r.liberal.earned >= r.liberal.required && detail && !detail.done ? { areas: true } : { n: Math.max(0, r.liberal.required - r.liberal.earned), unit: 'credits' },
    },
    { id: 'free', label: q.free, text: creditPair(r.free.earned, r.free.required).text, sub: null, done: r.free.earned >= r.free.required, to: 'requirements', left: { n: Math.max(0, r.free.required - r.free.earned), unit: 'credits' } },
    { id: 'total', label: q.total, text: creditPair(r.total.earned, r.total.required).text, sub: null, done: r.total.earned >= r.total.required, to: 'requirements', left: { n: Math.max(0, r.total.required - r.total.earned), unit: 'credits' } },
    { id: 'gpa', label: q.gpa, text: gpaText(r.gpaExact), sub: q.gpaMin(r.gpa.min), done: r.gpa.ok === true, to: null, left: { gpa: r.gpa.ok === true ? 'ok' : r.gpa.ok === false ? 'low' : 'none', min: String(r.gpa.min) } },
    { id: 'extracurricular', label: q.extracurricular, text: q.points(r.extracurricular.earned, r.extracurricular.target), sub: null, done: r.extracurricular.remaining === 0, to: 'activities', left: { n: r.extracurricular.remaining, unit: 'points' } },
  ];

  const enrolledCredits = basisOf.enrolledCodes.reduce((sum, code) => sum + (cur.catalog.get(code)?.credits ?? 0), 0);
  const graded = basisOf.graded ? ko.termBasis.graded(calendarLabel(basisOf.graded.calendar), termLabel(basisOf.graded.term)) : ko.termBasis.noGrade;
  const lastTerm = Math.max(check.graduationTerm, ...roadmap.terms.map((t) => t.term));
  const modeCaption =
    view === 'plan'
      ? ko.termBasis.caption.plan(termLabel(lastTerm), r.total.earned)
      : view === 'current' && basisOf.current
        ? enrolledCredits > 0
          ? ko.termBasis.caption.current(calendarLabel(basisOf.current.calendar), termLabel(basisOf.current.term), enrolledCredits, r.total.earned)
          : ko.termBasis.caption.currentNone(calendarLabel(basisOf.current.calendar))
        : ko.termBasis.caption.now(graded, r.total.earned);

  return {
    mode: view,
    modes,
    modeCaption,
    termBasis: basisOf,
    enrolledCredits,
    basis: ko.status.basis(now.admissionYear, now.programName),
    planNote: mode === 'plan' && !projected ? ko.board.planUnavailable : view === 'plan' && !same ? ko.board.planNote : null,
    cards,
    source: {
      text: ko.board.source,
      links: units.flatMap((u) => (u.sourceUrl ? [{ label: ko.board.sourceLink(u.unitName), url: u.sourceUrl }] : [])).filter((l, i, all) => all.findIndex((x) => x.url === l.url) === i),
    },
    summary,
    total: { earned: r.total.earned, required: r.total.required },
    mini: cards.map((c) => ({
      id: c.id,
      hue: c.hue,
      label: c.label,
      unitName: c.unitName,
      text: c.totalText,
      earnedPercent: c.totalBar.earnedPercent,
      enrolledPercent: c.totalBar.enrolledPercent,
      plannedPercent: c.totalBar.plannedPercent,
      aria: c.totalBar.aria,
    })),
  };
}
