// 트랙 이수 현황판 화면 값. 기대값은 가상 학생의 이수 내역(src/data/scenarios)과 학교 홈페이지 과목표(units)를 손으로 세어 넣었다.
// 엔진 결과에 맞춰 고치지 않는다. 숫자가 어긋나면 계산이 바뀐 것이므로 근거를 확인한다.
import { describe, expect, it } from 'vitest';
import { buildCreditsBoard } from '../src/features/status/boardViewModel';
import { applyChange } from '../src/lib/engine';
import { cur, econ, han, kim, park, roadmapFor, withStudent } from './fixtures';

const barOf = (b: { label: string; earned: number; planned: number; remaining: number; text: string; plannedText: string | null; done: boolean }) =>
  [b.label, b.earned, b.planned, b.remaining, b.text, b.plannedText, b.done] as const;
const summaryOf = (items: { id: string; text: string; sub: string | null; done: boolean }[]) => Object.fromEntries(items.map((i) => [i.id, [i.text, i.sub, i.done]]));
const HOW = '정해진 기간에 성적 나온 과목만(학사공지 확인)';

/**
 * 김상상(2024학번, 기업ㆍ경제분석 + 경제금융투자, 5학기 마침)의 계획:
 * 3학년 2학기에 조세경제학(제1 전공필수), 보험시장론(제2 전공필수), 국제경제학(제2 전공선택), 제1트랙 전공선택 3학점(과목 미정),
 * 4학년 1학기에 파생상품론(제2 전공필수), 머신러닝 활용 경제분석(제1 전공선택).
 */
const kimPlan = roadmapFor(kim, [
  {
    term: 6,
    items: [
      { kind: 'course', code: 'R013009', area: 'primary', status: 'planned' },
      { kind: 'course', code: 'R01F004', area: 'secondary', status: 'planned' },
      { kind: 'course', code: 'R010011', area: 'secondary', status: 'planned' },
      { kind: 'credits', area: 'primary', category: '전공선택', credits: 3 },
    ],
  },
  {
    term: 7,
    items: [
      { kind: 'course', code: 'R01F005', area: 'secondary', status: 'planned' },
      { kind: 'course', code: 'R010108', area: 'primary', status: 'planned' },
    ],
  },
]);

