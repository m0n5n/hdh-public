// 트랙 조합(AN-3): 트랙 두 개 → 갈 수 있는 진로, 4년 과목, 함께 들을 때 알아 둘 것.
// 진로는 책자 글 그대로(lib/career/trackCareers), 과목 자리는 홈 · 로드맵과 같은 자동 배치(lib/roadmap autoPlan),
// 재학생의 남은 학점 · 졸업 시기는 트랙 바꾸면?과 같은 checkChange로 센다. 점수는 만들지 않는다.
// 문장은 만들지 않고 종류와 값만 돌려준다. 오늘 날짜 · 무작위 값을 쓰지 않는다.
import { nearestUnitVersion, matchInVersion, type Curriculum } from '../curriculum/load';
import type { Category, Student } from '../curriculum/schema';
import { assess, passedCodes } from '../engine';
import { adoptAutoPlan, autoPlanFor, type AutoLabels } from '../change/auto';
import { changedStudent, checkChange, type ChangeRequest } from '../change';
import { autoPlan, pickPlan, type AutoPlan } from '../roadmap/auto-plan';
import { inProgressOf, withInProgress } from '../roadmap/inprogress';
import { rebaseRoadmap } from '../roadmap/rebase';
import type { Roadmap } from '../roadmap/schema';
import { courseNameKey, recentOfferingOf } from '../roadmap/terms';
import type { PairRecommend, TrackCareers } from '../career/trackCareers';
import aliasJson from '../../data/career/career-alias.json';
import { topicWeight, topicsIn } from '../career/topics';

const NORMAL_TERMS = 8;
/** 트랙마다 보여 줄 진로에 가까운 전공선택 수 */
export const NEAR_MAX = 3;
/** 다른 소속 학생을 정해진 인원만 뽑는 단과대학(책자 · 학교 안내, change-rules.json quotas) */
export const QUOTA_COLLEGE = '창의융합대학';

// ---------- 고를 수 있는 전공 ----------
export interface PairUnit {
  id: string;
  name: string;
  college: string;
  /** 모집단위(학부 · 학과). 같은 학부의 짝을 먼저 보인다(D-067) */
  school: string;
  /** 제2전공으로 고를 수는 있지만 선발 인원과 졸업요건을 따로 확인해야 하는 학과 */
  needsCheck: boolean;
}

/** 함께 고를 수 있는 전공: 2026 책자에 소개된 트랙 전부와 창의융합대학 학과(졸업요건 확인 필요). 단과대 → 이름 가나다순 */
export function pairUnits(cur: Curriculum, careers: TrackCareers, collegeOf: (unitId: string) => string | null): PairUnit[] {
  return [...careers.byUnit.keys()]
    .flatMap((id) => {
      const u = cur.units.get(id);
      const college = collegeOf(id) ?? u?.college;
      if (!u || !college) return [];
      const dept = u.kind === 'department';
      return u.kind === 'track' || (dept && college === QUOTA_COLLEGE) ? [{ id, name: u.name, college, school: u.affiliation, needsCheck: dept }] : [];
    })
    .sort((a, b) => Number(a.needsCheck) - Number(b.needsCheck) || a.college.localeCompare(b.college, 'ko') || a.name.localeCompare(b.name, 'ko'));
}

/**
 * 제1전공을 자기 학과 · 전공에서 고르는 모집단위(학교 전공트랙제도 "전공 및 학과 학생의 트랙 선택", https://www.hansung.ac.kr/hansung/6213/subview.do).
 * 같은 규정에 있는 창의융합대학 학과는 pairUnits에 이미 있다. 규정에 이름이 없는 글로벌인재대학 · 미래플러스대학 학과는 넣지 않는다(확인 필요)
 */
const FIRST_MAJOR_AFFILIATIONS: readonly string[] = ['예술학부', '뷰티디자인매니지먼트학과'];
/** 제1전공 칸에만 더하는 학과 · 전공(책자에 소개된 것). 제2전공으로는 고르지 않는다 */
export function firstMajorUnits(cur: Curriculum, careers: TrackCareers, collegeOf: (unitId: string) => string | null): PairUnit[] {
  return [...careers.byUnit.keys()]
    .flatMap((id): PairUnit[] => {
      const u = cur.units.get(id);
      const college = collegeOf(id) ?? u?.college;
      return u && college && u.kind === 'department' && FIRST_MAJOR_AFFILIATIONS.includes(u.affiliation) ? [{ id, name: u.name, college, school: u.affiliation, needsCheck: true }] : [];
    })
    .sort((a, b) => a.college.localeCompare(b.college, 'ko') || a.name.localeCompare(b.name, 'ko'));
}

