// 남은 요건을 채우는 로드맵 초안을 만든다.
// 과목이 열리는 학기, 먼저 들어야 하는 과목, 학기당 수강 한도를 지키면서 앞 학기부터 채운다.
import { matchInVersion, selectBundle, type Bundle, type Curriculum } from '../curriculum/load';
import type { Area, Category, Student, UnitVersion } from '../curriculum/schema';
import { applyChange, type Change } from '../engine/assess';
import { evaluate, hasPassed, passedCodes, remainingMajor, type Report } from '../engine/evaluate';
import { NORMAL_TERMS } from '../engine/graduation';
import { offeringSemester } from '../engine/liberal';
import { collegeOf } from '../curriculum/directory';
import { requireStyles, styleFit, type CourseStyles, type StudyStyle } from '../curriculum/style';
import { consecutiveTerms, contextOf, gradeOf, loadExCatalog, planPoints, rankPrograms, recognizePoints, termCap, type ExCatalog, type FutureTerm, type TermRecognition } from '../extracurricular';
import type { PlanItem, PlanTerm } from './schema';
import { isOffered, recentOfferingOf, semesterOf, unmetPrerequisites } from './terms';

export interface DraftOptions {
  /** 지금 조합이 아닌 다른 조합으로 초안을 만들 때 */
  combination?: Change;
  /** 전공선택과 일반선택을 고를 때 먼저 넣을 과목(가져온 로드맵의 과목 등) */
  prefer?: string[];
  /** 몇 번째 학기까지 채워 볼지. 기본은 지금부터 10학기 */
  maxTerm?: number;
  /** 비교과 프로그램 목록. 기본은 src/data/extracurricular/programs.json */
  programs?: ExCatalog;
  /** 내 공부 스타일. 전공선택을 고를 때 정렬 점수로만 쓴다(필수 과목과 요건 계산은 그대로) */
  studyStyle?: StudyStyle | null;
  /** 수업 스타일 자료. studyStyle을 고르면 꼭 넘긴다 */
  styles?: CourseStyles;
}

export interface Draft {
  terms: PlanTerm[];
  /** 끝까지 넣지 못한 과목(열리는 학기가 없거나 선수과목이 풀리지 않음) */
  unplaced: string[];
  /** 마지막으로 교과목이 들어간 학기와 정규 8학기 가운데 늦은 쪽 */
  graduationTerm: number;
}

interface Task {
  code?: string;
  credits: number;
  area: Area;
  category?: Category;
  /** 교양 칸이면 채울 선택필수교양 분야 */
  liberalArea?: string;
  /** 낮을수록 먼저 넣는다 */
  rank: number;
  /** 이 학기(1·2학기)에만 넣는다. 1학년 교양필수는 단과대학별로 정해진 학기에 일괄 등록된다 */
  semester?: 1 | 2;
}

const PLACEHOLDER_CREDITS = 3;
/** 초안을 만들 때 미리 보는 학기 수 */
const LOOKAHEAD_TERMS = 10;

