// 성적표 붙여넣기·온보딩 화면에 보일 값. 계산은 lib/entry(인식·검산)와 lib/engine(판정)이 하고, 여기서는 문장과 줄을 만든다.
import { entrySelf } from '../../content/entrySelf';
import { openMajor } from '../../content/openMajor';
import { records } from '../../content/records';
import { singleMajor } from '../../content/singleMajor';
import { ko } from '../../content/ko';
import { affiliationReform, OPEN_MAJOR, openMajorEntries, unitReform, type Directory, type DirectoryEntry } from '../../lib/curriculum/directory';
import { selectBundle, type Bundle, type Curriculum, matchInVersion } from '../../lib/curriculum/load';
import type { Area, Category, Student } from '../../lib/curriculum/schema';
import { assess, type Report } from '../../lib/engine';
import { bookGoalId, type Job } from '../../lib/career';
import type { PageCareers } from '../../lib/career/pageCareers';
import type { TrackCareers } from '../../lib/career/trackCareers';
import { parsePoints } from '../../lib/entry/parse-points';
import { attendedTerms, checkTotals, sumCourses, unknownCourses, type CheckStatus, type ParsedTerm, type TotalsCheck, type TranscriptParse } from '../../lib/entry/parse-transcript';

const e = ko.entry.paste;

export type RowTone = 'ok' | 'warn' | 'muted';
export interface CheckRow {
  key: string;
  label: string;
  /** "17학점 · 평점총계 63.5" */
  line: string;
  status: CheckStatus;
  text: string;
  tone: RowTone;
}
export interface CourseRow {
  key: string;
  term: string;
  name: string;
  code: string;
  credits: number;
  grade: string;
  category: string;
  area: string;
  retake: boolean;
  /** 확인이 필요한 까닭(트랙 칸 없음 등). 없으면 null */
  note: string | null;
}
export interface UnknownRow {
  /** buildStudent choices의 열쇠("학기:코드") */
  key: string;
  term: string;
  name: string;
  code: string;
  credits: number;
  grade: string;
}
/** 한 학기 최대 21학점 + 계절학기 6학점 */
export const HEAVY_TERM = 27;
export interface TranscriptView {
  /** 과목이 하나라도 있으면 true */
  any: boolean;
  summary: string;
  /** 입학년도 확인 질문. 학번이 없으면 null */
  yearAsk: string | null;
  admissionYear: number | null;
  affiliation: string | null;
  terms: CheckRow[];
  overall: CheckRow;
  /** 계절학기가 있으면 안내 문장 */
  seasonNote: string | null;
  /** 한 학기에 들을 수 없는 학점(두 학기가 합쳐졌을 때) */
  heavy: string | null;
  courses: CourseRow[];
  unknown: UnknownRow[];
  unread: string[];
  ungraded: { code: string; name: string; credits: number; area: Area }[];
}

function statusText(c: TotalsCheck): { text: string; tone: RowTone } {
  switch (c.status) {
    case 'match':
      return { text: e.status.match, tone: 'ok' };
    case 'fewer':
      return { text: e.status.fewer(c.creditGap), tone: 'warn' };
    case 'more':
      return { text: e.status.more(-c.creditGap), tone: 'warn' };
    case 'no-total':
      return { text: e.status.noTotal, tone: 'muted' };
    default:
      return { text: e.status.empty, tone: 'muted' };
  }
}

const termLabel = (t: Pick<ParsedTerm, 'year' | 'semester' | 'season'>) => e.termLabel(t.year, t.semester, t.season);

