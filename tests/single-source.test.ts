// AE-1 "숫자 한 곳에서": 같은 학생의 비교과·학기 한도·D-day·트랙변경 안내가 한 계산에서 나오는지.
import { describe, expect, it } from 'vitest';
import { plannedChangeTodo } from '../src/features/calendar/viewModel';
import { nextApplicationText } from '../src/features/change/viewModel';
import { consultCardOf } from '../src/features/consult/card';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { buildActivitiesViewModel } from '../src/features/extracurricular/viewModel';
import { buildLandingFragments } from '../src/features/landing/viewModel';
import { buildCreditsBoard } from '../src/features/status/boardViewModel';
import { loadCalendar, sessionTermOf } from '../src/lib/calendar';
import { loadConsultData } from '../src/lib/consult';
import { selectBundle } from '../src/lib/curriculum/load';
import { assess } from '../src/lib/engine';
import { checkRoadmap, termCreditLimit } from '../src/lib/roadmap';
import { cur, han, kim, withStudent, song } from './fixtures';
import { sameData } from './baseline';

const calendar = loadCalendar();

describe('비교과 졸업 인정: 지난 학기에서 넘어온 이월은 이번 학기 포인트(비교과 포인트 6220 · FAQ 6148)', () => {
  it('한다온(430 + 이월 40): 엔진 470 / 800 · 330 남음, 이월 40점은 이번 학기 한도 안이라 모두 셈', () => {
    const x = assess(han, cur).report.extracurricular;
    expect(x).toMatchObject({ earned: 470, remaining: 330, carriedIn: 40, carriedCounted: 40 });
  });

  it('홈(이번 학기 포함 판정) · 졸업요건 · 비교과 · 상담 카드가 같은 470 / 330', () => {
    const rm = buildInitialRoadmap('han', han);
    const act = buildActivitiesViewModel(han, rm, cur, undefined, checkRoadmap(han, rm, cur));
    expect([act.earned, act.remaining]).toEqual([470, 330]);
    const card = consultCardOf({ student: han, assessment: assess(han, cur), representative: rm, cur });
    expect(card.extracurricular).toMatchObject({ earned: 470, remaining: 330 });
    const board = buildCreditsBoard(han, rm, cur, 'now');
    expect(board.summary.find((s) => s.id === 'extracurricular')?.text).toBe('470 / 800점');
  });

  it('이월이 이번 학기 한도(200)보다 많으면 한도까지만 이번 학기에 든다', () => {
    const s = withStudent(kim, { carryOverPoints: 250, extracurricularPoints: 100 });
    expect(assess(s, cur).report.extracurricular).toMatchObject({ carriedIn: 200, carriedCounted: 200, earned: 300 });
  });

  it('로드맵대로 판정(projected)은 이월을 두 번 세지 않는다', () => {
    const rm = { ...buildInitialRoadmap('han', han), terms: buildInitialRoadmap('han', han).terms.map((t) => ({ ...t, items: t.items.filter((i) => i.kind !== 'activity') })) };
    const check = checkRoadmap(han, rm, cur);
    expect(check.projected?.report.extracurricular.earned).toBe(470);
  });
});

describe('학기 수강 한도(수강학점·학점이월제 6226)', () => {
  const bundle = selectBundle(cur, han);
  it('직전 15학점 → 이월 3 → 21', () => expect(termCreditLimit(bundle, { registered: 15 })).toMatchObject({ cap: 21, basis: 'carry', carry: 3 }));
  it('직전 17학점 → 이월 1 → 19', () => expect(termCreditLimit(bundle, { registered: 17 })).toMatchObject({ cap: 19, carry: 1 }));
  it('직전 18학점 · 평점 4.1 · F 없음 → 성적우수 21', () => expect(termCreditLimit(bundle, { registered: 18, gpa: 4.1, hasF: false })).toMatchObject({ cap: 21, basis: 'honors' }));
  it('직전 18학점 · 평점 4.1 · F 있음 → 18', () => expect(termCreditLimit(bundle, { registered: 18, gpa: 4.1, hasF: true })).toMatchObject({ cap: 18, basis: 'base' }));
  it('이월과 성적우수는 겹치지 않는다(직전 15학점 · 평점 4.2 → 21, 24 아님)', () => expect(termCreditLimit(bundle, { registered: 15, gpa: 4.2 }).cap).toBe(21));
  it('계획 학기(평점 모름): 직전 18학점이면 18, "평점 4.0 이상이면 21"은 따로', () => expect(termCreditLimit(bundle, { registered: 18 })).toMatchObject({ cap: 18, ifHonors: 21 }));
  it('학사경고(평점 1.75 미만) → 15', () => expect(termCreditLimit(bundle, { registered: 12, gpa: 1.5 })).toMatchObject({ cap: 15, basis: 'probation' }));
  it('첫 화면 체험 학생(송바름) 3-2 21학점: 직전 학기 12학점 신청 → 이월 3 → 21(규정 안)', () => {
    expect(song.previousTermRegisteredCredits).toBe(12);
    expect(termCreditLimit(selectBundle(cur, song), { registered: song.previousTermRegisteredCredits }).cap).toBe(21);
  });
});

describe('남은 날은 오늘 날짜로(원인 3)', () => {
  it('2026-12-03이면 트랙변경 신청 2027.1.18까지 46일(아직 열리지 않은 신청은 첫날까지)', () => {
    const today = '2026-12-03';
    const v = buildLandingFragments(
      { student: song, stored: buildInitialRoadmap('song', song), cur, isDept: false, today, calendar, consultData: loadConsultData(), inSession: sessionTermOf(calendar, today) },
      '3학년',
    );
    expect(v.miss.deadline?.dday).toBe('시작까지 46일');
  });
});

describe('트랙변경: 3~7학기 재학생, 마지막은 4-1 끝난 7월(전공트랙제도 6213 + 학사 담당 부서 답변)', () => {
  it.runIf(sameData)('학사일정에 없는 2027년 7월 신청은 날짜를 지어내지 않는다', () => {
    expect(nextApplicationText('track-change', '2027-02-01', calendar)).toBe('다음 트랙 변경 신청: 2027년 7월 중(학사일정 발표 전)');
  });

  it('6학기 재학 중(송바름) 1월 신청은 마지막이 아니고, 7학기 뒤 7월 신청이 마지막', () => {
    expect(plannedChangeTodo(song, cur, calendar, '2026-12-03')?.reason).not.toContain('마지막');
    const jan = calendar.events.find((e) => e.kind === 'track-change' && e.start === '2027-01-18')!;
    const july = { ...jan, start: '2027-07-19', end: '2027-07-23' };
    const withJuly = { ...calendar, events: [...calendar.events.filter((e) => e !== jan), july] };
    expect(plannedChangeTodo(song, cur, withJuly, '2027-06-01')?.reason).toContain('4-1 끝난 7월이 마지막 트랙변경 기회예요');
  });
});
