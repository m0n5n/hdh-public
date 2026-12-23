// 진로 로드맵 졸업 점검판(M-0) "이 로드맵대로 하면"과 트랙 기준 바꿔 보기.
// 판정은 모두 계산 모듈 결과를 그대로 쓴다: 로드맵 점검(checkRoadmap), 이수 현황판의 로드맵대로 보기(buildCreditsBoard 'plan'),
// 지금 판정(assess), 넣을 학기(earliestTermFor), 졸업 연월(graduationCalendar), 트랙 기준 바꾸기(rebaseRoadmap). 여기서는 문장과 표시 값만 만든다.
import { ko } from '../../content/ko';
import { selectBundle, matchInVersion, type Curriculum } from '../../lib/curriculum/load';
import { changeCreditsOf } from '../../lib/change';
import { unitHues, unitOrder, type CategoryHue } from '../../lib/curriculum/hues';
import type { Area, Category, Student } from '../../lib/curriculum/schema';
import { applyChange, assess, liberalRulesFor, NORMAL_TERMS, termLabel, type Report } from '../../lib/engine';
import {
  ADVISORY_PROBLEMS,
  basisTarget,
  checkRoadmap,
  earliestTermFor,
  graduationCalendar,
  plannedTerms,
  rebaseRoadmap,
  withCombination,
  type BasisTarget,
  type CalendarTerm,
  type MovedItem,
  type PlanProblem,
  type Roadmap,
  type RoadmapCheck,
} from '../../lib/roadmap';
import { buildCreditsBoard, type BoardBar } from '../status/boardViewModel';
import { courseName, unitName } from '../names';

export type RoadmapBasis = 'current' | 'planned';

/** 이수구분 칩의 색 열쇠(D-011b). source는 직접 입력·K-MOOC 같은 학점 출처 */
export type CreditKindKey = 'major-basic' | 'major-required' | 'major-elective' | 'liberal-required' | 'liberal-elective' | 'liberal' | 'free' | 'source';

/** 이수구분 → 색 열쇠(점 색). 점검판 남은 전공필수 줄도 이것으로 점을 고른다(P-4) */
export const KEY_OF: Record<Category, CreditKindKey> = { 전공기초: 'major-basic', 전공필수: 'major-required', 전공선택: 'major-elective' };

export interface CheckPanelBasis {
  target: BasisTarget;
  selected: RoadmapBasis;
  options: { id: RoadmapBasis; label: string }[];
  /** 지금 어떤 기준으로 계산했는지 글자로 */
  note: string;
  /** 바꿀 트랙 기준으로 보는 중이면 화면 위에 한 번 보일 한 줄("바꿀 트랙 기준(융합보안학과)으로 보는 중"). 지금 트랙 기준이면 null */
  notice: string | null;
}

export interface CheckPanelUnit {
  id: string;
  unitId: string;
  hue: CategoryHue;
  label: string;
  unitName: string;
  /** 전공기초·전공필수·전공선택(마이크로디그리는 인정 과목 하나) */
  bars: BoardBar[];
  /** 소계 막대 */
  total: BoardBar;
}

export interface CheckPanelCourse {
  code: string;
  name: string;
  category: Category | null;
  credits: number;
  /** 1학기만·2학기만·둘 다 */
  offered: string;
  /** 로드맵에 넣은 학기 이름(넣음). 안 넣었으면 null */
  placed: string | null;
  placedTerm: number | null;
  enrolled: boolean;
  /** 넣기: 가장 이른 가능한 학기. 계획대로면 이미 채우는 이수구분이면 null */
  addTo: { term: number; area: Area; label: string; aria: string; toast: string } | null;
  /** 넣을 학기가 없어 넣기 버튼을 못 보일 때 */
  noTerm: boolean;
}

export interface CheckPanelRequired {
  unitId: string;
  hue: CategoryHue;
  unitName: string;
  title: string;
  /** 고를 수 있는 전공필수: "아래 6과목 중 4과목(12학점)" */
  hint: string | null;
  /** 계획대로면 전공기초·전공필수를 모두 채우는지 */
  done: boolean;
  items: CheckPanelCourse[];
}

export interface CheckPanelRow {
  id: 'total' | 'points' | 'gpa' | 'cap' | 'offered' | 'prereq';
  label: string;
  text: string;
  /** 문제 없음(채움, 경고 0건) */
  ok: boolean;
  /** 누르면 갈 학기(경고 줄만) */
  term: number | null;
  /** 숫자 움직임에 쓰는 값(경고 수·학점) */
  value: number | null;
}

