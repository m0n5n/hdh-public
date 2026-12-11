// 해외 프로그램이 졸업에 주는 영향: 로드맵에 넣은 교환학생·방문학생·1+1·어학연수·단기연수·디즈니·KOICA·해외현장실습·해외인턴십을
// 학교 규정(common.json overseasCredits, src/data/overseas/programs.json)으로 다시 계산한다.
// 학점 계산 자체는 checkRoadmap이 한다(해외 학점을 영역별로 더하고, 해외에서 보내는 학기의 본교 과목·비교과는 빼고).
// 여기서는 프로그램 없이 계산한 결과와 비교하고, 해외 학기에 넣었던 과목을 다른 학기로 옮겨 보고, 자격과 학점 상한을 확인한다.
import { selectBundle, type Curriculum } from '../curriculum/load';
import type { Area, Category, CommonVersion, Student } from '../curriculum/schema';
import { assess } from '../engine/assess';
import { NORMAL_TERMS } from '../engine/graduation';
import { checkRoadmap, withCombination, type RoadmapCheck } from './check';
import {
  bucketOfArea,
  layoutOverseas,
  overseasData,
  termRulesOf,
  variantOf,
  type CapGroup,
  type LanguageTest,
  type OverseasData,
  type OverseasPlacement,
  type OverseasProgram,
} from './overseas-data';
import { earliestTermFor, withCourse } from './place';
import type { PlanItem, Roadmap } from './schema';
import { isOffered, semesterOf } from './terms';

export * from './overseas-data';

/** 학생이 적은 어학 성적. 일본어는 자격증이나 중급 이상 회화가 있는지, englishProgram은 교내 지정 영어 비교과를 마쳤는지 */
export type LanguageScores = Partial<Record<Exclude<LanguageTest, '일본어' | '공인영어'>, number>> & { 일본어?: boolean; englishProgram?: boolean };
export interface OverseasInput {
  scores?: LanguageScores;
  /** 이미 딴 산학협동(현장실습) 학점. HANSUNG 해외인턴십은 20학점 이상이면 지원할 수 없다 */
  industryCredits?: number;
}

/** 자격 하나의 판정. ok가 null이면 자료나 입력이 없어 판단하지 못함(확인 필요) */
export type Eligibility =
  | { kind: 'terms'; need: number; have: number; ok: boolean }
  | { kind: 'gpa'; need: number; have: number | null; ok: boolean | null }
  | { kind: 'language'; options: { test: LanguageTest; min: number | null }[]; englishProgramOk: boolean; met: string | null; ok: boolean | null }
  | { kind: 'term-after-return'; lastTerm: number; graduationTerm: number; ok: boolean }
  | { kind: 'final-term'; ok: boolean }
  | { kind: 'industry-credits'; limit: number; have: number; ok: boolean }
  | { kind: 'semester'; need: 1 | 2; have: 1 | 2; ok: boolean };

export type OverseasWarning =
  /** 자격 미달(ok false) */
  | { kind: 'not-eligible'; program: string; term: number; eligibility: Eligibility }
  /** 자격을 판단하지 못함(ok null) */
  | { kind: 'eligibility-check'; program: string; term: number; eligibility: Eligibility }
  /** 한 프로그램의 한 학기 인정 최대를 넘김(예: 교환 18, 현장실습 15) */
  | { kind: 'program-term-max'; program: string; term: number; credits: number; max: number }
  /** 한 학기 인정 학점 가운데 전공·일반선택 최대를 넘김(예: 해외인턴십 전공선택 9·일반선택 6, 현장실습 전공선택 12) */
  | { kind: 'bucket-max'; program: string; term: number; bucket: 'major' | 'free'; credits: number; max: number }
  /** 학점을 바꿀 수 없는 프로그램(학기어학연수 교양 15 등)의 학점을 바꿈 */
  | { kind: 'fixed-changed'; program: string; term: number }
  /** 정해진 칸이 아닌 곳에 학점을 넣음(예: 1+1 첫 학기는 교양만) */
  | { kind: 'bucket-not-allowed'; program: string; term: number; area: Area }
  /** 한 트랙(전공)에 인정되는 전공 학점 최대를 넘김(KOICA 트랙별 3학점) */
  | { kind: 'major-per-unit'; program: string; area: Area; credits: number; max: number }
  /** 합산 상한을 넘김 */
  | { kind: 'cap-total'; group: CapGroup; credits: number; cap: number }
  /** 학기 상한을 넘김(국제교류 프로그램 1학기 18, 현장실습 한 학기 15·전공선택 12) */
  | { kind: 'cap-term'; group: 'international' | 'practicum' | 'practicum-major'; term: number; credits: number; cap: number }
  /** 두 프로그램이 같은 학기를 해외에서 보냄 */
  | { kind: 'overlap'; term: number; programs: string[] };

