// AK-2 "이번 학기" 하나로: 오늘 날짜와 학사일정으로 이번 학기를 정하고(lib/calendar currentSemester),
// 체험 학생의 이번 학기 과목은 수강 중으로, 홈 "다음 학기 과목"은 그다음 학기로 본다. 날짜는 모두 인자로 고정한다.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { buildInitialRoadmap, cur } from '../src/features/demo/data';
import { upcomingTerms } from '../src/features/summary/viewModel';
import { currentSemester, loadCalendar } from '../src/lib/calendar';
import { isAttending, termBasis, upcomingCalendar, calendarOf } from '../src/lib/roadmap';
import { demoStudents } from '../src/lib/school';

const cal = loadCalendar();
const STUDENTS = demoStudents();
const WINTER = '2026-12-21';
const SUMMER = '2026-07-15';

describe('currentSemester: 오늘까지 개강한 가장 최근 정규 학기(방학이면 막 끝난 학기)', () => {
  it.each([
    ['2026-03-03', 2026, 1], // 1학기 개강일
    ['2026-07-15', 2026, 1], // 여름방학: 막 끝난 1학기
    ['2026-08-31', 2026, 2], // 2학기 개강일
    ['2026-12-21', 2026, 2], // 겨울방학(계절학기 개강일): 막 끝난 2학기
    ['2027-01-20', 2026, 2],
    ['2026-02-10', 2025, 2], // 학사일정 안이지만 아직 2026-1 개강 전
    ['2027-03-10', 2027, 1], // 학사일정 밖: 달로 정한다(3~8월 1학기)
    ['2025-11-01', 2025, 2], // 학사일정 밖: 9~12월 2학기
  ] as const)('%s → %i-%i', (today, year, semester) => {
    expect(currentSemester(cal, today)).toEqual({ year, semester });
  });
});

describe('체험 학생(1학년 이새로이)의 이번 학기 과목은 수강 중', () => {
  const lee = STUDENTS.lee;

  it('겨울방학(이번 학기 = 2026-2): 1학년 2학기 과목이 모두 수강 중, 학생 칩은 "1학년 2학기"(예정 아님)', () => {
    expect(calendarOf(lee, 2)).toEqual({ year: 2026, semester: 2 });
    const r = buildInitialRoadmap('lee', lee, undefined, WINTER);
    const now = r.terms.find((t) => t.term === 2)!;
    expect(now.items.length).toBeGreaterThan(0);
    expect(now.items.filter((i) => i.kind === 'course').every((i) => i.status === 'enrolled')).toBe(true);
    expect(isAttending(lee, r)).toBe(true);
    const basis = termBasis(lee, r, currentSemester(cal, WINTER));
    expect(basis.standing).toEqual({ term: 2, attending: true });
    expect(ko.termBasis.standing('1학년 2학기', basis.standing.attending)).toBe('1학년 2학기');
    // 홈 "다음 학기 과목"은 이번 학기 다음(1학년 2학기 → 2학년 1학기, 2027-1)
    const next = upcomingTerms(lee, r, { attending: 2 }, cur)[0];
    expect(next.term).toBe(3);
    expect(next.title).toContain('2027-1');
    // 3학기 뒤 학기는 계획 그대로
    expect(r.terms.find((t) => t.term === 3)!.items.every((i) => i.kind !== 'course' || i.status === 'planned')).toBe(true);
  });

  it('여름방학(이번 학기 = 2026-1, 성적 나옴): 다음에 다닐 2026-2는 아직 계획', () => {
    const r = buildInitialRoadmap('lee', lee, undefined, SUMMER);
    expect(isAttending(lee, r)).toBe(false);
    expect(upcomingCalendar(lee)).toEqual({ year: 2026, semester: 2 });
  });

  it('이미 수강 중 과목이 있는 학생(송바름)은 날짜와 상관없이 그 학기가 수강 중', () => {
    for (const today of [WINTER, SUMMER]) expect(isAttending(STUDENTS.song, buildInitialRoadmap('song', STUDENTS.song, undefined, today))).toBe(true);
  });
});