describe('이수 현황판: 김상상(트랙 두 개)', () => {
  const board = buildCreditsBoard(kim, kimPlan, cur, 'now');
  const [first, second] = board.cards;

  it('트랙마다 카드 하나, 이름과 학점', () => {
    expect(board.cards.map((c) => [c.label, c.unitName, c.totalText])).toEqual([
      ['제1트랙', '기업ㆍ경제분석트랙', '24 / 39학점'],
      ['제2트랙', '경제금융투자트랙', '15 / 39학점'],
    ]);
    expect(board.basis).toBe('2024학번 교육과정 · 융합전공 I');
    expect(board.planNote).toBeNull();
  });

  it('과목표의 출처: 학교 홈페이지 현재 교육과정 기준이라는 안내와 트랙별 교육과정소개 주소', () => {
    expect(board.source).toEqual({
      text: '과목표는 학교 홈페이지 현재 교육과정 기준이에요',
      links: [
        { label: '기업ㆍ경제분석트랙 과목표', url: 'https://hansung.ac.kr/SclScn/5276/subview.do' },
        { label: '경제금융투자트랙 과목표', url: 'https://hansung.ac.kr/SclScn/5283/subview.do' },
      ],
    });
  });

  it('막대 세 개: 이수함 · 로드맵에 계획함 · 남음', () => {
    // 제1트랙: 기초 경제원론I(3). 필수 미시·재정학·산업조직이론(9) + 계획 조세경제학(3). 선택 4과목(12) + 계획 머신러닝 활용 경제분석·미정 3학점(6)
    expect(first.bars.map(barOf)).toEqual([
      ['전공기초', 3, 0, 0, '3 / 3', null, true],
      ['전공필수', 9, 3, 3, '9 / 15', '계획 3', false],
      ['전공선택', 12, 6, 3, '12 / 21', '계획 6', false],
    ]);
    // 제2트랙: 기초 경제 금융투자 이해(3). 필수 거시·금융통계학·국제금융론(9) + 계획 보험시장론·파생상품론(6). 선택 화폐금융론(3) + 계획 국제경제학(3)
    expect(second.bars.map(barOf)).toEqual([
      ['전공기초', 3, 0, 0, '3 / 3', null, true],
      ['전공필수', 9, 6, 0, '9 / 15', '계획 6', false],
      ['전공선택', 3, 3, 15, '3 / 21', '계획 3', false],
    ]);
    expect([first.planned, second.planned]).toEqual([9, 9]);
    expect(first.bars[1]).toMatchObject({ earnedPercent: 60, plannedPercent: 20 });
  });

  it('남은 전공필수 칩: 7과목 가운데 5과목만 들으면 되므로 "골라 듣는다"고 알리고, 과목마다 열리는 학기와 넣을 학기를 보여 준다', () => {
    expect(first.requiredTitle).toBe('남은 전공필수');
    // 필수 9 / 15 → 6학점이 남았고 듣지 않은 필수는 4과목(12학점)
    expect(first.requiredHint).toBe('6학점 더 · 아래 4과목 중 골라요');
    expect(first.requiredLeft).toEqual([
      // 다음 학기(3학년 2학기)에 열린다. 이미 계획에 있어 넣기 버튼은 없다
      { code: 'R013009', name: '조세경제학', meta: '3학점 · 2학기', offered: '2학기', nextTermOk: true, plannedLabel: '3학년 2학기에 계획함', enrolled: false, offering: null, details: ['수업계획서(2026년 2학기) 선수과목 칸: “경제학원론I”'], addTo: null },
      // 3학년 2학기 계획이 12학점이라 한도(18) 안에 들어간다
      { code: 'R013014', name: '노동경제학', meta: '3학점 · 2학기', offered: '2학기', nextTermOk: true, plannedLabel: null, enrolled: false, offering: null, details: ['수업계획서(2026년 2학기) 선수과목 칸: “경제원론”'], addTo: { term: 6, area: 'primary', label: '3학년 2학기 로드맵에 넣기', toast: '노동경제학을 3학년 2학기에 넣었어요' } },
      // 1학기에만 열려 다음 학기에는 안 되고 4학년 1학기에 넣는다
      // 수업계획서 선수과목(권장)은 막지 않고 자세히 보기에만 보인다
      { code: 'R013015', name: '경제정책 종합설계', meta: '3학점 · 1학기', offered: '1학기', nextTermOk: false, plannedLabel: null, enrolled: false, offering: null, details: ['수업계획서에 적힌 선수과목이에요(권장): 경제 금융투자 이해(거시경제기초)', '수업계획서(2026년 1학기) 선수과목 칸: “경제원론 I 및 경제 금융투자 이해(거시경제기초)”'], addTo: { term: 7, area: 'primary', label: '4학년 1학기 로드맵에 넣기', toast: '경제정책 종합설계를 4학년 1학기에 넣었어요' } },
      { code: 'R013006', name: '법경제학', meta: '3학점 · 2학기', offered: '2학기', nextTermOk: true, plannedLabel: null, enrolled: false, offering: null, details: [], addTo: { term: 6, area: 'primary', label: '3학년 2학기 로드맵에 넣기', toast: '법경제학을 3학년 2학기에 넣었어요' } },
    ]);
    expect(second.requiredHint).toBe('6학점 더 · 아래 4과목 중 골라요');
    expect(second.requiredLeft.map((c) => [c.name, c.offered, c.nextTermOk, c.plannedLabel, c.addTo?.term ?? null])).toEqual([
      ['노동경제학', '2학기', true, null, 6],
      ['보험시장론', '2학기', true, '3학년 2학기에 계획함', null],
      ['파생상품론(선물과 옵션)', '1학기', false, '4학년 1학기에 계획함', null],
      ['행동경제학 캡스톤디자인', '2학기', true, null, 6],
    ]);
  });

  it('전공선택: 남은 학점과 들을 수 있는 과목 수', () => {
    // 제1트랙 전공선택 16과목 가운데 들은 것 7과목(제2트랙 학점으로 들은 거시경제학·화폐금융론·금융통계학 포함)을 뺀 9과목, 그중 머신러닝 활용 경제분석은 계획함 → 8개
    expect([first.electives.remaining, first.electives.text, first.electives.buttonText]).toEqual([9, '전공선택 9학점 남음', '들을 수 있는 과목 8개 보기']);
    expect(first.electives.options.map((o) => o.code)).toEqual(['R010009', 'R010071', 'R010108', 'R010005', 'R010012', 'R010111', 'R010113', 'R010092', 'R010128']);
    // 제2트랙 전공선택 16과목 가운데 들은 것 7과목을 뺀 9과목, 그중 조세경제학·국제경제학은 계획함 → 7개
    expect(second.electives.options.map((o) => o.code)).toEqual(['R013009', 'R010009', 'R010071', 'R010011', 'R010012', 'R010111', 'R010113', 'R010128', 'R013015']);
    expect([second.electives.remaining, second.electives.openCount]).toEqual([18, 7]);
    // 금융시장론은 1학기에 열린다. 4학년 1학기 계획이 6학점이라 한도 안에 들어간다
    expect(first.electives.options[0].addTo).toEqual({ term: 7, area: 'primary', label: '4학년 1학기 로드맵에 넣기', toast: '금융시장론을 4학년 1학기에 넣었어요' });
  });

  it('두 트랙이 함께 인정하는 과목은 카드마다 한 줄로 묶는다(옮기라고 권할 과목은 없다)', () => {
    // 제1트랙 학점으로 들은 과목 가운데 제2트랙도 인정하는 것: 미시경제학, 통계로 읽어보는 빅데이터, 재정학, 경제수학, 비즈니스 데이터 사이언스, 산업조직이론
    expect(first.notices.map((n) => [n.kind, n.text, n.toChange])).toEqual([['shared', '미시경제학 등 6과목은 제2트랙에서도 인정돼요', true]]);
    expect(first.notices[0].detail).toEqual([
      '미시경제학: 여기서는 전공필수, 제2트랙에서는 전공선택',
      '통계로 읽어보는 빅데이터: 여기서는 전공선택, 제2트랙에서는 전공선택',
      '재정학: 여기서는 전공필수, 제2트랙에서는 전공선택',
      '경제수학: 여기서는 전공선택, 제2트랙에서는 전공선택',
      '비즈니스 데이터 사이언스: 여기서는 전공선택, 제2트랙에서는 전공선택',
      '산업조직이론: 여기서는 전공필수, 제2트랙에서는 전공선택',
      HOW,
    ]);
    // 제2트랙 학점으로 들은 과목 가운데 제1트랙도 인정하는 것: 거시경제학, 금융통계학, 화폐금융론
    expect(second.notices.map((n) => n.text)).toEqual(['거시경제학 등 3과목은 제1트랙에서도 인정돼요']);
  });

  it('카드 아래 한 줄: 교양, 일반선택, 총 학점, 평점, 비교과', () => {
    expect(summaryOf(board.summary)).toEqual({
      liberal: ['31 / 31', '필수 5 / 5 · 영역 4 / 4 · 영역 학점 15 / 15', true],
      free: ['15 / 21', null, false],
      total: ['85 / 130', null, false],
      gpa: ['3.81', '2.0 이상', true],
      extracurricular: ['520 / 800점', null, false],
    });
    expect(board.summary.find((i) => i.id === 'extracurricular')!.to).toBe('activities');
  });

  it('진로 로드맵 위쪽 요약: 트랙별 막대 하나', () => {
    expect(board.mini.map((m) => [m.label, m.text])).toEqual([
      ['제1트랙', '24 / 39학점'],
      ['제2트랙', '15 / 39학점'],
    ]);
    // 24/39 = 61.5%, 계획 9/39 = 23.1%
    expect(board.mini[0]).toMatchObject({ earnedPercent: 61.5, plannedPercent: 23.1 });
  });

  it('로드맵대로 하면: 계획을 더한 숫자와 그래도 남는 것', () => {
    const plan = buildCreditsBoard(kim, kimPlan, cur, 'plan');
    expect(plan.mode).toBe('plan');
    expect(plan.cards.map((c) => c.totalText)).toEqual(['33 / 39학점', '24 / 39학점']);
    expect(plan.cards[0].bars.map((b) => [b.text, b.done])).toEqual([['3 / 3', true], ['12 / 15', false], ['18 / 21', false]]);
    expect(plan.cards[1].bars.map((b) => [b.text, b.done])).toEqual([['3 / 3', true], ['15 / 15', true], ['6 / 21', false]]);
    // 제1트랙 필수는 3학점이 남고, 계획한 조세경제학을 뺀 3과목이 후보다. 제2트랙 필수는 계획대로면 다 채운다
    expect(plan.cards[0].requiredLeft.map((c) => c.name)).toEqual(['노동경제학', '경제정책 종합설계', '법경제학']);
    expect(plan.cards[0].requiredHint).toBe('3학점 더 · 아래 3과목 중 골라요');
    expect(plan.cards[1].requiredLeft).toEqual([]);
    expect([plan.cards[0].electives.remaining, plan.cards[0].electives.options.map((o) => o.code)]).toEqual([3, ['R010009', 'R010071', 'R010005', 'R010012', 'R010111', 'R010113', 'R010092', 'R010128']]);
    expect(plan.cards[1].electives.remaining).toBe(15);
    // 85 + 과목 5개(15) + 미정 3학점 = 103
    expect(summaryOf(plan.summary).total).toEqual(['103 / 130', null, false]);
  });
});

