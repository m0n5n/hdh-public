// 기준 학기 표시(K-5): 성적이 나온 마지막 학기, 지금 수강 중인 학기, 휴학 뒤 복학, 이수 현황판의 세 보기(성적 나온 것 · 이번 학기 포함 · 로드맵대로)와
// 네 구간 막대(이수함 · 수강 중 · 계획함 · 남음)의 합을 확인한다.
// 기대값: 송바름(가상 학생, src/data/scenarios/song-bareum.json)은 2026-1학기까지 80학점, 2026-2 수강 중 7과목 × 3학점 = 21학점.
import { describe, expect, it } from 'vitest';
import { buildBasisView } from '../src/features/status/basisViewModel';
import { buildCreditsBoard } from '../src/features/status/boardViewModel';
import { loadCalendar, sessionTermOf } from '../src/lib/calendar';
import { assess } from '../src/lib/engine';
import { draftPlan, enrolledOnly, termBasis, withInProgress, type InProgressCourse, type Roadmap } from '../src/lib/roadmap';
import { cur, kim, park, roadmapFor, withStudent, song } from './fixtures';

const cal = loadCalendar();
const FALL_2026 = { year: 2026, semester: 2 } as const;
const NOW: InProgressCourse[] = [
  { code: 'R01F004', area: 'primary' },
  { code: 'R013014', area: 'primary' },
  { code: 'R010012', area: 'primary' },
  { code: 'R010090', area: 'primary' },
  { code: 'R013009', area: 'secondary' },
  { code: 'Y040005', area: 'free' },
  { code: 'Y040004', area: 'free' },
];
/** 체험 모드와 같은 방법: 2026-2는 수강 중 7과목, 그 뒤는 초안 */
const songRoadmap: Roadmap = roadmapFor(song, [
  { term: 6, items: NOW.map((c) => ({ kind: 'course' as const, code: c.code, area: c.area ?? ('primary' as const), status: 'enrolled' as const })) },
  ...draftPlan(withInProgress(song, NOW, cur), cur).terms,
]);

describe('오늘이 수업 기간인 학기(학사일정 개강~종강)', () => {
  it('2026학년도 학사일정: 개강일부터 종강일까지가 그 학기, 방학은 null', () => {
    expect(sessionTermOf(cal, '2026-11-27')).toEqual({ year: 2026, semester: 2 });
    expect(sessionTermOf(cal, '2026-08-31')).toEqual({ year: 2026, semester: 2 });
    expect(sessionTermOf(cal, '2026-12-19')).toEqual({ year: 2026, semester: 2 });
    expect(sessionTermOf(cal, '2026-12-21')).toBeNull();
    expect(sessionTermOf(cal, '2026-03-03')).toEqual({ year: 2026, semester: 1 });
    expect(sessionTermOf(cal, '2026-07-20')).toBeNull();
  });

  it('학사일정 파일 밖의 날짜는 3~6월 1학기, 9~12월 2학기로 본다', () => {
    expect(sessionTermOf(cal, '2028-04-01')).toEqual({ year: 2028, semester: 1 });
    expect(sessionTermOf(cal, '2028-10-01')).toEqual({ year: 2028, semester: 2 });
    expect(sessionTermOf(cal, '2028-01-15')).toBeNull();
    expect(sessionTermOf(cal, '2025-08-01')).toBeNull();
  });
});

