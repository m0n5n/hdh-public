// 종합정보시스템 "총 성적 내역 / 학기별 성적" 화면을 복사한 글을 읽는다(브라우저 안에서만, 서버로 보내지 않는다).
// 이름과 학번은 결과에 담지 않는다. 학번은 앞 두 자리로 입학년도만 어림하고 나머지는 버린다.
// 결과에는 문장 대신 종류와 값만 담고, 문장은 features/entry/viewModel.ts가 만든다.
import type { Area, Grade } from '../curriculum/schema';
import { GRADE_POINT, isPassingGrade } from '../engine/evaluate';

/** 성적표의 이수구분 줄임말. 복전·부전·교직은 뒤에 글자가 더 붙을 수 있다(예: 복전필) */
export const CATEGORY_LABELS = ['교필', '선필교', '일교', '전기', '전필', '전선', '일선'] as const;
const CATEGORY_PREFIXES = ['복전', '부전', '교직'] as const;
const GRADES: readonly Grade[] = ['A+', 'A0', 'B+', 'B0', 'C+', 'C0', 'D+', 'D0', 'F', 'P', 'NP'];

export type Season = 'summer' | 'winter';

export interface ParsedCourse {
  /** 기록에 넣을 학기(YYYY-1·YYYY-2). 여름 계절학기는 그해 1학기, 겨울 계절학기는 그해 2학기로 넣는다(확인 필요) */
  term: string;
  /** 성적표의 학기 구역(정규 학기는 term과 같고, 계절학기는 "2024-summer") */
  termKey: string;
  /** 성적표의 구분 칸(교필·전필 …). 못 찾으면 null */
  category: string | null;
  name: string;
  code: string;
  credits: number;
  /** 성적이 아직 없으면(수강 중) null */
  grade: Grade | null;
  retake: boolean;
  area: Area;
  /** 전공 과목인데 "현재 : 제n트랙" 칸이 없어 제1트랙으로 둔 경우 */
  areaGuessed: boolean;
  /** 붙여 넣은 글에서 몇째 줄인지(1부터) */
  line: number;
}

export interface Totals {
  attempted: number | null;
  earned: number | null;
  points: number | null;
  gpa: number | null;
}

export interface ParsedTerm {
  key: string;
  /** 기록에 넣을 학기(YYYY-1·YYYY-2) */
  term: string;
  year: number;
  semester: 1 | 2;
  season: Season | null;
  courses: ParsedCourse[];
  /** 학교 화면의 학기 합계 줄. 붙여 넣은 글에 없으면 null */
  school: Totals | null;
}

/** 위쪽 머리에서 어림한 값. 이름과 학번은 담지 않는다 */
export interface HeaderGuess {
  /** 학번 앞 두 자리로 어림한 입학년도(예: 21 → 2021). 학번이 없으면 null */
  admissionYear: number | null;
  /** 머리 줄의 학부·학과 이름(…학부, …학과). 없으면 null */
  affiliation: string | null;
  /** 머리 줄의 n학년 */
  gradeYear: number | null;
}

/** 개인별 교육과정 이수 현황 표의 한 줄(x / (y)) */
export interface UnitRow {
  slot: 'primary' | 'secondary' | 'minor' | 'total';
  /** 표 줄의 이름(예: "제1트랙(금융·데이터분석)") */
  label: string;
  cells: { earned: number; required: number }[];
}

export interface TranscriptParse {
  header: HeaderGuess;
  terms: ParsedTerm[];
  /** 성적이 있는 과목(기록으로 넣을 것) */
  courses: ParsedCourse[];
  /** 성적이 아직 없는 과목(이번 학기 수강 중으로 보인다) */
  ungraded: ParsedCourse[];
  /** 학교 화면의 전체 합계(총 성적 내역). 없으면 null */
  overall: Totals | null;
  /** 이수구분별 합계 표(교필 15, 선필교 9 …). 없으면 null */
  schoolCategories: Record<string, number> | null;
  /** 개인별 교육과정 이수 현황 표 */
  unitRows: UnitRow[];
  /** 구분 칸으로 시작하는데 과목코드·학점·성적을 찾지 못한 줄 */
  unreadLines: { line: number; text: string }[];
}

