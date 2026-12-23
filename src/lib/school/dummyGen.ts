// 더미 학생 생성기(S-2). 학교 권장(2026-11-30)대로 학생 데이터를 지어내되, 규칙은 실제 공개 자료 위에서 지킨다.
// - 입력: 교육과정(src/data/curriculum: 단위·과목표·교양 규칙·개설 학기, 시간표로 맞춘 catalog), 비교과 목록(src/data/extracurricular/programs.json)
// - 같은 시드와 인자에는 언제나 같은 결과가 나온다(Math.random·Date.now를 쓰지 않는다. 기준 학기는 인자로 받는다)
// - 이름은 "더미 001"처럼 번호, 학번은 없고 입학년도만. 모든 레코드에 _dummy: true
// - 지키는 규칙: 과목 사전에 있고 폐지되지 않은 과목만, 개설 학기(offered), 선수과목(학교 과목표 기준, 수업계획서 권장은 제외), 학기 최대 학점(common.json termCreditCap),
//   같은 과목은 F·NP일 때만(또는 재수강 표시로) 다시 듣는다. checkDummyRules가 같은 규칙으로 다시 검사한다.
// 규칙 설계는 사람이 했고(docs/dummy-data.md), 값은 이 코드가 만든다.
import programsJson from '../../data/extracurricular/programs.json';
import directoryJson from '../../data/curriculum/directory.json';
import { selectBundle, type Bundle, type Curriculum } from '../curriculum/load';
import { StudentSchema, type Area, type CourseRecord, type Grade, type Student } from '../curriculum/schema';
import type { DummyRecord } from './dummy';
import type { EnrollmentEntry } from './ports';

export interface DummyOptions {
  count: number;
  seed: number;
  /** 다음에 다닐 학기(예: "2026-2"). 이 학기 바로 앞까지 성적이 있고, 이 학기는 수강 중 */
  upcomingTerm: string;
  /** 입학년도 범위(기본 2020~2026) */
  years?: [number, number];
  /** 이 학부(과)의 트랙·학과만 쓴다(AL-4 수강 계획 모아 보기). 비우면 전체 */
  affiliations?: readonly string[];
}

// ── 시드 고정 난수(mulberry32) ──
export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)],
    chance: (p: number) => next() < p,
    /** 정규분포 근사(12개 합) */
    normal: (mean: number, sd: number) => {
      let s = 0;
      for (let i = 0; i < 12; i++) s += next();
      return mean + (s - 6) * sd;
    },
  };
}
type Rng = ReturnType<typeof rng>;

const GRADE_CUTS: [number, Grade][] = [
  [4.25, 'A+'],
  [3.75, 'A0'],
  [3.25, 'B+'],
  [2.75, 'B0'],
  [2.25, 'C+'],
  [1.75, 'C0'],
  [1.25, 'D+'],
  [0.9, 'D0'],
];
const gradeOf = (score: number): Grade => GRADE_CUTS.find(([cut]) => score >= cut)?.[1] ?? 'F';
const FAILED: ReadonlySet<Grade> = new Set(['F', 'NP']);

/** 학기 표기 ↔ 번호(2026-1 → 4052) */
const termNo = (t: string) => {
  const [y, s] = t.split('-').map(Number);
  return y * 2 + (s - 1);
};
const termOf = (n: number) => `${Math.floor(n / 2)}-${(n % 2) + 1}`;
const semOf = (n: number): 1 | 2 => ((n % 2) + 1) as 1 | 2;

interface Dir {
  units: { unitId: string | null; graduationCheck: boolean }[];
}
const directory = directoryJson as unknown as Dir;
const programs = (programsJson as unknown as { competencies: { id: string }[]; programs: { id: string; offered: number[] }[] });