export interface CheckPanelView {
  basis: CheckPanelBasis | null;
  verdict: { tone: 'ok' | 'warn'; text: string; detail: string | null };
  units: CheckPanelUnit[];
  required: CheckPanelRequired[];
  liberal: { lines: string[]; done: boolean; missing: string | null } | null;
  rows: CheckPanelRow[];
  toFree: string | null;
  /** 휴대폰 접힌 한 줄 */
  summary: string;
  /**
   * 판정의 재료(RM-1 목표 머리의 결론 한 문장이 쓴다): 채우는지, 계획대로 마치는 학기의 졸업 연월(date)과 그 학기 순번(term),
   * 남은 것을 더 채우면 졸업하는 연월(later, 계획 마지막 학기보다 늦을 때만)과 학기 순번, 가장 큰 까닭과 그 밖의 까닭 수
   */
  outcome: { complete: boolean; date: string; term: number; later: string | null; laterTerm: number | null; reason: string | null; more: number } | null;
  /** 로드맵 머리의 판정 한 줄(D-015, 예: "이대로면 2029년 2월 · 융합보안학과 전공필수 15학점 부족 외 2"). 누르면 점검판 시트가 열린다 */
  headline: string;
  /** 계산에 쓴 로드맵(기준을 바꾼 로드맵). 과목 카드 아래 줄과 넣기 판정에 같은 값을 쓴다 */
  roadmap: Roadmap;
  moved: MovedItem[];
  check: RoadmapCheck;
  /** 단위 id → 색(점검판 카드와 과목 카드 왼쪽 띠가 같은 색) */
  hues: Record<string, CategoryHue>;
}

/**
 * 기본 기준은 늘 지금 트랙 기준(AC-1 "답은 하나"): 홈·졸업요건·졸업 내비가 지금 조합으로 세므로 로드맵도 같은 기준으로 세야 졸업 시기와 이수구분이 같다.
 * 예전에는 바꾸려는 계획(plannedChange)이 있으면 바꿀 트랙 기준이 기본이라 같은 학생의 졸업 시기가 홈(2028년 8월)과 로드맵(2029년 8월)에서 달랐다.
 * 바꿀 트랙 기준은 학생이 골랐을 때만 쓰고, 그때는 화면 위에 한 번 알린다(CheckPanelBasis.notice).
 */
export function defaultBasis(target: BasisTarget | null): RoadmapBasis {
  void target;
  return 'current';
}

/** 기준에 맞춰 다시 센 로드맵. 바꿔 볼 대상이 없으면 로드맵 그대로 */
export function basisRoadmap(student: Student, roadmap: Roadmap, cur: Curriculum, target: BasisTarget | null, basis: RoadmapBasis): { roadmap: Roadmap; moved: MovedItem[] } {
  if (!target) return { roadmap, moved: [] };
  return rebaseRoadmap(student, roadmap, cur, target.slot, basis === 'planned' ? target.to : target.from);
}

const slotText = (student: Pick<Student, 'affiliation'>, cur: Curriculum, unit: string, slot: 'primary' | 'secondary') =>
  (cur.units.get(unit)?.kind === 'track' ? ko.slotLabel.track : ko.slotLabel.other)[slot];

/** 학위 받는 연월 글자(예: 2028년 2월) */
function dateOf(student: Student, roadmap: Roadmap, term: number): string {
  const g = graduationCalendar(withCombination(student, roadmap), term);
  return ko.checkPanel.date(g.degree.year, g.degree.month);
}

/** 계획대로 마치는 학기: 지금 학기 뒤에 공부(과목·학점·직접 입력)를 넣은 마지막 학기, 적어도 정규 8학기 */
export function plannedLastTerm(student: Pick<Student, 'completedTerms'>, roadmap: Pick<Roadmap, 'terms'>): number {
  const study = roadmap.terms.filter((t) => t.term > student.completedTerms && t.items.some((i) => (i.kind === 'course' || i.kind === 'custom') && i.status !== 'dropped' || i.kind === 'credits'));
  return Math.max(NORMAL_TERMS, ...study.map((t) => t.term));
}

