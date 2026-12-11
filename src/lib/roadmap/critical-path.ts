// 졸업 내비게이션: "놓치면 1년 밀리는 과목".
// 학생의 지금 로드맵과 판정 결과로 졸업까지 꼭 들어야 하는 과목(전공기초·전공필수, 교양필수 묶음, 그 과목들의 선수과목 체인)을 찾고,
// 과목마다 가장 이른 학기·가장 늦은 학기·여유를 센다. 계산 규칙(손으로 센 예시는 docs/scenarios.md "졸업 내비"):
// - 가장 이른 학기: 지금 학기부터, 선수과목을 앞 학기에 마치고 그 과목이 열리는(1학기만·2학기만·둘 다) 첫 학기.
// - 가장 늦은 학기: 목표 졸업 학기에서 거꾸로, 뒤에 이어 들어야 할 과목보다 앞이면서 그 과목이 열리는 마지막 학기.
// - 들을 학기: 계획한 학기(없으면 가장 이른 학기)에서, 선수과목 순서와 개설 학기를 지켜 실제로 들을 수 있는 첫 학기.
// - 여유 = 가장 늦은 학기 − 들을 학기. 여유가 0이고 한 학기에만 열리면 놓쳤을 때 다음 개설까지 1년(2학기)이 밀린다.
// 선수과목은 학교 과목표의 공식 선수과목(source 없음)만 순서로 센다. 수업계획서의 권장 선수과목은 점검(check.ts)처럼 막지 않고 함께 보여 주기만 한다.
// 문장은 만들지 않는다(features/navigate/viewModel.ts).
import diplomaJson from '../../data/rules/diploma.json';
import { BundleError, selectBundle, type Curriculum } from '../curriculum/load';
import type { Area, RecentOffering, Student, UnitVersion } from '../curriculum/schema';
import { evaluate, hasPassed, passedCodes, type Report } from '../engine/evaluate';
import { NORMAL_TERMS } from '../engine/graduation';
import { ADVISORY_PROBLEMS, checkRoadmap, withCombination, type RoadmapCheck } from './check';
import { layoutOverseas } from './overseas-data';
import { plannedTerms } from './place';
import type { Roadmap } from './schema';
import { calendarOf, recentOfferingOf, semesterOf, type CalendarTerm } from './terms';

/** 계산할 때 내다보는 마지막 학기 순번(로드맵은 12학기까지지만 밀린 경우를 세려고 넉넉히 본다) */
const LOOK_AHEAD = 16;

export type CriticalSource = 'major' | 'liberal' | 'prerequisite';

export interface CriticalNode {
  /** 과목 코드, 교양필수 묶음은 "liberal:<묶음 이름>" */
  id: string;
  /** 넣을 과목 코드. 교양필수 묶음은 계획한 과목, 없으면 지금 열리는 첫 인정 과목 */
  code: string;
  /** 교양필수 묶음 이름 */
  group: string | null;
  source: CriticalSource;
  area: Area;
  category: '전공기초' | '전공필수' | null;
  /** 이 과목이 필수인 전공 이름들 */
  unitNames: string[];
  credits: number;
  /** 열리는 학기. 교과목 사전에 없거나 지금 열리지 않는 옛 과목이면 빈 배열 */
  offered: (1 | 2)[];
  /** 최근 학교 시간표에 열리지 않은 과목(lastOffered/recentOffering): "열릴지 학부 확인 필요" */
  recentOffering: RecentOffering | null;
  /** 먼저 들어야 하는 과목(공식 선수과목, 이 목록의 id) */
  requires: string[];
  /** 수업계획서 권장 선수과목 가운데 아직 듣지 않은 과목 코드(순서 계산에는 넣지 않는다) */
  recommendedRequires: string[];
  earliest: number | null;
  /** 가장 늦은 학기. 지금 학기보다 앞이면 이미 늦었다는 뜻이다 */
  latest: number | null;
  /** 로드맵에 계획한 학기(지금 학기 이후). 없으면 null */
  planned: number | null;
  /** 실제로 들을 수 있는 학기 */
  effective: number | null;
  slack: number | null;
  /** 여유 0, 한 학기에만 열림: 놓치면 1년 밀림 */
  oneYear: boolean;
  /** 들을 학기가 가장 늦은 학기보다 뒤: 졸업이 delayTerms학기 밀림 */
  late: boolean;
  delayTerms: number;
  /** 개설 정보가 없음(사전에 없음, 옛 과목) */
  noOffering: boolean;
}