describe('이수 현황판: 박보안(학과 소속, 전공 하나)', () => {
  const board = buildCreditsBoard(park, roadmapFor(park), cur, 'now');
  const [card] = board.cards;

  it('카드는 학과 전공 하나', () => {
    expect(board.cards).toHaveLength(1);
    expect([card.label, card.unitName, card.totalText]).toEqual(['학과 전공', '융합보안학과', '30 / 78학점']);
    // 창의융합대학 심화전공: 기초 3, 필수 21, 선택 54. 기초 정보보안개론, 필수 파이썬프로그래밍·암호학의 기초·보안프로그래밍·위성정보 이해와 처리, 선택 5과목
    expect(card.bars.map(barOf)).toEqual([
      ['전공기초', 3, 0, 0, '3 / 3', null, true],
      ['전공필수', 12, 0, 9, '12 / 21', null, false],
      ['전공선택', 15, 0, 39, '15 / 54', null, false],
    ]);
    expect(board.source.links).toEqual([{ label: '융합보안학과 과목표', url: 'https://hansung.ac.kr/CreCon/2789/subview.do' }]);
  });

  it('남은 전공필수 세 과목은 모두 들어야 한다(다음 학기는 3학년 1학기)', () => {
    // 필수 21학점 = 7과목 전부라 "골라 듣는다"는 안내가 없다
    expect(card.requiredHint).toBeNull();
    expect(card.requiredLeft.map((c) => [c.name, c.offered, c.nextTermOk, c.addTo?.term ?? null])).toEqual([
      ['암호프로그래밍 기초', '1학기', true, 5],
      ['컴퓨터네트워크', '2학기', false, 6],
      ['융합보안 캡스톤 디자인', '1학기', true, 5],
    ]);
    // 전공선택 28과목 가운데 5과목을 들어 23과목이 남았다
    expect([card.electives.remaining, card.electives.openCount]).toEqual([39, 23]);
    expect(card.electives.options.slice(0, 3).map((o) => o.name)).toEqual(['적대적 공격 및 방어', '안전·신뢰 AI 구현', '선형대수']);
  });

  it('카드 아래 한 줄', () => {
    expect(summaryOf(board.summary)).toEqual({
      liberal: ['29 / 31', '필수 5 / 5 · 영역 4 / 4 · 영역 학점 15 / 15', false],
      free: ['9 / 21', null, false],
      total: ['68 / 130', null, false],
      gpa: ['3.81', '2.0 이상', true],
      extracurricular: ['310 / 800점', null, false],
    });
  });
});