export function buildTranscriptView(p: TranscriptParse, isKnown: (code: string) => boolean, isDept = false): TranscriptView {
  const check = checkTotals(p);
  const total = sumCourses(p.courses);
  const labelOf = new Map(p.terms.map((t) => [t.key, termLabel(t)]));
  const row = (c: TotalsCheck, label: string): CheckRow => ({ key: c.key, label, line: e.line(c.site.earned, c.site.points), status: c.status, ...statusText(c) });
  const areaText = isDept ? e.areaDept : e.area;
  return {
    any: p.courses.length > 0,
    summary: p.courses.length > 0 ? e.summary(p.courses.length, total.earned) : e.nothing,
    yearAsk: p.header.admissionYear !== null ? e.yearAsk(p.header.admissionYear) : null,
    admissionYear: p.header.admissionYear,
    affiliation: p.header.affiliation,
    terms: check.terms.map((c) => row(c, labelOf.get(c.key) ?? c.key)),
    overall: row(check.overall, e.overall),
    seasonNote: p.terms.some((t) => t.season) ? e.seasonNote : null,
    heavy: p.terms.filter((t) => !t.season && t.courses.reduce((n, c) => n + c.credits, 0) > HEAVY_TERM).map((t) => `${labelOf.get(t.key) ?? t.key} · ${records.heavyTerm}`)[0] ?? null,
    courses: p.courses.map((c) => ({
      key: `${c.termKey}:${c.code}:${c.line}`,
      term: labelOf.get(c.termKey) ?? c.term,
      name: c.name,
      code: c.code,
      credits: c.credits,
      grade: c.grade ?? '',
      category: c.category ?? '',
      area: areaText[c.area] ?? c.area,
      retake: c.retake,
      note: c.areaGuessed ? e.areaGuessed : null,
    })),
    unknown: unknownCourses(p, isKnown).map((c) => ({ key: `${c.term}:${c.code}`, term: labelOf.get(c.termKey) ?? c.term, name: c.name, code: c.code, credits: c.credits, grade: c.grade ?? '' })),
    unread: p.unreadLines.map((l) => `${l.line}: ${l.text}`),
    ungraded: p.ungraded.map((c) => ({ code: c.code, name: c.name, credits: c.credits, area: c.area })),
  };
}

// ---------- 학교 화면과 사이트 계산 비교 ----------

export interface CompareRow {
  label: string;
  school: string;
  site: string;
  same: boolean;
}
export interface CompareView {
  rows: CompareRow[];
  conclusion: string;
  allSame: boolean;
}

const sumCat = (r: Report, cat: Category) => r.slots.reduce((n, s) => n + s.byCategory[cat].earned, 0);

/**
 * 붙여 넣은 이수구분별 합계 표와 개인별 이수 현황 표의 숫자를 엔진 판정(report)과 나란히 놓는다. 두 표가 모두 없으면 null.
 * 교양은 교필·선필교·일교를 더한 값을 엔진의 교양 학점과, 전기·전필·전선은 모든 전공 자리의 합과 비교한다.
 */
export function buildSchoolCompare(p: TranscriptParse, report: Report, isDept = false): CompareView | null {
  const rows: CompareRow[] = [];
  const r = e.compareRow;
  const push = (label: string, school: number, site: number, schoolReq?: number, siteReq?: number) =>
    rows.push({ label, school: e.cell(school, schoolReq), site: e.cell(site, schoolReq === undefined ? undefined : siteReq), same: school === site && (schoolReq === undefined || schoolReq === siteReq) });
  const cats = p.schoolCategories;
  if (cats) {
    const has = (k: string) => cats[k] !== undefined;
    if (has('합계') || has('계')) push(r.total, cats['합계'] ?? cats['계'], report.total.earned);
    if (has('교필') || has('선필교') || has('일교')) push(r.liberal, (cats['교필'] ?? 0) + (cats['선필교'] ?? 0) + (cats['일교'] ?? 0), report.liberal.earned);
    if (has('전기')) push(r.basic, cats['전기'], sumCat(report, '전공기초'));
    if (has('전필')) push(r.required, cats['전필'], sumCat(report, '전공필수'));
    if (has('전선')) push(r.elective, cats['전선'], sumCat(report, '전공선택'));
    if (has('일선')) push(r.free, cats['일선'], report.free.earned);
  }
  const slotName = isDept ? e.areaDept : e.area;
  for (const u of p.unitRows) {
    if (u.slot === 'total') {
      const [c] = u.cells;
      const site = report.slots.reduce((n, s) => ({ earned: n.earned + s.earned, required: n.required + s.required }), { earned: 0, required: 0 });
      push(r.majorTotal, c.earned, site.earned, c.required, site.required);
      continue;
    }
    const slot = report.slots.find((s) => s.role === u.slot);
    const label = slotName[u.slot];
    const [basic, required, subtotal] = u.cells;
    // 표에 있는데 사이트에 그 자리가 없으면(예: 부전공 0 / (0)) 0으로 본다
    const by = slot?.byCategory;
    if (basic) push(r.unitBasic(label), basic.earned, by?.전공기초.earned ?? 0, basic.required, by?.전공기초.required ?? 0);
    if (required) push(r.unitRequired(label), required.earned, by?.전공필수.earned ?? 0, required.required, by?.전공필수.required ?? 0);
    if (subtotal) push(r.unitTotal(label), subtotal.earned, slot?.earned ?? 0, subtotal.required, slot?.required ?? 0);
  }
  if (rows.length === 0) return null;
  const diff = rows.filter((x) => !x.same).map((x) => x.label);
  return { rows, allSame: diff.length === 0, conclusion: diff.length === 0 ? e.compareAllSame : e.compareSomeDiff(diff) };
}