export function draftPlan(student: Student, cur: Curriculum, opts: DraftOptions = {}): Draft {
  const s = opts.combination ? applyChange(student, opts.combination) : student;
  const bundle = selectBundle(cur, s);
  const report = evaluate(cur, bundle, s);
  const passed = passedCodes(cur, s);
  const versions = allVersions(bundle);
  const prefer = opts.prefer ?? [];
  const first = s.completedTerms + 1;
  // 앞으로 다닐 학기(정규 학기까지, 남은 학점을 다 듣는 데 필요한 학기 수, 적어도 두 학기 가운데 긴 쪽)에
  // 1학기·2학기가 몇 번 오는지. 한 학기에만 열리는 과목을 고를 때 한쪽으로 쏠리지 않게 쓴다.
  const window = Math.max(NORMAL_TERMS - s.completedTerms, Math.ceil(report.remaining.credits / bundle.common.termCreditCap), 2);
  const capacity: Record<1 | 2, number> = { 1: 0, 2: 0 };
  for (let t = first; t < first + window; t++) capacity[semesterOf(s, t)] += bundle.common.termCreditCap;
  const cap = bundle.common.termCreditCap;
  const last = opts.maxTerm ?? first + LOOKAHEAD_TERMS - 1;
  /** 정규 학기 안에서는 같은 졸업 시기로 본다 */
  const finish = (r: { lastCourseTerm: number }) => Math.max(r.lastCourseTerm, NORMAL_TERMS);
  /** 앞의 안을 쓰되, 넣지 못한 과목이 더 많거나 졸업이 늦어지면 뒤의 안을 쓴다 */
  const better = <T extends { pending: Task[]; lastCourseTerm: number }>(a: T, b: () => T): T => {
    const other = b();
    return other.pending.length < a.pending.length || (other.pending.length === a.pending.length && finish(other) < finish(a)) ? other : a;
  };

  /**
   * avoidStale이 true면 전공선택을 고를 때 최근 학교 시간표에 열리지 않은 과목(recentOffering)을 뒤로 미룬다.
   * 그 때문에 졸업이 늦어지면(한 학기에만 열리는 과목이 몰리는 경우) 미루지 않은 안을 쓴다.
   */
  const attempt = (avoidStale: boolean) => {
    const tasks = collectTasks(cur, bundle, report, passed, prefer, capacity, requiredLiberalSemester(s, bundle, first), avoidStale, opts.studyStyle ?? null, opts.styles);
    // 계획에 넣은 과목의 선수과목이 빠져 있으면 함께 넣는다.
    for (let i = 0; i < tasks.length; i++) {
      const t = tasks[i];
      if (!t.code) continue;
      const planned = new Set(tasks.flatMap((x) => (x.code ? [x.code] : [])));
      for (const need of unmetPrerequisites(cur, versions, t.code, passed, planned)) {
        const course = cur.catalog.get(need);
        if (!course) continue;
        const owner = ownerOf(cur, bundle, need);
        tasks.push({ code: need, credits: course.credits, area: owner?.area ?? 'free', category: owner?.category, rank: 0 });
      }
    }
    // 다른 과목이 기다리는 과목을 먼저 넣는다. 같은 순위에서는 한 학기에만 열리는 과목을 먼저, 학점 칸을 맨 뒤에 넣는다.
    const awaited = new Set(versions.flatMap((v) => v.prerequisites.flatMap((p) => p.requires)));
    for (const t of tasks) if (t.code && awaited.has(t.code)) t.rank = Math.min(t.rank, 0);
    const flexibility = (t: Task) => (t.code ? (cur.catalog.get(t.code)?.offered.length ?? 2) : 3);
    // 최근 시간표에 열리지 않은 과목(recentOffering)은 순위와 학기 여유가 같으면 뒤에 넣는다(졸업이 늦어지지 않게 마지막 기준으로만 쓴다).
    const staleRank = (t: Task) => (t.code && recentOfferingOf(cur, t.code) ? 1 : 0);
    tasks.sort((a, b) => a.rank - b.rank || flexibility(a) - flexibility(b) || staleRank(a) - staleRank(b));

    const taskCodes = new Set(tasks.flatMap((t) => (t.code ? [t.code] : [])));

    /**
     * 앞 학기부터 채운다. ordered가 true면 권장 선수과목(수업계획서)도 계획 안에 있으면 그 뒤 학기에 넣는다.
     * 권장 순서 때문에 넣지 못하는 과목이 생기면 순서 없이 다시 채운 쪽을 쓴다(권장 사항이 졸업 계획을 막지 않게).
     */
    const run = (ordered: boolean) => {
      const terms: PlanTerm[] = [];
      const placedBefore = new Set<string>();
      let pending = tasks;
      let lastCourseTerm = s.completedTerms;
      for (let term = first; term <= last && pending.length > 0; term++) {
        const semester = semesterOf(s, term);
        const items: PlanItem[] = [];
        const placedNow: string[] = [];
        const rest: Task[] = [];
        let credits = 0;
        for (const t of pending) {
          const fits = credits + t.credits <= cap;
          const ready =
            (!t.semester || t.semester === semester) &&
            (!t.code ||
              (isOffered(cur, t.code, semester) &&
                unmetPrerequisites(cur, versions, t.code, passed, placedBefore).length === 0 &&
                (!ordered || unmetPrerequisites(cur, versions, t.code, passed, placedBefore, 'recommended').every((r) => !taskCodes.has(r)))));
          if (!fits || !ready) {
            rest.push(t);
            continue;
          }
          credits += t.credits;
          if (t.code) {
            items.push({ kind: 'course', code: t.code, area: t.area, status: 'planned' });
            placedNow.push(t.code);
          } else {
            items.push({ kind: 'credits', area: t.area, category: t.category, credits: t.credits, ...(t.liberalArea ? { liberalArea: t.liberalArea } : {}) });
          }
        }
        for (const code of placedNow) placedBefore.add(code);
        if (items.length > 0) lastCourseTerm = term;
        terms.push({ term, items });
        pending = rest;
      }
      while (terms.length > 0 && terms[terms.length - 1].items.length === 0) terms.pop();
      return { terms, pending, lastCourseTerm };
    };
    const orderedRun = run(true);
    return orderedRun.pending.length > 0 || finish(orderedRun) > NORMAL_TERMS ? better(orderedRun, () => run(false)) : orderedRun;
  };
  const avoiding = attempt(true);
  const { terms, pending, lastCourseTerm } = avoiding.pending.length > 0 || finish(avoiding) > NORMAL_TERMS ? better(avoiding, () => attempt(false)) : avoiding;

  fillProgramPoints(terms, s, cur, report.extracurricular, opts.programs);
  return {
    terms,
    unplaced: pending.flatMap((t) => (t.code ? [t.code] : [])),
    graduationTerm: Math.max(lastCourseTerm, terms.length > 0 ? terms[terms.length - 1].term : 0, NORMAL_TERMS),
  };
}

