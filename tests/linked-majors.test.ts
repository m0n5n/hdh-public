import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { linkedDocs } from '../src/features/linked/search';
import { buildLinkedCards, linkedTodo, ownUnits } from '../src/features/linked/viewModel';
import { freshPairStudent } from '../src/features/explore/pairs';
import { nowRows, type HomeTodo, type SoonRow } from '../src/features/home/viewModel';
import { buildSearchIndex, buildSearchSections } from '../src/features/search/viewModel';
import { loadDirectory } from '../src/lib/curriculum/directory';
import type { Student } from '../src/lib/curriculum/schema';
import { applyState, linkedFor, loadLinked } from '../src/lib/linked';
import { buildQaIndex, type QaIndexRaw } from '../src/lib/qa';
import rawQa from '../src/data/qa/qa-index.json';
import { STUDENTS } from '../src/features/demo/state';
import { cur } from './fixtures';

const data = loadLinked();
const directory = loadDirectory();
const affiliationOf = (id: string) => directory.byUnit.get(id)?.affiliation;
const BIZ = 'track-sclscn-5338'; // 비즈니스애널리틱스트랙
const BIGDATA = 'track-bigdata';
const FASHION = 'track-design-5105';
const MOBILITY = 'dept-crecon-2798';
const code = (name: string) => [...cur.catalog.values()].find((c) => c.name.replace(/\s/g, '') === name.replace(/\s/g, ''))!.code;

/** 가상 학생: 두 전공과 들은 과목 이름만 바꾼다 */
const student = (primary: string, secondary: string | undefined, passed: string[] = [], completedTerms = 3): Student => ({
  ...freshPairStudent(primary, secondary ?? BIGDATA, 2025, (id) => directory.byUnit.get(id)),
  slots: secondary ? { primary, secondary } : { primary },
  completedTerms,
  records: passed.map((n) => ({ code: code(n), term: '2025-2', grade: 'A0' as const })),
});
const cards = (units: string[], today = '2026-12-25', s: Student | null = null) => buildLinkedCards({ cur, units, admissionYear: 2025, student: s, today, affiliationOf });

describe('연계전공 자료', () => {
  it('다섯 과정이고, 참여 전공 과목 수 × 3학점이 공지의 편성학점과 같다', () => {
    expect(data.majors.map((m) => [m.id, m.name, m.since])).toEqual([
      ['Y061', 'AI·문화콘텐츠', 2025],
      ['Y062', 'AI·콘텐츠 디자인', 2026],
      ['Y063', 'AI·패션', 2027],
      ['Y064', 'AI·비즈니스 융합', 2027],
      ['Y065', 'AI·모빌리티 융합', 2027],
    ]);
    for (const m of data.majors) expect(m.courses.length * 3, m.name).toBe(m.partnerCredits);
  });
  it('이어 둔 트랙 · 학과가 모두 있고, 과목표와 겹치는 수가 손으로 센 값과 같다', () => {
    const shared = data.majors.flatMap((m) => m.units.map((u) => [cur.units.get(u)?.name, linkedFor(data, cur, [u], 2025, null)[0].shared.length]));
    expect(shared).toEqual([
      ['문학문화콘텐츠학과', 7],
      ['문학문화콘텐츠트랙', 7],
      ['영상ㆍ애니메이션디자인트랙', 8],
      ['패션마케팅트랙', 10],
      ['비즈니스애널리틱스트랙', 17],
      ['미래 모빌리티학과', 11],
    ]);
  });
});

describe('신청 기간', () => {
  it('시작 전 · 신청 중 · 마감 날 · 마감 뒤', () => {
    expect(applyState(data.apply, '2026-12-20')).toEqual({ kind: 'before', daysLeft: 14 });
    expect(applyState(data.apply, '2026-12-25')).toEqual({ kind: 'open', daysLeft: 9 });
    expect(applyState(data.apply, '2027-01-03')).toEqual({ kind: 'open', daysLeft: 0 });
    expect(applyState(data.apply, '2027-01-04')).toEqual({ kind: 'closed' });
  });
});