// ---------- 1단계: 고르기 ----------

export interface Option {
  id: string;
  label: string;
}

/** 고를 수 있는 단위인지. 신입생은 지금 뽑는 트랙만(currentUnits), 재학생은 모두 */
export type UnitFilter = (unitId: string) => boolean;
const everyUnit: UnitFilter = () => true;
/** 트랙가이드북(2026)이 다루는 첫 입학연도. 그 전에 입학했으면 옛 트랙을 듣고 있을 수 있다 */
const GUIDEBOOK_YEAR = 2026;
/**
 * 신입생이 고를 트랙: 2026 트랙가이드북에 있는 트랙만. 옛 트랙(예: 사물인터넷트랙, IT융합공학부)은 새로 고를 수 없다.
 * 책자에 없어도 학과 · 계약학과는 그대로 둔다(책자는 트랙제를 소개한다)
 */
export const currentUnits = (cur: Pick<Curriculum, 'units'>, careers: Pick<TrackCareers, 'byUnit'>, admissionYear: number): UnitFilter =>
  admissionYear < GUIDEBOOK_YEAR ? everyUnit : (id) => cur.units.get(id)?.kind !== 'track' || careers.byUnit.has(id);

/** 고를 수 있는 단위가 있는 소속(학교 목록 순서). 상상력인재학부(자유전공)는 자기 단위가 없지만 모든 트랙 · 학과에서 고른다 */
export function affiliationOptions(dir: Directory, cur: Curriculum, offered: UnitFilter = everyUnit): Option[] {
  const seen = new Set<string>();
  const out: Option[] = [];
  for (const e of dir.entries) {
    if (seen.has(e.affiliation)) continue;
    if (e.affiliation === OPEN_MAJOR) {
      seen.add(e.affiliation);
      out.push({ id: OPEN_MAJOR, label: openMajor.option(OPEN_MAJOR) });
      continue;
    }
    if (!e.unitId || !cur.units.has(e.unitId) || !offered(e.unitId)) continue;
    seen.add(e.affiliation);
    const label = e.affiliation === '학과소개' ? `${e.college}` : e.affiliation;
    // 신입생은 새 이름만 알 수 있어 함께 보인다. 고르는 값(id)은 지금 이름 그대로다
    const next = affiliationReform(dir, e.college, e.affiliation);
    out.push({ id: e.affiliation, label: next ? (next.kind === 'belongs' ? ko.units.joins(label, next.when, next.to) : ko.units.renamed(label, next.when, [next.to])) : label });
  }
  return out;
}

const unitOption = (dir: Directory, e: DirectoryEntry): Option => {
  const next = unitReform(dir, e);
  return { id: e.unitId!, label: next ? ko.units.renamed(e.name, next.when, [next.to]) : e.name };
};
/** 그 소속의 트랙·학과(제1트랙 고르기). 상상력인재학부는 예술학부를 뺀 모든 트랙·학과 */
export function unitsOfAffiliation(dir: Directory, cur: Curriculum, affiliation: string, offered: UnitFilter = everyUnit): Option[] {
  const list = affiliation === OPEN_MAJOR ? openMajorEntries(dir, 'primary') : dir.entries.filter((x) => x.affiliation === affiliation);
  return list.filter((x) => x.unitId && cur.units.has(x.unitId) && offered(x.unitId)).map((x) => unitOption(dir, x));
}

