// 학사일정 알림(lib/calendar/alerts.ts)과 캘린더 파일(lib/calendar/ics.ts), 화면 값(features/calendar/viewModel.ts).
// 기대값은 학사일정 CSV(data-sources/school/학사안내/학사일정_2026_2027.csv)와 가상 학생의 학기를 손으로 맞춰 본 것이다.
import { describe, expect, it } from 'vitest';
import { alertsFor, buildIcs, calendarTermOfDate, escapeText, foldLine, gradeOfTerm, loadCalendar, nextDay, soonAlerts, termAtDate } from '../src/lib/calendar';
import type { ConsultTodo } from '../src/lib/consult';
import { buildCalendarViewModel, calendarFile, calendarProfile } from '../src/features/calendar/viewModel';
import { cur, kim, lee, park, roadmapFor, withStudent } from './fixtures';
import { sameData } from './baseline';

const cal = loadCalendar();
const list = (s: typeof kim, today: string) => alertsFor(cal, calendarProfile(s, cur), today).map((a) => `${a.start} ${a.name}`);

describe('학사일정 넣기: 알림 종류', () => {
  it('수강 포기·조기졸업·졸업유예·이수구분 변경·계절학기·신입생 수강신청에도 종류를 붙였다', () => {
    const of = (kind: string) => cal.events.filter((e) => e.kind === kind).map((e) => e.start);
    expect(of('drop')).toEqual(['2026-03-12', '2026-09-09']);
    expect(of('early-graduation')).toEqual(['2026-03-30', '2026-09-28']);
    expect(of('graduation-deferral')).toEqual(['2026-06-01', '2026-11-30']);
    expect(of('category-change')).toEqual(['2026-01-12', '2026-07-06', '2027-01-11']);
    expect(of('seasonal')).toEqual(['2026-01-13', '2026-06-23', '2026-07-13', '2026-12-21', '2027-01-12']);
    expect(of('freshman-registration')).toEqual(['2026-02-26', '2027-02-25']);
  });

  it('종무식은 2026-12-31(학교자료_추가에서 고친 날짜)', () => {
    expect(cal.events.find((e) => e.name === '종무식')).toMatchObject({ start: '2026-12-31', end: '2026-12-31' });
  });
});

describe('날짜 → 학기', () => {
  it('1~6월은 그해 1학기, 7~12월은 그해 2학기', () => {
    expect(calendarTermOfDate('2027-02-16')).toEqual({ year: 2027, semester: 1 });
    expect(calendarTermOfDate('2026-06-30')).toEqual({ year: 2026, semester: 1 });
    expect(calendarTermOfDate('2026-07-01')).toEqual({ year: 2026, semester: 2 });
  });

  it('김상상(6번째 학기 = 2026년 2학기): 2027년 1월 일정은 7번째 학기', () => {
    const p = calendarProfile(kim, cur);
    expect(p).toMatchObject({ currentTerm: 6, currentCalendar: { year: 2026, semester: 2 }, system: 'track', hasExtraUnit: false, trackChange: { from: 3, to: 7 }, extraUnit: { from: 5, to: 8 } });
    expect(termAtDate(p, '2027-01-18')).toBe(7);
    expect(termAtDate(p, '2026-12-01')).toBe(6);
  });

  it('학년: 2학기마다 한 학년, 4학년이 끝', () => {
    expect([1, 2, 3, 6, 7, 9].map(gradeOfTerm)).toEqual([1, 1, 2, 3, 4, 4]);
  });
});

