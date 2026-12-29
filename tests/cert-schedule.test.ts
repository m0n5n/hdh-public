// 자격증 시험 × 학사일정 충돌: 겹침, 3일 경계, 여러 날 시험(examTo), 학사일정 미공고, 지난해 기준 예상, 학년별 수강신청, 같은 주, 대안 회차, 캘린더 파일.
import { describe, expect, it } from 'vitest';
import { certScheduleCheck, loadCalendar, parseCalendar, weekOf, type CalendarProfile, type CertSessionInput } from '../src/lib/calendar';
import { loadCertCatalog } from '../src/lib/certifications';
import { buildCertScheduleView, pickedCerts } from '../src/features/calendar/certViewModel';
import { buildCalendarViewModel, calendarFile } from '../src/features/calendar/viewModel';
import { cur, kim, roadmapFor } from './fixtures';
import { sameData } from './baseline';

// 가상 학사일정(날짜는 테스트용)
const cal = parseCalendar([
  {
    years: { from: 2026, to: 2026 },
    events: [
      { start: '2026-01-02', end: '2026-01-02', name: '시무식' },
      { start: '2026-02-10', end: '2026-02-10', name: '4학년 수강신청', kind: 'registration' },
      { start: '2026-02-11', end: '2026-02-11', name: '3학년 수강신청', kind: 'registration' },
      { start: '2026-02-12', end: '2026-02-12', name: '2학년 수강신청', kind: 'registration' },
      { start: '2026-03-12', end: '2026-03-13', name: '수강신청 포기', kind: 'drop' },
      { start: '2026-04-21', end: '2026-04-27', name: '중간고사', kind: 'midterm' },
      { start: '2026-06-09', end: '2026-06-22', name: '기말고사, 보강 주', kind: 'final' },
      { start: '2026-06-23', end: '2026-06-23', name: '여름계절학기 개강', kind: 'seasonal' },
      { start: '2026-07-13', end: '2026-07-13', name: '여름계절학기 종강', kind: 'seasonal' },
      { start: '2026-12-31', end: '2026-12-31', name: '종무식' },
    ],
  },
]);
/** 2026년 1학기에 5번째 학기(3학년)를 다니는 학생 */
const profile = (currentTerm = 5): CalendarProfile => ({ currentTerm, currentCalendar: { year: 2026, semester: 1 }, system: 'track', hasExtraUnit: false, trackChange: { from: 2, to: 6 }, extraUnit: { from: 4, to: 8 } });
const session = (examDate: string, over: Partial<CertSessionInput> = {}): CertSessionInput => ({ round: `제${examDate.slice(5)}회`, year: 2026, applyFrom: '2026-01-20', applyTo: '2026-01-23', examDate, ...over });
const one = (s: CertSessionInput, today = '2026-01-01', p = profile()) => certScheduleCheck(cal, p, [{ certId: 'a', sessions: [s] }], today).find((x) => x.status !== 'estimate')!;
const kinds = (s: CertSessionInput) => one(s).conflicts.map((c) => c.kind);

