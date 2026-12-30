// 트랙 조합(/explore, AN-3) 화면 값. 계산은 lib/pairs가 하고 여기서는 줄과 문장을 만든다. 상대 경로만 쓴다(테스트가 바로 가져온다).
import { openMajor } from '../../content/openMajor';
import { singleMajor } from '../../content/singleMajor';
import { ko } from '../../content/ko';
import type { PairRecommend, TrackCareers } from '../../lib/career/trackCareers';
import { NOT_FIRST_FOR_OPEN, OPEN_MAJOR } from '../../lib/curriculum/directory';
import { nearestUnitVersion, type Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { assess } from '../../lib/engine';
import { buildStudent } from '../../lib/entry/build-student';
import type { TranscriptParse } from '../../lib/entry/parse-transcript';
import {
  DEEPER,
  freshPairPlan,
  pairCareers,
  pairElectives,
  pairForStudent,
  pairRoadmap,
  partnersOf,
  QUOTA_COLLEGE,
  readPlan,
  searchCareers,
  sharedCourses,
  type PairPlan,
  type PairUnit,
  type Partner,
} from '../../lib/pairs';
import { graduationCalendar, type Roadmap } from '../../lib/roadmap';

const t = ko.pairs;
const NO_TRANSCRIPT: TranscriptParse = { header: { admissionYear: null, affiliation: null, gradeYear: null }, terms: [], courses: [], ungraded: [], overall: null, schoolCategories: null, unitRows: [], unreadLines: [] };

/** 처음 보여 줄 조합: 학생들이 보통 고르는 같은 학부의 전공 심화 짝(기업ㆍ경제분석 + 경제금융투자, D-067) */
export const FIRST_PAIR = ['track-biz-econ', 'track-econ-fin'] as const;

export type PlaceOf = (unitId: string) => { affiliation: string | null; college: string | null } | undefined;

/** 제2전공 칸의 "없음"(주소에도 이 값으로 남는다) */
export const NONE = 'none';
/** 제2전공 없이 다닐 수 있는 전공인지: 학과 · 전공만(학교 전공트랙제도 "단일전공도 선택 가능", https://www.hansung.ac.kr/hansung/6213/subview.do). 트랙은 두 개를 골라야 한다 */
export const canBeSingle = (cur: Curriculum, unitId: string): boolean => cur.units.get(unitId)?.kind === 'department';

/** 기록이 없는 학생 값(이 조합으로 1학년부터 다닌다고 본다). b가 null이면 학과 전공만(심화전공) */
export function freshPairStudent(a: string, b: string | null, admissionYear: number, placeOf: PlaceOf): Student {
  const place = placeOf(a);
  return buildStudent(NO_TRANSCRIPT, { displayName: ko.entry.meName, admissionYear, affiliation: place?.affiliation || (place?.college ?? a), college: place?.college ?? null, program: b ? 'convergence-1' : 'deep', slots: { primary: a, ...(b ? { secondary: b } : {}) } });
}

/** 과목을 한 번도 듣지 않은 학생(신입생 시작으로 만든 내 정보). 조합을 바꾸면 "바꾸기"가 아니라 처음부터 다시 짠다 */
export const isFresh = (s: Student): boolean => s.completedTerms === 0 && s.records.length === 0;

/** 내 학점으로 셀 수 있는 학생: 트랙제 융합전공(트랙 둘). 학과 소속은 전공 설계(/design)에서 본다 */
export const countsByRecord = (s: Student, cur: Curriculum): boolean => s.program === 'convergence-1' && cur.units.get(s.slots.primary)?.kind === 'track' && !!s.slots.secondary;

/** 제1트랙(학과 학생은 자기 학과)으로 고를 수 있는 전공: 소속이 있으면 그 소속 안에서, 없으면 전부. 상상력인재학부는 예술학부만 뺀다. 제2트랙은 학교 전체 */
export function firstTracks(units: readonly PairUnit[], affiliation: string | null, placeOf: PlaceOf): PairUnit[] {
  if (affiliation === OPEN_MAJOR) return units.filter((u) => u.school !== NOT_FIRST_FOR_OPEN);
  const mine = affiliation ? units.filter((u) => placeOf(u.id)?.affiliation === affiliation) : [];
  return mine.length > 0 ? mine : [...units];
}

/** 학생의 지금 트랙이 2026 책자에 없는 옛 트랙이어도 고르기 칸에 남긴다(진로는 비어 있다고 말한다) */
export function withOwnTracks(units: readonly PairUnit[], student: Student | null, cur: Curriculum, placeOf: PlaceOf): PairUnit[] {
  if (!student) return [...units];
  const own = [student.slots.primary, student.slots.secondary].flatMap((id): PairUnit[] => {
    const u = id && !units.some((x) => x.id === id) ? cur.units.get(id) : undefined;
    return u ? [{ id: u.id, name: u.name, college: placeOf(u.id)?.college ?? u.college ?? '', school: u.affiliation, needsCheck: u.kind === 'department' }] : [];
  });
  return [...own, ...units];
}

/** 단과대 → 전공 묶음(고르기 칸). school을 주면 그 학부의 전공을 맨 위에 따로 묶는다(D-067) */
export function groupByCollege(units: readonly PairUnit[], school?: string): { college: string; units: PairUnit[] }[] {
  const near = school ? units.filter((u) => u.school === school) : [];
  const out: { college: string; units: PairUnit[] }[] = near.length > 0 ? [{ college: school!, units: near }] : [];
  for (const u of units) {
    if (near.includes(u)) continue;
    const g = out.find((x) => x.college === u.college);
    if (g) g.units.push(u);
    else out.push({ college: u.college, units: [u] });
  }
  return out;
}

export interface CareerGroup {
  title: string;
  /** 누르면 가까운 선택 과목이 바뀌는 진로 */
  jobs: string[];
  /** 직업 이름 대신 적힌 진출 분야 */
  places: string | null;
  slot: 'primary' | 'secondary' | null;
}

export interface CourseLine {
  code: string;
  name: string;
  slot: 'primary' | 'secondary';
  track: string;
  when: string;
  note: string | null;
}

export interface PairView {
  a: PairUnit;
  /** 제2전공이 없으면 null */
  b: PairUnit | null;
  /** 책자에 있는 조합인지 */
  inBook: boolean;
  label: string;
  /** 책자의 진로 분야(책자 글 그대로) */
  fields: { text: string; source: string }[];
  shared: string[];
  groups: CareerGroup[];
  /** 책자 쪽수. 두 트랙 모두 책자에 진로가 없으면 null */
  careerSource: string | null;
  career: string | null;
  years: { title: string; items: CourseLine[] }[];
  requiredNote: string;
  electives: { slot: 'primary' | 'secondary'; track: string; items: { code: string; name: string; why: string; note: string | null }[] }[];
  nearNone: string | null;
  facts: { id: 'shared' | 'busiest' | 'finish'; title: string; text: string }[];
  sharedNames: string[];
  checks: string[];
  mine: { title: string; text: string } | null;
  plan: PairPlan;
}

const sourceOf = (r: PairRecommend, name: (id: string) => string) => t.bookSource(name(r.from), r.kind, r.rank, r.page);

/** 처음 고를 진로: 책자의 진로 분야 → 두 트랙에 똑같이 있는 진로 → 트랙마다의 진로 가운데 가까운 전공선택이 있는 첫 번째. 하나도 없으면 맨 앞 */
export function careerCandidates(careers: TrackCareers, a: string, b: string | null): string[] {
  const c = pairCareers(careers, a, b);
  return [...new Set([...c.recommends.map((r) => r.field), ...c.shared, ...c.jobs[a], ...(b ? c.jobs[b] : [])])];
}
export function firstCareer(cur: Curriculum, careers: TrackCareers, year: number, a: string, b: string | null): string | null {
  const all = careerCandidates(careers, a, b);
  return all.find((x) => Object.values(pairElectives(cur, year, b ? [a, b] : [a], x)).some((l) => l.length > 0)) ?? all[0] ?? null;
}

export interface PairInput {
  cur: Curriculum;
  careers: TrackCareers;
  a: PairUnit;
  /** null: 제2전공 없음(학과 전공만) */
  b: PairUnit | null;
  admissionYear: number;
  /** 고른 진로. 이 조합에 없는 진로면 처음 진로 */
  career: string | null;
  placeOf: PlaceOf;
  /** 내 학점으로 셀 학생과 대표 로드맵 */
  mine: { student: Student; roadmap: Roadmap } | null;
}

export function buildPairView(input: PairInput): PairView {
  const { cur, careers, a, b, mine } = input;
  const year = mine?.student.admissionYear ?? input.admissionYear;
  const name = (id: string) => cur.units.get(id)?.name ?? id;
  const course = (code: string) => cur.catalog.get(code)?.name ?? code;
  const majors = b ? [a, b] : [a];
  const second = b?.id ?? null;
  const c = pairCareers(careers, a.id, second);
  const candidates = careerCandidates(careers, a.id, second);
  const career = input.career && candidates.includes(input.career) ? input.career : firstCareer(cur, careers, year, a.id, second);
  const near = pairElectives(cur, year, majors.map((u) => u.id), career);
  const prefer = majors.flatMap((u) => near[u.id]).map((x) => x.code);
  const made = mine ? pairRoadmap(mine.student, mine.roadmap, a.id, second, cur, { prefer }) : null;
  const freshStudent = freshPairStudent(a.id, second, year, input.placeOf);
  const plan = readPlan(made?.plan ?? freshPairPlan(freshStudent, cur, prefer));
  // 두 자리를 맞바꿔 고른 조합은 학생의 자리 이름을 따른다
  const slotUnit = b && mine && mine.student.slots.primary === b.id && mine.student.slots.secondary === a.id ? { primary: b.id, secondary: a.id } : { primary: a.id, secondary: b?.id ?? a.id };
  const line = (r: PairPlan['required'][number]): CourseLine => ({
    code: r.code,
    name: course(r.code),
    slot: slotUnit[r.slot] === a.id ? 'primary' : 'secondary',
    track: name(slotUnit[r.slot]),
    when: t.semester(((r.term - 1) % 2) + 1, r.category),
    note: r.stale ? t.stale : null,
  });
  const lastYear = Math.max(4, ...plan.required.map((r) => Math.ceil(r.term / 2)));
  const years = Array.from({ length: lastYear }, (_, i) => ({ title: i < 4 ? t.year(i + 1) : t.extraYear, items: plan.required.filter((r) => Math.ceil(r.term / 2) === i + 1).map(line) }))
    // 재학생은 이미 지난 학년(남은 필수가 없는 학년)을 빈 칸으로 두지 않는다
    .filter((y) => !(mine && !isFresh(mine.student)) || y.items.length > 0);

  const listed = (id: string) => nearestUnitVersion(cur.units.get(id)!, year).version.courses.filter((x) => x.category === '전공필수' && cur.catalog.has(x.code)).length;
  const planned = (id: string) => plan.required.filter((r) => slotUnit[r.slot] === id && r.category === '전공필수').length;
  const shared = b ? sharedCourses(cur, year, a.id, b.id) : [];

  const count = mine && b ? pairForStudent(mine.student, mine.roadmap, a.id, b.id, cur) : null;
  const checks = [
    // 자기 학과(제1)에는 붙이지 않는다. 다른 학과를 제2전공으로 고를 때만 확인할 것이 있다
    ...(b?.needsCheck ? [t.checkDept(b.name)] : []),
    ...(b?.college === QUOTA_COLLEGE ? [t.checkQuota] : []),
    ...majors.flatMap((u) => nearestUnitVersion(cur.units.get(u.id)!, year).version.entryConditions?.map((e) => `${u.name}: ${e.text}`) ?? []),
  ];

  return {
    a,
    b,
    inBook: c.recommends.length > 0,
    label: !b ? singleMajor.label : c.recommends.length > 0 ? t.inBook : t.notInBook,
    fields: c.recommends.map((r) => ({ text: r.field, source: sourceOf(r, name) })),
    shared: c.shared,
    groups: majors.map((u, i) => ({
      title: t.jobsOf(u.name),
      jobs: c.jobs[u.id],
      places: c.jobs[u.id].length === 0 ? (c.workplaces[u.id].length > 0 ? t.places(c.workplaces[u.id].join(' · ')) : t.noJobs) : null,
      slot: i === 0 ? 'primary' : 'secondary',
    })),
    careerSource: majors.some((u) => c.pages[u.id]) ? t.careerSource(majors.flatMap((u) => (c.pages[u.id] ? [`${u.name} ${c.pages[u.id]}쪽`] : [])).join(' · ')) : null,
    career,
    years,
    requiredNote: mine && !isFresh(mine.student) ? t.requiredLeft : t.requiredNote(majors.map((u) => ({ name: u.name, listed: listed(u.id), planned: planned(u.id) }))),
    electives: majors.map((u, i) => ({
      slot: i === 0 ? 'primary' : 'secondary',
      track: u.name,
      items: near[u.id].map((x) => ({ code: x.code, name: course(x.code), why: t.why(x.words), note: x.stale ? t.stale : null })),
    })),
    nearNone: career === null ? t.noCareer : prefer.length === 0 ? t.nearNone(career) : null,
    facts: [
      ...(b ? [{ id: 'shared' as const, title: shared.length > 0 ? t.sharedTitle(shared.length) : t.sharedNoneTitle, text: shared.length > 0 ? t.sharedText : t.sharedNoneText }] : []),
      { id: 'busiest', title: plan.busiest ? t.busiestTitle(Math.ceil(plan.busiest.term / 2), ((plan.busiest.term - 1) % 2) + 1, plan.busiest.count) : t.busiestNone, text: plan.staleRequired.length > 0 ? t.staleText(plan.staleRequired.length) : t.staleNone },
      { id: 'finish', title: plan.inEight ? t.inEight : t.later(plan.graduation.term), text: !b ? singleMajor.credits(assess(freshStudent, cur).report.slots[0].required) : a.college === b.college ? t.sameCollege : t.otherCollege },
    ],
    sharedNames: shared.map(course),
    checks,
    mine:
      count && !count.error && mine && !isFresh(mine.student)
        ? {
            title: t.mineTitle(count.remainingCredits, degreeOf(mine.student, count.graduationTerm)),
            text: count.changes === 0 ? t.mineNow : t.mineDiff(count.remainingCredits - count.nowCredits, count.graduationTerm - count.nowTerm),
          }
        : null,
    plan,
  };
}

// ---------- 함께할 트랙 ----------
export type PartnerFilter = 'book' | 'all' | 'other';
export interface PartnerRow {
  id: string;
  name: string;
  why: string;
}
export interface PartnerList {
  counts: Record<PartnerFilter, number>;
  rows: Record<PartnerFilter, PartnerRow[]>;
}

const whyOf = (p: Partner): string => {
  const base = p.why.kind === 'book' ? (p.why.reverse ? t.whyReverse(p.why.recommend.field) : t.whyBook(p.why.recommend.kind, p.why.recommend.rank, p.why.recommend.field)) : p.why.kind === 'job' ? t.whyJob(p.why.job) : t.whyCollege(p.unit.college, p.sameCollege);
  return [...(p.sameSchool ? [t.sameSchool] : []), base, ...(p.unit.needsCheck ? [t.needsCheck] : [])].join(' · ');
};

export function buildPartners(careers: TrackCareers, units: readonly PairUnit[], a: PairUnit, career: string | null): PartnerList {
  const all = partnersOf(careers, units, a, career);
  const row = (p: Partner): PartnerRow => ({ id: p.unit.id, name: p.unit.name, why: whyOf(p) });
  const rows = { book: all.filter((p) => p.why.kind === 'book').map(row), all: all.map(row), other: all.filter((p) => !p.sameCollege).map(row) };
  return { rows, counts: { book: rows.book.length, all: rows.all.length, other: rows.other.length } };
}

/** 찾은 줄에 보일 진로 수. 나머지는 고르면 아래에 모두 나온다 */
const FOUND_JOBS = 4;
export interface SearchRow {
  key: string;
  title: string;
  why: string;
  /** 조합이면 두 트랙, 트랙이면 하나 */
  a: string | null;
  b: string;
  /** 고르면 목표가 될 진로(책자의 글 그대로). 이름으로 찾은 트랙 · 학과는 null */
  career: string | null;
}
export interface CareerSearchView {
  rows: SearchRow[];
  /** 책자에 없는 말이라 같은 뜻의 이 말로 찾았다 */
  as: string | null;
}
/** 이름이 아니라 종류를 적은 말. 이 말로는 이름을 찾지 않는다 */
const KINDS = ['트랙', '학과', '전공'];
const squash = (s: string) => s.toLowerCase().replace(/\s+/g, '');
/** 이름에 그 말이 있는 트랙 · 학과(이름이 꼭 같은 것부터) */
function byName(units: readonly PairUnit[], query: string): PairUnit[] {
  const q = squash(query);
  if (q.length < 2 || KINDS.includes(q)) return [];
  const hit = units.filter((u, i) => squash(u.name).includes(q) && units.findIndex((x) => x.id === u.id) === i);
  return hit.sort((x, y) => Number(squash(y.name) === q) - Number(squash(x.name) === q));
}
/** 찾은 것이 없을 때, 학교에는 있지만 이 화면에서 고르지 않는 이름이면 어디서 고르는지 말한다. 모르는 말이면 null */
export function searchElsewhere(cur: Curriculum, query: string): string | null {
  const q = squash(query);
  if (q.length < 2 || KINDS.includes(q)) return null;
  if (OPEN_MAJOR.includes(q) || OPEN_WORDS.some((w) => q.includes(w))) return openMajor.found;
  const u = [...cur.units.values()].find((x) => x.kind !== 'md' && squash(x.name).includes(q));
  return u ? (u.kind === 'track' ? openMajor.oldTrack(u.name) : openMajor.otherDept(u.name)) : null;
}
/** 상상력인재학부를 부르는 다른 말(학교 전공자율선택제 안내의 "자유전공(학부)") */
const OPEN_WORDS = ['자유전공', '상상력인재', '무전공'];

/** 책자의 진출 분야를 몇 개까지 보일지 */
const FOUND_PLACES = 3;

/** 진로 · 학과 · 트랙 이름으로 찾기: 이름이 맞는 트랙과 학과, 그 진로가 적힌 트랙과 조합. firsts: 제1트랙으로 고를 수 있는 트랙(조합은 한쪽이 여기에 있을 때만, 그쪽을 제1트랙으로) */
export function buildCareerSearch(careers: TrackCareers, units: readonly PairUnit[], firsts: readonly PairUnit[], query: string): CareerSearchView {
  const found = searchCareers(careers, units, query);
  const name = new Map(units.map((u) => [u.id, u.name]));
  const first = new Set(firsts.map((u) => u.id));
  // 이름이 맞고 그 진로도 적혀 있으면 진로로 찾은 줄(고르면 목표까지 정해진다) 하나만 둔다
  const named = byName([...units, ...firsts], query).filter((u) => found.as || !found.tracks.some((x) => x.unit.id === u.id));
  const nameRow = (u: PairUnit): SearchRow => {
    const { jobs = [], workplaces = [] } = careers.byUnit.get(u.id) ?? {};
    const about = jobs.length > 0 ? t.foundJobs(jobs.slice(0, FOUND_JOBS), jobs.length) : workplaces.length > 0 ? singleMajor.fields(workplaces.slice(0, FOUND_PLACES)) : t.noJobs;
    return { key: u.id, title: u.name, why: about, a: null, b: u.id, career: null };
  };
  // 이름으로 찾았으면 같은 뜻의 말로 바꿔 찾은 결과는 섞지 않는다
  if (found.as && named.length > 0) return { rows: named.map(nameRow), as: null };
  const school = new Map([...units, ...firsts].map((u) => [u.id, u.school]));
  const near = (r: PairRecommend) => school.get(r.from) === school.get(r.to);
  const pairRow = (r: PairRecommend): SearchRow[] => {
    const [a, b] = first.has(r.from) ? [r.from, r.to] : [r.to, r.from];
    return first.has(a) ? [{ key: `${r.from}+${r.to}`, title: `${name.get(a)} + ${name.get(b)}`, why: near(r) ? `${t.sameSchool} · ${r.kind} · ${r.field}` : r.field, a, b, career: r.field }] : [];
  };
  const exact = (u: PairUnit) => squash(u.name) === squash(query);
  // 학생들은 보통 한 학부 안에서 고른다(D-067): 같은 학부의 짝(전공 심화부터) → 그 진로가 적힌 트랙 → 이름에 그 말만 있는 트랙 → 다른 학부와의 짝
  const rows: SearchRow[] = [
    ...named.filter(exact).map(nameRow),
    ...found.pairs.filter(near).sort((x, y) => Number(y.kind === DEEPER) - Number(x.kind === DEEPER)).flatMap(pairRow),
    ...found.tracks.map((x) => ({ key: x.unit.id, title: x.unit.name, why: t.foundJobs(x.jobs.slice(0, FOUND_JOBS), x.jobs.length), a: null, b: x.unit.id, career: x.jobs[0] })),
    ...named.filter((u) => !exact(u)).map(nameRow),
    ...found.pairs.filter((r) => !near(r)).flatMap(pairRow),
  ];
  return { rows, as: found.as ?? null };
}

/**
 * 진로를 찾아 고른 결과를 두 자리에 놓는다(D-058). 조합이면 그대로.
 * 트랙 하나면: 이미 다니는 학생은 제1트랙을 지키고 제2트랙에, 처음 온 사람은 그 트랙을 제1트랙에 두고 같은 학부의 추천 짝을 곁에 놓는다(D-067).
 * 학과는 단일전공으로 졸업할 수 있으므로 처음 온 사람에게 짝을 붙이지 않는다(D-065)
 */
export function pickFromSearch(row: SearchRow, input: { careers: TrackCareers; units: readonly PairUnit[]; firsts: readonly PairUnit[]; own: string | null }): { a?: string; b?: string } {
  if (row.a) return { a: row.a, b: row.b };
  if (row.b === input.own) return {};
  // 제1전공으로만 고르는 자기 학부의 전공(예술학부)은 제1 자리에
  if (input.own && !input.units.some((u) => u.id === row.b)) return { a: row.b };
  const unit = input.own ? undefined : input.firsts.find((u) => u.id === row.b);
  if (!unit) return { b: row.b };
  if (unit.needsCheck) return { a: unit.id, b: NONE };
  const mate = mateOf(input.careers, input.units, unit, row.career);
  return mate ? { a: unit.id, b: mate } : { a: unit.id };
}

/** 제1트랙 곁에 먼저 놓을 짝: 책자 추천 가운데 같은 학부부터 */
export function mateOf(careers: TrackCareers, units: readonly PairUnit[], a: PairUnit, career: string | null): string | null {
  const { rows } = buildPartners(careers, units, a, career);
  return (rows.book[0] ?? rows.all[0])?.id ?? null;
}

/** 졸업 연월(다른 화면과 같은 "2028년 8월" 꼴) */
function degreeOf(student: Student, term: number): string {
  const { year, month } = graduationCalendar(student, term).degree;
  return ko.nav.degree(year, month);
}