const CODE = /^[A-Z][A-Z0-9]{2,9}$/;
const isCode = (t: string) => CODE.test(t) && /\d/.test(t);
const isInt = (t: string) => /^\d{1,2}$/.test(t);
const isGrade = (t: string): t is Grade => (GRADES as readonly string[]).includes(t);
const isCategory = (t: string) => (CATEGORY_LABELS as readonly string[]).includes(t) || CATEGORY_PREFIXES.some((p) => t.startsWith(p) && t.length <= 5);
const num = (t: string | undefined): number | null => (t !== undefined && /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null);

/** 칸 나누기: 탭이나 여러 칸 띄어쓰기를 칸 경계로 보고, 칸 안의 띄어쓰기도 낱말로 나눈다 */
const tokensOf = (line: string) => line.replace(/ /g, ' ').trim().split(/\s+/).filter(Boolean);

// "2026 학년도 1 학기" · "2026년 1학기" · "2026-1학기" · "2026 1학기"
const TERM_RE = /(20\d{2})\s*(?:학년도|년도|년)?\s*[-./]?\s*제?\s*([12])\s*학기/;
const SEASON_RE = /(\d{4})\s*학년도\s*(여름|하계|겨울|동계)\s*(?:계절)?\s*(?:학기)?/;
const TOTAL_LABELS: Record<keyof Totals, string> = { attempted: '신청학점', earned: '취득학점', points: '평점총계', gpa: '평균평점' };
const OVERALL_RE = /총\s*성적|전체\s*(?:성적|합계)|누계/;

/** 학기 합계 줄: "신청학점 17 취득학점 17 …"처럼 이름과 값이 한 줄에 있는 경우 */
function inlineTotals(tokens: string[]): Totals | null {
  const t: Totals = { attempted: null, earned: null, points: null, gpa: null };
  let found = 0;
  for (const [k, label] of Object.entries(TOTAL_LABELS) as [keyof Totals, string][]) {
    const i = tokens.findIndex((x) => x.replace(/[:：]$/, '') === label);
    if (i < 0) continue;
    const v = num(tokens[i + 1] === ':' || tokens[i + 1] === '：' ? tokens[i + 2] : tokens[i + 1]);
    if (v !== null) {
      t[k] = v;
      found++;
    }
  }
  return found >= 2 ? t : null;
}

/** 합계 머리 줄(신청학점 취득학점 …, 값 없음)이면 각 이름의 칸 순서 */
function totalsHeader(tokens: string[]): (keyof Totals | null)[] | null {
  const keys = tokens.map((x) => (Object.entries(TOTAL_LABELS).find(([, l]) => l === x)?.[0] as keyof Totals | undefined) ?? null);
  return keys.filter(Boolean).length >= 2 && tokens.every((x) => num(x) === null) ? keys : null;
}

function areaOf(category: string | null, rest: string): { area: Area; guessed: boolean } {
  if (category === '교필' || category === '선필교') return { area: 'liberal', guessed: false };
  // 일교(자율교양)는 학교 성적표가 교양으로 센다(학교 성적표의 교양 합계 = 교필 + 선필교 + 일교). docs/scenarios.md
  if (category === '일교') return { area: 'liberal', guessed: false };
  if (category === '일선' || category?.startsWith('교직')) return { area: 'free', guessed: false };
  if (category?.startsWith('부전')) return { area: 'minor', guessed: false };
  if (category?.startsWith('복전')) return { area: 'secondary', guessed: false };
  const now = rest.match(/현재\s*[:：]?\s*제\s*([12])\s*트랙/) ?? rest.match(/제\s*([12])\s*트랙(?!\s*변경)/);
  if (now) return { area: now[1] === '2' ? 'secondary' : 'primary', guessed: false };
  if (category === null) return { area: 'free', guessed: true };
  return { area: 'primary', guessed: true };
}

