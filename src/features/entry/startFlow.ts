// 처음 시작하기(/input, D-077)의 순서와 보일 값. 한 화면에 질문 하나: 무엇을 물을지 · 다음은 무엇인지 · 어디까지 왔는지를 여기서 정하고, 화면(components/Onboarding.tsx)은 그리기만 한다.
import { start } from '../../content/start';
import { OPEN_MAJOR, type Directory } from '../../lib/curriculum/directory';
import type { TranscriptParse } from '../../lib/entry/parse-transcript';
import type { Option, OptionGroup } from './viewModel';

export type Question = 'who' | 'year' | 'school' | 'first' | 'second' | 'job' | 'paste' | 'read' | 'match' | 'now' | 'points' | 'done';

/** 지금까지 답한 것. 값이 아니라 "답했는지"만 본다 */
export interface StartFacts {
  /** null이면 아직 고르지 않았다 */
  freshman: boolean | null;
  year: boolean;
  school: boolean;
  /** 소속에서 고를 전공이 둘 이상이다(하나뿐이면 묻지 않는다) */
  manyFirst: boolean;
  first: boolean;
  /** 두 번째 전공을 물을 이수 과정이다 */
  asksSecond: boolean;
  second: boolean;
  job: boolean;
  /** 성적표를 읽었거나, 아직 받은 성적이 없다고 답했다 */
  paste: boolean;
  /** 읽은 성적표가 있다 */
  parsed: boolean;
  read: boolean;
  /** 성적표의 입학연도 · 소속이 고른 것과 다르다 */
  differs: boolean;
  match: boolean;
  now: boolean;
  points: boolean;
}

const PARTS: readonly (readonly Question[])[] = [
  ['who', 'year', 'school', 'first', 'second'],
  ['job'],
  ['paste', 'read', 'match'],
  ['now', 'points'],
];

/** 이 학생에게 물을 질문. 해당 없는 것은 뺀다 */
export function questionsOf(f: StartFacts): Question[] {
  const skip: Partial<Record<Question, boolean>> = {
    // 신입생의 입학연도는 날짜로 정한다. 마지막 화면에서만 고친다
    year: f.freshman === true,
    first: f.school && !f.manyFirst,
    second: f.first && !f.asksSecond,
    paste: f.freshman === true,
    read: f.freshman === true || !f.parsed,
    match: f.freshman === true || !f.parsed || !f.differs,
    now: f.freshman === true,
    points: f.freshman === true,
  };
  return [...PARTS.flat().filter((q) => !skip[q]), 'done'];
}

export function answered(q: Question, f: StartFacts): boolean {
  if (q === 'who') return f.freshman !== null;
  if (q === 'done') return false;
  return f[q];
}

/** 다음에 열 질문: 아직 답하지 않은 첫 질문. 다 답했으면 마지막 화면(고친 뒤에는 바로 여기로 돌아온다) */
export const nextQuestion = (f: StartFacts): Question => questionsOf(f).find((q) => !answered(q, f)) ?? 'done';

/** 뒤로 · 앞으로 가기로 온 질문을 열 수 있는지: 그 앞의 질문에 모두 답했을 때만 */
export function canOpen(q: Question, f: StartFacts): boolean {
  const all = questionsOf(f);
  // 신입생이 마지막 화면에서 입학연도를 고칠 때
  if (q === 'year' && f.freshman) return nextQuestion(f) === 'done';
  const at = all.indexOf(q);
  return at >= 0 && all.slice(0, at).every((x) => answered(x, f));
}

export interface StartProgress {
  at: number;
  of: number;
  /** 진행 막대의 구간마다 찬 만큼(0~1): 기본 정보 · 하고 싶은 일 · 성적표 · 이번 학기. 신입생은 앞의 둘 */
  bars: number[];
}
export function progressOf(q: Question, f: StartFacts): StartProgress {
  const all: readonly Question[] = questionsOf(f).filter((x) => x !== 'done');
  const at = all.indexOf(q);
  const parts = PARTS.map((p) => p.filter((x) => all.includes(x))).filter((p) => p.length > 0);
  if (at < 0) return { at: all.length, of: all.length, bars: parts.map(() => 1) };
  const part = parts.findIndex((p) => p.includes(q));
  return { at: at + 1, of: all.length, bars: parts.map((p, i) => (i < part ? 1 : i > part ? 0 : (p.indexOf(q) + 1) / (p.length + 1))) };
}

// ---------- 긴 목록에서 찾기 ----------

const plain = (s: string) => s.toLowerCase().replace(/[\s·ㆍ・･()\-]/g, '');
const has = (text: string, query: string) => plain(text).includes(plain(query));