/** 더미 학생에게 줄 수 있는 트랙·학과: 졸업 규칙 확인이 따로 필요한 단위(graduationCheck)는 뺀다 */
export function dummyUnitPool(cur: Curriculum) {
  const blocked = new Set(directory.units.filter((u) => u.graduationCheck && u.unitId).map((u) => u.unitId!));
  const usable = (id: string) => {
    const u = cur.units.get(id)!;
    const live = u.versions.at(-1)!.courses.filter((c) => {
      const k = cur.catalog.get(c.code);
      return k && !k.retired;
    });
    return live.length >= 20 && live.filter((c) => c.category === '전공필수').length >= 4 && !u.sampleOnly;
  };
  // 트랙은 졸업 규칙 확인이 필요한 단위를 뺀다. 학과는 대부분 확인 필요 표시가 있어(소속 단과대학 규칙) 표시와 상관없이 과목표가 충분한 학과를 쓴다
  const all = [...cur.units.values()].filter((u) => (u.kind === 'department' || (u.kind === 'track' && !blocked.has(u.id))) && usable(u.id));
  return {
    tracks: all.filter((u) => u.kind === 'track'),
    departments: all.filter((u) => u.kind === 'department'),
    mds: [...cur.units.values()].filter((u) => u.kind === 'md' && u.versions.at(-1)!.courses.length >= 3),
  };
}

interface Candidate {
  code: string;
  credits: number;
  area: Area;
  weight: number;
  retake?: boolean;
  /** 전공 과목이면 이수구분(자리별 남은 학점을 세는 데 쓴다) */
  category?: string;
}

/** 한 학생의 과목 고르기 상태 */
class Picker {
  passed = new Set<string>();
  /** 들은 적 있는 과목(성적 무관) → 마지막 성적 */
  taken = new Map<string, Grade>();
  liberalAreasDone = new Set<string>();
  requiredDone = new Set<number>();
  /** 자리(primary·secondary…)·이수구분별로 딴 학점, 교양·일반선택 학점 */
  earned = new Map<string, number>();
  retakeCredits = 0;
  areaOf = new Map<string, Area>();
  categoryOf = new Map<string, string | undefined>();
  constructor(
    readonly cur: Curriculum,
    readonly bundle: Bundle,
    readonly r: Rng,
  ) {}