/**
 * 1학년 교양필수의 일괄 등록 학기(단과대학별). 아직 1학년(1~2번째 학기)이 남은 학생에게만 학기를 정해 준다.
 * 그 뒤 학기에는 두 학기 모두 열리므로 학기를 정하지 않는다.
 */
function requiredLiberalSemester(s: Student, bundle: Bundle, first: number): (code: string) => 1 | 2 | undefined {
  const rules = bundle.common.liberalRules;
  const college = collegeOf(s);
  const freshmanSemesters = new Set<1 | 2>();
  for (let t = first; t <= 2; t++) freshmanSemesters.add(semesterOf(s, t));
  return (code) => {
    if (!rules) return undefined;
    const sem = offeringSemester(rules, college, code);
    return sem && freshmanSemesters.has(sem) ? sem : undefined;
  };
}

function allVersions(bundle: Bundle): UnitVersion[] {
  return [...bundle.slots.map((x) => x.version), ...bundle.additions.map((x) => x.version)];
}

/** 과목이 지금 조합의 어느 전공, 어느 이수구분에 들어가는지 */
function ownerOf(cur: Curriculum, bundle: Bundle, code: string): { area: Area; category: Category } | null {
  for (const slot of bundle.slots) {
    const hit = matchInVersion(cur, slot.version, code);
    if (hit) return { area: slot.role, category: hit.category };
  }
  const minor = bundle.additions.find((a) => a.type === 'minor');
  const hit = minor ? matchInVersion(cur, minor.version, code) : null;
  return hit ? { area: 'minor', category: hit.category } : null;
}