describe('학생에게 해당하는 일정만', () => {
  it.runIf(sameData)('김상상(트랙제 3학년, 2026-11-27): 계절학기, 트랙변경, 제3트랙 신청, 휴·복학, 4학년 수강신청. 졸업유예·3학년 수강신청은 빠진다', () => {
    expect(list(kim, '2026-11-27')).toEqual([
      '2026-12-21 겨울계절학기 개강',
      '2027-01-12 겨울계절학기 종강',
      '2027-01-18 트랙변경 신청',
      '2027-02-01 다전공 신청, 다전공 변경 신청',
      '2027-02-01 휴·복학 신청',
      '2027-02-16 4학년 수강신청',
    ]);
  });

  it('이새로이(1학년, 3번째 학기가 2027년 1학기): 2학년 수강신청. 트랙변경(3학기 재학생부터, 2학기 뒤 1월은 아님)과 제3트랙 신청(5학기부터)은 빠진다', () => {
    const l = list(lee, '2026-11-27');
    // AE-1: 트랙변경 대상 "3~7학기 재학생"은 신청 기간 직전에 다닌 학기(전공트랙제도 6213, 2학년 1학기 = 3학기부터)
    expect(l).not.toContain('2027-01-18 트랙변경 신청');
    expect(l).toContain('2027-02-18 2학년 수강신청');
    expect(l).not.toContain('2027-02-01 다전공 신청, 다전공 변경 신청');
  });

  it('1학년 2학기(5월 트랙선택 신청 기간)에는 트랙선택이 보인다', () => {
    // 이새로이의 기준 날짜를 2026-05-01로 두면 그 날짜는 2026년 1학기 → 학생의 1번째 학기
    const l = list(lee, '2026-05-01');
    expect(l).toContain('2026-05-04 트랙선택 신청');
  });

  it('박보안(학과 소속, 5번째 학기 = 2027년 1학기): 다전공 신청(3학기부터)과 3학년 수강신청, 트랙변경은 없다', () => {
    const l = list(park, '2026-11-27');
    expect(l).toContain('2027-02-01 다전공 신청, 다전공 변경 신청');
    expect(l).toContain('2027-02-17 3학년 수강신청');
    expect(l).not.toContain('2027-01-18 트랙변경 신청');
  });

  it('8번째 학기 학생: 졸업유예·졸업예정자 이수구분 변경·4학년 수강신청, 트랙변경·제3트랙(9학기)은 없다', () => {
    const l = list(withStudent(kim, { completedTerms: 7 }), '2026-11-27');
    expect(l).toContain('2026-11-30 졸업예정자 학사학위취득 유예신청');
    expect(l).toContain('2027-01-11 졸업예정자 다전공 이수구분 변경 신청 및 교육과정변경으로 인한 이수인정 신청');
    expect(l).toContain('2027-02-16 4학년 수강신청');
    expect(l).not.toContain('2027-01-18 트랙변경 신청');
  });

  it('7번째 학기 학생(2026-09-01): 수강신청 포기와 조기졸업 신청', () => {
    const l = list(withStudent(kim, { completedTerms: 6 }), '2026-09-01');
    expect(l).toContain('2026-09-09 수강신청 포기');
    expect(l).toContain('2026-09-28 조기졸업 신청, 학점포기(14학번 이전) 신청');
    expect(list(kim, '2026-09-01')).not.toContain('2026-09-28 조기졸업 신청, 학점포기(14학번 이전) 신청');
  });

  it('다전공 취소신청은 더한 전공이 있는 학생에게만', () => {
    const plain = list(kim, '2026-09-01');
    const added = list(withStudent(kim, { additions: [{ type: 'minor', unit: 'track-bigdata' }] }), '2026-09-01');
    expect(plain).not.toContain('2026-10-12 다전공 취소신청');
    expect(added).toContain('2026-10-12 다전공 취소신청');
  });
});

describe('곧 마감(D-7부터)', () => {
  it('2026-11-27에는 김상상에게 곧 마감이 없고, 2027-01-11에는 트랙변경 신청(7일 뒤 시작, 마감 D-11)', () => {
    const p = calendarProfile(kim, cur);
    expect(soonAlerts(alertsFor(cal, p, '2026-11-27'))).toEqual([]);
    const soon = soonAlerts(alertsFor(cal, p, '2027-01-11'));
    expect(soon.map((a) => a.name)).toEqual(['트랙변경 신청']);
    expect(soon[0]).toMatchObject({ daysToStart: 7, daysToEnd: 11, ongoing: false });
    // 하루 전(D-8)에는 아직 아니다
    expect(soonAlerts(alertsFor(cal, p, '2027-01-10'))).toEqual([]);
  });

  it('기간 중에는 마감까지 남은 날, 마지막 날은 0', () => {
    const p = calendarProfile(kim, cur);
    const a = alertsFor(cal, p, '2027-01-22').find((x) => x.kind === 'track-change')!;
    expect(a).toMatchObject({ ongoing: true, daysToEnd: 0, soon: true });
    expect(alertsFor(cal, p, '2027-01-23').some((x) => x.kind === 'track-change')).toBe(false);
  });

  it('카드는 마감이 가까운 순 3개까지, 계절학기 안내는 넣지 않는다', () => {
    const p = calendarProfile(kim, cur);
    const soon = soonAlerts(alertsFor(cal, p, '2027-02-01'));
    // 2027-02-01: 다전공 신청(~2.5)과 휴·복학 신청(~2.26)은 기간 중, 4학년 수강신청(2.16)은 15일 뒤라 아직 아니다
    expect(soon.map((a) => a.name)).toEqual(['다전공 신청, 다전공 변경 신청', '휴·복학 신청']);
    const many = Array.from({ length: 5 }, (_, i) => ({ ...soon[0], id: String(i), end: `2027-02-0${5 - i}` }));
    expect(soonAlerts(many).map((a) => a.end)).toEqual(['2027-02-01', '2027-02-02', '2027-02-03']);
    expect(soonAlerts(alertsFor(cal, p, '2026-12-18')).map((a) => a.kind)).not.toContain('seasonal');
  });
});