export interface CriticalEdge {
  from: string;
  to: string;
  kind: 'official' | 'recommended';
}

export interface GraduationCalendar {
  /** 졸업 학기 순번 */
  term: number;
  calendar: CalendarTerm;
  /** 학위수여 연월(2학기 졸업은 다음 해 2월, 1학기 졸업은 8월) */
  degree: { year: number; month: number };
  /** 9학기 이상(학기초과): 수강신청 학점에 따라 등록금을 낸다(6244) */
  overtime: boolean;
}

export interface CreditLoad {
  /** 졸업까지 더 들어야 할 학점(지금 이수 내역 기준) */
  remaining: number;
  /** 지금 학기부터 목표 졸업 학기까지 본교에서 다니는 학기 수 */
  terms: number;
  /** 학기마다 평균 학점(소수 첫째 자리) */
  average: number;
  cap: number;
  /** 조건을 채우면 늘릴 수 있는 최대(성적 우수·학점이월, 21) */
  extendedCap: number;
  /** 계절학기 한 학기 최대 학점. 규칙이 없으면 null */
  seasonalMax: number | null;
  /** ok: 기본 한도 안, extended: 조건을 채워야 가능, over: 한도를 넘어 계절학기나 학기를 더해야 함 */
  level: 'ok' | 'extended' | 'over';
}

export interface CriticalPath {
  combinationError: string | null;
  firstTerm: number;
  targetTerm: number;
  nodes: CriticalNode[];
  edges: CriticalEdge[];
  /** 꼭 들어야 하는 과목 때문에 밀리는 학기 수(가장 큰 값) */
  delayTerms: number;
  graduation: GraduationCalendar;
  load: CreditLoad | null;
  /** 지금 학기에 넣지 않으면 늦어지는 과목(가장 늦은 학기가 지금 학기 이하) */
  mustNow: string[];
  check: RoadmapCheck;
}

const diploma = diplomaJson as { degreeMonths: { months: number[] }; overtime: { fromTerm: number } };