/** 졸업이 어려운 까닭들(큰 것부터). 계획을 다 마친 판정(projected)과 점검의 막는 문제 수로만 만든다 */
export function verdictReasons(check: RoadmapCheck): string[] {
  const r = check.projected?.report;
  const s = check.shortfall;
  if (!r || !s) return [];
  const q = ko.checkPanel.reason;
  const out: string[] = [];
  const units = [...r.slots, ...r.additions.filter((a) => a.type === 'minor')];
  const gaps = units.flatMap((u) =>
    (['전공기초', '전공필수'] as const).flatMap((k) => {
      const p = u.byCategory?.[k];
      const n = p ? Math.max(0, p.required - p.earned) : 0;
      return n > 0 ? [{ unit: u.unitName, k, n }] : [];
    }),
  );
  for (const g of gaps.sort((a, b) => b.n - a.n)) out.push(q.category(g.unit, g.k, g.n));
  for (const u of s.units) if (u.credits > 0 && !gaps.some((g) => g.unit === u.unitName)) out.push(q.unit(u.unitName, u.credits));
  if (s.liberalGroups.length > 0) out.push(q.liberalGroups(s.liberalGroups));
  if (s.liberalAreas > 0) out.push(q.liberalAreas(s.liberalAreas));
  else if (s.liberalAreaCredits > 0) out.push(q.liberalAreaCredits(s.liberalAreaCredits));
  if (s.liberal > 0) out.push(q.liberal(s.liberal));
  if (s.free > 0) out.push(q.free(s.free));
  if (s.credits > 0 && out.length === 0) out.push(q.credits(s.credits));
  if (s.points > 0) out.push(q.points(s.points));
  const blocking = check.problems.filter((p) => !ADVISORY_PROBLEMS.has(p.kind)).length;
  if (blocking > 0) out.push(q.problems(blocking));
  return out;
}

/** 가장 적은 과목 수로 gap학점을 채우는 수(학점 큰 과목부터) */
function pickCount(credits: number[], gap: number): number {
  const sorted = [...credits].sort((a, b) => b - a);
  let sum = 0;
  for (let i = 0; i < sorted.length; i++) {
    sum += sorted[i];
    if (sum >= gap) return i + 1;
  }
  return sorted.length;
}

export interface CheckPanelInput {
  student: Student;
  roadmap: Roadmap;
  cur: Curriculum;
  /** 고른 기준. 없으면 기본(defaultBasis) */
  basis?: RoadmapBasis;
  inSession?: CalendarTerm | null;
}