  same(code: string): Iterable<string> {
    return this.cur.equivalents.get(code) ?? [code];
  }
  hasPassed(code: string) {
    for (const c of this.same(code)) if (this.passed.has(c)) return true;
    return false;
  }
  hasTaken(code: string) {
    for (const c of this.same(code)) if (this.taken.has(c)) return true;
    return false;
  }
  offered(code: string, sem: 1 | 2) {
    const k = this.cur.catalog.get(code);
    return !!k && !k.retired && k.offered.includes(sem);
  }
  prereqOk(code: string) {
    for (const v of [...this.bundle.slots.map((s) => s.version), ...this.bundle.additions.map((a) => a.version)]) {
      const p = v.prerequisites.find((x) => x.course === code && !x.source);
      if (p && !p.requires.every((req) => this.hasPassed(req))) return false;
    }
    return true;
  }
  /** ordinal: 몇 번째 학기(1부터), sem: 1·2학기 */
  candidates(ordinal: number, sem: 1 | 2): Candidate[] {
    const out: Candidate[] = [];
    const add = (code: string, area: Area, weight: number, category?: string) => {
      if (weight <= 0 || !this.offered(code, sem) || !this.prereqOk(code)) return;
      const failedBefore = this.hasTaken(code) && !this.hasPassed(code);
      if (this.hasTaken(code) && !failedBefore) return;
      // 채운 요건은 덜 고른다(학생들이 남은 요건을 보고 수강하는 경향)
      const need = this.remaining(area, category) > 0 ? 1 : 0.1;
      out.push({ code, credits: this.cur.catalog.get(code)!.credits, area, weight: (failedBefore ? weight * 4 : weight) * need, retake: failedBefore || undefined, category });
    };
    const year = Math.ceil(ordinal / 2);
    // 재수강(C+ 이하, common.json retake): 학기당 한 과목, 재학 중 12학점까지. 무게는 작게
    const rule = this.bundle.common.retake;
    if (rule && this.retakeCredits < (rule.totalCredits ?? 12)) {
      const ok = new Set(['C+', 'C0', 'D+', 'D0']);
      for (const [code, grade] of this.taken) {
        if (!ok.has(grade) || !this.offered(code, sem)) continue;
        const k = this.cur.catalog.get(code)!;
        if (k.credits > (rule.perTermCredits ?? 3)) continue;
        out.push({ code, credits: k.credits, area: this.areaOf.get(code)!, weight: 0.35, retake: true, category: this.categoryOf.get(code) });
      }
    }
    // 교양필수: 1학년에 몰아서
    const lib = this.bundle.common.liberalRules;
    lib?.required.forEach((g, i) => {
      if (this.requiredDone.has(i)) return;
      const code = g.oneOf.find((c) => this.offered(c, sem));
      if (code) add(code, 'liberal', year === 1 ? 30 : 12);
    });
    // 선택필수교양(배분이수): 못 채운 영역 위주로 1~3학년
    if (lib?.distribution) {
      const areas = lib.distribution.areas;
      for (const k of this.cur.catalog.values()) {
        if (!k.liberalArts || !k.liberalArea || !areas.includes(k.liberalArea)) continue;
        const w = (this.liberalAreasDone.has(k.liberalArea) ? 0.08 : 0.5) * (year <= 3 ? 1 : 0.3);
        add(k.code, 'liberal', w);
      }
    }
    // 전공: 전공기초 → 전공필수 → 전공선택. 학년이 오를수록 무게가 커진다
    const catWeight = { 전공기초: year === 1 ? 20 : 6, 전공필수: year === 1 ? 0.5 : 4, 전공선택: year === 1 ? 0.1 : 0.8 + year * 0.3 } as const;
    for (const slot of this.bundle.slots) {
      for (const c of slot.version.courses) add(c.code, slot.role, catWeight[c.category] * (slot.role === 'primary' ? 1.2 : 1), c.category);
    }
    // 마이크로디그리 과목은 제1전공 과목표에 있을 때만 그 자리로, 아니면 일반선택으로 센다
    for (const a of this.bundle.additions)
      for (const c of a.version.courses) {
        const own = this.bundle.slots.find((x) => x.version.courses.some((y) => y.code === c.code));
        add(c.code, own ? own.role : 'free', 0.6, own?.version.courses.find((y) => y.code === c.code)?.category);
      }
    // 일반선택: 영역 없는 교양 과목(자율교양)
    for (const k of this.cur.catalog.values()) if (k.liberalArts && !k.liberalArea && !k.code.startsWith('REQ')) add(k.code, 'free', 0.02 + year * 0.01);
    return out;
  }
  remaining(area: Area, category?: string): number {
    const got = (k: string) => this.earned.get(k) ?? 0;
    if (area === 'liberal') return this.bundle.common.liberalArtsCredits - got('liberal');
    if (area === 'free') return this.bundle.program.freeElective - got('free');
    const slot = this.bundle.slots.find((x) => x.role === area);
    if (!slot || !category) return 0;
    return (slot.min[category as keyof typeof slot.min] ?? 0) - got(`${area}:${category}`);
  }
  /** 무게 순 무작위 고르기(지수 키). 같은 과목·같은 과목 묶음은 한 번만 */
  choose(cands: Candidate[], target: number, cap: number): Candidate[] {
    const keyed = cands.map((c) => ({ c, key: -Math.log(1 - this.r.next()) / c.weight })).sort((a, b) => a.key - b.key);
    const chosen: Candidate[] = [];
    const used = new Set<string>();
    let credits = 0;
    let retakes = 0;
    for (const { c } of keyed) {
      if (credits >= target) break;
      if (credits + c.credits > cap) continue;
      if (c.retake && this.hasPassed(c.code) && retakes++ >= 1) continue;
      if ([...this.same(c.code)].some((x) => used.has(x))) continue;
      [...this.same(c.code)].forEach((x) => used.add(x));
      chosen.push(c);
      credits += c.credits;
    }
    return chosen;
  }
  record(c: Candidate, grade: Grade) {
    const voluntary = c.retake && this.hasPassed(c.code);
    if (c.retake) this.retakeCredits += c.credits;
    this.taken.set(c.code, grade);
    this.areaOf.set(c.code, c.area);
    this.categoryOf.set(c.code, c.category);
    // 다시 들은 과목은 학점을 두 번 세지 않는다
    if (voluntary) return;
    if (!FAILED.has(grade)) {
      this.passed.add(c.code);
      const key = c.area === 'liberal' || c.area === 'free' ? c.area : `${c.area}:${c.category}`;
      this.earned.set(key, (this.earned.get(key) ?? 0) + c.credits);
      const k = this.cur.catalog.get(c.code)!;
      if (c.area === 'liberal' && k.liberalArea) this.liberalAreasDone.add(k.liberalArea);
      this.bundle.common.liberalRules?.required.forEach((g, i) => g.oneOf.includes(c.code) && this.requiredDone.add(i));
    }
  }
}