describe('시험 기간과 겹침', () => {
  it('시험일이 기말고사 주 안이면 "겹침"(주의)', () => {
    const r = one(session('2026-06-15'));
    expect(r.status).toBe('judged');
    expect(r.conflicts).toEqual([{ kind: 'exam-period', severity: 'warn', period: 'final', event: { name: '기말고사, 보강 주', start: '2026-06-09', end: '2026-06-22' }, gapDays: 0 }]);
  });
  it('3일 경계: 시작 3일 전·끝 3일 뒤까지는 주의, 4일이면 아님', () => {
    expect(one(session('2026-06-06')).conflicts[0]).toMatchObject({ kind: 'exam-period', gapDays: 3 });
    expect(kinds(session('2026-06-05'))).toEqual([]);
    expect(one(session('2026-04-30')).conflicts[0]).toMatchObject({ period: 'midterm', gapDays: 3 });
    expect(kinds(session('2026-05-01'))).toEqual([]);
  });
  it('여러 날 시험(examTo): 마지막 날까지 본다', () => {
    expect(one(session('2026-06-01', { examTo: '2026-06-08' })).conflicts[0]).toMatchObject({ kind: 'exam-period', gapDays: 1 });
    expect(one(session('2026-05-20', { examTo: '2026-06-30' })).conflicts.find((c) => c.kind === 'exam-period')).toMatchObject({ gapDays: 0 });
    expect(kinds(session('2026-05-10', { examTo: '2026-06-05' }))).toEqual([]);
  });
  it('시험일이 계절학기 수업 기간 안이면 안내', () => {
    expect(one(session('2026-07-01')).conflicts).toEqual([{ kind: 'seasonal', severity: 'info', event: { name: '여름계절학기', start: '2026-06-23', end: '2026-07-13' } }]);
  });
  it('겹치는 회차에는 같은 해의 겹치지 않는 다른 회차를 제안한다', () => {
    const r = certScheduleCheck(cal, profile(), [{ certId: 'a', sessions: [session('2026-06-13', { round: '제2회' }), session('2026-05-09', { round: '제1회' })] }], '2026-01-01');
    expect(r.filter((x) => x.year === 2026).map((x) => [x.round, x.alternative])).toEqual([
      ['제1회', null],
      ['제2회', { round: '제1회', examDate: '2026-05-09' }],
    ]);
  });
});

describe('접수 기간과 수강신청·수강 포기', () => {
  it('접수 기간에 그 학생 학년의 수강신청 날이 있으면 안내(다른 학년 날은 아님)', () => {
    const s = session('2026-03-01', { applyFrom: '2026-02-09', applyTo: '2026-02-13' });
    expect(one(s).conflicts.filter((c) => c.kind === 'apply-registration')).toEqual([{ kind: 'apply-registration', severity: 'info', event: { name: '3학년 수강신청', start: '2026-02-11', end: '2026-02-11' }, grade: 3 }]);
    expect(one(s, '2026-01-01', profile(3)).conflicts.filter((c) => c.kind === 'apply-registration').map((c) => (c as { grade: number }).grade)).toEqual([2]);
    expect(one(session('2026-03-01', { applyFrom: '2026-02-12', applyTo: '2026-02-13' })).conflicts).toEqual([]);
  });
  it('접수 기간이 수강 포기 기간과 겹치면 안내', () => {
    expect(kinds(session('2026-04-01', { applyFrom: '2026-03-10', applyTo: '2026-03-12' }))).toEqual(['drop']);
  });
});

describe('공고 전·자료 밖', () => {
  it('학사일정 자료에 없는 날의 시험은 판단하지 않고 "학사일정 미공고"', () => {
    const r = one(session('2027-04-10', { year: 2027, applyFrom: '2027-03-01', applyTo: '2027-03-05' }));
    expect(r.status).toBe('calendar-unannounced');
    expect(r.conflicts).toEqual([]);
    expect(r.applyJudged).toBe(false);
  });
  it('아직 공고되지 않은 해는 지난해 회차를 "지난해 기준 예상"으로만 두고 판단하지 않는다', () => {
    const r = certScheduleCheck(cal, profile(), [{ certId: 'a', sessions: [session('2026-06-15'), session('2026-11-14')] }], '2026-11-01');
    expect(r.map((x) => [x.year, x.status, x.basisYear, x.examDate])).toEqual([
      [2027, 'estimate', 2026, '2026-06-15'],
      [2026, 'judged', null, '2026-11-14'],
      [2027, 'estimate', 2026, '2026-11-14'],
    ]);
    expect(r.filter((x) => x.status === 'estimate').every((x) => x.conflicts.length === 0)).toBe(true);
  });
  it('오늘 전에 끝난 회차는 보지 않는다', () => {
    expect(certScheduleCheck(cal, profile(), [{ certId: 'a', sessions: [session('2026-03-01')] }], '2026-03-02').filter((x) => x.year === 2026)).toEqual([]);
  });
});