/** 남은 요건을 과목과 학점 칸으로 바꾼다. */
function collectTasks(
  cur: Curriculum,
  bundle: Bundle,
  report: Report,
  passed: ReadonlySet<string>,
  prefer: string[],
  capacity: Record<1 | 2, number>,
  liberalSemester: (code: string) => 1 | 2 | undefined,
  avoidStale: boolean,
  studyStyle: StudyStyle | null,
  givenStyles: CourseStyles | undefined,
): Task[] {
  const { liberal, free, total } = report;
  const tasks: Task[] = [];
  const chosen = new Set<string>();
  const creditsOf = (code: string) => cur.catalog.get(code)?.credits ?? PLACEHOLDER_CREDITS;
  const preferRank = (code: string) => (prefer.includes(code) ? prefer.indexOf(code) : prefer.length);
  /** 최근 학교 시간표에 열리지 않은 과목(recentOffering)이면 1. 고를 여지가 있으면 뒤로 미룬다 */
  const stale = (code: string) => (avoidStale && recentOfferingOf(cur, code) ? 1 : 0);
  /** 공부 스타일에 맞는 정도(0~1). 고르지 않았으면 0이라 순서가 바뀌지 않는다 */
  const styles = studyStyle && studyStyle !== 'any' ? requireStyles(givenStyles) : null;
  const fit = (code: string) => (styles ? styleFit(styles.byCode.get(code), studyStyle) : 0);
  /** 한 학기에만 열리는 과목으로 이미 고른 학점 */
  const load: Record<1 | 2, number> = { 1: 0, 2: 0 };
  const onlyIn = (code: string): 1 | 2 | null => {
    const offered = cur.catalog.get(code)?.offered ?? [];
    return offered.length === 1 ? offered[0] : null;
  };
  /** 이 과목을 더 고르면 그 학기가 얼마나 차는지(두 학기 모두 열리면 0) */
  const pressure = (code: string) => {
    const sem = onlyIn(code);
    if (sem === null) return 0;
    return capacity[sem] > 0 ? (load[sem] + creditsOf(code)) / capacity[sem] : Number.POSITIVE_INFINITY;
  };
  const take = (code: string, area: Area, category: Category | undefined, rank: number) => {
    chosen.add(code);
    const sem = onlyIn(code);
    if (sem !== null) load[sem] += creditsOf(code);
    tasks.push({ code, credits: creditsOf(code), area, category, rank });
  };

  const buckets = [
    ...bundle.slots.map((slot, i) => ({ area: slot.role as Area, version: slot.version, by: report.slots[i].byCategory })),
    ...bundle.additions.flatMap((a) => {
      const r = report.additions.find((x) => x.unitId === a.unit.id);
      return a.type === 'minor' && r?.byCategory ? [{ area: 'minor' as Area, version: a.version, by: r.byCategory }] : [];
    }),
  ];
  /** 전공마다, 이수구분마다 더 채워야 할 학점 */
  const gaps = buckets.map((b) => {
    const required = (c: Category) => Math.max(0, b.by[c].required - b.by[c].earned);
    const base = { 전공기초: required('전공기초'), 전공필수: required('전공필수') };
    return { ...base, 전공선택: remainingMajor(b.by) - base.전공기초 - base.전공필수 };
  });

  // 1) 마이크로디그리: 전공 학점 안에서 겹쳐 인정되므로, 전공에 들어가는 과목부터 고른다.
  for (const md of bundle.additions) {
    if (md.type !== 'md') continue;
    let need = report.additions.find((x) => x.unitId === md.unit.id)?.remaining ?? 0;
    const candidates = md.version.courses
      .filter((c) => !hasPassed(cur, passed, c.code))
      .map((c) => ({ code: c.code, owner: ownerOf(cur, bundle, c.code) }))
      .sort((a, b) => Number(!a.owner) - Number(!b.owner) || preferRank(a.code) - preferRank(b.code));
    for (const c of candidates) {
      if (need <= 0) break;
      const i = c.owner ? buckets.findIndex((b) => b.area === c.owner!.area) : -1;
      if (c.owner && i >= 0) {
        gaps[i][c.owner.category] -= creditsOf(c.code);
        take(c.code, c.owner.area, c.owner.category, c.owner.category === '전공선택' ? 2 : 1);
      } else {
        // 전공에 들어가지 않는 과목: 교양 과목(AI 활용 마이크로디그리)이면 교양, 아니면 일반선택
        take(c.code, cur.catalog.get(c.code)?.liberalArts ? 'liberal' : 'free', undefined, 2);
      }
      need -= creditsOf(c.code);
    }
  }

  // 2) 전공: 모든 전공의 전공기초·전공필수 과목을 먼저 고른 뒤, 전공선택 과목을 모자란 학점만큼 고른다.
  //    전공선택은 가져온 로드맵의 과목(prefer)을 먼저, 그다음 한 학기에 쏠리지 않는 과목을 고른다.
  const candidatesOf = (i: number, category: Category) =>
    buckets[i].version.courses.filter((c) => c.category === category && !hasPassed(cur, passed, c.code) && !chosen.has(c.code));
  const leaveCredits = (i: number, category: Category) => {
    // 고를 과목이 모자라면 학점 칸으로 남긴다.
    for (; gaps[i][category] > 0; gaps[i][category] -= PLACEHOLDER_CREDITS) {
      tasks.push({ credits: Math.min(PLACEHOLDER_CREDITS, gaps[i][category]), area: buckets[i].area, category, rank: 3 });
    }
  };
  // 2-1) 전공기초·전공필수: 정해진 과목이므로 그대로 고른다.
  buckets.forEach((b, i) => {
    for (const category of ['전공기초', '전공필수'] as const) {
      for (const c of candidatesOf(i, category).sort((x, y) => preferRank(x.code) - preferRank(y.code))) {
        if (gaps[i][category] <= 0) break;
        gaps[i][category] -= creditsOf(c.code);
        take(c.code, b.area, category, 1);
      }
      leaveCredits(i, category);
    }
  });
  // 2-2) 전공선택: 남은 과목을 다 들어야 하는 전공을 먼저 채우고, 고를 여지가 있는 전공은 가져온 로드맵의 과목(prefer),
  //      그다음 한 학기에 쏠리지 않는 과목 순으로 한 과목씩 고른다.
  buckets.forEach((b, i) => {
    const all = candidatesOf(i, '전공선택');
    if (all.reduce((a, c) => a + creditsOf(c.code), 0) > gaps[i]['전공선택']) return;
    for (const c of all) {
      gaps[i]['전공선택'] -= creditsOf(c.code);
      take(c.code, b.area, '전공선택', 2);
    }
  });
  for (;;) {
    let pick: { i: number; code: string } | null = null;
    buckets.forEach((_, i) => {
      if (gaps[i]['전공선택'] <= 0) return;
      for (const c of candidatesOf(i, '전공선택')) {
        // 가져온 로드맵의 과목(prefer) → 그 학기가 넘치지 않는 과목 → 최근 시간표에 열린 과목 → 공부 스타일에 맞는 과목 → 한 학기에 덜 쏠리는 과목 순
        const p = pick as { i: number; code: string } | null;
        const over = (code: string) => (pressure(code) > 1 ? 1 : 0);
        const order = p ? preferRank(c.code) - preferRank(p.code) || over(c.code) - over(p.code) || stale(c.code) - stale(p.code) || fit(p.code) - fit(c.code) || pressure(c.code) - pressure(p.code) : -1;
        if (order < 0) pick = { i, code: c.code };
      }
    });
    if (!pick) break;
    const { i, code } = pick as { i: number; code: string };
    gaps[i]['전공선택'] -= creditsOf(code);
    take(code, buckets[i].area, '전공선택', 2);
  }
  buckets.forEach((_, i) => leaveCredits(i, '전공선택'));

  // 3) 교양 세부 요건: 교양필수 묶음은 지금 열리는 과목으로(1학년이면 단과대학별 일괄 등록 학기에), 비어 있는 선택필수교양 영역은
  //    "그 영역 한 과목" 칸으로 넣는다. 영역 학점(24학번 이후 15학점)이 모자라면 영역 칸을 더 넣는다.
  let liberalPlanned = 0;
  const detail = report.liberalDetail;
  if (detail) {
    for (const g of detail.required) {
      if (g.done) continue;
      const option = g.options.find((code) => !cur.catalog.get(code)?.retired && !hasPassed(cur, passed, code) && !chosen.has(code));
      if (!option) continue;
      take(option, 'liberal', undefined, 1);
      const semester = liberalSemester(option);
      // 1학년 일괄 등록 과목은 그 학기에 먼저 넣는다.
      if (semester) Object.assign(tasks[tasks.length - 1], { semester, rank: 0 });
      liberalPlanned += creditsOf(option);
    }
    const dist = detail.distribution;
    const open = (dist?.areas ?? [])
      .filter((a) => !a.done)
      .map((a) => ({ name: a.name, credits: Math.min(...[...cur.catalog.values()].filter((c) => c.liberalArea === a.name && !c.retired).map((c) => c.credits)) }))
      .filter((a) => Number.isFinite(a.credits))
      .sort((x, y) => x.credits - y.credits);
    const picked = open.slice(0, dist?.needAreas ?? 0);
    let areaPlanned = 0;
    for (const a of picked) {
      tasks.push({ credits: a.credits, area: 'liberal', liberalArea: a.name, rank: 4 });
      areaPlanned += a.credits;
    }
    // 영역 학점이 모자라면 남은 빈 영역부터, 없으면 첫 영역으로 3학점 칸을 더 넣는다.
    const more = [...open.slice(picked.length).map((a) => a.name), ...(dist?.areas.map((a) => a.name) ?? [])];
    for (let left = (dist?.needCredits ?? 0) - areaPlanned, i = 0; left > 0 && more.length > 0; left -= PLACEHOLDER_CREDITS, i++) {
      tasks.push({ credits: PLACEHOLDER_CREDITS, area: 'liberal', liberalArea: more[Math.min(i, more.length - 1)], rank: 4 });
      areaPlanned += PLACEHOLDER_CREDITS;
    }
    liberalPlanned += areaPlanned;
  }

  // 4) 교양 총학점, 일반선택, 그래도 총 학점이 모자라면 일반선택으로 채운다.
  const pushCredits = (area: Area, amount: number, rank: number) => {
    for (let left = amount; left > 0; left -= PLACEHOLDER_CREDITS) tasks.push({ credits: Math.min(PLACEHOLDER_CREDITS, left), area, rank });
  };
  // 교양으로 고른 과목·칸(교양필수, 영역 칸, 교양 과목인 마이크로디그리 과목)을 뺀 만큼
  const liberalTaken = tasks.filter((t) => t.area === 'liberal').reduce((a, t) => a + t.credits, 0);
  pushCredits('liberal', Math.max(0, liberal.required - liberal.earned - Math.max(liberalPlanned, liberalTaken)), 4);
  const freeTaken = tasks.filter((t) => t.area === 'free').reduce((a, t) => a + t.credits, 0);
  pushCredits('free', Math.max(0, free.required - free.earned - freeTaken), 5);
  const plannedCredits = tasks.reduce((a, t) => a + t.credits, 0);
  pushCredits('free', Math.max(0, total.required - total.earned - plannedCredits), 5);
  return tasks;
}