export interface CourseMove {
  code: string;
  area: Area;
  from: number;
  /** 옮긴 학기. 남은 학기(12학기까지)에 자리가 없으면 null */
  to: number | null;
  /** 그 전공의 전공기초·전공필수인지 */
  required: boolean;
}

export interface OverseasPlanResult {
  placement: OverseasPlacement;
  program: OverseasProgram | null;
  eligibility: Eligibility[];
  /** 귀국 후 성적인정 8단계를 보여 줄지 */
  returnChecklist: boolean;
}

export interface OverseasCheck {
  items: OverseasPlanResult[];
  /** 해외 프로그램을 뺀 로드맵의 점검 */
  before: RoadmapCheck;
  /** 해외 학기에 넣었던 본교 과목을 다른 학기로 옮긴 로드맵과 그 점검 */
  adjustedRoadmap: Roadmap;
  after: RoadmapCheck;
  moved: CourseMove[];
  warnings: OverseasWarning[];
  /** 평점에 들어가지 않는 P/N 학점 */
  passFailCredits: number;
  /** 해외 학기에 계획했다가 0점으로 계산한 비교과 포인트 */
  zeroedPoints: number;
  credits: Record<CapGroup, number> & { total: number };
  /** 교환·방문 인정 학점 합이 globalLeaderCredits 이상이면 졸업증명서에 "글로벌리더" */
  globalLeader: { credits: number; need: number; majorCredits: number; earned: boolean } | null;
}

const LANGUAGE_ORDER: LanguageTest[] = ['iBT', 'IELTS', 'Duolingo', 'TOEIC', '공인영어', '일본어'];

/** 어학 기준 가운데 하나를 채우는지. 점수 기준이 자료에 없으면(min null) 성적이 있어도 판단하지 못한다 */
export function languageEligibility(program: OverseasProgram, scores: LanguageScores = {}): Extract<Eligibility, { kind: 'language' }> | null {
  const options = program.eligibility.language;
  if (options.length === 0) return null;
  const englishProgramOk = !!program.eligibility.englishProgramOk;
  if (englishProgramOk && scores.englishProgram) return { kind: 'language', options, englishProgramOk, met: '교내 지정 영어 비교과', ok: true };
  let unknown = false;
  for (const o of [...options].sort((a, b) => LANGUAGE_ORDER.indexOf(a.test) - LANGUAGE_ORDER.indexOf(b.test))) {
    if (o.test === '일본어') {
      if (scores.일본어) unknown = true;
      continue;
    }
    if (o.test === '공인영어') {
      const any = (['TOEIC', 'iBT', 'IELTS', 'Duolingo'] as const).find((t) => scores[t] !== undefined);
      if (any) unknown = true;
      continue;
    }
    const score = scores[o.test];
    if (score === undefined) continue;
    if (o.min === null) unknown = true;
    else if (score >= o.min) return { kind: 'language', options, englishProgramOk, met: `${o.test} ${score}`, ok: true };
  }
  const anyScore = Object.entries(scores).some(([k, v]) => k !== 'englishProgram' && v !== undefined && v !== false);
  return { kind: 'language', options, englishProgramOk, met: null, ok: unknown || !anyScore ? null : false };
}

const currentGpa = (student: Student, cur: Curriculum): number | null => {
  try {
    return assess(student, cur).report.gpa.value;
  } catch {
    return null;
  }
};

/**
 * 프로그램 자격. startTerm은 넣은 학기(떠나는 학기, 방학 프로그램은 앞 학기), lastTerm은 해외에서 보내는 마지막 학기(방학이면 startTerm).
 * 떠날 때까지 마친 학기: 학기 파견은 startTerm - 1, 방학 프로그램은 startTerm(그 학기를 마치고 떠난다).
 */
