// 시기별 할 일 카드(V-3, lib/calendar/moment.ts): 날짜를 바꿔 가며 어느 카드가 나오는지.
// 기대 날짜는 학사일정(src/data/calendar/haksa-2026-2027.json)을 손으로 읽어 맞춘 값이다.
// 김상상·송바름은 모두 6번째 학기(2026년 2학기) 수강 중, 트랙 3~7학기에 트랙변경 신청 가능(change-rules.json).
import { describe, expect, it } from 'vitest';
import { currentMoment, loadCalendar, type MomentStudent } from '../src/lib/calendar';
import { calendarProfile } from '../src/features/calendar/viewModel';
import { cur, kim, song } from './fixtures';

const cal = loadCalendar();
const plan = [
  { term: 6, courses: 6 },
  { term: 7, courses: 5 },
];
const recruit = { id: '14205', name: '국제교류 행사 운영 서포터즈', start: '2026-09-01', end: '2027-02-28' };
const kimS: MomentStudent = { profile: calendarProfile(kim, cur), plan, recruit: null };
const songS: MomentStudent = { profile: calendarProfile(song, cur), plan, recruit: null };
const kindAt = (s: MomentStudent, today: string) => currentMoment(today, cal, s)?.kind ?? null;

describe('수강신청 2주 전 ~ 수강신청 날', () => {
  it('김상상(7학기 = 4학년): 4학년 수강신청 2027.2.16의 14일 전(2.2)부터 그날까지', () => {
    expect(kindAt(kimS, '2027-02-01')).toBeNull();
    expect(currentMoment('2027-02-02', cal, kimS)).toMatchObject({ kind: 'registration', term: 7, courses: 5, ongoing: false, daysToStart: 14, basis: { source: 'calendar', name: '4학년 수강신청', start: '2027-02-16', end: '2027-02-16' } });
    expect(currentMoment('2027-02-16', cal, kimS)).toMatchObject({ kind: 'registration', ongoing: true, daysToStart: 0 });
    expect(kindAt(kimS, '2027-02-17')).toBeNull();
  });
  it('다음 학기 계획 과목이 없으면 courses 0(화면은 "질문 3개로 계획 만들기")', () => {
    expect(currentMoment('2027-02-10', cal, { ...kimS, plan: [] })).toMatchObject({ kind: 'registration', courses: 0 });
  });
});

describe('학기 끝(기말고사 ~ 종강)과 성적 입력(종강 뒤 ~ 학기 마무리 끝)', () => {
  it('기말고사·보강 주 2026.12.7 ~ 종강 12.19: 학기 돌아보기', () => {
    expect(kindAt(kimS, '2026-12-06')).toBeNull();
    expect(currentMoment('2026-12-07', cal, kimS)).toMatchObject({ kind: 'term-end', term: 6, until: '2026-12-19', basis: { name: '기말고사, 보강 주', start: '2026-12-07', end: '2026-12-19' } });
    expect(kindAt(kimS, '2026-12-19')).toBe('term-end');
  });
  it('종강 다음 날(12.20) ~ 방학 시작(12.21) 뒤 2주(2027.1.3): 이번 학기 계획 과목 6개 표시', () => {
    expect(currentMoment('2026-12-20', cal, kimS)).toMatchObject({ kind: 'grades', term: 6, courses: 6, until: '2027-01-03', basis: { name: '종강', start: '2026-12-19' } });
    expect(kindAt(kimS, '2027-01-03')).toBe('grades');
    expect(kindAt(kimS, '2027-01-04')).toBeNull();
  });
  it('이번 학기 계획 과목이 없으면 성적 카드는 없다', () => {
    expect(kindAt({ ...kimS, plan: [{ term: 7, courses: 5 }] }, '2026-12-22')).toBeNull();
  });
  it('2026년 1학기도 같은 규칙: 기말 6.9 ~ 종강 6.22, 성적은 6.23 ~ 7.6', () => {
    const early = { ...kimS, plan: [{ term: 5, courses: 6 }] };
    expect(kindAt(early, '2026-06-09')).toBe('term-end');
    expect(currentMoment('2026-06-23', cal, early)).toMatchObject({ kind: 'grades', term: 5, until: '2026-07-06' });
    expect(kindAt(early, '2026-07-07')).toBeNull();
  });
});