/** 이 학기에 계획한 비교과포인트(접은 것은 빼고) */
export function plannedPoints(term: PlanTerm): number {
  return term.items.reduce((sum, i) => sum + (i.kind === 'activity' && i.status !== 'dropped' ? i.points : 0), 0);
}

/** 이 학기에 계획한 비교과 프로그램 id(접은 것은 빼고) */
export function programIdsOf(term: PlanTerm): string[] {
  return term.items.flatMap((i) => (i.kind === 'activity' && i.status !== 'dropped' && i.programId ? [i.programId] : []));
}

/** 프로그램을 정하지 않은 비교과 칸의 이름(fillActivityPoints가 넣는다) */
export const GENERIC_ACTIVITY = '비교과 프로그램';

/** 비교과 인정 규칙과 남은 포인트(evaluate()의 report.extracurricular) */
export type PointNeed = Pick<Report['extracurricular'], 'remaining' | 'perTermCap' | 'carryOverCap' | 'carriedIn' | 'finalTermFrom' | 'finalTermCap'> & { carriedCounted?: number };

/**
 * 지금 학기부터 인정받아야 할 포인트. report.remaining은 이번 학기로 넘어온 이월(carriedCounted)을 이미 뺀 값이고(AE-1),
 * 학기별 인정(pointRecognition)은 그 이월을 이번 학기 인정분에 다시 넣어 세므로 둘을 맞춘다
 */
