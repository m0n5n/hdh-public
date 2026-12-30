// 처음 시작하기(D-077): 한 화면에 질문 하나. 순서 · 건너뛰기 · 돌아오기 · 진행 막대 · 찾기 · 마지막 화면의 줄.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { affiliationOptions, unitsOfAffiliation } from '../src/features/entry/viewModel';
import { answered, canOpen, filterGroups, nextQuestion, progressOf, questionsOf, schoolName, schoolOptions, summaryRows, transcriptDiffers, type Question, type StartFacts } from '../src/features/entry/startFlow';
import { loadDirectory } from '../src/lib/curriculum/directory';
import { loadCurriculum } from '../src/lib/curriculum/load';
import { parseTranscript } from '../src/lib/entry/parse-transcript';

const cur = loadCurriculum();
const directory = loadDirectory();
const NONE: StartFacts = { freshman: null, year: false, school: false, manyFirst: false, first: false, asksSecond: false, second: false, job: false, paste: false, parsed: false, read: false, differs: false, match: false, now: false, points: false };

/** 차례로 답하며 지나간 질문 */
function walk(from: Partial<StartFacts>, onAnswer: Partial<Record<Question, Partial<StartFacts>>>): Question[] {
  let f: StartFacts = { ...NONE, ...from };
  const seen: Question[] = [];
  for (let i = 0; i < 20; i++) {
    const q = nextQuestion(f);
    seen.push(q);
    if (q === 'done') return seen;
    f = { ...f, ...(q === 'who' ? {} : { [q]: true }), ...onAnswer[q] };
  }
  throw new Error('끝나지 않아요');
}

describe('질문 순서', () => {
  it('트랙제 재학생은 열 가지를 차례로 묻는다', () => {
    expect(walk({}, { who: { freshman: false }, school: { manyFirst: true }, first: { asksSecond: true }, paste: { parsed: true } })).toEqual(['who', 'year', 'school', 'first', 'second', 'job', 'paste', 'read', 'now', 'points', 'done']);
  });
  it('트랙제 신입생에게는 입학연도 · 성적표 · 이번 학기 · 비교과를 묻지 않는다', () => {
    expect(walk({}, { who: { freshman: true, year: true }, school: { manyFirst: true }, first: { asksSecond: true } })).toEqual(['who', 'school', 'first', 'second', 'job', 'done']);
  });
  it('학과가 하나뿐인 소속은 학과를 다시 묻지 않고 제2전공만 확인한다', () => {
    expect(walk({}, { who: { freshman: true, year: true }, school: { manyFirst: false, first: true, asksSecond: true } })).toEqual(['who', 'school', 'second', 'job', 'done']);
  });
  it('성적표가 고른 것과 다를 때만 한 번 더 묻고, 받은 성적이 없으면 읽은 결과를 묻지 않는다', () => {
    const base = { who: { freshman: false }, school: { manyFirst: true }, first: { asksSecond: true } };
    expect(walk({}, { ...base, paste: { parsed: true, differs: true } }).slice(6)).toEqual(['paste', 'read', 'match', 'now', 'points', 'done']);
    expect(walk({}, { ...base, paste: { parsed: false } }).slice(6)).toEqual(['paste', 'now', 'points', 'done']);
  });
});

const ALL: StartFacts = { ...NONE, freshman: false, year: true, school: true, manyFirst: true, first: true, asksSecond: true, second: true, job: true, paste: true, parsed: true, read: true, now: true, points: true };

describe('고치기 · 뒤로 가기', () => {
  it('다 답한 뒤에는 마지막 화면으로 돌아오고, 소속을 바꿔 트랙이 비면 그 질문부터 다시 묻는다', () => {
    expect(nextQuestion(ALL)).toBe('done');
    expect(nextQuestion({ ...ALL, first: false, second: false })).toBe('first');
    expect(nextQuestion({ ...ALL, second: false })).toBe('second');
  });
  it('앞의 질문에 다 답한 질문만 연다', () => {
    expect(questionsOf(ALL).every((q) => canOpen(q, ALL))).toBe(true);
    expect(canOpen('job', NONE)).toBe(false);
    expect(canOpen('who', NONE)).toBe(true);
    expect(canOpen('now', { ...ALL, first: false })).toBe(false);
    // 신입생에게 없는 질문과, 마지막 화면에서만 여는 입학연도
    const fresh: StartFacts = { ...ALL, freshman: true, paste: false, parsed: false, read: false, now: false, points: false };
    expect(canOpen('paste', fresh)).toBe(false);
    expect(canOpen('year', fresh)).toBe(true);
    expect(canOpen('year', { ...fresh, job: false })).toBe(false);
  });
  it('마지막 화면은 답한 것으로 치지 않는다', () => expect(answered('done', ALL)).toBe(false));
});

describe('진행 막대', () => {
  it('재학생은 네 구간, 신입생은 두 구간이고 앞으로 갈수록 찬다', () => {
    const at = (q: Question) => progressOf(q, ALL).bars.reduce((n, x) => n + x, 0);
    const order = questionsOf(ALL).filter((q) => q !== 'done');
    expect(progressOf('who', NONE).bars).toHaveLength(4);
    expect(progressOf('job', { ...ALL, freshman: true }).bars).toHaveLength(2);
    for (let i = 1; i < order.length; i++) expect(at(order[i]), order[i]).toBeGreaterThan(at(order[i - 1]));
    expect(progressOf('done', ALL).bars).toEqual([1, 1, 1, 1]);
    expect(progressOf('who', ALL)).toMatchObject({ at: 1, of: 10 });
  });
});