// ---------- 진로 ----------
export interface PairCareers {
  /** 책자가 추천한 짝이면 그 줄(두 트랙의 표에 모두 있으면 둘). 순서를 바꿔 골라도 같다 */
  recommends: PairRecommend[];
  /** 두 트랙의 진로 목록에 똑같이 적힌 직업(가나다순) */
  shared: string[];
  /** 트랙마다의 진로(책자 순서) */
  jobs: Record<string, string[]>;
  /** 책자에 직업 이름이 없는 트랙의 진출 분야 */
  workplaces: Record<string, string[]>;
  /** 책자 쪽수 */
  pages: Record<string, number>;
}

const squash = (s: string) => s.toLowerCase().replace(/\s+/g, '');

/** b가 null이면 제2전공 없이 a 하나만(단일전공) */
export function pairCareers(careers: TrackCareers, a: string, b: string | null): PairCareers {
  const ids = b ? [a, b] : [a];
  const rows = !b ? [] : [...(careers.recommends.get(a) ?? []).filter((r) => r.to === b), ...(careers.recommends.get(b) ?? []).filter((r) => r.to === a)];
  const jobs = Object.fromEntries(ids.map((id) => [id, careers.byUnit.get(id)?.jobs ?? []]));
  const other = new Set((b ? jobs[b] : []).map(squash));
  return {
    recommends: rows.sort((x, y) => x.rank - y.rank || x.page - y.page || x.from.localeCompare(y.from)),
    shared: jobs[a].filter((j) => other.has(squash(j))).sort((x, y) => x.localeCompare(y, 'ko')),
    jobs,
    workplaces: Object.fromEntries(ids.map((id) => [id, careers.byUnit.get(id)?.workplaces ?? []])),
    pages: Object.fromEntries(ids.flatMap((id) => (careers.byUnit.has(id) ? [[id, careers.byUnit.get(id)!.page]] : []))),
  };
}

// ---------- 함께할 트랙의 순서 ----------
export type PartnerWhy =
  /** 책자 추천. reverse: 상대 트랙의 표에만 있음 */
  | { kind: 'book'; recommend: PairRecommend; reverse: boolean }
  /** 고른 진로가 그 트랙의 진로 목록에 적혀 있음 */
  | { kind: 'job'; job: string }
  | { kind: 'college'; same: boolean };

export interface Partner {
  unit: PairUnit;
  sameCollege: boolean;
  sameSchool: boolean;
  why: PartnerWhy;
}

/** 책자의 추천 구분 가운데 같은 전공을 더 깊게 하는 짝(경제 + 경제, 경영 + 경영) */
export const DEEPER = '전공 심화';

/**
 * 함께할 트랙(D-067): 같은 학부의 전공 심화 짝 → 같은 학부의 다른 책자 추천 → 같은 학부의 나머지 → 다른 학부의 책자 추천(구분 · 순위 순)
 * → 고른 진로가 적힌 트랙 → 나머지(단과대 · 이름 가나다). 점수는 없다
 */
export function partnersOf(careers: TrackCareers, units: readonly PairUnit[], a: Pick<PairUnit, 'id' | 'college' | 'school'>, job: string | null): Partner[] {
  const mine = careers.recommends.get(a.id) ?? [];
  const rows = units
    .filter((u) => u.id !== a.id)
    .map((unit, i) => {
      const sameCollege = unit.college === a.college;
      const sameSchool = unit.school === a.school;
      const at = mine.findIndex((r) => r.to === unit.id);
      const back = at < 0 ? (careers.recommends.get(unit.id) ?? []).find((r) => r.to === a.id) : undefined;
      const hit = job ? careers.byUnit.get(unit.id)?.jobs.find((j) => squash(j) === squash(job)) : undefined;
      const why: PartnerWhy = at >= 0 ? { kind: 'book', recommend: mine[at], reverse: false } : back ? { kind: 'book', recommend: back, reverse: true } : hit ? { kind: 'job', job: hit } : { kind: 'college', same: sameCollege };
      const order = at >= 0 ? at : back ? 1000 + back.rank * 100 + i : hit ? 10000 + i : 20000 + i;
      const near = !sameSchool ? 2 : why.kind === 'book' && why.recommend.kind === DEEPER ? 0 : 1;
      return { unit, sameCollege, sameSchool, why, order: near * 100000 + order };
    });
  return rows.sort((x, y) => x.order - y.order).map(({ unit, sameCollege, sameSchool, why }) => ({ unit, sameCollege, sameSchool, why }));
}