export interface OptionGroup {
  label: string;
  options: Option[];
}
/** 제2트랙 칸: 제1트랙과 같은 학부가 먼저(D-067), 그다음 나머지. 상상력인재학부는 학교가 정한 48개 안에서 */
export function secondGroups(dir: Directory, cur: Curriculum, affiliation: string, primary: string, offered: UnitFilter = everyUnit): OptionGroup[] {
  const school = affiliation === OPEN_MAJOR ? (dir.byUnit.get(primary)?.affiliation ?? null) : affiliation;
  const open = affiliation === OPEN_MAJOR ? new Set(openMajorEntries(dir, 'secondary').map((e) => e.unitId)) : null;
  const all = [...cur.units.values()].filter((u) => u.kind !== 'md' && u.id !== primary && offered(u.id) && (!open || open.has(u.id)));
  const option = (u: { id: string; name: string }): Option => ({ id: u.id, label: u.name });
  const near = all.filter((u) => school !== null && dir.byUnit.get(u.id)?.affiliation === school);
  const rest = all.filter((u) => !near.includes(u));
  return [
    { label: openMajor.sameSchool, options: near.map(option) },
    { label: near.length > 0 ? openMajor.otherSchool : openMajor.allSchool, options: rest.map(option) },
  ].filter((g) => g.options.length > 0);
}
/** 상상력인재학부의 제1트랙 칸은 쉰 개 가까이 되어 학부마다 묶는다. 다른 소속은 묶지 않는다(null) */
export function firstGroups(dir: Directory, affiliation: string, units: readonly Option[]): OptionGroup[] | null {
  if (affiliation !== OPEN_MAJOR) return null;
  const out: OptionGroup[] = [];
  for (const u of units) {
    const label = dir.byUnit.get(u.id)?.affiliation ?? '';
    const g = out.find((x) => x.label === label);
    if (g) g.options.push(u);
    else out.push({ label, options: [u] });
  }
  return out;
}

/** 이만큼 넘게 모자라면 빈 칸이 아니라 과목표가 짧은 것이다(전공선택 한 과목은 자료 차이일 수 있다) */
const SHORT_LIST_CREDITS = 3;
/**
 * 과목표의 전공 과목을 다 들어도 전공기초 · 전공필수 · 전공선택을 채울 수 없는 전공(계약학과처럼 학교 홈페이지에 과목 일부만 있는 곳). 로드맵에 빈칸이 많이 남으므로 고를 때 먼저 알린다.
 * 없으면 null
 */
export function shortCourseList(cur: Curriculum, s: Student): string | null {
  let bundle: Bundle;
  try {
    bundle = selectBundle(cur, s);
  } catch {
    return null;
  }
  for (const slot of bundle.slots) {
    const listed = { 전공기초: 0, 전공필수: 0, 전공선택: 0 };
    for (const c of slot.version.courses) {
      const info = cur.catalog.get(c.code);
      if (info && !info.retired) listed[c.category] += info.credits;
    }
    const basic = slot.min.전공기초 - listed.전공기초;
    const required = slot.min.전공필수 - listed.전공필수;
    // 기초 · 필수를 넘게 들은 학점은 전공선택으로 센다
    const elective = slot.min.전공선택 - listed.전공선택 + Math.min(basic, 0) + Math.min(required, 0);
    const missing = Math.max(basic, 0) + Math.max(required, 0) + Math.max(elective, 0);
    if (missing > SHORT_LIST_CREDITS) return openMajor.shortList(slot.unit.name, missing);
  }
  return null;
}

/** 소속의 단과대학(창의융합대학 심화전공처럼 단과대학에 따라 학점이 다른 규칙에 쓴다). 모르면 null */
export function collegeOfUnit(dir: Directory, unitId: string): string | null {
  return dir.byUnit.get(unitId)?.college ?? null;
}