/** 한 명 만들기 */
function makeOne(cur: Curriculum, pool: ReturnType<typeof dummyUnitPool>, r: Rng, n: number, opts: Required<Omit<DummyOptions, 'affiliations'>>): DummyRecord {
  const id = `dummy-${String(n).padStart(3, '0')}`;
  const admissionYear = r.int(opts.years[0], opts.years[1]);
  // 소속: 트랙제 70%, 학과 30%
  const isTrack = pool.departments.length === 0 || r.chance(0.7);
  const primary = isTrack ? r.pick(pool.tracks) : r.pick(pool.departments);
  let secondary: (typeof pool.tracks)[number] | undefined;
  if (isTrack) {
    const same = pool.tracks.filter((u) => u.id !== primary.id && u.affiliation === primary.affiliation);
    const others = pool.tracks.filter((u) => u.id !== primary.id);
    secondary = same.length && r.chance(0.5) ? r.pick(same) : r.pick(others);
  }
  const additions = pool.mds.length && r.chance(0.15) ? [{ type: 'md' as const, unit: r.pick(pool.mds).id }] : [];

  // 학기: 입학 1학기부터 upcomingTerm 바로 앞까지. 휴학 일부
  const upcoming = termNo(opts.upcomingTerm);
  const first = admissionYear * 2;
  const elapsed = upcoming - first;
  // 휴학: 군 휴학(4학기) 22%, 일반휴학(1~2학기) 18%. 9학기를 넘게 다닌 학생은 졸업했다고 보고 만들지 않으므로 남는 학기는 일반휴학으로 돌린다
  const blocks: { after: number; terms: number; kind: 'military' | 'general' }[] = [];
  if (elapsed >= 6 && r.chance(0.22)) blocks.push({ after: r.int(2, 4), terms: 4, kind: 'military' });
  if (elapsed >= 3 && r.chance(0.12)) blocks.push({ after: 0, terms: r.int(1, 2), kind: 'general' });
  const maxCompleted = 9 - (r.chance(0.5) ? 1 : 0);
  const over = elapsed - blocks.reduce((t, x) => t + x.terms, 0) - maxCompleted;
  if (over > 0) {
    const g = blocks.find((x) => x.kind === 'general');
    if (g) g.terms += over;
    else blocks.push({ after: 0, terms: over, kind: 'general' });
  }
  const completed = elapsed - blocks.reduce((t, x) => t + x.terms, 0);
  for (const x of blocks) x.after = Math.max(1, Math.min(completed, x.after || r.int(2, Math.max(2, completed))));
  blocks.sort((x, y) => x.after - y.after);
  const pastLeaves: { from: string; terms: number; kind: 'military' | 'general' }[] = [];
  const studyTerms: number[] = [];
  let t = first;
  for (let k = 0; k <= completed; k++) {
    for (const x of blocks.filter((y) => y.after === k)) {
      pastLeaves.push({ from: termOf(t), terms: x.terms, kind: x.kind });
      t += x.terms;
    }
    if (k < completed) studyTerms.push(t++);
  }

  const base: Student = StudentSchema.parse({
    id,
    name: `더미 ${String(n).padStart(3, '0')}`,
    admissionYear,
    affiliation: primary.affiliation,
    college: primary.college,
    program: isTrack ? 'convergence-1' : 'deep',
    slots: { primary: primary.id, ...(secondary ? { secondary: secondary.id } : {}) },
    additions,
    completedTerms: studyTerms.length,
    upcomingTerm: opts.upcomingTerm,
    extracurricularPoints: 0,
    records: [],
  });
  const bundle = selectBundle(cur, base);
  const cap = bundle.common.termCreditCap;
  const picker = new Picker(cur, bundle, r);
  // 성적: 학생마다 실력(평점 기준 평균 3.4, 표준편차 0.45), 과목마다 흔들림
  const ability = Math.max(1.6, Math.min(4.3, r.normal(3.4, 0.45)));
  const load = r.normal(16.5, 1.2);
  const records: CourseRecord[] = [];
  studyTerms.forEach((t, i) => {
    const target = Math.max(12, Math.min(cap, Math.round(load + r.normal(0, 1))));
    for (const c of picker.choose(picker.candidates(i + 1, semOf(t)), target, cap)) {
      // 2.5%는 F(출석·시험 미달), 나머지는 실력 + 흔들림. 재수강 성적은 A0까지(엔진이 상한을 적용한다)
      const grade = r.chance(0.025) ? 'F' : gradeOf(ability + r.normal(0, 0.6));
      picker.record(c, grade);
      records.push({ term: termOf(t), code: c.code, grade, area: c.area, ...(c.retake ? { retake: true } : {}) });
    }
  });
  // 이번 학기(upcomingTerm) 수강 과목: 성적 없이 고르기만
  const enrolled: EnrollmentEntry[] = picker
    .choose(
      // 이번 학기 수강 과목에는 다시 듣기(이미 통과한 과목)를 넣지 않는다(수강 중 과목은 재수강 표시 칸이 없다)
      picker.candidates(studyTerms.length + 1, semOf(upcoming)).filter((c) => !(c.retake && picker.hasPassed(c.code))),
      Math.min(cap, Math.round(load)),
      cap,
    )
    .map((c) => ({ code: c.code, area: c.area }));

  // 비교과: 학기마다 0~180점(학기 한도 200), 역량 여섯 가지에 나눔, 마친 프로그램 0~5개
  let total = 0;
  for (let i = 0; i < studyTerms.length; i++) total += Math.min(200, Math.max(0, Math.round(r.normal(95, 50))));
  const comps = programs.competencies.map((c) => c.id);
  const competencyPoints: Record<string, number> = Object.fromEntries(comps.map((c) => [c, 0]));
  for (let left = total; left > 0; ) {
    const step = Math.min(left, 10);
    competencyPoints[r.pick(comps)] += step;
    left -= step;
  }
  const completedPrograms = [...new Set(Array.from({ length: Math.min(studyTerms.length, r.int(0, 5)) }, () => r.pick(programs.programs).id))];

  const student = StudentSchema.parse({
    ...base,
    ...(pastLeaves.length ? { pastLeaves } : {}),
    extracurricularPoints: total,
    competencyPoints,
    completedPrograms,
    records,
  });
  return { _dummy: true, student, enrolled };
}