describe('학기 시작(개강 ~ 수강신청 포기 끝 날)', () => {
  it('2026년 2학기: 개강 8.31 ~ 수강 포기 9.10', () => {
    expect(currentMoment('2026-08-31', cal, kimS)).toMatchObject({ kind: 'term-start', term: 6, courses: 6, until: '2026-09-10', basis: { name: '개시일 및 개강일', start: '2026-08-31', end: '2026-09-10' } });
    expect(kindAt(kimS, '2026-09-10')).toBe('term-start');
    expect(kindAt(kimS, '2026-09-11')).toBeNull();
  });
});

describe('트랙변경 신청: 계획에 트랙 바꾸기가 있는 학생만, D-30부터', () => {
  it('송바름(융합보안학과로 바꿀 계획): 트랙변경 신청 2027.1.18의 30일 전(12.19)부터 끝 날 1.22까지(6학기 뒤라 마지막 기회는 아님, AE-1)', () => {
    expect(kindAt(songS, '2026-12-18')).toBe('term-end');
    expect(currentMoment('2026-12-19', cal, songS)).toMatchObject({ kind: 'track-change', term: 7, lastChance: false, ongoing: false, daysToStart: 30, basis: { name: '트랙변경 신청', start: '2027-01-18', end: '2027-01-22' } });
    // 성적 입력 시기와 겹치면 마감이 있는 신청이 앞선다
    expect(kindAt(songS, '2026-12-22')).toBe('track-change');
    expect(currentMoment('2027-01-20', cal, songS)).toMatchObject({ kind: 'track-change', ongoing: true, daysToEnd: 2 });
    expect(kindAt(songS, '2027-01-23')).toBeNull();
  });
  it('김상상은 바꾸기 계획이 없어 같은 날 트랙변경 카드가 없다', () => {
    expect(kindAt(kimS, '2026-12-22')).toBe('grades');
    expect(kindAt(kimS, '2027-01-20')).toBeNull();
  });
  it('6학기에 신청하는 계획이면 마지막 기회가 아니다(2026.7.20 트랙변경 신청 = 6학기)', () => {
    expect(currentMoment('2026-07-15', cal, songS)).toMatchObject({ kind: 'track-change', term: 6, lastChance: false });
  });
});

describe('비교과 모집: 다른 시기가 아닐 때 맞는 모집이 있으면 하나', () => {
  it('방학(2027.1.10)에 모집 중이면 비교과 카드, 마감까지 남은 날', () => {
    expect(currentMoment('2027-01-10', cal, { ...kimS, recruit })).toMatchObject({ kind: 'recruit', daysToEnd: 49, basis: { source: 'recruiting', name: recruit.name, start: '2026-09-01', end: '2027-02-28' } });
  });
  it('수강신청 시기에는 수강신청이 앞선다. 모집 기간 밖이면 없다', () => {
    expect(kindAt({ ...kimS, recruit }, '2027-02-10')).toBe('registration');
    expect(kindAt({ ...kimS, recruit }, '2027-03-01')).toBeNull();
  });
  it('학기 중(2026.11.30)에 맞는 모집이 없으면 카드가 없다', () => {
    expect(kindAt(kimS, '2026-11-30')).toBeNull();
    expect(kindAt({ ...kimS, recruit }, '2026-11-30')).toBe('recruit');
  });
});

describe('학사일정이 다루지 않는 날', () => {
  it('2027년 3월 뒤(학사일정 끝 다음)에는 카드가 없다', () => {
    expect(kindAt(songS, '2027-03-05')).toBeNull();
    expect(kindAt(kimS, '2027-06-20')).toBeNull();
  });
  it('같은 입력이면 같은 결과', () => {
    expect(currentMoment('2026-12-20', cal, kimS)).toEqual(currentMoment('2026-12-20', cal, kimS));
  });
});