describe('기준 학기 판정(lib/roadmap/basis)', () => {
  it('송바름: 성적은 2026-1학기(5번째 학기, 3학년 1학기)까지, 휴학 6학기를 건너 2026-2(3학년 2학기)에 수강 중 7과목', () => {
    const b = termBasis(song, songRoadmap, FALL_2026);
    expect(b.graded).toEqual({ term: 5, calendar: { year: 2026, semester: 1 } });
    expect(b.current).toEqual({ term: 6, calendar: { year: 2026, semester: 2 } });
    expect(b.enrolledCodes).toEqual(NOW.map((c) => c.code));
    expect(b.standing).toEqual({ term: 6, attending: true });
  });

  it('방학이어도(학기 정보 없음) 로드맵에 수강 중 표시가 있으면 지금 학기로 본다', () => {
    expect(termBasis(song, songRoadmap, null).current?.term).toBe(6);
  });

  it('김상상: 2026-2가 수업 기간이라 지금 학기는 6번째, 수강 중 표시는 없다', () => {
    const b = termBasis(kim, roadmapFor(kim), FALL_2026);
    expect(b.graded).toEqual({ term: 5, calendar: { year: 2026, semester: 1 } });
    expect(b.current?.term).toBe(6);
    expect(b.enrolledCodes).toEqual([]);
  });

  it('박보안: 성적이 2026-2(4번째 학기)까지 나와 다음 학기는 2027-1. 2026-2 수업 기간에는 다니는 중이 아니다', () => {
    const b = termBasis(park, roadmapFor(park), FALL_2026);
    expect(b.graded).toEqual({ term: 4, calendar: { year: 2026, semester: 2 } });
    expect(b.next).toEqual({ term: 5, calendar: { year: 2027, semester: 1 } });
    expect(b.current).toBeNull();
    expect(b.standing).toEqual({ term: 5, attending: false });
  });

  it('휴학 중 학생: 5학기를 마치고 2026-2를 쉬고 2027-1에 복학하면 지금 학기는 없고 칩은 "3학년 2학기 예정"', () => {
    const onLeave = withStudent(kim, { upcomingTerm: '2027-1' });
    const b = termBasis(onLeave, roadmapFor(onLeave), FALL_2026);
    expect(b.current).toBeNull();
    expect(b.next).toEqual({ term: 6, calendar: { year: 2027, semester: 1 } });
    expect(buildBasisView(onLeave, roadmapFor(onLeave), assess(onLeave, cur).report, FALL_2026, cur).standing).toBe('3학년 2학기 예정');
  });

  it('이번 학기 포함 보기용 로드맵: 지금 학기의 수강 중 과목만 남긴다', () => {
    const only = enrolledOnly(songRoadmap, termBasis(song, songRoadmap, FALL_2026));
    expect(only.terms.map((t) => t.term)).toEqual([6]);
    expect(only.terms[0].items).toHaveLength(7);
    expect(enrolledOnly(roadmapFor(park), termBasis(park, roadmapFor(park), FALL_2026)).terms).toEqual([]);
  });
});

describe('맨 위 요약 문장과 학생 칩', () => {
  // 졸업까지 남은 학점은 130 - 80 = 50이 아니라 엔진의 남은 학점 66: 전공 남은 학점(제1트랙 39 - 9 = 30, 제2트랙 39 - 3 = 36).
  // 수강 중 21학점을 마치면 51(tests/song-bareum.test.ts의 손으로 센 값)
  it('송바름: "2026-1학기까지 80학점 · 이번 학기 21학점 수강 중 · 졸업까지 66학점", 칩 "3학년 2학기"', () => {
    const v = buildBasisView(song, songRoadmap, assess(song, cur).report, FALL_2026, cur);
    expect(v.headline).toBe('2026-1학기까지 80학점 · 이번 학기 21학점 수강 중 · 졸업까지 66학점');
    expect(v.standing).toBe('3학년 2학기');
    expect(v.graded).toBe('2026-1학기(3학년 1학기)까지 성적');
    expect(v.enrolledCredits).toBe(21);
    expect(v.navText).toBe('2026-1학기(3학년 1학기)까지 성적 · 이번 학기 수강 중 21학점 포함 계산');
  });

  it('수강 중 과목이 없으면 그 부분을 빼고, 비교과가 남았으면 붙인다', () => {
    const report = assess(kim, cur).report;
    const v = buildBasisView(kim, roadmapFor(kim), report, FALL_2026, cur);
    expect(v.headline.startsWith(`2026-1학기까지 ${report.total.earned}학점 · 졸업까지 ${report.remaining.credits}학점`)).toBe(true);
    expect(v.headline.includes('수강 중')).toBe(false);
    expect(v.navText).toBe('2026-1학기(3학년 1학기)까지 성적 · 로드맵 계획으로 계산');
  });
});

