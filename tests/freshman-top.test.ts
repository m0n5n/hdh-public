// AK-2 신입생 홈 위쪽: 이번 학기 할 일 3개와 트랙 고르기까지 D-○. 날짜는 인자.
import { describe, expect, it } from 'vitest';
import { freshmanTop } from '../src/features/home/viewModel';
import { loadCalendar, nextPeriod } from '../src/lib/calendar';

const todos = [
  { id: 'a', title: '교양 필수 넣기', to: 'roadmap' as const },
  { id: 'b', title: '비교과 하나 신청', to: 'activities' as const },
  { id: 'c', title: '트랙 둘러보기', to: 'explore' as const },
  { id: 'd', title: '넷째', to: 'todo' as const },
];
const cal = loadCalendar();

describe('freshmanTop', () => {
  it('2학기 이상 마친 학생은 없음', () => {
    expect(freshmanTop({ completedTerms: 2, todos, trackSelect: null, today: '2026-10-01' })).toBeNull();
  });
  it('트랙선택 신청 전: 할 일 3개와 시작까지 32일(2026-10-01 → 11-02, 손으로 센 날 수)', () => {
    const p = nextPeriod(cal, 'track-select', '2026-10-01');
    const v = freshmanTop({ completedTerms: 1, todos, trackSelect: p, today: '2026-10-01' })!;
    // AL-2: 셋째 줄은 늘 선배 로드맵(예시)이 바로 열리는 줄이다
    expect(v.todos.map((t) => t.id)).toEqual(['a', 'b', 'alumni']);
    expect(v.todos[2].to).toBe('shared');
    expect([v.dday, v.open, v.left]).toEqual([32, false, '시작까지 32일']);
    expect(v.line).toBe('트랙선택 신청이 11월 2일에 시작해요');
  });
  it('신청 기간 중이면 마감까지 남은 날과 마감일', () => {
    const v = freshmanTop({ completedTerms: 0, todos: [], trackSelect: nextPeriod(cal, 'track-select', '2026-11-10'), today: '2026-11-10' })!;
    expect(v.left).toBe('마감까지 10일');
    expect([v.dday, v.open, v.line]).toEqual([0, true, '지금 트랙선택 신청 기간이에요(11월 20일까지)']);
  });
  it('학사일정에 다음 기간이 없으면 날짜를 지어내지 않는다', () => {
    const v = freshmanTop({ completedTerms: 1, todos, trackSelect: nextPeriod(cal, 'track-select', '2026-12-21'), today: '2026-12-21' })!;
    expect(v.dday).toBeNull();
    expect(v.line).toContain('학사일정이 나오면');
  });
});