/** 과목 줄 하나. 과목코드 뒤에 학점·성적이 오는 자리를 먼저 찾고, 없으면 줄 어디에서든 찾는다 */
function courseOf(tokens: string[]): Omit<ParsedCourse, 'term' | 'termKey' | 'line'> | null {
  let ci = tokens.findIndex((t, i) => isCode(t) && isInt(tokens[i + 1] ?? '') && isGrade(tokens[i + 2] ?? ''));
  if (ci < 0) ci = tokens.findIndex((t, i) => isCode(t) && isInt(tokens[i + 1] ?? ''));
  if (ci < 0) ci = tokens.findIndex(isCode);
  if (ci < 0) return null;
  const after = tokens.slice(ci + 1);
  const ii = after.findIndex(isInt);
  if (ii < 0) return null;
  const credits = Number(after[ii]);
  const gi = after.findIndex((t, i) => i > ii && isGrade(t));
  const grade = gi >= 0 ? (after[gi] as Grade) : null;
  const restTokens = after.slice((gi >= 0 ? gi : ii) + 1);
  let before = tokens.slice(0, ci);
  const category = before.length > 0 && isCategory(before[0]) ? before[0] : null;
  if (category) before = before.slice(1);
  let name = before.join(' ');
  const retake = /^\(\s*R\s*\)/i.test(name);
  if (retake) name = name.replace(/^\(\s*R\s*\)\s*/i, '');
  const { area, guessed } = areaOf(category, restTokens.join(' '));
  return { category, name, code: tokens[ci], credits, grade, retake, area, areaGuessed: guessed };
}

function headerOf(line: string): HeaderGuess | null {
  const id = line.match(/\((\d{7,10})\)/) ?? line.match(/학번\s*[:：]?\s*(\d{7,10})/);
  if (!id) return null;
  const yy = Number(id[1].slice(0, 2));
  // 앞 두 자리를 2000년대 입학년도로 본다(학생에게 확인받는다)
  const admissionYear = 2000 + yy;
  const affiliation = tokensOf(line).find((t) => /(학부|학과)$/.test(t) && !/\d/.test(t)) ?? null;
  const g = line.match(/([1-6])\s*학년/);
  return { admissionYear, affiliation, gradeYear: g ? Number(g[1]) : null };
}

const UNIT_ROW_RE = /^(제\s*1\s*트랙|제\s*2\s*트랙|제1전공|제2전공|학과\s*전공|부전공|총\s*합계|총계)/;

