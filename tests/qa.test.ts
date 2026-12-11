// 학교 원문 근거 찾기: 색인 만들기(scripts/qa-index.mts), 검색(lib/qa), 화면 값(features/questions/viewModel.ts).
// 자주 묻는 질문 20개는 검색 결과를 사람이 읽어 보고 "상위 3개 안에 이 문장이 있어야 한다"를 정했다. 엉뚱한 질문에는 답을 만들지 않아야 한다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildIndex, indexText, mask, OUT } from '../scripts/qa-index.mjs';
import { buildQaIndex, highlight, MIN_SCORE, queryTerms, searchQa, termVariants, type QaIndexRaw } from '../src/lib/qa';
import { buildQaViewModel, myAnswerFor, topicForQuery, type MyAnswer } from '../src/features/questions/viewModel';
import rawJson from '../src/data/qa/qa-index.json';

const root = join(__dirname, '..');
const raw = rawJson as unknown as QaIndexRaw;
const ix = buildQaIndex(raw);
const top = (q: string) => searchQa(ix, q);
const joined = (q: string) =>
  top(q)
    .hits.map((h) => `${h.paragraph.path.join(' ')} ${h.paragraph.text}`)
    .join('\n');

describe('색인 만들기', () => {
  it('저장소의 색인은 원문으로 다시 만든 것과 같다(원문을 바꾸면 npm run qa:index)', () => {
    const built = indexText(buildIndex((f: string) => readFileSync(join(root, f), 'utf8')));
    expect(built).toBe(readFileSync(join(root, OUT), 'utf8'));
  });

  it('자료 6개: 학사 안내 35쪽(웹), 휴학·복학, 학업이수가이드·비교과 가이드북(PDF 쪽), 규정 정리 2개', () => {
    expect(raw.sources.map((s) => s.id)).toEqual(['haksa', 'leave', 'guide', 'excurr', 'points', 'exchange']);
    const pages = new Set(raw.paragraphs.filter((p) => p.s === 0).map((p) => p.url));
    expect(pages.size).toBe(35);
    expect(raw.paragraphs.filter((p) => p.s === 2).every((p) => typeof p.page === 'number' && p.url.startsWith('https://'))).toBe(true);
    expect(raw.paragraphs.every((p) => p.url.startsWith('https://') && p.text.length >= 25)).toBe(true);
  });

  it('전화번호·이메일은 가렸다', () => {
    expect(mask('문의: 02-760-0000, 이메일 abc@example.com, 내선 760-0000')).toBe('문의: (전화번호 가림), 이메일 (이메일 가림), 내선 (전화번호 가림)');
    expect(mask('2026-1학기 2025-2026학년도')).toBe('2026-1학기 2025-2026학년도');
    const all = raw.paragraphs.map((p) => p.text).join('\n');
    expect(all).not.toMatch(/0\d{1,2}-\d{3,4}-\d{4}/);
    expect(all).not.toMatch(/760-\d{4}/);
    expect(all).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  });

  it('정리 md의 출처 표시가 없는 절(앱 반영 메모, 아직 확인 못 한 것)은 넣지 않는다', () => {
    const paths = raw.paragraphs.filter((p) => p.s >= 4).map((p) => p.path.join(' '));
    expect(paths.some((p) => p.includes('앱에 반영'))).toBe(false);
    expect(paths.some((p) => p.includes('아직 확인 못 한 것'))).toBe(false);
  });
});

describe('검색어 다루기', () => {
  it('물음 말과 말끝을 뗀다', () => {
    expect(queryTerms('트랙 변경은 언제 할 수 있나요')).toEqual(['트랙', '변경']);
    expect(queryTerms('선필교 영역은 몇 개 들어야 하나요')).toEqual(['선필교', '영역']);
    expect(queryTerms('학점이월제가 뭐예요')).toEqual(['학점이월제']);
    expect(queryTerms('언제 어떻게')).toEqual([]);
  });

  it('동의어 표: 전과=전부(과), 부전공=다전공, 선필교=선택필수교양, 여름학기=계절학기', () => {
    const flat = (q: string) => termVariants(queryTerms(q)).map((v) => v.join(' '));
    expect(flat('전과')).toContain('전부과');
    expect(flat('부전공 신청')).toContain('다전공 신청');
    expect(flat('선필교')).toContain('선택필수교양');
    expect(flat('여름학기')).toContain('계절학기');
  });

  it('강조: 원문 띄어쓰기와 괄호를 넘어 찾는다', () => {
    expect(highlight('트랙 변경 신청은 전부(과)와 달라요', ['트랙변경', '전부과'])).toEqual([
      { text: '트랙 변경', hit: true },
      { text: ' 신청은 ', hit: false },
      { text: '전부(과', hit: true },
      { text: ')와 달라요', hit: false },
    ]);
    expect(highlight('없음', ['트랙'])).toEqual([{ text: '없음', hit: false }]);
  });

  it('같은 질문이면 같은 결과', () => {
    expect(top('재수강 한도')).toEqual(top('재수강 한도'));
  });
});