describe('이수 현황판: 한다온(빅데이터 + 웹공학, 웹공학트랙 전공필수를 제1트랙 학점으로 들은 경우)', () => {
  const board = buildCreditsBoard(han, roadmapFor(han), cur, 'now');
  const [first, second] = board.cards;

  it('트랙별 학점', () => {
    // 제1트랙: 기초 컴퓨터프로그래밍, 필수 빅데이터기초·데이터마이닝·데이터베이스설계(9), 선택 객체지향언어2·자료구조·웹프로그래밍(9)
    expect(first.bars.map((b) => b.text)).toEqual(['3 / 3', '9 / 15', '9 / 21']);
    // 제2트랙: 기초 웹프로그래밍기초, 필수 웹서버프로그래밍·웹프레임워크1(6), 선택 0
    expect(second.bars.map((b) => b.text)).toEqual(['3 / 3', '6 / 15', '0 / 21']);
    expect([first.totalText, second.totalText]).toEqual(['21 / 39학점', '9 / 39학점']);
  });

  it('남은 전공필수: 다음 학기(2026년 2학기)에 열리는 과목은 인공지능·클라우드 컴퓨팅뿐', () => {
    expect(first.requiredLeft.map((c) => [c.name, c.nextTermOk])).toEqual([['SW설계 및 테스트(IPP)', false], ['빅데이터프로그래밍', false], ['빅데이터 캡스톤디자인', false], ['인공지능', true]]);
    expect(first.requiredHint).toBe('6학점 더 · 아래 4과목 중 골라요');
    // 웹프로그래밍은 제1트랙 학점으로 들어가 있어 남은 필수에서 빠진다. 9학점을 4과목(12학점) 가운데에서 고른다
    expect(second.requiredLeft.map((c) => [c.name, c.offered, c.nextTermOk])).toEqual([
      ['SW설계 및 테스트(IPP)', '1학기', false],
      ['웹프레임워크2', '1학기', false],
      ['웹공학 캡스톤디자인', '1학기', false],
      ['클라우드 컴퓨팅', '2학기', true],
    ]);
    expect(second.requiredHint).toBe('9학점 더 · 아래 4과목 중 골라요');
  });

  it('제1트랙 카드: 제2트랙도 인정하는 네 과목을 한 줄로, 제2트랙 카드에는 옮기라는 안내가 없다', () => {
    expect(first.notices.map((n) => n.text)).toEqual(['객체지향언어2 등 4과목은 제2트랙에서도 인정돼요']);
    expect(first.notices[0].detail).toEqual([
      '객체지향언어2: 여기서는 전공선택, 제2트랙에서는 전공선택',
      '자료구조: 여기서는 전공선택, 제2트랙에서는 전공선택',
      '데이터마이닝: 여기서는 전공필수, 제2트랙에서는 전공선택',
      '웹프로그래밍: 여기서는 전공선택, 제2트랙에서는 전공필수',
      HOW,
    ]);
    expect(second.notices).toEqual([]);
  });

  it('카드 아래 한 줄: 19~23학번 교양(28학점) 필수 묶음과 선택필수 영역', () => {
    expect(summaryOf(board.summary)).toEqual({
      liberal: ['22 / 28', '필수 4 / 4 · 영역 2 / 3', false],
      free: ['21 / 21 · 3학점 더 들음', null, true],
      total: ['76 / 130', null, false],
      gpa: ['3.74', '2.0 이상', true],
      extracurricular: ['470 / 800점' /* 지난 학기에서 넘어온 이월 40점은 이번 학기 포인트로 졸업 인정에 든다(AE-1, 비교과 포인트 6220·FAQ 6148) */, null, false],
    });
  });
});