export const pointsGoalFromNow = (need: PointNeed): number => need.remaining + (need.carriedCounted ?? 0);

/** first~last 학기의 비교과 인정 현황(학기 한도, 이월). 계획에 없는 학기는 0점으로 센다 */
export function pointRecognition(terms: PlanTerm[], first: number, last: number, need: PointNeed): TermRecognition[] {
  const byTerm = new Map(terms.map((t) => [t.term, t]));
  return recognizePoints(
    consecutiveTerms(first, last, (term) => {
      const t = byTerm.get(term);
      return t ? plannedPoints(t) : 0;
    }),
    need,
    need.carriedIn,
  );
}

/**
 * 남은 비교과포인트 가운데 아직 계획하지 않은 만큼을 맞춤 비교과 프로그램(lib/extracurricular)으로 채운다.
 * 지금 학기부터 정규 8학기(또는 계획의 마지막 학기)까지, 학기마다 인정 한도에서 이미 찬 만큼(넘어온 포인트 포함)을 빼고 나눠 넣는다.
 * 이월을 써도 한 학기에 인정되는 최대치는 같으므로 자동 계획은 학기 한도를 넘기지 않는다.
 * 넣을 프로그램이 모자라면 나머지는 프로그램을 정하지 않은 칸(GENERIC_ACTIVITY)으로 둔다.
 */