describe('화면 값', () => {
  it.runIf(sameData)('곧 마감 카드: 일정 이름, 기간, 남은 날, 내 경우(트랙 바꾸면? 화면)', () => {
    const vm = buildCalendarViewModel({ student: kim, cur, cal, today: '2027-01-11' });
    expect(vm.soon).toHaveLength(1);
    expect(vm.soon[0]).toMatchObject({ title: '트랙변경 신청', period: '2027.1.18~1.22', left: '시작까지 7일', mine: { to: 'change', cta: '트랙 바꾸면?' } });
    expect(vm.soon[0].source).toBe('https://www.hansung.ac.kr/hansung/6213/subview.do');
    expect(vm.source).toBe('https://www.hansung.ac.kr/hansung/6096/subview.do');
    expect(vm.basis).toContain('2027.2.26까지');
  });

  it('수강신청의 내 경우는 그 학기 로드맵 과목 목록', () => {
    const rm = roadmapFor(kim, [{ term: 7, items: [{ kind: 'course', code: 'R01F001', area: 'primary', status: 'planned' }] }]);
    const vm = buildCalendarViewModel({ student: kim, cur, cal, today: '2027-02-10', roadmap: rm });
    const reg = vm.items.find((i) => i.kind === 'registration')!;
    expect(reg.title).toBe('4학년 수강신청');
    expect(reg.mine.courses).toEqual([cur.catalog.get('R01F001')!.name]);
    expect(reg.mine.text).toBe(`로드맵에 넣은 과목: ${cur.catalog.get('R01F001')!.name}`);
    const empty = buildCalendarViewModel({ student: kim, cur, cal, today: '2027-02-10', roadmap: roadmapFor(kim, []) });
    expect(empty.items.find((i) => i.kind === 'registration')!.mine.text).toBe('그 학기 로드맵이 비어 있어요. 먼저 들을 과목을 골라요');
  });

  it('학과 소속이면 "다전공 신청·변경", 휴·복학은 상담 길찾기 휴학 주제로', () => {
    const vm = buildCalendarViewModel({ student: park, cur, cal, today: '2027-01-30' });
    expect(vm.items.find((i) => i.kind === 'extra-unit')!.title).toBe('다전공 신청·변경');
    expect(vm.items.find((i) => i.kind === 'leave-return')!.mine).toMatchObject({ to: 'consult', topic: 'leave' });
  });
});

describe('캘린더 파일(.ics)', () => {
  it('하루 종일 일정: DTEND는 끝 날 다음 날, 만든 시각은 인자', () => {
    const text = buildIcs([{ uid: 'a@hdh', start: '2027-01-18', end: '2027-01-22', summary: '트랙변경 신청' }], { name: '테스트', stamp: '2026-11-27' });
    expect(text).toContain('DTSTART;VALUE=DATE:20270118\r\n');
    expect(text).toContain('DTEND;VALUE=DATE:20270123\r\n');
    expect(text).toContain('DTSTAMP:20261127T000000Z\r\n');
    expect(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(nextDay('2026-12-31')).toBe('2027-01-01');
    expect(nextDay('2028-02-28')).toBe('2028-02-29');
  });

  it('특수 글자를 바꾸고 75바이트마다 줄을 접는다(한글을 반으로 자르지 않는다)', () => {
    expect(escapeText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
    const long = `SUMMARY:${'가'.repeat(40)}`;
    const folded = foldLine(long);
    const parts = folded.split('\r\n ');
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join('')).toBe(long);
    for (const p of parts) expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
  });

  it('고른 학사일정과 상담 뒤 할 일의 마감을 함께 넣는다. 같은 입력이면 같은 파일', () => {
    const todo: ConsultTodo = { noteId: 'n1', decisionId: 'd1', text: '빅데이터트랙 전공기초 듣기', due: '2027-02-16', daysLeft: 81, link: { kind: 'roadmap' }, placed: false };
    const vm = buildCalendarViewModel({ student: kim, cur, cal, today: '2026-11-27', consultTodos: [todo] });
    const ids = new Set([vm.items.find((i) => i.kind === 'track-change')!.id, vm.consult[0].id]);
    const a = calendarFile(vm, ids, '2026-11-27');
    expect(a.count).toBe(2);
    expect(a.text).toContain('SUMMARY:[한성대] 트랙변경 신청');
    expect(a.text).toContain('SUMMARY:상담 뒤 할 일: 빅데이터트랙 전공기초 듣기');
    expect(a.text).toContain('바뀔 수 있어요(학교 학사일정 확인)');
    expect(a.text.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(calendarFile(vm, ids, '2026-11-27').text).toBe(a.text);
  });
});