describe('이수 현황판: 경제 트랙 학생(제2트랙 전공필수를 제1트랙 학점으로 들은 경우)', () => {
  const board = buildCreditsBoard(econ, roadmapFor(econ), cur, 'now');
  const [first, second] = board.cards;

  it('트랙별 학점', () => {
    // 제1트랙: 필수 미시경제학·재정학·노동경제학(9), 선택 통계로 읽어보는 빅데이터·거시경제학·금융통계학(9)
    expect(first.bars.map((b) => b.text)).toEqual(['3 / 3', '9 / 15', '9 / 21']);
    // 제2트랙: 기초 경제 금융투자 이해, 필수 국제금융론·보험시장론(6), 선택 0
    expect(second.bars.map((b) => b.text)).toEqual(['3 / 3', '6 / 15', '0 / 21']);
  });

  it('남은 전공필수: 제2트랙은 듣지 않은 필수가 두 과목뿐이다', () => {
    expect(first.requiredLeft.map((c) => [c.name, c.nextTermOk])).toEqual([['산업조직이론', true], ['조세경제학', true], ['경제정책 종합설계', false], ['법경제학', true]]);
    expect(first.requiredHint).toBe('6학점 더 · 아래 4과목 중 골라요');
    expect(second.requiredLeft.map((c) => [c.name, c.offered, c.nextTermOk])).toEqual([['파생상품론(선물과 옵션)', '1학기', false], ['행동경제학 캡스톤디자인', '2학기', true]]);
    // 9학점이 모자란데 남은 과목은 6학점뿐이라 "골라 듣는다"는 안내는 없다(옮기라는 안내가 따로 나온다)
    expect(second.requiredHint).toBeNull();
  });

  it('제2트랙 카드: 거시경제학을 옮기라고 권하고, 자세히에는 옮기지 않으면 생기는 일', () => {
    expect(second.notices.map((n) => [n.kind, n.text, n.toChange])).toEqual([['shared', '거시경제학은 제1트랙 학점으로 들어가 있어요. 여기서는 전공필수예요', true]]);
    // 제2트랙 전공필수는 9학점이 모자란데 남은 과목은 파생상품론·행동경제학 캡스톤디자인(6학점)뿐이라 3학점을 채울 수 없다
    expect(second.notices[0].detail).toEqual(['거시경제학을 경제금융투자트랙 전공필수로 옮겨요', '옮기지 않으면 전공기초·전공필수 3학점을 못 채워요', HOW]);
  });

  it('제1트랙 카드: 제2트랙도 인정하는 여섯 과목을 한 줄로', () => {
    expect(first.notices.map((n) => n.text)).toEqual(['미시경제학 등 6과목은 제2트랙에서도 인정돼요']);
    expect(first.notices[0].detail).toEqual([
      '미시경제학: 여기서는 전공필수, 제2트랙에서는 전공선택',
      '통계로 읽어보는 빅데이터: 여기서는 전공선택, 제2트랙에서는 전공선택',
      '재정학: 여기서는 전공필수, 제2트랙에서는 전공선택',
      '거시경제학: 여기서는 전공선택, 제2트랙에서는 전공필수',
      '금융통계학: 여기서는 전공선택, 제2트랙에서는 전공필수',
      '노동경제학: 여기서는 전공필수, 제2트랙에서는 전공필수',
      HOW,
    ]);
  });
});

