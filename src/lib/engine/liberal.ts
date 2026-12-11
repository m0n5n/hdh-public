// 교양 세부 요건 판정: 교양필수 묶음, 선택필수교양 배분이수(영역 수·학점), 자율선택.
// 규칙은 common.json의 liberalRules(학번별 판, scripts/liberal-import.mts가 학교 자료로 쓴다)이고, 화면 문장은 만들지 않는다.
import { sameCourses, type Curriculum } from '../curriculum/load';
import type { Course, CourseRecord, LiberalGroup, LiberalRules, LiberalVariant, Student } from '../curriculum/schema';

export interface LiberalGroupReport {
  label: string;
  credits: number;
  /** 이 묶음에 센 과목의 학점(면제면 0) */
  earned: number;
  done: boolean;
  /** 영어 우수자 면제로 채운 것으로 본 묶음 */
  exempt: boolean;
  english: boolean;
  /** 인정 과목 전체(옛 과목 포함) */
  options: string[];
  /** 이 묶음에 센 과목. 한 과목은 한 묶음에만 센다 */
  taken: string | null;
}
export interface LiberalAreaReport {
  name: string;
  earned: number;
  done: boolean;
  /** 이 영역으로 센 과목(들은 학기의 영역 기준) */
  courses: string[];
}
/** 교양 세부 요건의 판정. 학번에 세부 요건이 없으면 Report.liberalDetail이 null이다. */
export interface LiberalDetail {
  /** 적용한 학번 판 이름(예: "19~23학번") */
  label: string;
  /** 적용한 예외(상상력인재학부, 글로벌인재학부). 없으면 null */
  variant: string | null;
  required: LiberalGroupReport[];
  distribution: {
    minAreas: number;
    /** 영역 과목 학점 합계의 최소. 없으면 null(영역 수만 본다) */
    minCredits: number | null;
    /** 영역으로 센 학점 합계 */
    earnedCredits: number;
    areas: LiberalAreaReport[];
    doneAreas: number;
    /** 더 채워야 할 영역 수 */
    needAreas: number;
    /** 더 채워야 할 영역 학점(minCredits가 없으면 0) */
    needCredits: number;
  } | null;
  /** 자율선택: 교양 학점 가운데 교양필수·배분이수로 센 것을 뺀 학점. required가 null이면 범위로만 안내된 학번 */
  free: { earned: number; required: number | null };
  englishExempt: boolean;
  /** 세부 요건을 채우려면 교양을 적어도 몇 학점 더 들어야 하는지(교양 총학점과 별개로 센 값) */
  gapCredits: number;
  done: boolean;
}

/** 학생 소속·학번에 맞는 예외(variants)를 적용한 규칙 */
export function liberalRulesFor(rules: LiberalRules, student: Pick<Student, 'affiliation' | 'admissionYear'>): { rules: LiberalRules; variant: LiberalVariant | null } {
  const variant = rules.variants.find((v) => v.affiliation === student.affiliation && (v.fromYear === undefined || student.admissionYear >= v.fromYear)) ?? null;
  if (!variant) return { rules, variant: null };
  let required: LiberalGroup[] = variant.required ?? rules.required;
  if (variant.replace) required = required.map((g) => ({ ...g, oneOf: variant.replace!.find((r) => r.label === g.label)?.oneOf ?? g.oneOf }));
  return {
    rules: { ...rules, required, distribution: variant.distribution ?? rules.distribution, freeCredits: variant.freeCredits ?? rules.freeCredits },
    variant,
  };
}

/**
 * 그 학기에 그 과목의 과목군(시간표 표기). 영역 기록이 없거나 첫 기록보다 앞 학기면 null.
 * 기록 사이 빈 학기(그 학기에는 안 열림)는 앞 기록을, 마지막 기록보다 뒤 학기(로드맵에 계획한 과목)는 마지막 기록을 따른다.
 */
export function areaAt(course: Pick<Course, 'liberalAreas' | 'liberalArea'>, term: string): string | null {
  const spans = course.liberalAreas;
  if (!spans || spans.length === 0) return course.liberalArea ?? null;
  let found: string | null = null;
  for (const s of spans) {
    if (s.from <= term) found = s.area;
    if (s.from <= term && term <= s.to) return s.area;
  }
  return found;
}

/** 최대 이분 매칭: 묶음마다 한 과목, 한 과목은 한 묶음. 채운 묶음 수가 가장 많아지게 고른다. */
function assignGroups(groups: LiberalGroup[], candidates: { code: string; credits: number }[], fits: (g: LiberalGroup, code: string) => boolean): (number | null)[] {
  const owner: (number | null)[] = candidates.map(() => null);
  const groupOf: (number | null)[] = groups.map(() => null);
  const tryGroup = (gi: number, seen: Set<number>): boolean => {
    for (let ci = 0; ci < candidates.length; ci++) {
      if (seen.has(ci) || candidates[ci].credits < groups[gi].credits || !fits(groups[gi], candidates[ci].code)) continue;
      seen.add(ci);
      const other = owner[ci];
      if (other === null || tryGroup(other, seen)) {
        owner[ci] = gi;
        groupOf[gi] = ci;
        return true;
      }
    }
    return false;
  };
  groups.forEach((_, gi) => tryGroup(gi, new Set()));
  return groupOf;
}

export interface LiberalInput {
  /** 통과한 과목 기록(같은 과목은 마지막 기록만) */
  records: Pick<CourseRecord, 'code' | 'term'>[];
  /** 로드맵에서 영역만 정한 교양 칸의 학점(영역 → 학점) */
  extraByArea: ReadonlyMap<string, number>;
  /** 교양으로 센 학점 합계(Report.liberal.earned) */
  liberalEarned: number;
  englishExempt: boolean;
}