export function parseTranscript(text: string): TranscriptParse {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const terms: ParsedTerm[] = [];
  const ungraded: ParsedCourse[] = [];
  const unreadLines: TranscriptParse['unreadLines'] = [];
  const unitRows: UnitRow[] = [];
  let header: HeaderGuess = { admissionYear: null, affiliation: null, gradeYear: null };
  let overall: Totals | null = null;
  let schoolCategories: Record<string, number> | null = null;
  let current: ParsedTerm | null = null;
  /** "총 성적" 머리를 본 뒤 다음 합계 줄은 전체 합계다 */
  let overallNext = false;
  let pendingTotals: (keyof Totals | null)[] | null = null;
  let pendingCategories: string[] | null = null;

  const putTotals = (t: Totals) => {
    if (overallNext || !current || current.school) {
      overall = t;
      overallNext = false;
    } else current.school = t;
  };

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) return;
    let tokens = tokensOf(line);
    const lineNo = idx + 1;

    // 머리 표 다음 줄의 값
    if (pendingTotals) {
      const keys = pendingTotals;
      pendingTotals = null;
      const vals = tokens.map(num);
      if (vals.some((v) => v !== null)) {
        const t: Totals = { attempted: null, earned: null, points: null, gpa: null };
        keys.forEach((k, i) => k && (t[k] = vals[i] ?? null));
        putTotals(t);
        return;
      }
    }
    if (pendingCategories) {
      const labels = pendingCategories;
      pendingCategories = null;
      const vals = tokens.map(num);
      const offset = vals[0] === null ? 1 : 0;
      if (vals.length - offset === labels.length && vals.slice(offset).every((v) => v !== null)) {
        schoolCategories = Object.fromEntries(labels.map((l, i) => [l, vals[i + offset] as number]));
        return;
      }
    }

    const h = headerOf(line);
    if (h) {
      header = { admissionYear: h.admissionYear, affiliation: h.affiliation ?? header.affiliation, gradeYear: h.gradeYear ?? header.gradeYear };
      return;
    }

    const season = line.match(SEASON_RE);
    const term = line.match(TERM_RE);
    // 학기 이름과 과목이 한 줄에 붙어 온 경우(줄 맨 앞의 학기 이름만): 학기를 바꾸고 남은 글은 과목으로 읽는다.
    // 놓치면 다음 학기 과목이 앞 학기에 합쳐져 한 학기 30학점이 된다(결정 78)
    const glued = tokens.some(isCode) && (season ?? term)?.index === 0;
    if ((term || season) && (glued || !tokens.some(isCode))) {
      const year = Number((term ?? season)![1]);
      const s: Season | null = season ? (/여름|하계/.test(season[2]) ? 'summer' : 'winter') : null;
      const semester: 1 | 2 = s ? (s === 'summer' ? 1 : 2) : (Number(term![2]) as 1 | 2);
      const key = s ? `${year}-${s}` : `${year}-${semester}`;
      current = terms.find((t) => t.key === key) ?? null;
      if (!current) terms.push((current = { key, term: `${year}-${semester}`, year, semester, season: s, courses: [], school: null }));
      overallNext = false;
      if (!glued) return;
      tokens = tokensOf(line.slice((season ?? term)![0].length));
    }

    if (OVERALL_RE.test(line) && !tokens.some(isCode) && tokens.every((t) => num(t) === null)) {
      overallNext = true;
      return;
    }

    const th = totalsHeader(tokens);
    if (th) {
      pendingTotals = th;
      return;
    }
    const inline = inlineTotals(tokens);
    if (inline && !tokens.some(isCode)) {
      putTotals(inline);
      return;
    }

    if (!tokens.some(isCode)) {
      // 이수구분별 합계 표: 머리 줄(교필 선필교 …)과 값 줄, 또는 "교필 15 선필교 9 …" 한 줄
      const cats = tokens.filter((t) => isCategory(t) || t === '합계' || t === '계');
      if (cats.length >= 3 && tokens.every((t) => num(t) === null)) {
        pendingCategories = tokens.filter((t) => isCategory(t) || t === '합계' || t === '계');
        return;
      }
      const pairs: [string, number][] = [];
      for (let i = 0; i + 1 < tokens.length; i++) if ((isCategory(tokens[i]) || tokens[i] === '합계') && num(tokens[i + 1]) !== null) pairs.push([tokens[i], num(tokens[i + 1])!]);
      if (pairs.length >= 3) {
        schoolCategories = Object.fromEntries(pairs);
        return;
      }
      const unit = line.match(UNIT_ROW_RE);
      if (unit) {
        const cells = [...line.matchAll(/(\d+)\s*\/\s*\(\s*(\d+)\s*\)/g)].map((m) => ({ earned: Number(m[1]), required: Number(m[2]) }));
        if (cells.length > 0) {
          const u = unit[1].replace(/\s/g, '');
          const slot: UnitRow['slot'] = /^(제1트랙|제1전공|학과전공)/.test(u) ? 'primary' : /^(제2트랙|제2전공)/.test(u) ? 'secondary' : u === '부전공' ? 'minor' : 'total';
          unitRows.push({ slot, label: tokens.join(' ').replace(/\s*\d+\s*\/.*$/, ''), cells });
          return;
        }
      }
      if (isCategory(tokens[0]) && tokens.length >= 3) unreadLines.push({ line: lineNo, text: tokens.slice(0, 6).join(' ') });
      return;
    }

    const c = courseOf(tokens);
    if (!c) {
      if (isCategory(tokens[0])) unreadLines.push({ line: lineNo, text: tokens.slice(0, 6).join(' ') });
      return;
    }
    if (!current) {
      unreadLines.push({ line: lineNo, text: tokens.slice(0, 6).join(' ') });
      return;
    }
    const course: ParsedCourse = { ...c, term: current.term, termKey: current.key, line: lineNo };
    if (course.grade === null) ungraded.push(course);
    else current.courses.push(course);
  });

  return { header, terms, courses: terms.flatMap((t) => t.courses), ungraded, overall, schoolCategories, unitRows, unreadLines };
}

/**
 * 성적이 일부만 나온 학기(학기 말): 성적이 나온 과목은 "마침", 아직인 과목은 "수강 중"으로 갈라지면 같은 학기가 둘이 된다.
 * 그 학기의 과목을 모두 수강 중으로 둔다(결정 78). extra: 학생이 직접 적은 수강 중 과목 코드
 */
export function holdOpenTerm(p: TranscriptParse, extra: readonly string[] = []): { parse: TranscriptParse; held: ParsedCourse[] } {
  const last = p.terms.filter((t) => !t.season && t.courses.length > 0).sort((a, b) => a.term.localeCompare(b.term)).at(-1);
  if (!last) return { parse: p, held: [] };
  const open = p.ungraded.some((c) => c.term === last.term) || extra.some((code) => last.courses.some((c) => c.code === code));
  if (!open) return { parse: p, held: [] };
  const terms = p.terms.map((t) => (t === last ? { ...t, courses: [], school: null } : t));
  return { parse: { ...p, terms, courses: terms.flatMap((t) => t.courses), ungraded: [...p.ungraded, ...last.courses] }, held: last.courses };
}