describe('이수 현황판: 부전공, 마이크로디그리, 일반선택으로 넘어간 과목, 다른 조합의 로드맵', () => {
  it('부전공은 막대 세 개(기초 3, 필수 12, 선택 6)', () => {
    const s = applyChange(kim, { additions: [{ type: 'minor', unit: 'track-bigdata' }] });
    const card = buildCreditsBoard(s, roadmapFor(s), cur, 'now').cards[2];
    expect([card.label, card.unitName, card.totalText]).toEqual(['부전공', '빅데이터트랙', '0 / 21학점']);
    expect(card.bars.map((b) => b.text)).toEqual(['0 / 3', '0 / 12', '0 / 6']);
    expect(card.requiredTitle).toBe('남은 전공기초·전공필수');
    // 기초 3 + 필수 12 = 15학점. 후보는 컴퓨터프로그래밍과 전공필수 7과목(24학점)
    expect(card.requiredHint).toBe('15학점 더 · 아래 8과목 중 골라요');
  });

  it('마이크로디그리(AI 활용): 김상상이 교양으로 들은 AI와 SW 기초·생활속의 인공지능으로 6 / 9, 남은 인정 과목 두 개는 교양으로 로드맵에 넣는다', () => {
    const s = applyChange(kim, { additions: [{ type: 'md', unit: 'md-ai' }] });
    const card = buildCreditsBoard(s, roadmapFor(s), cur, 'now').cards[2];
    expect([card.label, card.totalText, card.bars.map((b) => [b.label, b.text])]).toEqual(['마이크로디그리', '6 / 9학점', [['인정 과목', '6 / 9']]]);
    expect(card.requiredLeft).toEqual([]);
    expect(card.electives.options.map((o) => [o.code, o.name, o.addTo?.area])).toEqual([
      ['GEN0726', '생활속의 빅데이터', 'liberal'],
      ['GEN0960', '생성형 AI의 활용', 'liberal'],
    ]);
    expect(card.electives.text).toBe('3학점 남음');
    expect(card.uncoded).toBeNull();
  });

  it('마이크로디그리(개인정보보호 실무): 박보안은 컴퓨터 프로그래밍 기초를 들어 3 / 9, 남은 인정 과목은 융합보안 캡스톤 디자인', () => {
    const s = applyChange(park, { additions: [{ type: 'md', unit: 'md-privacy' }] });
    const card = buildCreditsBoard(s, roadmapFor(s), cur, 'now').cards[1];
    expect([card.totalText, card.electives.text, card.electives.options.map((o) => o.code), card.electives.buttonText]).toEqual(['3 / 9학점', '6학점 남음', ['Y040029'], '들을 수 있는 과목 1개 보기']);
    expect(card.uncoded?.names).toEqual(['개인정보보호 관리체계 프리인턴쉽', '개인정보 영향평가 방법론 및 실습(캡스톤디자인)']);
    // 캡스톤을 계획하면 "들을 수 있는 과목 0개" 대신 계획한 과목 수를 알려 준다
    const planned = roadmapFor(s, [{ term: 5, items: [{ kind: 'course', code: 'Y040029', area: 'primary', status: 'planned' }] }]);
    const after = buildCreditsBoard(s, planned, cur, 'now').cards[1];
    expect([after.electives.openCount, after.electives.buttonText, after.totalText, after.planned]).toEqual([0, '계획한 과목 1개 보기', '3 / 9학점', 3]);
  });

  it('지금 트랙의 과목이 아니면 일반선택으로 넘어갔다고 알려 준다', () => {
    // 빅데이터트랙의 자료구조를 제1트랙 학점으로 적은 기록
    const s = withStudent(kim, { extraRecords: [{ term: '2026-1', code: 'V020002', grade: 'A0', area: 'primary' }] });
    const board = buildCreditsBoard(s, roadmapFor(s), cur, 'now');
    expect(board.cards[0].notices.filter((n) => n.kind === 'to-free')).toEqual([
      {
        kind: 'to-free',
        text: '자료구조 3학점은 일반선택으로 넘어갔어요',
        detail: ['자료구조는 기업ㆍ경제분석트랙 전공이 아니라 일반선택으로 셌어요'],
        toChange: false,
      },
    ]);
    expect(board.cards[0].totalText).toBe('24 / 39학점');
    expect(summaryOf(board.summary).free).toEqual(['18 / 21', null, false]);
  });

  it('로드맵의 조합이 지금과 다르면: 지금까지는 지금 조합 그대로, 로드맵대로는 로드맵의 조합', () => {
    const other = roadmapFor(kim, [{ term: 6, items: [{ kind: 'course', code: 'CTE0001', area: 'secondary', status: 'planned' }] }], { slots: { primary: 'track-biz-econ', secondary: 'track-bigdata' } });
    const now = buildCreditsBoard(kim, other, cur, 'now');
    expect(now.cards.map((c) => [c.unitName, c.planned])).toEqual([['기업ㆍ경제분석트랙', 0], ['경제금융투자트랙', 0]]);
    expect(now.planNote).toBeNull();
    const plan = buildCreditsBoard(kim, other, cur, 'plan');
    expect(plan.cards.map((c) => [c.unitName, c.totalText])).toEqual([['기업ㆍ경제분석트랙', '24 / 39학점'], ['빅데이터트랙', '3 / 39학점']]);
    expect(plan.planNote).toBe('대표 로드맵의 조합으로 보여요');
  });
});
