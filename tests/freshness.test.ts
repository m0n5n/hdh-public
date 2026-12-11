// 기준일 관리(M-6): 자료별로 새로 받아야 하는 날
import { describe, expect, it } from 'vitest';
import { addDays, freshness, nextRegistration } from '../src/lib/freshness';

const events = [
  { start: '2026-08-18', end: '2026-08-18', kind: 'registration' },
  { start: '2027-02-09', end: '2027-02-09', kind: 'registration' },
  { start: '2027-02-10', end: '2027-02-10', kind: 'registration' },
  { start: '2027-02-27', end: '2027-02-28', kind: 'seasonal' },
];

describe('기준일', () => {
  it('날 더하기(달·해 넘김)', () => {
    expect(addDays('2026-11-26', 7)).toBe('2026-12-03');
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
  });
  it('공지·모집은 7일', () => {
    expect(freshness('notice', '2026-11-26', '2026-12-02').stale).toBe(false);
    expect(freshness('notice', '2026-11-26', '2026-12-03')).toEqual({ kind: 'notice', basis: '2026-11-26', staleFrom: '2026-12-03', stale: true });
    expect(freshness('recruit', '2026-11-26', '2026-12-03').stale).toBe(true);
  });
  it('자격증 일정은 30일', () => {
    expect(freshness('cert', '2026-11-26', '2026-12-25').stale).toBe(false);
    expect(freshness('cert', '2026-11-26', '2026-12-26').stale).toBe(true);
  });
  it('시간표·수업계획서는 기준일 뒤 첫 수강신청 시작일부터', () => {
    expect(nextRegistration('2026-11-26', events)).toBe('2027-02-09');
    expect(freshness('timetable', '2026-11-26', '2027-02-08', events).stale).toBe(false);
    expect(freshness('syllabus', '2026-11-26', '2027-02-09', events).stale).toBe(true);
    expect(freshness('timetable', '2027-03-01', '2027-12-01', events)).toMatchObject({ staleFrom: null, stale: false });
  });
  it('학사일정은 담긴 마지막 일정 다음 날부터', () => {
    expect(freshness('calendar', null, '2027-02-28', events).stale).toBe(false);
    expect(freshness('calendar', null, '2027-03-01', events)).toMatchObject({ staleFrom: '2027-03-01', stale: true });
  });
  it('기준일을 모르면 정하지 않는다', () => {
    expect(freshness('notice', null, '2030-01-01')).toMatchObject({ staleFrom: null, stale: false });
  });
});