export function buildCheckPanel({ student, roadmap, cur, basis: picked, inSession = null }: CheckPanelInput): CheckPanelView {
  const target = basisTarget(student, roadmap, cur);
  const basis = target ? (picked ?? defaultBasis(target)) : 'current';
  const { roadmap: eff, moved } = basisRoadmap(student, roadmap, cur, target, basis);
  const check = checkRoadmap(student, eff, cur);
  const q = ko.checkPanel;

  const basisView: CheckPanelBasis | null = target
    ? {
        target,
        selected: basis,
        options: [
          { id: 'current', label: q.basis.current },
          { id: 'planned', label: q.basis.planned(unitName(cur, target.to)) },
        ],
        note:
          basis === 'planned'
            ? (target.source === 'planned-change' ? q.basisNote.planned : q.basisNote.plannedSuggested)(slotText(student, cur, target.to, target.slot), unitName(cur, target.to))
            : q.basisNote.current(slotText(student, cur, target.from, target.slot), unitName(cur, target.from)),
        notice: basis === 'planned' ? q.basisNotice(q.basis.planned(unitName(cur, target.to))) : null,
      }
    : null;

  if (check.combinationError) {
    return { basis: basisView, verdict: { tone: 'warn', text: check.combinationError, detail: null }, units: [], required: [], liberal: null, rows: [], toFree: null, summary: check.combinationError, headline: check.combinationError, outcome: null, roadmap: eff, moved, check, hues: {} };
  }

  // 판정 한 줄: 계획대로 마치는 학기의 졸업 연월과 가장 큰 까닭
  const reasons = verdictReasons(check);
  const lastTerm = plannedLastTerm(student, eff);
  const verdict = check.complete
    ? { tone: 'ok' as const, text: q.ok(dateOf(student, eff, check.graduationTerm)), detail: q.okDetail }
    : {
        tone: 'warn' as const,
        text: q.hard(dateOf(student, eff, lastTerm), reasons[0] ?? q.reason.problems(0)) + (reasons.length > 1 ? ` ${q.reason.more(reasons.length - 1)}` : ''),
        detail: check.graduationTerm > lastTerm ? q.later(dateOf(student, eff, check.graduationTerm)) : null,
      };
  const h = ko.roadmapSimple.headline;
  const headline = check.complete ? h.ok(dateOf(student, eff, check.graduationTerm)) : h.hard(dateOf(student, eff, lastTerm), reasons[0] ?? q.reason.problems(0), Math.max(0, reasons.length - 1));

  const lateTerm = !check.complete && check.graduationTerm > lastTerm ? check.graduationTerm : null;
  const outcome: CheckPanelView['outcome'] = check.complete
    ? { complete: true, date: dateOf(student, eff, check.graduationTerm), term: check.graduationTerm, later: null, laterTerm: null, reason: null, more: 0 }
    : { complete: false, date: dateOf(student, eff, lastTerm), term: lastTerm, later: lateTerm ? dateOf(student, eff, lateTerm) : null, laterTerm: lateTerm, reason: reasons[0] ?? q.reason.problems(0), more: Math.max(0, reasons.length - 1) };

  // 단위 색: 바꿀 트랙 기준이면 바꿀 단위가 그 자리(제2트랙)의 색을 받는다
  const hueBase = basis === 'planned' && target ? applyChange(student, { slots: { [target.slot]: target.to } }) : student;
  const hues = unitHues(hueBase, unitOrder(eff));
  const board = buildCreditsBoard(student, eff, cur, 'plan', undefined, inSession);
  const units: CheckPanelUnit[] = board.cards.map((c) => {
    const unitId = c.id.slice(c.id.indexOf(':') + 1);
    return { id: c.id, unitId, hue: hues.get(unitId) ?? c.hue, label: c.label, unitName: c.unitName, bars: c.bars, total: c.totalBar };
  });

  // 남은 전공기초·전공필수: 지금 판정에서 아직 듣지 않은 과목 + 로드맵에 넣었는지 + 넣기(계획대로도 모자란 이수구분만)
  const s = withCombination(student, eff);
  const bundle = selectBundle(cur, s);
  const now: Report = assess(s, cur).report;
  const projected = check.projected!.report;
  const planned = plannedTerms(s, eff);
  const currentTerm = student.completedTerms + 1;
  const enrolled = new Set((eff.terms.find((t) => t.term === currentTerm)?.items ?? []).flatMap((i) => (i.kind === 'course' && i.status === 'enrolled' ? [i.code] : [])));
  const versionOf = (role: string, unitId: string) => bundle.slots.find((x) => x.role === role && x.unit.id === unitId)?.version ?? bundle.additions.find((a) => a.type === role && a.unit.id === unitId)?.version;
  const unitReports = [...now.slots.map((u) => ({ ...u, role: u.role as string })), ...now.additions.filter((a) => a.type === 'minor').map((a) => ({ ...a, role: 'minor' }))];
  const required: CheckPanelRequired[] = unitReports.flatMap((u) => {
    if (!u.byCategory) return [];
    const version = versionOf(u.role === 'minor' ? 'minor' : u.role, u.unitId);
    const after = [...projected.slots, ...projected.additions].find((x) => x.unitId === u.unitId);
    const gapAfter = (k: Category) => {
      const p = after?.byCategory?.[k];
      return p ? Math.max(0, p.required - p.earned) : 0;
    };
    const categoryOf = (code: string): Category | null => (version ? (matchInVersion(cur, version, code)?.category ?? null) : null);
    const area: Area = u.role === 'primary' || u.role === 'secondary' || u.role === 'minor' ? (u.role as Area) : 'free';
    // 실제 로드맵(기준을 바꾸기 전)의 그 자리가 이 단위가 아니면 일반선택으로 넣는다(바꿀 트랙 기준에서는 그 단위로 센다)
    const realArea: Area = area !== 'free' && (roadmap.slots[area as 'primary' | 'secondary' | 'minor'] === u.unitId || (area === 'minor' && roadmap.additions.some((a) => a.unit === u.unitId))) ? area : 'free';
    const items: CheckPanelCourse[] = u.missingRequired.map((code) => {
      const c = cur.catalog.get(code);
      const category = categoryOf(code);
      const at = planned.get(code) ?? null;
      const need = category ? gapAfter(category) > 0 : true;
      const place = at === null && need ? earliestTermFor(student, eff, code, cur) : null;
      const name = courseName(cur, code);
      return {
        code,
        name,
        category,
        credits: c?.credits ?? 0,
        offered: q.offered(c && !c.retired ? c.offered : []),
        placed: at === null ? null : enrolled.has(code) ? q.enrolled(termLabel(at)) : termLabel(at),
        placedTerm: at,
        enrolled: enrolled.has(code),
        addTo: place?.ok ? { term: place.term, area: realArea, label: termLabel(place.term), aria: q.addAria(name, termLabel(place.term)), toast: ko.board.added(name, termLabel(place.term)) } : null,
        noTerm: !!place && !place.ok,
      };
    });
    if (items.length === 0) return [];
    const hints = (['전공기초', '전공필수'] as const).flatMap((k) => {
      const p = u.byCategory![k];
      const gap = Math.max(0, p.required - p.earned);
      const left = items.filter((i) => i.category === k);
      const sum = left.reduce((a, i) => a + i.credits, 0);
      return gap > 0 && sum > gap ? [q.choose(left.length, pickCount(left.map((i) => i.credits), gap), gap)] : [];
    });
    const hasBasic = items.some((i) => i.category === '전공기초');
    return [
      {
        unitId: u.unitId,
        hue: hues.get(u.unitId) ?? 'blue',
        unitName: u.unitName,
        title: q.requiredTitle(ko.board.requiredLeft(hasBasic), items.length),
        hint: hints.length > 0 ? hints.join(' · ') : null,
        done: gapAfter('전공기초') === 0 && gapAfter('전공필수') === 0,
        items,
      },
    ];
  });

  // 교양 줄: 교양필수 묶음, 선택필수교양 영역, 남은 영역
  const d = projected.liberalDetail;
  const liberal = d
    ? {
        lines: [q.liberalGroups(d.required.filter((g) => g.done).length, d.required.length), ...(d.distribution ? [q.liberalAreas(Math.min(d.distribution.doneAreas, d.distribution.minAreas), d.distribution.minAreas)] : [])],
        done: d.done,
        missing: d.distribution && d.distribution.needAreas > 0 ? q.liberalMissing(d.distribution.areas.filter((a) => !a.done).map((a) => a.name)) : null,
      }
    : null;

  // 아래 줄: 총학점·비교과·평점(현황판 로드맵대로 보기와 같은 값)과 경고 수(누르면 첫 학기로)
  const sum = (id: string) => board.summary.find((x) => x.id === id)!;
  const future = check.problems.filter((p) => p.term >= currentTerm);
  const warn = (id: CheckPanelRow['id'], kinds: PlanProblem['kind'][]): CheckPanelRow => {
    const list = future.filter((p) => kinds.includes(p.kind));
    return { id, label: q.rows[id], text: q.count(list.length), ok: list.length === 0, term: list.length > 0 ? Math.min(...list.map((p) => p.term)) : null, value: list.length };
  };
  const rows: CheckPanelRow[] = [
    { id: 'total', label: q.rows.total, text: sum('total').text, ok: sum('total').done, term: null, value: projected.total.earned },
    { id: 'points', label: q.rows.points, text: sum('extracurricular').text, ok: sum('extracurricular').done, term: null, value: projected.extracurricular.earned },
    { id: 'gpa', label: q.rows.gpa, text: sum('gpa').text, ok: sum('gpa').done, term: null, value: null },
    warn('cap', ['over-credit-cap']),
    warn('offered', ['not-offered']),
    warn('prereq', ['prerequisite', 'recommended-prerequisite']),
  ];

  // 트랙을 바꾸면 자리가 움직이는 과목: 트랙 바꾸면? · 상담 카드 · 비교함과 같은 함수(이번 학기 수강 중 포함, docs/decisions.md 56)
  const credits = basis === 'planned' && target ? changeCreditsOf(student, roadmap, { type: 'slot', role: target.slot, unit: target.to }, cur) : null;
  const toFree = credits ? [...(credits.converted.length > 0 ? [q.toFree(credits.converted.map((c) => courseName(cur, c)), credits.convertedCredits)] : []), ...(credits.pendingCredits > 0 ? [q.toMajor(credits.pendingCredits)] : [])].join(' · ') || null : null;

  return { basis: basisView, verdict, units, required, liberal, rows, toFree, summary: verdict.text, headline, outcome, roadmap: eff, moved, check, hues: Object.fromEntries(hues) };
}

