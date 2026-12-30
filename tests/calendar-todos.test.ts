// 학사일정 신청 할 일(결정 84): 한 달 안에 시작하는 신청만, 가까운 순으로 둘까지. 날짜는 학사일정 파일에서만 온다.
import { describe, expect, it } from 'vitest';
import { calendarProfile } from '../src/features/calendar/viewModel';
import { STUDENTS } from '../src/features/demo/state';
import { calendarTodos } from '../src/features/home/viewModel';
import { alertsFor, loadCalendar } from '../src/lib/calendar';
import { cur } from './fixtures';

const cal = loadCalendar();
const at = (today: string, completedTerms: number) => alertsFor(cal, { ...calendarProfile({ ...STUDENTS.song, completedTerms }, cur), currentTerm: completedTerms + 1, currentCalendar: { year: 2027, semester: 1 } }, today);

describe('학사일정 신청 할 일', () => {
  it('3학년 2학기를 마친 트랙제 학생, 12월 30일: 트랙변경 신청(1월 18~22일)이 19일 전부터 보인다', () => {
    const list = calendarTodos(at('2026-12-30', 6), { claimed: false, plannedChange: false });
    expect(list.map((t) => [t.title, t.due])).toEqual([['트랙을 바꿀 거면 1월 18~22일에 신청해요', '2027-01-22']]);
    expect(list[0].reason).toContain('19일 뒤 시작해요');
  });
  it('이미 바꾸기 계획이 있으면 그 할 일이 따로 있으므로 겹쳐 적지 않는다', () => {
    expect(calendarTodos(at('2026-12-30', 6), { claimed: false, plannedChange: true })).toEqual([]);
  });
  it('한 달보다 먼 신청은 적지 않고, 많아도 둘까지', () => {
    expect(calendarTodos(at('2026-12-10', 6), { claimed: false, plannedChange: false })).toEqual([]);
    expect(calendarTodos(at('2027-01-20', 6), { claimed: false, plannedChange: false })).toHaveLength(2);
  });
});