/** 졸업 학기 순번 → 달력 학기와 학위수여 연월 */
export function graduationCalendar(student: Student, term: number): GraduationCalendar {
  const calendar = calendarOf(student, term);
  const [early, late] = [...diploma.degreeMonths.months].sort((a, b) => a - b);
  const degree = calendar.semester === 1 ? { year: calendar.year, month: late } : { year: calendar.year + 1, month: early };
  return { term, calendar, degree, overtime: term >= diploma.overtime.fromTerm };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function criticalPath(student: Student, roadmap: Roadmap, cur: Curriculum, opts: { targetTerm?: number; check?: RoadmapCheck } = {}): CriticalPath {
  const s = withCombination(student, roadmap);
  const first = s.completedTerms + 1;
  const targetTerm = Math.max(opts.targetTerm ?? NORMAL_TERMS, first);
  const check = opts.check ?? checkRoadmap(student, roadmap, cur);
  const empty = (error: string | null): CriticalPath => ({
    combinationError: error,
    firstTerm: first,
    targetTerm,
    nodes: [],
    edges: [],
    delayTerms: 0,
    graduation: graduationCalendar(s, Math.max(check.graduationTerm, targetTerm)),
    load: null,
    mustNow: [],
    check,
  });
  let bundle;
  try {
    bundle = selectBundle(cur, s);
  } catch (e) {
    if (!(e instanceof BundleError)) throw e;
    return empty(e.message);
  }
  const report: Report = evaluate(cur, bundle, s);
  const passed = passedCodes(cur, s);
  const planned = plannedTerms(s, roadmap);
  const abroad = new Set(layoutOverseas(roadmap, s.completedTerms).flatMap((p) => p.terms.filter((t) => t.abroad).map((t) => t.term)));
  const areaVersions: { area: Area; name: string; version: UnitVersion }[] = [
    ...bundle.slots.map((x) => ({ area: x.role as Area, name: x.unit.name, version: x.version })),
    ...bundle.additions.filter((a) => a.type === 'minor').map((a) => ({ area: 'minor' as Area, name: a.unit.name, version: a.version })),
  ];
  const versions = [...bundle.slots.map((x) => x.version), ...bundle.additions.map((x) => x.version)];

  const nodes = new Map<string, CriticalNode>();
  const offeredOf = (code: string): (1 | 2)[] => {
    const c = cur.catalog.get(code);
    return c && !c.retired ? [...c.offered] : [];
  };
  const base = (id: string, code: string, source: CriticalSource, area: Area): CriticalNode => ({
    id,
    code,
    group: null,
    source,
    area,
    category: null,
    unitNames: [],
    credits: cur.catalog.get(code)?.credits ?? 0,
    offered: offeredOf(code),
    recentOffering: recentOfferingOf(cur, code),
    requires: [],
    recommendedRequires: [],
    earliest: null,
    latest: null,
    planned: planned.get(code) ?? null,
    effective: null,
    slack: null,
    oneYear: false,
    late: false,
    delayTerms: 0,
    noOffering: offeredOf(code).length === 0,
  });

  // 1) 전공기초·전공필수(판정이 아직 필요하다고 본 과목만)
  const missing: { area: Area; unitName: string; codes: string[] }[] = [
    ...report.slots.map((x) => ({ area: x.role as Area, unitName: x.unitName, codes: x.missingRequired })),
    ...report.additions.filter((a) => a.type === 'minor').map((a) => ({ area: 'minor' as Area, unitName: a.unitName, codes: a.missingRequired })),
  ];
  // 계획을 다 마쳐도 남는 필수 과목(점검의 판정). 지금 남은 필수 과목 가운데 계획에도 없고 계획을 마친 뒤에도 남지 않는 과목은
  // 그 이수구분 학점을 다른 필수 과목으로 채우는 것이라 꼭 들어야 하는 과목이 아니다.
  const projected = check.projected?.report ?? null;
  const stillMissing = new Set([...(projected?.slots ?? []), ...(projected?.additions ?? [])].flatMap((x) => x.missingRequired));
  const needed = (code: string) => planned.has(code) || !projected || stillMissing.has(code);
  for (const m of missing) {
    const version = areaVersions.find((v) => v.area === m.area)?.version;
    for (const code of m.codes) {
      if (!needed(code)) continue;
      const category = version?.courses.find((c) => c.code === code)?.category;
      const node = nodes.get(code) ?? { ...base(code, code, 'major', m.area), category: category === '전공기초' || category === '전공필수' ? category : null };
      if (!node.unitNames.includes(m.unitName)) node.unitNames.push(m.unitName);
      nodes.set(code, node);
    }
  }
  // 2) 교양필수 묶음(아직 채우지 못한 것). 계획한 인정 과목이 있으면 그 과목, 없으면 지금 열리는 첫 인정 과목
  const liberalStill = new Set((projected?.liberalDetail?.required ?? []).filter((g) => !g.done).map((g) => g.label));
  for (const g of report.liberalDetail?.required ?? []) {
    if (g.done) continue;
    if (projected && !liberalStill.has(g.label) && !g.options.some((c) => planned.has(c))) continue;
    const options = g.options.filter((c) => cur.catalog.has(c));
    const plannedOption = options.filter((c) => planned.has(c)).sort((a, b) => planned.get(a)! - planned.get(b)!)[0];
    const code = plannedOption ?? options.find((c) => offeredOf(c).length > 0) ?? options[0] ?? g.options[0];
    const offered = [...new Set(options.flatMap(offeredOf))].sort() as (1 | 2)[];
    const id = `liberal:${g.label}`;
    nodes.set(id, {
      ...base(id, code, 'liberal', 'liberal'),
      group: g.label,
      credits: g.credits,
      offered,
      noOffering: offered.length === 0,
      recentOffering: plannedOption ? recentOfferingOf(cur, plannedOption) : null,
      planned: plannedOption ? planned.get(plannedOption)! : null,
    });
  }
  // 3) 선수과목 체인(공식 선수과목만, 아직 듣지 않은 것)
  const officialRequires = (code: string) => [...new Set(versions.flatMap((v) => v.prerequisites.filter((p) => p.course === code && !p.source).flatMap((p) => p.requires)))].filter((r) => !hasPassed(cur, passed, r));
  const recommendedRequires = (code: string) => [...new Set(versions.flatMap((v) => v.prerequisites.filter((p) => p.course === code && p.source).flatMap((p) => p.requires)))].filter((r) => !hasPassed(cur, passed, r));
  const queue = [...nodes.values()].filter((n) => n.group === null).map((n) => n.code);
  for (let i = 0; i < queue.length; i++) {
    const code = queue[i];
    const node = nodes.get(code);
    if (!node) continue;
    node.recommendedRequires = recommendedRequires(code);
    for (const r of officialRequires(code)) {
      if (!nodes.has(r)) {
        const owner = areaVersions.find((v) => v.version.courses.some((c) => c.code === r));
        nodes.set(r, base(r, r, 'prerequisite', owner?.area ?? 'free'));
        queue.push(r);
      }
      if (!node.requires.includes(r)) node.requires.push(r);
    }
  }

  const list = [...nodes.values()];
  const canTake = (n: CriticalNode, t: number) => !abroad.has(t) && n.offered.includes(semesterOf(s, t));
  const firstFrom = (n: CriticalNode, from: number): number | null => {
    for (let t = Math.max(from, first); t <= LOOK_AHEAD; t++) if (canTake(n, t)) return t;
    return null;
  };

  // 가장 이른 학기와 들을 학기(앞에서부터, 선수과목 먼저)
  const memoE = new Map<string, number | null>();
  const memoF = new Map<string, number | null>();
  const visit = (id: string, memo: Map<string, number | null>, start: (n: CriticalNode) => number, stack: Set<string>): number | null => {
    if (memo.has(id)) return memo.get(id)!;
    const n = nodes.get(id)!;
    if (stack.has(id)) return null; // 선수과목이 돌고 돌면 계산하지 않는다
    stack.add(id);
    let after = start(n);
    for (const r of n.requires) {
      const t = visit(r, memo, start, stack);
      if (t === null) {
        after = Infinity;
        break;
      }
      after = Math.max(after, t + 1);
    }
    stack.delete(id);
    const t = n.noOffering || after === Infinity ? null : firstFrom(n, after);
    memo.set(id, t);
    return t;
  };
  for (const n of list) {
    n.earliest = visit(n.id, memoE, () => first, new Set());
    n.effective = visit(n.id, memoF, (x) => x.planned ?? first, new Set());
  }

  // 가장 늦은 학기(뒤에서부터, 뒤에 이어 들을 과목보다 앞)
  const successors = new Map<string, string[]>();
  for (const n of list) for (const r of n.requires) successors.set(r, [...(successors.get(r) ?? []), n.id]);
  const memoL = new Map<string, number | null>();
  const latestOf = (id: string, stack: Set<string>): number | null => {
    if (memoL.has(id)) return memoL.get(id)!;
    const n = nodes.get(id)!;
    if (n.noOffering || stack.has(id)) return null;
    stack.add(id);
    let bound = targetTerm;
    for (const next of successors.get(id) ?? []) {
      const l = latestOf(next, stack);
      if (l !== null) bound = Math.min(bound, l - 1);
    }
    stack.delete(id);
    // 지금 학기보다 앞으로도 세어(이미 늦은 정도를 알려고) 열리는 마지막 학기를 찾는다. 지난 학기는 해외 여부를 보지 않는다
    let t: number | null = null;
    for (let x = bound; x >= first - 4; x--) {
      if (x >= first ? canTake(n, x) : n.offered.includes(semesterOf(s, x))) {
        t = x;
        break;
      }
    }
    memoL.set(id, t);
    return t;
  };
  for (const n of list) {
    n.latest = latestOf(n.id, new Set());
    if (n.latest !== null && n.effective !== null) {
      n.slack = n.latest - n.effective;
      n.late = n.slack < 0;
      n.delayTerms = Math.max(0, -n.slack);
      n.oneYear = n.slack === 0 && n.offered.length === 1;
    } else if (n.effective === null && !n.noOffering) {
      // 내다보는 학기 안에 들을 수 있는 학기가 없음(해외 학기 등)
      n.late = true;
      n.delayTerms = Math.max(1, LOOK_AHEAD - targetTerm);
    }
  }

  const edges: CriticalEdge[] = [];
  for (const n of list) {
    for (const r of n.requires) edges.push({ from: r, to: n.id, kind: 'official' });
    for (const r of n.recommendedRequires) if (nodes.has(r) && !n.requires.includes(r)) edges.push({ from: r, to: n.id, kind: 'recommended' });
  }

  const delayTerms = Math.max(0, ...list.map((n) => n.delayTerms));
  const lastNeeded = Math.max(0, ...list.map((n) => n.effective ?? 0));
  // 졸업 학기(#79): 목표 학기를 고르지 않았고 이 계획으로 요건을 다 채우면, "다음에 다닐 학기"가 아니라 실제로 다니는 마지막 학기
  // (교과·비교과를 넣은 마지막 학기와 정규 8학기 가운데 늦은 쪽)에 졸업한다. 8학기를 마치고 다 채운 학생은 9학기가 아니라 8학기다.
  const lastPlanned = Math.max(s.completedTerms, ...roadmap.terms.filter((t) => t.term >= first && t.items.some((i) => !(i.kind === 'course' && i.status === 'dropped'))).map((t) => t.term));
  // 교과를 다 채웠는지로 본다(#77: 비교과 부족은 졸업 학기를 미루지 않고 shortfall.points로 따로 알린다)
  const short = check.shortfall;
  const academicDone = !!short && short.credits === 0 && short.units.length === 0 && (projected?.liberalDetail?.done ?? true) && !check.problems.some((p) => !ADVISORY_PROBLEMS.has(p.kind));
  const floor = opts.targetTerm === undefined && academicDone ? Math.min(targetTerm, Math.max(NORMAL_TERMS, lastPlanned)) : targetTerm;
  const gradTerm = Math.max(check.graduationTerm, floor + delayTerms, lastNeeded);

  // 학점 길이: 남은 학점 ÷ 목표 졸업 학기까지 본교에서 다니는 학기
  const cap = bundle.common.termCreditCap;
  const reg = bundle.common.registration;
  const studyTerms = Array.from({ length: targetTerm - first + 1 }, (_, i) => first + i).filter((t) => !abroad.has(t)).length;
  const remaining = report.remaining.credits;
  const average = studyTerms > 0 ? round1(remaining / studyTerms) : remaining;
  const extendedCap = check.creditRules?.extendedCap ?? cap;
  const load: CreditLoad = {
    remaining,
    terms: studyTerms,
    average,
    cap,
    extendedCap,
    seasonalMax: reg?.seasonalMaxCredits ?? null,
    level: average <= cap ? 'ok' : average <= extendedCap ? 'extended' : 'over',
  };

  const order = (n: CriticalNode) => n.effective ?? n.earliest ?? LOOK_AHEAD + 1;
  const sorted = list.sort((a, b) => order(a) - order(b) || (a.slack ?? 99) - (b.slack ?? 99) || a.id.localeCompare(b.id));
  return {
    combinationError: null,
    firstTerm: first,
    targetTerm,
    nodes: sorted,
    edges,
    delayTerms,
    graduation: graduationCalendar(s, gradTerm),
    load,
    mustNow: sorted.filter((n) => n.latest !== null && n.latest <= first && n.planned !== first && n.offered.includes(semesterOf(s, first))).map((n) => n.id),
    check,
  };
}