/** 입학년도 선택지: 교육과정 판이 있는 해부터 기준 연도까지(새 학번이 위) */
export function admissionYears(cur: Curriculum, thisYear: number): number[] {
  const from = Math.min(...cur.commons.map((c) => c.years.from));
  return Array.from({ length: thisYear - from + 1 }, (_, i) => thisYear - i);
}

/** 신입생이 고를 입학연도의 처음 값(AN-1): 12월부터는 다음 해 입학(합격자 발표 뒤), 그 전에는 올해 */
export function freshmanYear(today: string): number {
  return Number(today.slice(0, 4)) + (today.slice(5, 7) === '12' ? 1 : 0);
}

/** 신입생의 이수 과정: 두 번째 전공을 골랐으면 융합전공 I, 학과 전공만이면 심화전공 */
export const freshmanProgram = (secondary: string | undefined): string => (secondary ? 'convergence-1' : 'deep');

/** 입력 화면에서 고른 이수 과정과 자리 */
export interface MajorPick {
  program: string;
  slots: Record<'primary' | 'secondary' | 'minor', string>;
}
/** 제2전공 칸의 "없음" */
export const NO_SECOND = 'none';
const TWO = 'convergence-1';
const ONE = 'deep';
/**
 * 제1 자리를 바꾼다. 학과 · 전공은 단일전공(심화전공)으로 시작하고 고르지 않은 제2전공을 남기지 않는다.
 * 학교 전공트랙제도 "단일전공도 선택 가능"(https://www.hansung.ac.kr/hansung/6213/subview.do). 트랙은 두 개를 골라야 해서 심화전공이면 융합전공 I로 되돌린다
 */
export function pickPrimary(cur: Curriculum, now: MajorPick, primary: string): MajorPick {
  if (cur.units.get(primary)?.kind === 'department') return { program: ONE, slots: { ...now.slots, primary, secondary: '' } };
  return { program: now.program === ONE ? TWO : now.program, slots: { ...now.slots, primary, secondary: now.slots.secondary === primary ? '' : now.slots.secondary } };
}
/** 소속을 고르면 그 소속의 첫 전공을 제1로, 트랙제면 두 번째 트랙을 제2로 둔다 */
export function pickAffiliationMajors(cur: Curriculum, now: MajorPick, units: readonly Option[]): MajorPick {
  const got = pickPrimary(cur, now, units[0]?.id ?? '');
  return got.program === ONE || !units[1] ? got : { ...got, slots: { ...got.slots, secondary: units[1].id } };
}
/** 학과 학생의 제2전공 칸: "없음"이면 심화전공, 고르면 융합전공 I */
export const pickSecond = (now: MajorPick, id: string): MajorPick => (id === NO_SECOND || !id ? { program: ONE, slots: { ...now.slots, secondary: '' } } : { program: TWO, slots: { ...now.slots, secondary: id } });
/** 이수 과정을 직접 고른다. 심화전공이면 보이지 않는 제2전공을 남기지 않는다 */
export const pickProgram = (now: MajorPick, program: string): MajorPick => ({ program, slots: program === ONE ? { ...now.slots, secondary: '' } : now.slots });

/**
 * 규칙 자료를 확인한 해보다 뒤에 입학하는 학번이면 어느 학번의 기준으로 셌는지 한 줄(AN-1). 자료에 새 학번 줄을 지어내지 않고, 가장 최근 판을 그대로 쓴다는 것을 알린다.
 * 확인한 학번이면 null
 */
export function yearRuleNote(cur: Curriculum, year: number): string | null {
  const known = Number(cur.updatedAt.slice(0, 4));
  if (year <= known) return null;
  const common = cur.commons.find((c) => c.years.from <= year && (c.years.to === undefined || year <= c.years.to));
  return common ? ko.entry.yearRuleNote(year, common.years.from, known) : null;
}

/** 이수 과정 선택지와 자리(제1트랙·제2트랙·부전공) */
export function programOptions(cur: Curriculum, year: number): (Option & { roles: ('primary' | 'secondary' | 'minor')[] })[] {
  return cur.programs.filter((p) => p.years.from <= year && (p.years.to === undefined || year <= p.years.to)).map((p) => ({ id: p.id, label: p.name, roles: p.slots.map((s) => s.role) }));
}