export function eligibilityOf(
  program: OverseasProgram,
  ctx: { student: Student; gpa: number | null; startTerm: number; lastTerm: number; vacation: boolean; graduationTerm: number; input: OverseasInput },
): Eligibility[] {
  const e = program.eligibility;
  const out: Eligibility[] = [];
  const done = ctx.vacation ? ctx.startTerm : ctx.startTerm - 1;
  if (e.minCompletedTerms !== null) out.push({ kind: 'terms', need: e.minCompletedTerms, have: done, ok: done >= e.minCompletedTerms });
  if (e.minGpa !== null) out.push({ kind: 'gpa', need: e.minGpa, have: ctx.gpa, ok: ctx.gpa === null ? null : ctx.gpa >= e.minGpa });
  const lang = languageEligibility(program, ctx.input.scores);
  if (lang) out.push(lang);
  if (e.termAfterReturn) out.push({ kind: 'term-after-return', lastTerm: ctx.lastTerm, graduationTerm: ctx.graduationTerm, ok: ctx.lastTerm < ctx.graduationTerm });
  if (e.notInFinalTerm) out.push({ kind: 'final-term', ok: ctx.startTerm < NORMAL_TERMS });
  if (e.industryCreditsBelow !== undefined) {
    const have = ctx.input.industryCredits ?? 0;
    out.push({ kind: 'industry-credits', limit: e.industryCreditsBelow, have, ok: have < e.industryCreditsBelow });
  }
  const need = program.plan?.semester;
  if (need) {
    const have = semesterOf(ctx.student, ctx.startTerm);
    out.push({ kind: 'semester', need, have, ok: have === need });
  }
  return out;
}

const withoutOverseas = (r: Roadmap): Roadmap => ({ ...r, terms: r.terms.map((t) => ({ ...t, items: t.items.filter((i) => i.kind !== 'overseas') })) });

/** 해외 학기에 넣은 본교 과목을 그 뒤(또는 앞)의 들을 수 있는 학기로 옮긴다. 계획의 마지막 학기 뒤로도 12학기까지 찾는다 */
function moveAbroadCourses(student: Student, roadmap: Roadmap, cur: Curriculum, check: RoadmapCheck): { roadmap: Roadmap; moved: CourseMove[] } {
  let r = roadmap;
  const moved: CourseMove[] = [];
  const s = withCombination(student, roadmap);
  const bundle = selectBundle(cur, s);
  const categoryOf = (area: Area, code: string): Category | null => {
    const v = bundle.slots.find((x) => x.role === area)?.version ?? (area === 'minor' ? bundle.additions.find((a) => a.type === 'minor')?.version : undefined);
    return v?.courses.find((c) => c.code === code)?.category ?? null;
  };
  const abroad = new Set(check.terms.filter((t) => t.abroad).map((t) => t.term));
  const cap = bundle.common.termCreditCap;
  for (const p of check.problems) {
    if (p.kind !== 'abroad-course') continue;
    const term = r.terms.find((t) => t.term === p.term);
    const item = term?.items.find((i): i is Extract<PlanItem, { kind: 'course' }> => i.kind === 'course' && i.code === p.code && i.status !== 'dropped');
    if (!term || !item) continue;
    r = { ...r, terms: r.terms.map((t) => (t.term === p.term ? { ...t, items: t.items.filter((i) => i !== item) } : t)) };
    const place = earliestTermFor(student, r, p.code, cur);
    let to: number | null = place.ok ? place.term : null;
    if (to === null) {
      // 계획의 마지막 학기 뒤: 열리는 학기 가운데 해외가 아니고 학기 한도가 남은 첫 학기
      const last = Math.max(NORMAL_TERMS, ...r.terms.map((t) => t.term));
      const credits = cur.catalog.get(p.code)?.credits ?? 0;
      for (let t = last + 1; t <= 12 && to === null; t++) {
        const used = (r.terms.find((x) => x.term === t)?.items ?? []).reduce((a, i) => a + (i.kind === 'course' ? (cur.catalog.get(i.code)?.credits ?? 0) : i.kind === 'credits' ? i.credits : 0), 0);
        if (!abroad.has(t) && isOffered(cur, p.code, semesterOf(s, t)) && used + credits <= cap) to = t;
      }
    }
    if (to !== null) r = withCourse(r, to, p.code, item.area);
    const category = categoryOf(item.area, p.code);
    moved.push({ code: p.code, area: item.area, from: p.term, to, required: category === '전공기초' || category === '전공필수' });
  }
  return { roadmap: r, moved };
}