/** 이름에 찾는 말이 들어 있는 것만. 비면 그대로 */
export function filterGroups(groups: readonly OptionGroup[], query: string): OptionGroup[] {
  if (!plain(query)) return [...groups];
  return groups.map((g) => ({ ...g, options: g.options.filter((o) => has(o.label, query)) })).filter((g) => g.options.length > 0);
}

export interface SchoolOption extends Option {
  /** 트랙 이름으로 찾았으면 "빅데이터트랙이 여기에 있어요" */
  note: string | null;
}
/** 소속 목록: 학부 · 학과 이름이나 그 안의 트랙 이름으로 찾는다. 상상력인재학부는 모든 트랙을 고를 수 있어 트랙 이름으로는 찾지 않는다 */
export function schoolOptions(schools: readonly Option[], unitsOf: (school: string) => readonly Option[], query: string): SchoolOption[] {
  return schools.flatMap((s): SchoolOption[] => {
    if (!plain(query) || has(s.label, query)) return [{ ...s, note: null }];
    const hit = s.id === OPEN_MAJOR ? undefined : unitsOf(s.id).find((u) => has(u.label, query));
    return hit ? [{ ...s, note: start.school.hit(hit.label) }] : [];
  });
}

/** 소속의 짧은 이름(개편 안내 없이). 미래플러스대학은 학교 메뉴 이름이 "학과소개"라 단과대학 이름을 쓴다 */
export const schoolName = (dir: Directory, id: string): string => (id === '학과소개' ? (dir.entries.find((e) => e.affiliation === id)?.college ?? id) : id);

// ---------- 성적표와 고른 값 견주기 ----------

export interface Differs {
  year: number | null;
  school: string | null;
  /** "2023년 입학 · 컴퓨터공학부" */
  what: string;
}
/** 성적표의 입학연도 · 소속이 고른 것과 다르면 그 값. 고를 수 없는 값(가린 학번 등)은 견주지 않는다 */
export function transcriptDiffers(p: TranscriptParse, chosen: { year: number; school: string }, years: readonly number[], schools: readonly Option[]): Differs | null {
  const y = p.header.admissionYear;
  const s = p.header.affiliation;
  const year = y !== null && years.includes(y) && y !== chosen.year ? y : null;
  const school = s !== null && schools.some((o) => o.id === s) && s !== chosen.school ? s : null;
  if (year === null && school === null) return null;
  return { year, school, what: [year === null ? null : start.match.year(year), school].filter(Boolean).join(' · ') };
}

// ---------- 마지막 화면 ----------

export interface SummaryInput {
  freshman: boolean;
  year: number;
  school: string;
  /** 소속에 전공이 하나뿐이면 null(소속 줄이 이미 말한다) */
  first: string | null;
  /** 두 번째 전공을 고르는 학생이 아니면 'none' */
  second: string | 'none' | 'missing';
  dept: boolean;
  job: string | null;
  record: { courses: number; credits: number } | null;
  now: number;
  points: number | null;
}
export interface SummaryRow {
  q: Question;
  label: string;
  value: string;
}
/** 답한 것을 한 줄씩. 줄마다 그 질문으로 돌아가 고친다 */
export function summaryRows(s: SummaryInput): SummaryRow[] {
  const d = start.done;
  const second = s.second === 'missing' ? d.pick : s.second === 'none' ? (s.dept ? d.oneMajor : d.noSecond) : s.second;
  const rows: (SummaryRow | null)[] = [
    { q: 'year', label: d.row.year, value: s.freshman ? d.freshman(s.year) : d.year(s.year) },
    { q: 'school', label: d.row.school, value: s.school },
    s.first === null ? null : { q: 'first', label: s.dept ? d.row.firstDept : d.row.first, value: s.first },
    // 트랙제 학생이 이수 과정을 직접 바꿔 두 번째 트랙이 없으면 고칠 질문도 없다(이수 과정에서 고친다)
    !s.dept && s.second === 'none' ? null : { q: 'second', label: s.dept ? d.row.secondDept : d.row.second, value: second },
    { q: 'job', label: d.row.job, value: s.job ?? d.noJob },
  ];
  if (!s.freshman)
    rows.push(
      { q: 'paste', label: d.row.paste, value: s.record ? d.record(s.record.courses, s.record.credits) : d.noRecord },
      { q: 'now', label: d.row.now, value: d.now(s.now) },
      { q: 'points', label: d.row.points, value: s.points === null ? d.noPoints : d.points(s.points) },
    );
  return rows.filter((r): r is SummaryRow => r !== null);
}