/** 자주 묻는 질문 20개: 상위 3개 문단 안에 있어야 하는 원문 문장(사람이 결과를 읽고 정했다) */
const FAQ: [string, RegExp][] = [
  ['트랙 변경은 언제 할 수 있나요', /3~7학기 재학생/],
  ['재수강 한도는 몇 학점인가요', /9\. 재수강/],
  ['계절학기는 몇 학점까지 들을 수 있어요', /계절학기 당 최대 6학점/],
  ['졸업유예 신청 자격', /8학기 이상 등록/],
  ['비교과 포인트 이월', /이월 가능한 200포인트/],
  ['선필교 영역은 몇 개 들어야 하나요', /4개 영역 이상에서 총 15학점|3개 영역 이상/],
  ['조기졸업 조건', /7학기만에 4학년 전과정을 이수/],
  ['수강포기 언제', /3월 2째주, 9월 2째주/],
  ['휴학 기간', /통산 3년\(6학기\)/],
  ['전과 하려면', /전부\(과\)/],
  ['부전공 신청 자격', /다전공 신청 : 2학기 이상 이수/],
  ['학점이월제가 뭐예요', /3학점 범위 내에서 다음 학기로 이월/],
  ['수강신청 최대 학점', /18학점까지 수강신청/],
  ['복학 신청 방법', /12\. 복학 신청/],
  ['MD 이수 학점', /9학점/],
  ['졸업에 필요한 비교과 포인트', /2016학번 이후 신입생 \| 800/],
  ['교환학생 지원 자격', /4학기 이상 이수/],
  ['학사경고 기준', /1\.75 미만/],
  ['트랙 선택은 언제', /매년 학기별 1회\(5월, 11월\)|2학년 진학 시 2개의 트랙/],
  ['졸업 학점은 몇 학점', /130학점/],
];

describe('자주 묻는 질문 20개', () => {
  it.each(FAQ)('%s', (q, expected) => {
    const r = top(q);
    expect(r.found).toBe(true);
    expect(r.hits).toHaveLength(3);
    expect(joined(q)).toMatch(expected);
  });

  it('말을 바꿔 물어도 찾는다(졸업 미루기 = 학사학위취득 유예, 여름학기 = 계절학기, 넘는 포인트 = 이월)', () => {
    expect(joined('졸업 미루고 싶어요')).toMatch(/학사학위취득 ?유예/);
    expect(joined('여름학기 수강신청')).toMatch(/계절학기/);
    expect(joined('비교과 포인트 넘으면 다음 학기로')).toMatch(/이월/);
    expect(joined('전과 조건')).toMatch(/징계처분을 받은 사실이 없는 자/);
  });
});

describe('원문에 없는 질문에는 답을 만들지 않는다', () => {
  it.each(['학식 메뉴 뭐예요', '주차 요금', '아이폰 수리', '기숙사 룸메이트 바꾸기', '동아리 가입', '셔틀버스 시간'])('%s', (q) => {
    const r = top(q);
    expect(r.found).toBe(false);
    expect(r.hits[0]?.score ?? 0).toBeLessThan(MIN_SCORE);
  });
});

const ANSWERS: MyAnswer[] = [
  { id: 'remaining', q: '졸업하려면 뭐가 남았나요?', a: '45학점, 비교과 300점', to: 'requirements' },
  { id: 'track-change-how', q: '트랙 바꾸려면 어떤 조건이 필요해요?', a: '재학 학기, 신청 시기, 인정 학점을 한 화면에', to: 'change' },
  { id: 'extracurricular', q: '비교과는 얼마나 남았죠?', a: '300점', to: 'activities' },
  { id: 'minor-md', q: '부전공이나 MD도 할 수 있나요?', a: '부전공 21학점, MD 9학점이에요', to: 'change' },
];

describe('화면 값', () => {
  it('찾으면 원문 문단(강조)과 출처·쪽, 내 숫자 답을 위에 함께', () => {
    const q = '비교과 포인트 이월';
    const vm = buildQaViewModel(ix, q, top(q), ANSWERS);
    expect(vm.state).toBe('found');
    expect(vm.mine?.id).toBe('extracurricular');
    expect(vm.results).toHaveLength(3);
    expect(vm.results.every((r) => r.segments.some((s) => s.hit))).toBe(true);
    expect(vm.results.every((r) => r.url.startsWith('https://'))).toBe(true);
    // 문단 글을 고치지 않는다
    expect(vm.results[0].segments.map((s) => s.text).join('')).toBe(top(q).hits[0].paragraph.text);
    const pdf = buildQaViewModel(ix, '재수강 한도는 몇 학점인가요', top('재수강 한도는 몇 학점인가요'), ANSWERS).results[0];
    expect(pdf.page).toBe('PDF 13쪽');
    expect(pdf.where).toContain('2026-1학기 수강신청 안내 및 학업이수가이드');
  });

  it('못 찾으면 결과 없이 상담 길찾기 주제로', () => {
    const vm = buildQaViewModel(ix, '기숙사 룸메이트 바꾸기', top('기숙사 룸메이트 바꾸기'), ANSWERS);
    expect(vm).toMatchObject({ state: 'not-found', results: [], topic: 'course-plan' });
    expect(buildQaViewModel(ix, '휴학 상담 받고 싶어요 ㅠㅠ', { terms: [], hits: [], found: false }, ANSWERS).topic).toBe('leave');
  });

  it('검색어 → 상담 주제, 내 숫자 답', () => {
    expect(topicForQuery('전과 하려면')).toBe('transfer');
    expect(topicForQuery('부전공 신청')).toBe('multi');
    expect(topicForQuery('트랙 변경')).toBe('track');
    expect(topicForQuery('조기졸업')).toBe('graduation');
    expect(topicForQuery('계절학기')).toBe('registration');
    expect(topicForQuery('교환학생')).toBe('exchange');
    expect(myAnswerFor('트랙 바꾸려면', ANSWERS)?.id).toBe('track-change-how');
    expect(myAnswerFor('졸업까지 몇 학점 더', ANSWERS)?.id).toBe('remaining');
    expect(myAnswerFor('MD 이수 학점', ANSWERS)?.id).toBe('minor-md');
    expect(myAnswerFor('기숙사', ANSWERS)).toBeNull();
  });

  it('빈 검색어는 아무것도 보이지 않는다', () => {
    expect(buildQaViewModel(ix, '  ', { terms: [], hits: [], found: false }, ANSWERS).state).toBe('empty');
  });
});