export interface ItemPlace {
  /** 이수구분 칩 글자(전공필수, 일반선택, K-MOOC …) */
  chip: string;
  key: CreditKindKey;
  /** 과목 카드 아래 줄의 자리(예: 융합보안학과 전공필수) */
  place: string;
  /** 트랙 기준을 바꿔 자리를 옮긴 과목이면 그 안내 */
  moved: string | null;
  /** 과목 카드 왼쪽 띠: 들어간 단위의 색. 교양·일반선택·학점 출처는 null */
  hue?: CategoryHue | null;
}

/**
 * 과목 카드마다 실제로 세어지는 자리(학기:순번 → 자리). roadmap은 기준을 바꾼 로드맵(buildCheckPanel의 roadmap)이고, 순번은 원래 로드맵과 같다.
 * 전공 자리면 그 단위 과목표의 이수구분, 과목표에 없으면 일반선택(엔진이 일반선택으로 센다), 교양은 교양필수 묶음·선택필수교양 영역으로 나눈다.
 */
export function itemPlaces(student: Student, roadmap: Roadmap, cur: Curriculum, moved: readonly MovedItem[] = [], hues: Record<string, CategoryHue> = {}): Record<string, ItemPlace> {
  const out: Record<string, ItemPlace> = {};
  let bundle;
  try {
    bundle = selectBundle(cur, withCombination(student, roadmap));
  } catch {
    return out;
  }
  const versionOf = (area: Area) => bundle.slots.find((x) => x.role === area) ?? (area === 'minor' ? bundle.additions.find((a) => a.type === 'minor') : undefined);
  const groups = bundle.common.liberalRules ? new Set(liberalRulesFor(bundle.common.liberalRules, student).rules.required.flatMap((g) => g.oneOf)) : new Set<string>();
  const q = ko.checkPanel;
  const liberalOf = (code: string): ItemPlace => {
    const c = cur.catalog.get(code);
    if (groups.has(code)) return { chip: '교양필수', key: 'liberal-required', place: '교양필수', moved: null };
    const area = c?.liberalArea ?? c?.liberalAreas?.at(-1)?.area;
    if (area) return { chip: '선택필수교양', key: 'liberal-elective', place: `선택필수교양(${area})`, moved: null };
    return { chip: '교양', key: 'liberal', place: '교양', moved: null };
  };
  const free: ItemPlace = { chip: '일반선택', key: 'free', place: '일반선택', moved: null };
  for (const t of roadmap.terms) {
    t.items.forEach((item, index) => {
      let p: ItemPlace | null = null;
      if (item.kind === 'course') {
        if (item.area === 'liberal') p = liberalOf(item.code);
        else if (item.area === 'free') p = free;
        else {
          const v = versionOf(item.area);
          const hit = v ? matchInVersion(cur, v.version, item.code) : null;
          p = hit && v ? { chip: hit.category, key: KEY_OF[hit.category], place: `${v.unit.name} ${hit.category}`, moved: null } : free;
        }
        const m = moved.find((x) => x.term === t.term && x.index === index);
        if (m) p = { ...p, moved: m.to === 'free' ? q.movedToFree : q.movedToUnit(versionOf(m.to)?.unit.name ?? '') };
      } else if (item.kind === 'credits') {
        if (item.area === 'liberal') p = { chip: '교양', key: 'liberal', place: '교양', moved: null };
        else if (item.area === 'free') p = free;
        else {
          const k = item.category ?? '전공선택';
          p = { chip: k, key: KEY_OF[k], place: `${versionOf(item.area)?.unit.name ?? ''} ${k}`.trim(), moved: null };
        }
      } else if (item.kind === 'custom') {
        p = { chip: ko.sources.name[item.source] ?? '직접 입력', key: 'source', place: ko.sources.name[item.source] ?? '직접 입력', moved: null };
      }
      if (p) {
        const unit = (item.kind === 'course' || item.kind === 'credits') && p.key !== 'free' && p.key !== 'source' && !p.key.startsWith('liberal') ? versionOf(item.area)?.unit.id : undefined;
        out[`${t.term}:${index}`] = { ...p, hue: unit ? (hues[unit] ?? null) : null };
      }
    });
  }
  return out;
}
