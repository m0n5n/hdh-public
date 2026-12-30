// 성적표에서 읽은 과목과 학생이 고른 값(입학년도·소속·이수 과정·트랙)으로 학생 값(Student)을 만든다.
// 이름과 학번은 넣지 않는다(이름 칸은 화면이 준 표시용 이름, 예: "나").
import { StudentSchema, type CourseRecord, type CustomRecord, type Student } from '../curriculum/schema';
import { attendedTerms, inferGaps, type ParsedCourse, type TranscriptParse } from './parse-transcript';

/** 학생이 온보딩 1·3·4단계에서 고른 값 */
export interface Profile {
  displayName: string;
  admissionYear: number;
  affiliation: string;
  college: string | null;
  program: string;
  slots: Student['slots'];
  additions?: Student['additions'];
  /** 지난 휴학 학기 수. 비우면 성적표의 빈 학기로 어림한 값 */
  leaveTerms?: number;
  extracurricularPoints?: number;
  targetJob?: string;
  englishExempt?: boolean;
}

/** "과목코드 확인 필요" 과목을 어떻게 할지: 직접 입력 과목으로 넣기 또는 버리기. 정하지 않은 과목은 기록에 그대로 둔다 */
export type UnknownChoice = 'custom' | 'drop';

const customIdOf = (c: Pick<ParsedCourse, 'term' | 'code'>) => `custom-transcript-${c.term}-${c.code.toLowerCase()}`.replace(/[^a-z0-9-]/g, '');

/** 과목코드를 모르는 과목을 직접 입력 과목(K-1)으로 바꾼다. 전공 자리면 학교 성적표가 전공으로 셌으므로 인정 요청(승인됨)으로 둔다 */
export function toCustomRecord(c: ParsedCourse): CustomRecord {
  const major = c.area === 'primary' || c.area === 'secondary';
  return {
    id: customIdOf(c),
    term: c.term,
    name: c.name.slice(0, 80) || c.code,
    credits: Math.min(18, c.credits),
    grade: c.grade ?? 'P',
    source: 'regular',
    recognition: c.area === 'liberal' ? 'liberal' : major ? 'major-request' : 'free',
    majorApproved: major,
    slot: c.area === 'secondary' ? 'secondary' : 'primary',
  };
}

export function toRecord(c: ParsedCourse): CourseRecord {
  const r: CourseRecord = { term: c.term, code: c.code, grade: c.grade!, area: c.area };
  if (c.retake) r.retake = true;
  if (/summer|winter/.test(c.termKey)) r.season = c.termKey.endsWith('summer') ? 'summer' : 'winter';
  return r;
}

/**
 * 학생 값 만들기. choices에 'custom'이면 직접 입력 과목으로, 'drop'이면 빼고, 없으면 기록 그대로 둔다(키: "학기:코드").
 * 다닌 학기 수는 성적이 있는 정규 학기 수, 첫 학기는 가장 이른 기록 학기의 1·2학기, 지난 휴학은 다닌 학기 사이의 빈 학기다.
 */
export function buildStudent(parse: TranscriptParse, profile: Profile, choices: Record<string, UnknownChoice> = {}): Student {
  const records: CourseRecord[] = [];
  const customRecords: CustomRecord[] = [];
  for (const c of parse.courses) {
    const choice = choices[`${c.term}:${c.code}`];
    if (choice === 'drop') continue;
    if (choice === 'custom') customRecords.push(toCustomRecord(c));
    else records.push(toRecord(c));
  }
  const attended = attendedTerms(parse);
  const first = attended[0];
  const gaps = inferGaps(parse);
  const gapSum = gaps.reduce((n, g) => n + g.terms, 0);
  const pastLeaves = profile.leaveTerms === undefined || profile.leaveTerms === gapSum ? gaps.map((g) => ({ ...g, kind: 'general' as const })) : leavesFrom(gaps, profile.leaveTerms, attended);
  return StudentSchema.parse({
    id: 'me',
    name: profile.displayName,
    admissionYear: profile.admissionYear,
    affiliation: profile.affiliation,
    college: profile.college,
    program: profile.program,
    slots: profile.slots,
    additions: profile.additions ?? [],
    completedTerms: Math.min(12, attended.length),
    entrySemester: first?.endsWith('-2') ? 2 : 1,
    pastLeaves: pastLeaves.length > 0 ? pastLeaves : undefined,
    extracurricularPoints: profile.extracurricularPoints ?? 0,
    targetJob: profile.targetJob || undefined,
    englishExempt: profile.englishExempt ?? false,
    records,
    customRecords,
  });
}

/** 학생이 적은 휴학 학기 수가 성적표의 빈 학기와 다를 때: 첫 빈 학기(없으면 마지막 다닌 학기 다음)부터 그 수만큼 한 번 쉰 것으로 둔다 */
function leavesFrom(gaps: { from: string; terms: number }[], n: number, attended: string[]): Student['pastLeaves'] & object {
  if (n <= 0) return [];
  const from = gaps[0]?.from ?? nextTerm(attended.at(-1));
  return from ? [{ from, terms: Math.min(12, n), kind: 'general' }] : [];
}

function nextTerm(t: string | undefined): string | undefined {
  if (!t) return undefined;
  const [y, s] = t.split('-').map(Number);
  return s === 1 ? `${y}-2` : `${y + 1}-1`;
}