// ---------- 진로 이름으로 찾기 ----------
export interface CareerSearch {
  tracks: { unit: PairUnit; jobs: string[] }[];
  /** 진로 분야에 그 말이 있는 책자 추천 짝(양쪽 표에 있으면 하나) */
  pairs: PairRecommend[];
  /** 책자에 없는 말이라 같은 뜻의 이 말로 찾았다(프로그래머 → 개발자) */
  as?: string;
}

/** 이름 그대로 찾은 결과가 없을 때 바꿔 찾는 같은 뜻의 말(HDH가 고른 말, 학교 공식 아님) */
const SAME_MEANING = (aliasJson as { words: { say: string[]; as: string }[] }).words;
/** 학생이 쓴 말 → 책자의 말. 없으면 null */
export function bookWordFor(query: string): string | null {
  const q = squash(query);
  return q.length < 2 ? null : (SAME_MEANING.find((w) => w.say.some((s) => q === squash(s) || (q.length > 2 && q.includes(squash(s)))))?.as ?? null);
}

export function searchCareers(careers: TrackCareers, units: readonly PairUnit[], query: string): CareerSearch {
  const exact = searchExact(careers, units, query);
  if (exact.tracks.length + exact.pairs.length > 0) return exact;
  const as = bookWordFor(query);
  return as ? { ...searchExact(careers, units, as), as } : exact;
}

function searchExact(careers: TrackCareers, units: readonly PairUnit[], query: string): CareerSearch {
  const q = squash(query);
  if (q.length === 0) return { tracks: [], pairs: [] };
  const byId = new Map(units.map((u) => [u.id, u]));
  const tracks = units.flatMap((unit) => {
    const jobs = (careers.byUnit.get(unit.id)?.jobs ?? []).filter((j) => squash(j).includes(q));
    return jobs.length > 0 ? [{ unit, jobs }] : [];
  });
  const seen = new Set<string>();
  const pairs = [...careers.recommends.values()].flat().filter((r) => {
    if (!byId.has(r.from) || !byId.has(r.to) || !squash(r.field).includes(q)) return false;
    const key = [r.from, r.to].sort().join('|');
    return !seen.has(key) && !!seen.add(key);
  });
  return { tracks: tracks.sort((x, y) => y.jobs.length - x.jobs.length), pairs };
}

// ---------- 진로에 가까운 전공선택 ----------
export interface NearCourse {
  code: string;
  /** 진로 이름과 과목 이름에 함께 있는 낱말 */
  words: string[];
  /** 최근 시간표에 열리지 않음 */
  stale: boolean;
}

/**
 * 진로 이름과 같은 낱말이 과목 이름에 있는 전공선택(lib/career/goalCourses와 같은 방식). 같은 낱말이 많은 것부터, 같으면 과목표 순서.
 * 최근 시간표에 열리지 않은 과목은 뒤로. 다른 트랙에서 이미 고른 과목과 이름이 같은 과목은 뺀다
 */
export function nearElectives(cur: Curriculum, admissionYear: number, unitId: string, career: string, skip: ReadonlySet<string> = new Set()): NearCourse[] {
  const unit = cur.units.get(unitId);
  if (!unit) return [];
  const topics = topicsIn(career);
  if (topics.length === 0) return [];
  const { version } = nearestUnitVersion(unit, admissionYear);
  const names = new Set(skip);
  return version.courses
    .filter((c) => c.category === '전공선택')
    .flatMap((c, i) => {
      const course = cur.catalog.get(c.code);
      if (!course || course.retired) return [];
      const own = new Set(topicsIn(course.name).map((t) => t.word));
      const hit = topics.filter((t) => own.has(t.word)).map((t) => t.word);
      const words = hit.filter((w) => !hit.some((o) => o !== w && o.includes(w)));
      return hit.length > 0 ? [{ code: c.code, name: courseNameKey(course.name), words, n: hit.reduce((sum, w) => sum + topicWeight(w), 0), stale: !!recentOfferingOf(cur, c.code), i }] : [];
    })
    .sort((x, y) => Number(x.stale) - Number(y.stale) || y.n - x.n || x.i - y.i)
    .filter((x) => !names.has(x.name) && !!names.add(x.name))
    .slice(0, NEAR_MAX)
    .map(({ code, words, stale }) => ({ code, words, stale }));
}