describe('트랙 조합 · 전공 설계 카드', () => {
  it('이어지는 트랙이 없으면 카드도 없다', () => {
    expect(cards(['track-biz-econ', 'track-econ-fin'])).toEqual([]);
  });
  it('겹치는 과목과 이미 들은 과목을 세고, 마감 시각은 접수하는 부서의 13시를 쓴다', () => {
    const s = student(BIZ, 'track-biz-econ', ['비즈니스 애널리틱스 개론', '경영데이터베이스론']);
    const [c, ...more] = cards(ownUnits(s), '2026-12-25', s);
    expect(more).toEqual([]);
    expect(c.name).toBe('AI·비즈니스 융합 연계전공');
    expect(c.tag).toBe('2027학년도 신설');
    expect(c.overlap).toBe('비즈니스애널리틱스트랙 과목 17개가 이 과정 과목이에요. 그중 2개를 이미 들었어요');
    expect(c.apply).toBe('1월 3일 오후 1시까지 신청해요');
    expect(c.ask).toBeNull();
    expect(c.details[0]).toBe('39학점(전공기초 6, 전공필수 15 포함)을 들으면 졸업증명서에 적혀요');
    expect(c.details.at(-1)).toBe('12월 25일에 확인한 학교 공지 기준이고 참고용이에요');
  });
  it('마감 뒤에는 신청하라고 하지 않는다(3월에 배포해도 맞는 말)', () => {
    expect(cards([FASHION], '2027-03-02')[0].apply).toBe('이번 신청은 1월 3일에 끝났어요. 다음 신청은 학교 공지를 확인하세요');
  });
  it('컴퓨터공학부 트랙과 함께면 신청할 수 있는지 먼저 물어보라고 한다', () => {
    expect(cards([BIZ, BIGDATA])[0].ask).toBe('컴퓨터공학부 트랙이 있으면 신청할 수 있는지 먼저 물어보세요(SW중심대학사업단 02-760-4243)');
  });
  it('2027학년도에 새로 연 과정이 아니면 신설 표시가 없다', () => {
    expect(cards(['track-design-5133'])[0].tag).toBeNull();
  });
});

describe('홈 할 일 한 줄', () => {
  const at = (s: Student, today = '2026-12-25') => linkedTodo(s, cur, today);
  it('이어지는 트랙 학생에게 신청 기간에만', () => {
    const s = student('track-biz-econ', BIZ, ['기업가정신']);
    expect(at(s)).toEqual([{ id: 'linked:Y064', title: 'AI·비즈니스 융합 연계전공 신청', reason: '비즈니스애널리틱스트랙 과목 17개가 이 과정 과목이에요. 그중 1개를 이미 들었어요. 1월 3일 오후 1시까지 신청해요', to: 'explore', urgent: false, daysLeft: 9 }]);
    expect(at(s, '2026-12-20')).toEqual([]);
    expect(at(s, '2027-01-04')).toEqual([]);
  });
  it('첫 학기 학생과 마지막 정규 학기 학생에게는 띄우지 않는다', () => {
    expect([0, 1, 6, 7].map((n) => at(student(BIZ, 'track-biz-econ', [], n)).length)).toEqual([0, 1, 1, 0]);
  });
  it('학과 소속은 전공 설계로 보낸다', () => {
    expect(at(student(MOBILITY, undefined))[0]).toMatchObject({ id: 'linked:Y065', to: 'design' });
  });
  it('지금 있는 체험 · 검증 학생의 홈은 그대로다', () => {
    for (const [id, s] of Object.entries(STUDENTS)) expect(at(s), id).toEqual([]);
  });
  it('다른 마감이 많아도 홈 세 줄 안에 남고, 급한 할 일보다는 뒤에 선다', () => {
    const soon = (id: string, daysLeft: number): SoonRow => ({ id, kind: 'calendar', title: id, daysLeft, daysToStart: null, dday: '', urgent: false, unread: true, ids: [id], go: 'todo' }) as unknown as SoonRow;
    const todo: HomeTodo = { id: 't', title: '필수 먼저', reason: '', to: 'roadmap', urgent: false };
    const linked = at(student(BIZ, 'track-biz-econ'));
    const few = nowRows([soon('a', 4)], [todo, ...linked], { rows: [] });
    expect(few.rows.map((r) => [r.id, r.when])).toEqual([['due:a', ''], ['todo:linked:Y064', '마감까지 9일'], ['todo:t', null]]);
    expect(few.total).toBe(3);
    const dues = [soon('a', 1), soon('b', 2), soon('c', 3)];
    const moment = { row: '이번 학기 성적 넣기', warn: null, to: 'grades-sheet' };
    expect(nowRows(dues, [todo, ...linked], { rows: [] }, 3, null, moment).rows.map((r) => r.id)).toEqual(['moment', 'due:a', 'todo:linked:Y064']);
    expect(nowRows(dues, [{ ...todo, urgent: true }, ...linked], { rows: [] }, 3, null, moment).rows.at(-1)?.id).toBe('todo:t');
  });
});

describe('검색', () => {
  it('다른 트랙 학생도 이름으로 찾아 학교 공지로 간다', () => {
    const ix = buildSearchIndex(linkedDocs(data));
    const [s] = buildSearchSections(ix, null, '연계전공');
    expect(s.title).toBe(ko.search.groups.rule);
    expect(s.rows).toHaveLength(5);
    expect(buildSearchSections(ix, null, '패션')[0].rows[0]).toMatchObject({ title: 'AI·패션 연계전공', to: { url: data.url } });
  });
  it('학교 규정 원문과 한 묶음으로 나오고, 개수도 합친 수다', () => {
    const qa = buildQaIndex(rawQa as unknown as QaIndexRaw);
    const rule = buildSearchSections(buildSearchIndex(linkedDocs(data)), qa, '연계전공').filter((s) => s.kind === 'rule');
    expect(rule).toHaveLength(1);
    expect(rule[0].rows.length).toBeGreaterThan(5);
    expect(rule[0].count).toBe(ko.search.count(rule[0].rows.length));
  });
});