/** 이 학생으로 판정할 수 있는지(규칙 묶음을 고를 수 있는지). 안 되면 화면 안내 문장 */
export function bundleProblem(cur: Curriculum, s: Student): string | null {
  try {
    selectBundle(cur, s);
    return null;
  } catch {
    return ko.entry.basic.bundleError;
  }
}

// ---------- 3단계: 이번 학기 과목 ----------

/** 과목 찾기: 이름이나 코드에 들어 있는 과목(옛 과목 제외) 최대 limit개 */
export function searchCourses(cur: Curriculum, query: string, limit = 8): Option[] {
  const q = query.replace(/\s/g, '').toLowerCase();
  if (!q) return [];
  const out: Option[] = [];
  for (const c of cur.catalog.values()) {
    if (c.retired) continue;
    if (c.name.replace(/\s/g, '').toLowerCase().includes(q) || c.code.toLowerCase().includes(q)) out.push({ id: c.code, label: `${c.name} · ${c.code} · ${c.credits}학점` });
    if (out.length >= limit) break;
  }
  return out;
}

/** 그 과목이 들어 있는 내 전공 자리(코드가 바뀐 같은 과목도 본다). 없으면 null */
export function majorOf(cur: Curriculum, s: Student, code: string): Area | null {
  try {
    const hit = selectBundle(cur, s).slots.find((slot) => matchInVersion(cur, slot.version, code));
    return hit ? (hit.role as Area) : null;
  } catch {
    return null;
  }
}

/**
 * 성적표에 이수구분이나 트랙 이름이 없어 어림한 자리를 고른 전공의 과목표로 바로잡는다(결정 79).
 * 구분 칸이 없으면 과목표에 있는 자리 → 교양 → 일반선택. "전필"처럼 전공인 것만 알면 과목표에 있는 자리(없으면 그대로)
 */
export function settleAreas(cur: Curriculum, s: Student, p: TranscriptParse): Student {
  const guessed = new Map(p.courses.filter((c) => c.areaGuessed).map((c) => [`${c.term}:${c.code}`, c.category]));
  if (guessed.size === 0) return s;
  return {
    ...s,
    records: s.records.map((r) => {
      const category = guessed.get(`${r.term}:${r.code}`);
      if (category === undefined) return r;
      return { ...r, area: majorOf(cur, s, r.code) ?? (category === null ? guessArea(cur, s, r.code) : r.area) };
    }),
  };
}

/** 성적표에는 일반선택인데 내 전공 과목표에 있는 과목 */
export function claimable(cur: Curriculum, s: Student): { code: string; term: string; area: Area }[] {
  return s.records.flatMap((r) => {
    if (r.area !== 'free' || r.grade === 'F' || r.grade === 'NP') return [];
    const area = majorOf(cur, s, r.code);
    return area ? [{ code: r.code, term: r.term, area }] : [];
  });
}

/** 수강 중 과목이 세어질 자리: 제1·제2 자리 과목표에 있으면 그 자리, 교양 과목이면 교양, 아니면 일반선택 */
export function guessArea(cur: Curriculum, s: Student, code: string): Area {
  try {
    const b = selectBundle(cur, s);
    for (const slot of b.slots) if (slot.version.courses.some((c) => c.code === code)) return slot.role === 'minor' ? 'minor' : slot.role;
  } catch {
    // 판정할 수 없는 조합이면 과목 사전만 본다
  }
  return cur.catalog.get(code)?.liberalArts ? 'liberal' : 'free';
}

// ---------- 4단계: 목표 졸업 학기 ----------

/** 목표 졸업 학기 선택지: 다음 학기부터 8학기(각 "YYYY-S") */
export function targetTerms(nextTerm: string, count = 8): Option[] {
  let [y, s] = nextTerm.split('-').map(Number);
  const out: Option[] = [];
  for (let i = 0; i < count; i++) {
    out.push({ id: `${y}-${s}`, label: ko.entry.goal.targetOption(y, s) });
    if (s === 2) {
      y++;
      s = 1;
    } else s = 2;
  }
  return out;
}

// ---------- 첫 화면 알림 ----------

