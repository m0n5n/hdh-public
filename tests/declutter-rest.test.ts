// D-016 P-5 나머지 화면 정리에서 더한 화면 값: 이수 현황 맨 위 숫자 하나, 접힌 요건 줄, 비교함 표의 처음 보일 줄, 홈 할 일 전체(상담 주제 넘기기).
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { COMPARE_KEY_ROWS, splitCompareRows } from '../src/features/compare/viewModel';
import { pickTopTodos } from '../src/features/home/viewModel';
import type { ExpectedGraduation } from '../src/features/numbers';
import { requirementRows, statusSummary } from '../src/features/status/viewModel';

const late: ExpectedGraduation = { degree: '2029년 2월', label: '예상 졸업 2029년 2월', sentence: '2029년 2월 졸업', lateTerms: 2, note: '정규보다 2학기 늦어요', regular: '2028년 2월' };

describe('이수 현황 맨 위 숫자 하나(statusSummary)', () => {
  it('송바름: "75" + "/ 130학점 · 2029년 2월 졸업", 늦으면 보조 줄', () => {
    const s = statusSummary({ earned: 75, required: 130 }, late);
    expect(s.value).toBe(75);
    expect(s.unit).toBe('/ 130학점 · 2029년 2월 졸업');
    expect(s.note).toBe('정규보다 2학기 늦어요');
    expect(s.aria).toBe(`${ko.statusScreen.summary.total} 75 / 130학점 · 2029년 2월 졸업 · 정규보다 2학기 늦어요`);
  });
  it('정규대로면 보조 줄 없음, 예상 졸업을 모르면 학점만', () => {
    expect(statusSummary({ earned: 40, required: 130 }, { ...late, lateTerms: 0, note: null }).note).toBeNull();
    expect(statusSummary({ earned: 40, required: 130 }, null).unit).toBe('/ 130학점');
  });
});

describe('접힌 요건 줄(requirementRows)', () => {
  it('총 학점은 맨 위 숫자에 있으니 빼고, 나머지 순서는 그대로', () => {
    const rows = [{ id: 'liberal' }, { id: 'free' }, { id: 'total' }, { id: 'gpa' }, { id: 'extracurricular' }];
    expect(requirementRows(rows).map((r) => r.id)).toEqual(['liberal', 'free', 'gpa', 'extracurricular']);
  });
});

describe('비교함 표: 처음부터 보일 줄(splitCompareRows)', () => {
  it('예상 졸업·남은 학점·총학점만 먼저, 나머지는 자세히(빠지는 줄 없이)', () => {
    const rows = ['graduation', 'outcome', 'outlook', 'remaining', 'total', 'unit-primary', 'liberal', 'diploma'].map((key) => ({ key }));
    const { key, more } = splitCompareRows(rows);
    expect(key.map((r) => r.key)).toEqual([...COMPARE_KEY_ROWS]);
    expect(more.map((r) => r.key)).toEqual(['outcome', 'outlook', 'unit-primary', 'liberal', 'diploma']);
    expect(key.length + more.length).toBe(rows.length);
  });
});

describe('홈 할 일 전체(pickTopTodos limit 없음) · 상담 주제', () => {
  const todos = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, title: id, reason: '', to: 'status' as const }));
  it('limit을 크게 주면 다 돌려주고, 앞 3개는 기본(3개)과 같다', () => {
    const all = pickTopTodos({ consult: [], oneYear: [], todos, today: '2026-11-27', limit: Number.POSITIVE_INFINITY });
    expect(all).toHaveLength(5);
    expect(all.slice(0, 3)).toEqual(pickTopTodos({ consult: [], oneYear: [], todos, today: '2026-11-27' }));
  });
  it('트랙변경 신청 할 일의 상담 주제·물어볼 것을 그대로 넘긴다(할 일 시트의 "누구에게 물어보지?")', () => {
    const consult = { topic: 'track' as const, questions: ['일반선택으로 들은 과목이 인정되나요?'] };
    const [t] = pickTopTodos({ consult: [], oneYear: [], todos: [{ id: 'planned', title: '트랙변경 신청하기', reason: '', to: 'change', consult }], today: '2026-11-27' });
    expect(t.consult).toEqual(consult);
  });
});

describe('이수 현황 표 하나(D-017 R-2)', () => {
  it('김상상(지금까지): 트랙 두 줄 → 교양 · 일반선택 · 평점 · 비교과, 총 학점은 맨 위 숫자라 표에 없다', async () => {
    const { buildCreditsBoard } = await import('../src/features/status/boardViewModel');
    const { statusTable } = await import('../src/features/status/viewModel');
    const { kim, cur, roadmapFor } = await import('./fixtures');
    const board = buildCreditsBoard(kim, roadmapFor(kim), cur, 'now');
    const rows = statusTable(board);
    expect(rows.map((r) => r.id)).toEqual([...board.cards.map((c) => c.id), 'liberal', 'free', 'gpa', 'extracurricular']);
    // 숫자는 현황판 값 그대로, 남음 = 기준 − 이수
    for (const c of board.cards) {
      const row = rows.find((r) => r.id === c.id)!;
      expect(row.value).toBe(c.totalText);
      const n = Math.max(0, c.required - c.shownEarned);
      expect(row.left).toBe(n > 0 ? `${n}학점` : '다 채움');
      expect(row.detail).toEqual({ kind: 'expand' });
    }
    const ext = rows.find((r) => r.id === 'extracurricular')!;
    expect(ext.detail).toEqual({ kind: 'go', to: 'activities' });
    expect(rows.find((r) => r.id === 'gpa')!.detail).toBeNull();
    expect(rows.find((r) => r.id === 'liberal')!.detail).toEqual({ kind: 'go', to: 'requirements' });
  });

  it('남음 글자: 0이면 "다 채움", 비교과는 점, 평점은 기준 넘음/기준 미달/성적 없음', async () => {
    const { statusTable } = await import('../src/features/status/viewModel');
    const rows = statusTable({
      cards: [{ id: 'a', label: '제1트랙', unitName: 'A트랙', totalText: '39 / 39학점', shownEarned: 41, required: 39 }],
      summary: [
        { id: 'liberal', label: '교양', text: '28 / 28', done: false, to: 'requirements', left: { areas: true } },
        { id: 'total', label: '총 학점', text: '75 / 130', done: false, to: 'requirements', left: { n: 55, unit: 'credits' } },
        { id: 'gpa', label: '평점', text: '1.80', done: false, to: null, left: { gpa: 'low', min: '2' } },
        { id: 'extracurricular', label: '비교과', text: '500 / 800점', done: false, to: 'activities', left: { n: 300, unit: 'points' } },
      ],
    });
    expect(rows.map((r) => [r.name, r.left])).toEqual([
      ['제1트랙 A트랙', '다 채움'],
      ['교양', '영역 남음'],
      ['평점', '기준 2'],
      ['비교과', '300점'],
    ]);
  });
});