export function fillProgramPoints(terms: PlanTerm[], s: Student, cur: Curriculum, need: PointNeed, catalog: ExCatalog = loadExCatalog()): void {
  const first = s.completedTerms + 1;
  const last = Math.max(first, NORMAL_TERMS, ...terms.map((t) => t.term));
  const byTerm = new Map(terms.map((t) => [t.term, t]));
  const recognition = pointRecognition(terms, first, last, need);
  const future: FutureTerm[] = recognition.map((r) => {
    const t = byTerm.get(r.term);
    // 이미 찬 인정 한도: 넘어온 포인트 + 계획한 포인트(한도를 넘긴 학기는 꽉 찬 것으로 본다)
    return { term: r.term, semester: semesterOf(s, r.term), grade: gradeOf(r.term), planned: Math.min(termCap(need, r.term), r.carriedIn + r.earned), programIds: t ? programIdsOf(t) : [] };
  });
  const left = pointsGoalFromNow(need) - recognition.reduce((sum, r) => sum + r.recognized, 0);
  if (left > 0) {
    const used = new Set(terms.flatMap(programIdsOf));
    const { picks } = planPoints(rankPrograms(catalog, contextOf(s, cur, catalog)), future, left, (term) => termCap(need, term), used);
    for (const pick of picks) {
      const program = catalog.byId.get(pick.programId);
      if (!program) continue;
      let t = byTerm.get(pick.term);
      if (!t) {
        t = { term: pick.term, items: [] };
        terms.push(t);
        byTerm.set(pick.term, t);
      }
      t.items.push({ kind: 'activity', name: program.name, points: pick.points, programId: program.id, status: 'planned' });
    }
    terms.sort((a, b) => a.term - b.term);
  }
  fillActivityPoints(terms, first, need);
}

/**
 * 남은 비교과포인트 가운데 아직 계획하지 않은 만큼을 학기에 고르게 나눠 넣는다(10점 단위, 학기 인정 한도 안에서).
 * 이미 계획한 비교과는 그대로 두고, 모자라면 학기를 뒤에 더한다.
 */
export function fillActivityPoints(terms: PlanTerm[], firstTerm: number, need: PointNeed, label = GENERIC_ACTIVITY): void {
  let last = Math.max(firstTerm, ...terms.map((t) => t.term));
  const usage = () => pointRecognition(terms, firstTerm, last, need);
  const leftNow = () => pointsGoalFromNow(need) - usage().reduce((sum, r) => sum + r.recognized, 0);
  const roomOf = (r: TermRecognition) => Math.max(0, termCap(need, r.term) - r.carriedIn - r.earned);
  let left = leftNow();
  if (left <= 0) return;
  while (usage().reduce((sum, r) => sum + roomOf(r), 0) < leftNow()) last += 1;
  left = leftNow();
  const open = usage().filter((r) => roomOf(r) > 0);
  open.forEach((r, i) => {
    if (left <= 0) return;
    const share = Math.min(roomOf(r), left, Math.ceil(left / (open.length - i) / 10) * 10);
    let t = terms.find((x) => x.term === r.term);
    if (!t) {
      t = { term: r.term, items: [] };
      terms.push(t);
    }
    t.items.push({ kind: 'activity', name: label, points: share, status: 'planned' });
    left -= share;
  });
  terms.sort((a, b) => a.term - b.term);
}