/** 더미 학생 count명. 같은 seed·upcomingTerm·years면 언제나 같은 결과 */
export function generateDummyStudents(cur: Curriculum, opts: DummyOptions): DummyRecord[] {
  const { affiliations, ...rest } = opts;
  const full = { years: [2020, 2026] as [number, number], ...rest };
  const whole = dummyUnitPool(cur);
  const mine = (u: { affiliation: string }) => !affiliations || affiliations.includes(u.affiliation);
  const pool = { ...whole, tracks: whole.tracks.filter(mine), departments: whole.departments.filter(mine) };
  const r = rng(full.seed);
  return Array.from({ length: full.count }, (_, i) => makeOne(cur, pool, r, i + 1, full));
}

export type DummyViolation =
  | { kind: 'not-dummy'; id: string }
  | { kind: 'unknown-course'; id: string; code: string }
  | { kind: 'retired-course'; id: string; code: string; term: string }
  | { kind: 'not-offered'; id: string; code: string; term: string }
  | { kind: 'prerequisite'; id: string; code: string; term: string }
  | { kind: 'over-cap'; id: string; term: string; credits: number; cap: number }
  | { kind: 'repeat-passed'; id: string; code: string; term: string }
  | { kind: 'term-count'; id: string; expected: number; actual: number }
  | { kind: 'has-student-number'; id: string };