export function checkOverseas(student: Student, roadmap: Roadmap, cur: Curriculum, input: OverseasInput = {}, data: OverseasData = overseasData()): OverseasCheck {
  const before = checkRoadmap(student, withoutOverseas(roadmap), cur, data);
  const raw = checkRoadmap(student, roadmap, cur, data);
  const { roadmap: adjustedRoadmap, moved } = raw.combinationError ? { roadmap, moved: [] } : moveAbroadCourses(student, roadmap, cur, raw);
  const after = moved.length > 0 ? checkRoadmap(student, adjustedRoadmap, cur, data) : raw;
  const placements = layoutOverseas(roadmap, student.completedTerms, data);
  const gpa = currentGpa(student, cur);
  let common: CommonVersion | null = null;
  try {
    common = selectBundle(cur, withCombination(student, roadmap)).common;
  } catch {
    common = null;
  }
  const caps = common?.overseasCredits;
  const warnings: OverseasWarning[] = [];
  const credits = { exchange: 0, international: 0, koica: 0, practicum: 0, total: 0 };
  const termGroup = new Map<string, number>();
  const addTerm = (key: string, n: number) => termGroup.set(key, (termGroup.get(key) ?? 0) + n);
  const majorByProgramArea = new Map<string, number>();
  let passFailCredits = 0;

  const items: OverseasPlanResult[] = placements.map((placement) => {
    const program = placement.program;
    if (!program || !program.plan || !placement.variant) return { placement, program, eligibility: [], returnChecklist: false };
    const name = program.name;
    const vacation = placement.variant.placement === 'vacation';
    const lastTerm = Math.max(...placement.terms.map((t) => t.term));
    const eligibility = eligibilityOf(program, { student, gpa, startTerm: placement.startTerm, lastTerm, vacation, graduationTerm: after.graduationTerm, input });
    for (const e of eligibility) {
      if (e.ok === false) warnings.push({ kind: 'not-eligible', program: name, term: placement.startTerm, eligibility: e });
      else if (e.ok === null) warnings.push({ kind: 'eligibility-check', program: name, term: placement.startTerm, eligibility: e });
    }
    const rules = termRulesOf(program, placement.item.variant, placement.item.basis);
    placement.terms.forEach((t, k) => {
      const rule = rules[k];
      passFailCredits += t.passFailCredits;
      credits.total += t.total;
      for (const g of program.plan!.caps) credits[g] += t.total;
      if (program.plan!.caps.includes('international')) addTerm(`international:${t.term}`, t.total);
      if (program.plan!.caps.includes('practicum')) {
        addTerm(`practicum:${t.term}`, t.total);
        addTerm(`practicum-major:${t.term}`, t.credits.filter((c) => bucketOfArea(c.area) === 'major').reduce((a, c) => a + c.credits, 0));
      }
      if (!rule) return;
      if (t.total > rule.max) warnings.push({ kind: 'program-term-max', program: name, term: t.term, credits: t.total, max: rule.max });
      const byBucket = (b: 'major' | 'free') => t.credits.filter((c) => bucketOfArea(c.area) === b).reduce((a, c) => a + c.credits, 0);
      if (rule.majorMax !== undefined && byBucket('major') > rule.majorMax) warnings.push({ kind: 'bucket-max', program: name, term: t.term, bucket: 'major', credits: byBucket('major'), max: rule.majorMax });
      if (rule.freeMax !== undefined && byBucket('free') > rule.freeMax) warnings.push({ kind: 'bucket-max', program: name, term: t.term, bucket: 'free', credits: byBucket('free'), max: rule.freeMax });
      for (const c of t.credits) if (!rule.buckets.includes(bucketOfArea(c.area))) warnings.push({ kind: 'bucket-not-allowed', program: name, term: t.term, area: c.area });
      if (rule.fixed) {
        const want = rule.default.map((d) => `${d.bucket}:${d.credits}`).sort().join();
        const have = t.credits.map((c) => `${bucketOfArea(c.area)}:${c.credits}`).sort().join();
        if (want !== have) warnings.push({ kind: 'fixed-changed', program: name, term: t.term });
      }
      if (program.plan!.majorPerUnit !== undefined) for (const c of t.credits) if (bucketOfArea(c.area) === 'major') majorByProgramArea.set(`${program.id}|${c.area}`, (majorByProgramArea.get(`${program.id}|${c.area}`) ?? 0) + c.credits);
    });
    return { placement, program, eligibility, returnChecklist: program.plan.returnChecklist };
  });

  for (const [key, n] of majorByProgramArea) {
    const [id, area] = key.split('|');
    const program = data.programs.find((p) => p.id === id)!;
    if (n > program.plan!.majorPerUnit!) warnings.push({ kind: 'major-per-unit', program: program.name, area: area as Area, credits: n, max: program.plan!.majorPerUnit! });
  }
  if (caps && common) {
    const exchangeCap = Math.floor(common.totalCredits * caps.exchangeMaxShareOfTotal);
    if (credits.exchange > exchangeCap) warnings.push({ kind: 'cap-total', group: 'exchange', credits: credits.exchange, cap: exchangeCap });
    if (credits.international > caps.internationalTotal) warnings.push({ kind: 'cap-total', group: 'international', credits: credits.international, cap: caps.internationalTotal });
    if (credits.koica > caps.koicaTotal) warnings.push({ kind: 'cap-total', group: 'koica', credits: credits.koica, cap: caps.koicaTotal });
    const practicum = credits.practicum + (input.industryCredits ?? 0);
    if (practicum > caps.practicumTotal) warnings.push({ kind: 'cap-total', group: 'practicum', credits: practicum, cap: caps.practicumTotal });
    for (const [key, n] of [...termGroup].sort()) {
      const [group, t] = key.split(':') as ['international' | 'practicum' | 'practicum-major', string];
      const cap = group === 'international' ? caps.internationalPerTerm : group === 'practicum' ? caps.practicumPerTerm : caps.practicumMajorPerTerm;
      if (n > cap) warnings.push({ kind: 'cap-term', group, term: Number(t), credits: n, cap });
    }
  }
  // 같은 학기를 해외에서 보내는 프로그램이 둘 이상
  const abroadBy = new Map<number, string[]>();
  for (const p of placements) for (const t of p.terms) if (t.abroad) abroadBy.set(t.term, [...(abroadBy.get(t.term) ?? []), p.item.name]);
  for (const [term, names] of [...abroadBy].sort((a, b) => a[0] - b[0])) if (names.length > 1) warnings.push({ kind: 'overlap', term, programs: names });

  const zeroedPoints = raw.problems.reduce((a, p) => a + (p.kind === 'abroad-activity' ? p.points : 0), 0);
  const exchangeMajor = placements
    .filter((p) => p.program?.plan?.caps.includes('exchange'))
    .flatMap((p) => p.terms.flatMap((t) => t.credits))
    .filter((c) => bucketOfArea(c.area) === 'major')
    .reduce((a, c) => a + c.credits, 0);
  return {
    items,
    before,
    adjustedRoadmap,
    after,
    moved,
    warnings,
    passFailCredits,
    zeroedPoints,
    credits,
    globalLeader: caps ? { credits: credits.exchange, need: caps.globalLeaderCredits, majorCredits: exchangeMajor, earned: credits.exchange >= caps.globalLeaderCredits } : null,
  };
}