/** 두 트랙의 진로에 가까운 전공선택. 같은 과목을 두 번 보여 주지 않는다 */
export function pairElectives(cur: Curriculum, admissionYear: number, units: readonly string[], career: string | null): Record<string, NearCourse[]> {
  const out: Record<string, NearCourse[]> = {};
  const used = new Set<string>();
  for (const id of units) {
    out[id] = career ? nearElectives(cur, admissionYear, id, career, used) : [];
    for (const c of out[id]) used.add(courseNameKey(cur.catalog.get(c.code)!.name));
  }
  return out;
}

// ---------- 함께 들을 때 ----------
/** 두 과목표에 같이 있는 과목(대체 인정 포함). 전공 학점은 한 트랙에서만 인정된다. 순서를 바꿔 골라도 같다 */
export function sharedCourses(cur: Curriculum, admissionYear: number, a: string, b: string): string[] {
  const version = (id: string) => nearestUnitVersion(cur.units.get(id)!, admissionYear).version;
  const [va, vb] = [version(a), version(b)];
  const names = new Map<string, string>();
  for (const [from, to] of [[va, vb], [vb, va]] as const)
    for (const c of from.courses) {
      if (!cur.catalog.has(c.code) || !matchInVersion(cur, to, c.code)) continue;
      const key = courseNameKey(cur.catalog.get(c.code)!.name);
      const now = names.get(key);
      if (!now || c.code < now) names.set(key, c.code);
    }
  return [...names].sort((x, y) => x[0].localeCompare(y[0], 'ko')).map(([, code]) => code);
}

export interface PlannedCourse {
  code: string;
  term: number;
  slot: 'primary' | 'secondary';
  category: Category;
  stale: boolean;
}

export interface PairPlan {
  /** 자동 배치가 놓은 전공기초 · 전공필수(학기 순) */
  required: PlannedCourse[];
  /** 전공기초 · 전공필수가 가장 많은 학기(같으면 앞 학기). 없으면 null */
  busiest: { term: number; count: number } | null;
  /** 정규 8학기 안에 졸업에 필요한 교과를 다 채우는지 */
  inEight: boolean;
  /** 배치에 넣은 필수 가운데 최근 시간표에 열리지 않은 과목 */
  staleRequired: string[];
  /** 넣지 못한 과목 */
  unplaced: string[];
  graduation: AutoPlan['verdict']['graduation'];
}

export function readPlan(plan: AutoPlan): PairPlan {
  const required = plan.terms.flatMap((t) =>
    t.items.flatMap((i): PlannedCourse[] =>
      i.code && (i.area === 'primary' || i.area === 'secondary') && (i.category === '전공기초' || i.category === '전공필수') ? [{ code: i.code, term: t.term, slot: i.area, category: i.category, stale: i.offeringCheck }] : [],
    ),
  );
  const count = new Map<number, number>();
  for (const r of required) count.set(r.term, (count.get(r.term) ?? 0) + 1);
  const busiest = [...count].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0];
  return {
    required,
    busiest: busiest ? { term: busiest[0], count: busiest[1] } : null,
    inEight: plan.verdict.ok && plan.verdict.graduation.term <= NORMAL_TERMS,
    staleRequired: required.filter((r) => r.stale).map((r) => r.code),
    unplaced: plan.unmet.flatMap((u) => (u.kind === 'course' ? [u.code] : [])),
    graduation: plan.verdict.graduation,
  };
}

/** 처음부터(1학년 1학기) 이 조합으로 다니는 계획. student는 기록이 없는 학생 값 */
export function freshPairPlan(student: Student, cur: Curriculum, prefer: readonly string[] = []): AutoPlan {
  return pickPlan(autoPlan(student, cur, prefer.length > 0 ? { prefer: [...prefer] } : {})).plan;
}

