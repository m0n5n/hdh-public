// AK-2 → AM-3 신입생 홈: 트랙 고르기까지 남은 날과 선배 로드맵 줄을 "할 일" 한 곳에. 날짜는 인자.
import { describe, expect, it } from 'vitest';
import { MOMENT_ROW, freshmanTodos, nowRows, type HomeTodo, type SoonRow } from '../src/features/home/viewModel';
import { loadCalendar, nextPeriod } from '../src/lib/calendar';

const todo = (id: string, title: string, to: HomeTodo['to']): HomeTodo => ({ id, title, reason: '', to, urgent: false });
const todos = [todo('a', '교양 필수 넣기', 'roadmap'), todo('b', '비교과 하나 신청', 'activities')];
const cal = loadCalendar();
const track = (list: HomeTodo[]) => list.find((t) => t.id === 'cond')!;

describe('freshmanTodos', () => {
  it('학과 소속 1학년에게는 트랙 고르기를 말하지 않는다', () => {
    const v = freshmanTodos({ completedTerms: 0, isDept: true, todos: [], trackSelect: null, today: '2026-10-01' });
    expect(v.map((x) => x.id)).toEqual(['alumni']);
  });
  it('2학기 이상 마친 학생은 할 일 그대로', () => {
    expect(freshmanTodos({ completedTerms: 2, todos, trackSelect: null, today: '2026-10-01' })).toEqual(todos);
  });
  it('트랙선택 신청 전: 트랙 줄에 시작까지 32일(2026-10-01 → 11-02, 손으로 센 날 수), 선배 로드맵(예시) 줄이 늘 있다', () => {
    const v = freshmanTodos({ completedTerms: 1, todos, trackSelect: nextPeriod(cal, 'track-select', '2026-10-01'), today: '2026-10-01' });
    expect(v.map((t) => t.id)).toEqual(['a', 'cond', 'b', 'alumni']);
    expect(v[3].to).toBe('shared');
    expect(track(v).when).toBe('시작까지 32일');
    expect(track(v).reason).toBe('트랙선택 신청이 11월 2일에 시작해요');
  });
  it('신청 기간 중이면 마감까지 남은 날과 마감일', () => {
    const v = freshmanTodos({ completedTerms: 0, todos: [], trackSelect: nextPeriod(cal, 'track-select', '2026-11-10'), today: '2026-11-10' });
    expect([track(v).when, track(v).reason]).toEqual(['마감까지 10일', '지금 트랙선택 신청 기간이에요(11월 20일까지)']);
  });
  it('학사일정에 다음 기간이 없으면 날짜를 지어내지 않는다', () => {
    const v = freshmanTodos({ completedTerms: 1, todos, trackSelect: nextPeriod(cal, 'track-select', '2026-12-21'), today: '2026-12-21' });
    expect(track(v).when).toBeNull();
    expect(track(v).reason).toContain('학사일정이 나오면');
  });
  it('이미 있는 트랙 줄과 선배 로드맵 줄은 다시 더하지 않는다', () => {
    const own = [todo('combo', '비교', 'roadmaps'), todo('cond', '트랙 선택 일정', 'change'), todo('alumni', '선배', 'shared')];
    const v = freshmanTodos({ completedTerms: 1, todos: own, trackSelect: nextPeriod(cal, 'track-select', '2026-10-01'), today: '2026-10-01' });
    expect(v.map((t) => t.id)).toEqual(['combo', 'cond', 'alumni']);
    expect(track(v).when).toBe('시작까지 32일');
  });
});

describe('시기별 할 일은 할 일의 맨 앞 한 줄(AM-3)', () => {
  const soon = (id: string, daysLeft: number) => ({ id, title: id, kind: 'recruit', daysLeft, dday: `${daysLeft}일`, urgent: false }) as unknown as SoonRow;
  it('세 줄 = 성적 넣기 · 가장 가까운 마감 하나 · 내 할 일 하나, 나머지는 전체 보기의 수에만', () => {
    const v = nowRows([soon('x', 4), soon('y', 8)], todos, { rows: [] }, 3, null, { row: '이번 학기 성적 넣기', warn: null, to: 'grades-sheet' });
    expect(v.rows.map((r) => r.id)).toEqual([MOMENT_ROW, 'due:x', 'todo:a']);
    expect([v.total, v.more]).toEqual([5, 2]);
  });
  it('같은 화면으로 가는 할 일은 한 번만', () => {
    const v = nowRows([], [todo('t', '제2트랙 바꾸면', 'change'), ...todos], { rows: [] }, 3, null, { row: '트랙변경 신청이 있어요', warn: null, to: 'change' });
    expect(v.rows.map((r) => r.id)).toEqual([MOMENT_ROW, 'todo:a', 'todo:b']);
  });
});