// 영역마다 지금 열리는 교양 과목 가운데 가장 적은 학점. 교육과정마다 한 번만 센다(AF-1: 자동 배치가 판정을 여러 번 부르며 과목 사전을 매번 훑었다). 값은 전과 같다
const cheapestCache = new WeakMap<Curriculum, ReadonlyMap<string, number>>();
function cheapestByArea(cur: Curriculum): ReadonlyMap<string, number> {
  let m = cheapestCache.get(cur);
  if (!m) {
    const out = new Map<string, number>();
    for (const c of cur.catalog.values()) {
      if (!c.liberalArea || c.retired) continue;
      out.set(c.liberalArea, Math.min(out.get(c.liberalArea) ?? Infinity, c.credits));
    }
    m = out;
    cheapestCache.set(cur, m);
  }
  return m;
}

export function liberalDetailOf(cur: Curriculum, base: LiberalRules, student: Pick<Student, 'affiliation' | 'admissionYear'>, input: LiberalInput): LiberalDetail {
  const { rules, variant } = liberalRulesFor(base, student);
  const creditsOf = (code: string) => cur.catalog.get(code)?.credits ?? 0;
  const records = [...input.records].filter((r) => cur.catalog.has(r.code)).sort((a, b) => a.term.localeCompare(b.term) || a.code.localeCompare(b.code));
  const exempt = input.englishExempt && rules.englishExemption !== null;

  // 1) 교양필수 묶음
  const active = rules.required.filter((g) => !(exempt && g.english));
  const fits = (g: LiberalGroup, code: string) => g.oneOf.includes(code) || [...sameCourses(cur, code)].some((c) => g.oneOf.includes(c));
  const groupOf = assignGroups(active, records.map((r) => ({ code: r.code, credits: creditsOf(r.code) })), fits);
  const used = new Set<number>(groupOf.filter((x): x is number => x !== null));
  const required: LiberalGroupReport[] = rules.required.map((g) => {
    const i = active.indexOf(g);
    if (i < 0) return { label: g.label, credits: g.credits, earned: 0, done: true, exempt: true, english: g.english, options: g.oneOf, taken: null };
    const ci = groupOf[i];
    const taken = ci === null ? null : records[ci].code;
    const earned = taken ? creditsOf(taken) : 0;
    return { label: g.label, credits: g.credits, earned, done: earned >= g.credits, exempt: false, english: g.english, options: g.oneOf, taken };
  });
  const requiredEarned = required.reduce((a, g) => a + g.earned, 0);
  let gapCredits = required.reduce((a, g) => a + (g.done ? 0 : g.credits - g.earned), 0);

  // 2) 선택필수교양 배분이수: 들은 학기의 영역으로 센다. 19~23학번의 옛 교양필수는 표에 적힌 영역으로 인정한다.
  let distribution: LiberalDetail['distribution'] = null;
  let distCounted = 0;
  const dist = rules.distribution;
  if (dist) {
    const legacy = new Map(rules.legacyAreaCredit.flatMap((l) => l.codes.map((code) => [code, l.area] as const)));
    const byArea = new Map(dist.areas.map((a) => [a, { earned: input.extraByArea.get(a) ?? 0, courses: [] as string[] }]));
    records.forEach((r, i) => {
      if (used.has(i)) return;
      const area = legacy.get(r.code) ?? areaAt(cur.catalog.get(r.code)!, r.term);
      const slot = area ? byArea.get(area) : undefined;
      if (!slot) return;
      slot.earned += creditsOf(r.code);
      slot.courses.push(r.code);
    });
    const areas = dist.areas.map((name) => ({ name, earned: byArea.get(name)!.earned, done: byArea.get(name)!.earned > 0, courses: byArea.get(name)!.courses }));
    const earnedCredits = areas.reduce((a, x) => a + x.earned, 0);
    const doneAreas = areas.filter((a) => a.done).length;
    const needAreas = Math.max(0, dist.minAreas - doneAreas);
    const needCredits = dist.minCredits === null ? 0 : Math.max(0, dist.minCredits - earnedCredits);
    // 비어 있는 영역마다 지금 열리는 과목 가운데 가장 적은 학점을 골라, 그중 적은 쪽부터 needAreas개를 더한다.
    const minByArea = cheapestByArea(cur);
    const cheapest = areas
      .filter((a) => !a.done)
      .map((a) => minByArea.get(a.name) ?? Infinity)
      .filter(Number.isFinite)
      .sort((x, y) => x - y);
    const areaGap = cheapest.slice(0, needAreas).reduce((a, x) => a + x, 0);
    gapCredits += areaGap + Math.max(0, needCredits - areaGap);
    distCounted = dist.minCredits === null ? earnedCredits : Math.min(earnedCredits, dist.minCredits);
    distribution = { minAreas: dist.minAreas, minCredits: dist.minCredits, earnedCredits, areas, doneAreas, needAreas, needCredits };
  }

  const done = required.every((g) => g.done) && (distribution ? distribution.needAreas === 0 && distribution.needCredits === 0 : true);
  return {
    label: rules.label,
    variant: variant?.who ?? null,
    required,
    distribution,
    free: { earned: Math.max(0, input.liberalEarned - requiredEarned - distCounted), required: rules.freeCredits },
    englishExempt: exempt,
    gapCredits,
    done,
  };
}

/** 단과대학별 1학년 교양필수 일괄 등록 학기. 정해진 학기가 없으면 null */
export function offeringSemester(rules: LiberalRules, college: string | null, code: string): 1 | 2 | null {
  if (!college) return null;
  for (const o of rules.offeringByCollege) {
    if (!o.codes.includes(code)) continue;
    if (o.terms[1].includes(college)) return 1;
    if (o.terms[2].includes(college)) return 2;
  }
  return null;
}