// ---------- 재학생 ----------
/** 지금 조합에서 a · b로 가려면 바꿀 자리. 두 자리를 맞바꾼 것은 같은 조합으로 본다. b가 null(제2전공 없음)이면 제2 자리는 건드리지 않는다 */
export function pairRequests(student: Student, a: string, b: string | null): ChangeRequest[] {
  const { primary, secondary } = student.slots;
  if ((primary === a && secondary === b) || (primary === b && secondary === a)) return [];
  const first: ChangeRequest[] = primary === a ? [] : [{ type: 'slot', role: 'primary', unit: a }];
  const second: ChangeRequest[] = !b || secondary === b ? [] : [{ type: 'slot', role: 'secondary', unit: b }];
  // 제2트랙이던 것을 제1트랙으로 올리면 제2트랙부터 비켜야 같은 전공이 두 자리에 놓이지 않는다
  return secondary === a ? [...second, ...first] : [...first, ...second];
}

export interface PairForStudent {
  /** 0: 지금 조합 그대로 */
  changes: number;
  /** 이번 학기 수강 중 과목을 마쳤다고 보고 더 들어야 할 학점 */
  remainingCredits: number;
  /** 지금 조합으로 남은 학점 */
  nowCredits: number;
  graduationTerm: number;
  nowTerm: number;
  error: string | null;
}

/** 지금까지 들은 과목으로 본 남은 학점과 졸업 시기. 트랙 바꾸면?과 같은 함수(checkChange)를 쓴다 */
export function pairForStudent(student: Student, roadmap: Pick<Roadmap, 'terms'>, a: string, b: string, cur: Curriculum): PairForStudent {
  const inProgress = inProgressOf(student, roadmap);
  const done = withInProgress(student, inProgress, cur);
  const now = assess(done, cur).report.remaining.credits;
  const requests = pairRequests(student, a, b);
  if (requests.length === 0) {
    const term = pickPlan(autoPlan(done, cur)).plan.verdict.graduation.term;
    return { changes: 0, remainingCredits: now, nowCredits: now, graduationTerm: term, nowTerm: term, error: null };
  }
  const last = requests[requests.length - 1];
  // 자리를 하나만 바꾸면 트랙 바꾸면?과 똑같이 부르고, 둘이면 앞의 것을 바꾼 학생에게 이어서 센다
  const check = requests.length === 1 ? checkChange(student, last, cur, { inProgress }) : checkChange(changedStudent(done, requests[0], cur), last, cur);
  const nowTerm = check.graduation && requests.length === 1 ? check.graduation.before : pickPlan(autoPlan(done, cur)).plan.verdict.graduation.term;
  return { changes: requests.length, remainingCredits: check.after?.report.remaining.credits ?? 0, nowCredits: now, graduationTerm: check.graduation?.after ?? nowTerm, nowTerm, error: check.error };
}

/** 이 조합으로 자동 배치한 로드맵(원본은 그대로). 조합을 계산할 수 없으면 null */
export function pairRoadmap(student: Student, roadmap: Roadmap, a: string, b: string | null, cur: Curriculum, opts: { prefer?: readonly string[]; labels?: AutoLabels } = {}): { roadmap: Roadmap; plan: AutoPlan } | null {
  const requests = pairRequests(student, a, b);
  let changed = withInProgress(student, inProgressOf(student, roadmap), cur);
  for (const r of requests) changed = changedStudent(changed, r, cur);
  let base = roadmap;
  for (const r of requests.slice(0, -1)) if (r.type === 'slot' && r.role !== 'minor') base = rebaseRoadmap(student, base, cur, r.role, r.unit).roadmap;
  // 로드맵이 학생의 조합과 다르게 바뀌어 있으면(다른 조합을 받아 둔 뒤) 바꾸지 않는 자리도 학생의 조합으로 되돌린다
  for (const role of ['primary', 'secondary'] as const) {
    const unit = requests.length === 0 ? student.slots[role] : role === 'primary' ? a : b;
    if (unit && base.slots[role] !== unit) base = rebaseRoadmap(student, base, cur, role, unit).roadmap;
  }
  const basis = { id: requests.length > 0 ? ('change' as const) : ('now' as const), request: requests[requests.length - 1] ?? null, student: changed };
  const passed = passedCodes(cur, changed);
  const prefer = (opts.prefer ?? []).filter((c) => !passed.has(c));
  const { plan } = pickPlan(autoPlanFor(student, base, basis, cur, { ...(opts.labels ? { labels: opts.labels } : {}), ...(prefer.length > 0 ? { prefer } : {}) }));
  if (plan.combinationError) return null;
  return { roadmap: adoptAutoPlan(student, base, basis, plan, cur), plan };
}