/** 생성기와 같은 규칙으로 다시 검사한다(생성기를 고쳐도 이 검사로 규칙 위반 0을 확인) */
export function checkDummyRules(cur: Curriculum, rec: DummyRecord): DummyViolation[] {
  const s = rec.student;
  const out: DummyViolation[] = [];
  if (rec._dummy !== true || !s.name.startsWith('더미 ')) out.push({ kind: 'not-dummy', id: s.id });
  // 학번(7자리 이상 숫자)이 이름·id·어떤 칸 이름에도 없어야 한다
  if (/\d{6,}/.test(s.id + s.name) || /"(studentNo|studentNumber|학번)"/.test(JSON.stringify(rec))) out.push({ kind: 'has-student-number', id: s.id });
  const bundle = selectBundle(cur, s);
  const versions = [...bundle.slots.map((x) => x.version), ...bundle.additions.map((a) => a.version)];
  const passed = new Set<string>();
  const sameAs = (code: string) => cur.equivalents.get(code) ?? new Set([code]);
  const passedAny = (code: string) => [...sameAs(code)].some((c) => passed.has(c));
  const terms = [...new Set(s.records.map((x) => x.term))].sort((a, b) => termNo(a) - termNo(b));
  if (terms.length > s.completedTerms) out.push({ kind: 'term-count', id: s.id, expected: s.completedTerms, actual: terms.length });
  const check = (rows: { code: string; term: string; retake?: boolean }[], term: string, finalize: boolean, grades?: Map<string, Grade>) => {
    let credits = 0;
    for (const x of rows) {
      const k = cur.catalog.get(x.code);
      if (!k) {
        out.push({ kind: 'unknown-course', id: s.id, code: x.code });
        continue;
      }
      credits += k.credits;
      if (k.retired) out.push({ kind: 'retired-course', id: s.id, code: x.code, term });
      if (!k.offered.includes(semOf(termNo(term)))) out.push({ kind: 'not-offered', id: s.id, code: x.code, term });
      const p = versions.flatMap((v) => v.prerequisites).find((q) => q.course === x.code && !q.source);
      if (p && !p.requires.every(passedAny)) out.push({ kind: 'prerequisite', id: s.id, code: x.code, term });
      if (passedAny(x.code) && !x.retake) out.push({ kind: 'repeat-passed', id: s.id, code: x.code, term });
    }
    if (credits > bundle.common.termCreditCap) out.push({ kind: 'over-cap', id: s.id, term, credits, cap: bundle.common.termCreditCap });
    if (finalize) for (const x of rows) if (!FAILED.has(grades!.get(x.code)!)) passed.add(x.code);
  };
  for (const term of terms) {
    const rows = s.records.filter((x) => x.term === term);
    check(rows, term, true, new Map(rows.map((x) => [x.code, x.grade])));
  }
  if (s.upcomingTerm) check(rec.enrolled.map((e) => ({ code: e.code, term: s.upcomingTerm! })), s.upcomingTerm, false);
  return out;
}