// ---------- 검산 ----------

export interface SiteTotals {
  attempted: number;
  earned: number;
  points: number;
}

/** 읽은 과목으로 센 합계. 신청학점은 모든 성적, 취득학점은 F·NP를 뺀 것, 평점총계는 P·NP를 뺀 학점×평점 */
export function sumCourses(courses: readonly ParsedCourse[]): SiteTotals {
  let attempted = 0;
  let earned = 0;
  let points = 0;
  for (const c of courses) {
    if (!c.grade) continue;
    attempted += c.credits;
    if (isPassingGrade(c.grade)) earned += c.credits;
    const p = GRADE_POINT[c.grade];
    if (p !== null) points += p * c.credits;
  }
  return { attempted, earned, points: Math.round(points * 100) / 100 };
}

export type CheckStatus = 'match' | 'fewer' | 'more' | 'no-total' | 'empty';
export interface TotalsCheck {
  key: string;
  site: SiteTotals;
  school: Totals | null;
  status: CheckStatus;
  /** 학교 취득학점 − 읽은 취득학점(양수면 덜 읽힘) */
  creditGap: number;
  /** 학교 평점총계 − 읽은 평점총계 */
  pointGap: number;
  courseCount: number;
}

function compare(key: string, courses: readonly ParsedCourse[], school: Totals | null): TotalsCheck {
  const site = sumCourses(courses);
  const base = { key, site, school, courseCount: courses.length, creditGap: 0, pointGap: 0 };
  if (courses.length === 0 && (!school || (school.earned ?? 0) === 0)) return { ...base, status: 'empty' };
  if (!school) return { ...base, status: 'no-total' };
  const schoolCredits = school.earned ?? school.attempted ?? 0;
  const creditGap = schoolCredits - (school.earned !== null ? site.earned : site.attempted);
  const pointGap = school.points !== null ? Math.round((school.points - site.points) * 100) / 100 : 0;
  const status: CheckStatus = creditGap === 0 && Math.abs(pointGap) < 0.01 ? 'match' : creditGap > 0 || (creditGap === 0 && pointGap > 0) ? 'fewer' : 'more';
  return { ...base, creditGap, pointGap, status };
}

/** 학기마다, 그리고 전체로 읽은 과목의 합계를 학교 합계 줄과 비교한다 */
export function checkTotals(p: TranscriptParse): { terms: TotalsCheck[]; overall: TotalsCheck } {
  return { terms: p.terms.map((t) => compare(t.key, t.courses, t.school)), overall: compare('overall', p.courses, p.overall) };
}

/** 과목 사전에 없는 과목코드의 과목(같은 코드는 한 번만) */
export function unknownCourses(p: TranscriptParse, isKnown: (code: string) => boolean): ParsedCourse[] {
  const seen = new Set<string>();
  return p.courses.filter((c) => {
    if (isKnown(c.code) || seen.has(`${c.term}:${c.code}`)) return false;
    seen.add(`${c.term}:${c.code}`);
    return true;
  });
}

/**
 * 다닌 정규 학기 사이의 빈 학기(휴학으로 본다). 예: 2021-2 다음이 2024-1이면 2022-1부터 4학기.
 * 성적이 있는 정규 학기만 본다(계절학기·빈 학기는 다닌 학기로 세지 않는다).
 */
export function inferGaps(p: TranscriptParse): { from: string; terms: number }[] {
  const ord = (t: string) => {
    const [y, s] = t.split('-').map(Number);
    return y * 2 + (s - 1);
  };
  const termOf = (o: number) => `${Math.floor(o / 2)}-${(o % 2) + 1}`;
  const attended = [...new Set(p.terms.filter((t) => !t.season && t.courses.length > 0).map((t) => ord(t.term)))].sort((a, b) => a - b);
  const out: { from: string; terms: number }[] = [];
  for (let i = 1; i < attended.length; i++) if (attended[i] - attended[i - 1] > 1) out.push({ from: termOf(attended[i - 1] + 1), terms: attended[i] - attended[i - 1] - 1 });
  return out;
}

/** 성적이 있는 정규 학기 수(다닌 학기) */
export function attendedTerms(p: TranscriptParse): string[] {
  return [...new Set(p.terms.filter((t) => !t.season && t.courses.length > 0).map((t) => t.term))].sort();
}