describe('이수 현황판의 세 보기(송바름)', () => {
  const boardOf = (mode: 'now' | 'current' | 'plan') => buildCreditsBoard(song, songRoadmap, cur, mode, undefined, FALL_2026);
  const now = boardOf('now');
  const current = boardOf('current');
  const plan = boardOf('plan');

  it('고를 수 있는 보기는 셋, 버튼 아래 기준 글씨', () => {
    expect(now.modes).toEqual(['now', 'current', 'plan']);
    expect(now.modeCaption).toBe('2026-1학기(3학년 1학기)까지 성적 · 80학점');
    expect(current.modeCaption).toBe('2026-2학기(3학년 2학기) 수강 중 21학점 포함 · 101학점');
    expect(plan.modeCaption.startsWith('로드맵 계획 전부(')).toBe(true);
  });

  it('총 학점: 성적 나온 것 80, 이번 학기 포함 101(80 + 21), 로드맵대로는 그보다 크다', () => {
    expect(now.total).toEqual({ earned: 80, required: 130 });
    expect(current.total).toEqual({ earned: 101, required: 130 });
    expect(plan.total.earned).toBeGreaterThan(101);
    expect(now.enrolledCredits).toBe(21);
  });

  it('트랙 카드: 제1트랙 금융·데이터분석 수강 중 12학점(4과목), 제2트랙 기업ㆍ경제분석 수강 중 3학점(1과목)', () => {
    expect(now.cards.map((c) => [c.label, c.earned, c.enrolled])).toEqual([
      ['제1트랙', 9, 12],
      ['제2트랙', 3, 3],
    ]);
    expect(now.cards.map((c) => c.shownEarned)).toEqual([9, 3]);
    expect(current.cards.map((c) => c.shownEarned)).toEqual([21, 6]);
  });

  it('지금 학기 과목 칩은 "수강 중 · 3학년 2학기"(계획함이 아니다)', () => {
    const first = now.cards[0];
    const enrolled = first.requiredLeft.filter((c) => c.enrolled);
    expect(enrolled.map((c) => [c.name, c.plannedLabel])).toEqual([
      ['노동경제학', '수강 중 · 3학년 2학기'],
      ['보험시장론', '수강 중 · 3학년 2학기'],
    ]);
    // 이번 학기 포함 보기에서는 수강 중 과목이 남은 과목에서 빠진다
    expect(current.cards[0].requiredLeft.some((c) => c.enrolled)).toBe(false);
    expect(current.cards[0].requiredLeft.length).toBe(first.requiredLeft.length - 2);
  });

  it('네 구간 막대의 합: 이수(기준까지) + 수강 중 + 계획 + 남음 = 기준 학점, 길이는 100을 넘지 않는다', () => {
    for (const board of [now, current, plan]) {
      for (const card of board.cards) {
        for (const bar of [...card.bars, card.totalBar]) {
          expect(Math.min(bar.earned, bar.required) + bar.enrolled + bar.planned + bar.remaining).toBe(bar.required);
          expect(bar.earnedPercent + bar.enrolledPercent + bar.plannedPercent).toBeLessThanOrEqual(100.1 + 1e-9);
          expect(bar.remaining).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it('막대 끝 숫자 줄: 제1트랙 전공필수 "이수 6 · 수강 중 6 · 계획 3"(노동경제학·보험시장론 수강 중)', () => {
    const required = now.cards[0].bars.find((b) => b.label === '전공필수')!;
    expect([required.earned, required.enrolled]).toEqual([6, 6]);
    expect(required.partsText).toBe(`이수 6 · 수강 중 6 · 계획 ${required.planned}`);
    expect(now.cards[0].bars.find((b) => b.label === '전공기초')!.partsText).toBeNull();
  });

  it('보기마다 막대 글자는 그 보기의 숫자: 전공필수 6 / 15 → 12 / 15(수강 중 포함)', () => {
    const r = (b: typeof now) => b.cards[0].bars.find((x) => x.label === '전공필수')!.text;
    expect([r(now), r(current)]).toEqual(['6 / 15', '12 / 15']);
  });

  it('접힌 카드 한 줄: 남은 전공필수 과목 수', () => {
    expect(now.cards[0].collapsedText).toBe(`남은 전공필수 ${now.cards[0].requiredLeft.length}과목`);
  });
});

describe('지금 다니는 학기가 없으면 "이번 학기 포함"을 빼고 두 보기만', () => {
  it('박보안(2026-2까지 성적, 다음은 2027-1)', () => {
    const b = buildCreditsBoard(park, roadmapFor(park), cur, 'current', undefined, FALL_2026);
    expect(b.modes).toEqual(['now', 'plan']);
    // 고를 수 없는 보기를 넘기면 성적 나온 것으로 돌아간다
    expect(b.mode).toBe('now');
    expect(b.modeCaption.startsWith('2026-2학기(2학년 2학기)까지 성적 · ')).toBe(true);
  });
});