describe('이름으로 찾기', () => {
  const schools = affiliationOptions(directory, cur);
  const unitsOf = (id: string) => unitsOfAffiliation(directory, cur, id);
  it('트랙 이름을 적으면 그 트랙이 있는 학부가 나온다', () => {
    const got = schoolOptions(schools, unitsOf, '빅 데이터');
    expect(got.map((o) => o.id)).toEqual(['컴퓨터공학부']);
    expect(got[0].note).toBe('빅데이터트랙이 여기에 있어요');
  });
  it('학부 이름은 그대로, 비면 전부, 없는 이름은 빈 목록', () => {
    expect(schoolOptions(schools, unitsOf, '융합보안').map((o) => [o.id, o.note])).toEqual([['융합보안학과', null]]);
    expect(schoolOptions(schools, unitsOf, ' ')).toHaveLength(schools.length);
    expect(schoolOptions(schools, unitsOf, '없는이름')).toEqual([]);
  });
  it('묶음 목록은 가운뎃점과 띄어쓰기를 무시하고 찾는다', () => {
    const groups = [{ label: '사회과학부', options: [{ id: 'a', label: '금융·데이터분석트랙' }, { id: 'b', label: '기업ㆍ경제분석트랙' }] }, { label: '컴퓨터공학부', options: [{ id: 'c', label: '빅데이터트랙' }] }];
    expect(filterGroups(groups, '기업경제')).toEqual([{ label: '사회과학부', options: [{ id: 'b', label: '기업ㆍ경제분석트랙' }] }]);
    expect(filterGroups(groups, '데이터').flatMap((g) => g.options.map((o) => o.id))).toEqual(['a', 'c']);
    expect(filterGroups(groups, '')).toEqual(groups);
  });
  it('미래플러스대학은 메뉴 이름("학과소개")이 아니라 대학 이름으로 부른다', () => {
    expect(schoolName(directory, '학과소개')).toContain('미래플러스');
    expect(schoolName(directory, '컴퓨터공학부')).toBe('컴퓨터공학부');
  });
});

describe('성적표와 고른 값', () => {
  const years = [2026, 2025, 2024, 2023, 2022, 2021];
  const schools = affiliationOptions(directory, cur);
  const p = parseTranscript(readFileSync('tests/transcript/song-tab.txt', 'utf8'));
  it('가린 학번(00)은 견주지 않고, 소속이 다르면 알린다', () => {
    expect(transcriptDiffers(p, { year: 2021, school: '사회과학부' }, years, schools)).toBeNull();
    expect(transcriptDiffers(p, { year: 2021, school: '컴퓨터공학부' }, years, schools)).toEqual({ year: null, school: '사회과학부', what: '사회과학부' });
  });
  it('학번이 다르면 입학연도도 알린다', () => {
    const q = { ...p, header: { ...p.header, admissionYear: 2023 } };
    expect(transcriptDiffers(q, { year: 2021, school: '컴퓨터공학부' }, years, schools)?.what).toBe('2023년 입학 · 사회과학부');
    expect(transcriptDiffers(q, { year: 2023, school: '사회과학부' }, years, schools)).toBeNull();
  });
});

describe('마지막 화면의 줄', () => {
  const base = { freshman: false, year: 2023, school: '컴퓨터공학부', first: '빅데이터트랙', second: '융합보안학과', dept: false, job: '침해사고 대응 담당자', record: { courses: 28, credits: 80 }, now: 3, points: 640 };
  it('재학생: 답한 것을 한 줄씩', () => {
    expect(summaryRows(base).map((r) => `${r.label} ${r.value}`)).toEqual(['입학 2023년', '소속 컴퓨터공학부', '제1트랙 빅데이터트랙', '제2트랙 융합보안학과', '하고 싶은 일 침해사고 대응 담당자', '성적표 28과목 80학점', '이번 학기 3과목', '비교과 640점']);
  });
  it('학과 하나로 졸업하는 학생과 비워 둔 답', () => {
    const rows = summaryRows({ ...base, school: '융합보안학과', first: null, second: 'none', dept: true, job: null, record: null, now: 0, points: null });
    expect(rows.map((r) => `${r.label} ${r.value}`)).toEqual(['입학 2023년', '소속 융합보안학과', '제2전공 없음 · 학과 하나로 졸업', '하고 싶은 일 아직 몰라요', '성적표 받은 성적 없음', '이번 학기 없음', '비교과 나중에 넣기']);
  });
  it('신입생에게는 성적표 줄이 없고, 고르지 않은 제2트랙은 골라 달라고 한다', () => {
    const rows = summaryRows({ ...base, freshman: true, year: 2027, second: 'missing' });
    expect(rows.map((r) => r.q)).toEqual(['year', 'school', 'first', 'second', 'job']);
    expect(rows[0].value).toBe('2027년 · 신입생');
    expect(rows[3].value).toBe('골라 주세요');
  });
});