// ---------- 나에게 맞는 해외 프로그램 ----------
export interface OverseasFit {
  program: OverseasProgram;
  /** ok 지금 기준으로 지원 가능, later 이수 학기가 모자라 나중에 가능, no 평점·어학 등이 모자람, check 판단할 자료·입력이 없음 */
  status: 'ok' | 'later' | 'no' | 'check';
  eligibility: Eligibility[];
  /** 지금 기준으로 가장 이르게 넣을 수 있는 학기(떠나는 학기, 방학 프로그램은 앞 학기) */
  earliestTerm: number;
  /** 한 번 다녀오면 인정받는 학점(처음 넣는 값 기준, 형태가 여럿이면 가장 큰 것) */
  credits: number;
}

/** 학생의 평점·이수 학기와 적은 어학 성적으로 프로그램마다 지원 가능 여부를 본다. 로드맵에 넣을 수 있는 프로그램만 */
export function compareOverseas(student: Student, cur: Curriculum, input: OverseasInput = {}, data: OverseasData = overseasData()): OverseasFit[] {
  const gpa = currentGpa(student, cur);
  const next = student.completedTerms + 1;
  return data.programs
    .filter((p) => p.plan)
    .map((program) => {
      const variant = variantOf(program, undefined)!;
      const vacation = variant.placement === 'vacation';
      const need = program.eligibility.minCompletedTerms ?? 0;
      let earliestTerm = Math.max(next, vacation ? need : need + 1);
      if (program.plan!.semester) while (semesterOf(student, earliestTerm) !== program.plan!.semester) earliestTerm++;
      const lastTerm = earliestTerm + (vacation ? 0 : variant.terms.length - 1);
      const eligibility = eligibilityOf(program, { student, gpa, startTerm: earliestTerm, lastTerm, vacation, graduationTerm: NORMAL_TERMS, input });
      const blocking = eligibility.filter((e) => e.kind !== 'terms' && e.kind !== 'semester');
      const status: OverseasFit['status'] = blocking.some((e) => e.ok === false)
        ? 'no'
        : blocking.some((e) => e.ok === null)
          ? 'check'
          : earliestTerm > next
            ? 'later'
            : 'ok';
      const credits = Math.max(
        ...program.plan!.variants.map((v) => termRulesOf(program, v.id, undefined).reduce((a, r) => a + r.default.reduce((b, d) => b + d.credits, 0), 0)),
      );
      return { program, status, eligibility, earliestTerm, credits };
    });
}