describe('고른 자격증끼리', () => {
  it('같은 주(월~일)에 시험이 둘 이상이면 서로 알린다', () => {
    expect(weekOf('2026-05-09')).toBe('2026-05-04');
    expect(weekOf('2026-05-04')).toBe('2026-05-04');
    expect(weekOf('2026-05-10')).toBe('2026-05-04');
    expect(weekOf('2026-05-11')).toBe('2026-05-11');
    const r = certScheduleCheck(
      cal,
      profile(),
      [
        { certId: 'a', sessions: [session('2026-05-09')] },
        { certId: 'b', sessions: [session('2026-05-05')] },
        { certId: 'c', sessions: [session('2026-05-11')] },
      ],
      '2026-01-01',
    );
    const of = (id: string) => r.find((x) => x.certId === id)!.conflicts.filter((c) => c.kind === 'same-week').map((c) => (c as { withCert: string }).withCert);
    expect([of('a'), of('b'), of('c')]).toEqual([['b'], ['a'], []]);
  });
});

describe('실제 자료로', () => {
  const real = loadCalendar();
  const certs = loadCertCatalog();
  it.runIf(sameData)('2026-11-27 기준: FAT 제95회(12월 19일)는 기말고사·보강 주와 겹치고, 2027년 시험은 학사일정 미공고', () => {
    const view = buildCertScheduleView({ student: kim, cur, cal: real, certs, picks: [{ id: 'fat', fromRoadmap: false }], today: '2026-11-27' });
    const s95 = view.items[0].sessions.find((s) => s.title.includes('제95회'))!;
    expect(s95.warn).toBe(true);
    expect(s95.lines.map((l) => l.text)).toContain('기말고사 주와 겹쳐요');
    const later = view.items[0].sessions.find((s) => s.title.includes('제97회'))!;
    expect(later.lines[0].text).toBe('학사일정 미공고(충돌을 판단하지 않았어요)');
    expect(view.calendarNote).toBe('학사일정은 학교 사정에 따라 바뀔 수 있어요');
    expect(view.calendarSource).toBe('https://www.hansung.ac.kr/hansung/6096/subview.do');
  });
  it('2027년 회차가 없는 자격증은 지난해 기준 예상으로만 보인다', () => {
    const view = buildCertScheduleView({ student: kim, cur, cal: real, certs, picks: [{ id: 'actuary', fromRoadmap: false }], today: '2026-11-27' });
    expect(view.items[0].sessions.map((s) => [s.status, s.lines[0].text])).toEqual([['estimate', '2026년 회차로 본 예상 · 공고 전']]);
    expect(view.ics).toEqual([]);
  });
  it('고른 자격증: 자격증 카드에서 고른 것 + 로드맵 교외활동 이름이 같은 것(확인 필요 자격증은 뺀다)', () => {
    const fat = certs.byId.get('fat')!.name;
    const roadmap = roadmapFor(kim, [{ term: 6, items: [{ kind: 'external', name: fat, status: 'planned' }] }]);
    expect(pickedCerts(['adsp', 'shop-master'], roadmap, certs)).toEqual([
      { id: 'adsp', fromRoadmap: false },
      { id: 'fat', fromRoadmap: true },
    ]);
  });
  it('캘린더 파일(.ics)에 자격증 접수일·시험일을 넣는다(H-2의 buildIcs)', () => {
    const view = buildCertScheduleView({ student: kim, cur, cal: real, certs, picks: [{ id: 'fat', fromRoadmap: false }], today: '2026-11-27' });
    const vm = buildCalendarViewModel({ student: kim, cur, cal: real, today: '2026-11-27' });
    const exam = view.ics.find((i) => i.id.includes('제95회') && i.id.endsWith('|exam'))!;
    const apply = view.ics.find((i) => i.id.includes('제95회') && i.id.endsWith('|apply'))!;
    const file = calendarFile(vm, new Set([exam.id, apply.id]), '2026-11-27', view.ics);
    expect(file.count).toBe(2);
    expect(file.text).toContain('DTSTART;VALUE=DATE:20261219');
    expect(file.text).toContain('DTSTART;VALUE=DATE:20261203');
    expect(file.text).toContain('SUMMARY:[자격증] FAT');
  });
});