/** "성적표에서 27과목을 읽었어요. 남은 학점 55" — 남은 학점은 졸업 학점(130) − 이수 학점(엔진 판정) */
export function welcomeText(courses: number, report: Report): string {
  if (courses === 0) return ko.entry.welcomeFresh(Math.max(0, report.total.required - report.total.earned));
  return ko.entry.welcome(courses, Math.max(0, report.total.required - report.total.earned));
}

// ---------- 미리 보기 ----------

/** 지금 고른 값과 읽은 성적표로 판정해 본다(비교 표에 쓴다). 판정할 수 없는 조합이면 null */
export function previewReport(cur: Curriculum, student: Student): Report | null {
  try {
    return assess(student, cur).report;
  } catch {
    return null;
  }
}

/** 성적표의 마지막 다닌 학기 다음 학기. 성적표가 없으면 fallback */
export function nextTermAfter(p: TranscriptParse | null, fallback: string): string {
  const last = p ? attendedTerms(p).at(-1) : undefined;
  if (!last) return fallback;
  const [y, s] = last.split('-').map(Number);
  return s === 1 ? `${y}-2` : `${y + 1}-1`;
}

/** 비교과 포인트 붙여넣기: 숫자 칸에 넣을 값(못 읽으면 null)과 알림 한 줄 */
export function pointsPasteView(text: string): { points: number | null; note: string; ok: boolean } | null {
  if (!text.trim()) return null;
  const r = parsePoints(text);
  const p = entrySelf.points;
  if (r.kind === 'read') return { points: r.points, note: p.read(r.points), ok: true };
  return { points: null, note: r.kind === 'total' ? p.total(r.total) : p.none, ok: false };
}

export interface JobGroup {
  key: string;
  title: string;
  jobs: { id: string; name: string }[];
  /** 처음에 접어 둘 개수 */
  hidden: number;
  /** 책자에 직업 이름 대신 진출 분야만 있는 전공 */
  fields: string | null;
}
/** 처음 보이는 진로 수(내가 정한 값: 휴대폰에서 두 트랙과 추천 직무가 한 화면 남짓) */
const JOBS_SHOWN = 6;
const FIELDS_SHOWN = 3;

/** 목표 직무 고르기: 고른 트랙 · 학과의 트랙가이드북 진로가 먼저(책자에 직업 이름이 없으면 학교 소개 페이지의 진로), 그다음 HDH 추천 직무. 두 트랙에 같은 진로가 있으면 한 번만 */
export function jobGroups(cur: Pick<Curriculum, 'units'>, careers: Pick<TrackCareers, 'byUnit'>, general: readonly Pick<Job, 'id' | 'name'>[], unitIds: readonly (string | undefined)[], pages: PageCareers = new Map()): JobGroup[] {
  const seen = new Set<string>();
  const groups = [...new Set(unitIds)].flatMap((id): JobGroup[] => {
    const unit = id ? cur.units.get(id) : undefined;
    const book = id ? careers.byUnit.get(id) : undefined;
    const page = id && !book?.jobs.length ? pages.get(id) : undefined;
    if (!unit || (!book && !page)) return [];
    const jobs = (page ?? book)!.jobs.filter((name) => !seen.has(name)).map((name) => ({ id: bookGoalId(name), name }));
    jobs.forEach((j) => seen.add(j.name));
    const fields = book && !page && book.jobs.length === 0 && book.workplaces.length > 0 ? singleMajor.fields(book.workplaces.slice(0, FIELDS_SHOWN)) : null;
    if (jobs.length === 0 && !fields) return [];
    return [{ key: unit.id, title: page ? entrySelf.job.page(unit.name) : entrySelf.job.unit(unit.name), jobs, hidden: Math.max(0, jobs.length - JOBS_SHOWN), fields }];
  });
  return [...groups, { key: 'general', title: entrySelf.job.general, jobs: general.map(({ id, name }) => ({ id, name })), hidden: 0, fields: null }];
}

/** 고른 직무의 이름. 트랙을 바꿔 목록에 없어진 진로면 null */
export const pickedJob = (groups: readonly JobGroup[], id: string): { id: string; name: string } | null => groups.flatMap((g) => g.jobs).find((j) => j.id === id) ?? null;
