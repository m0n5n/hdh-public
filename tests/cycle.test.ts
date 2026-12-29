// 학기 사이클(M-2): 학사일정으로 시기 정하기(경계 날짜)와 시기별 체크리스트·체크 저장.
import { describe, expect, it } from 'vitest';
import { checklistFor, checklistProgress, cycleNow, cycleWindows, loadCalendar, loadChecklist, toggleCheck, type Calendar } from '../src/lib/calendar';
import { DESTINATIONS } from '../src/features/demo/screens';
import { ko } from '../src/content/ko';
import { sameData } from './baseline';

const cal = loadCalendar();
const items = loadChecklist();
const phaseOf = (d: string) => {
  const n = cycleNow(cal, d);
  return n.known ? `${n.termKey} ${n.phase}` : 'unknown';
};

describe('학기 사이클 시기 판정(2026~2027 학사일정)', () => {
  it('2026-2학기: 수강신청 준비는 4학년 수강신청(8.18) 2주 전 8.4부터 정정(2차) 끝 9.4까지', () => {
    expect(phaseOf('2026-08-03')).toBe('2026-1 break');
    expect(phaseOf('2026-08-04')).toBe('2026-2 registration');
    expect(phaseOf('2026-09-04')).toBe('2026-2 registration');
    expect(phaseOf('2026-09-05')).toBe('2026-2 in-term');
  });

  it('학기 중은 기말고사 전날까지, 기말고사·보강 주(12.7) 첫날부터 학기 마무리', () => {
    expect(phaseOf('2026-11-27')).toBe('2026-2 in-term');
    expect(phaseOf('2026-12-06')).toBe('2026-2 in-term');
    expect(phaseOf('2026-12-07')).toBe('2026-2 wrap-up');
  });

  it('학기 마무리는 방학 시작(12.21) 뒤 2주(1.3)까지, 그다음은 방학·계절학기', () => {
    expect(phaseOf('2027-01-03')).toBe('2026-2 wrap-up');
    expect(phaseOf('2027-01-04')).toBe('2026-2 break');
    expect(phaseOf('2027-02-01')).toBe('2026-2 break');
  });

  it.runIf(sameData)('2027-1학기 수강신청 준비는 2.2부터. 정정(2차)이 아직 학사일정에 없어 끝 날은 학사일정의 마지막 날', () => {
    const n = cycleNow(cal, '2027-02-02');
    expect(n).toMatchObject({ known: true, phase: 'registration', termKey: '2027-1', start: '2027-02-02', end: '2027-02-26' });
  });

  it('1학기: 준비 1.27~3.9, 학기 중 3.10~6.8, 마무리 6.9~7.6(여름방학 6.23 + 2주), 방학 7.7~8.3', () => {
    const w = cycleWindows(cal).filter((x) => x.termKey === '2026-1');
    expect(w.map((x) => [x.phase, x.start, x.end])).toEqual([
      ['registration', '2026-01-27', '2026-03-09'],
      ['in-term', '2026-03-10', '2026-06-08'],
      ['wrap-up', '2026-06-09', '2026-07-06'],
      ['break', '2026-07-07', '2026-08-03'],
    ]);
  });

  it.runIf(sameData)('학사일정이 다루지 않는 날은 모른다고 한다', () => {
    expect(cycleNow(cal, '2026-01-10')).toEqual({ known: false, phase: null, termKey: null });
    expect(cycleNow(cal, '2027-03-15').known).toBe(false);
  });

  it('남은 날은 그 시기 끝 날까지(끝 날이면 0)', () => {
    expect(cycleNow(cal, '2026-12-06')).toMatchObject({ daysLeft: 0 });
    expect(cycleNow(cal, '2026-11-27')).toMatchObject({ daysLeft: 9 });
  });

  it('구간이 겹치거나 비지 않는다(첫 준비부터 마지막 방학까지 이어진다)', () => {
    const w = cycleWindows(cal);
    for (let i = 1; i < w.length; i++) {
      const prev = new Date(`${w[i - 1].end}T00:00:00Z`);
      prev.setUTCDate(prev.getUTCDate() + 1);
      expect(w[i].start).toBe(prev.toISOString().slice(0, 10));
    }
  });
});

describe('체크리스트', () => {
  it('항목마다 연결 화면이 있는 화면이고, 문구가 ko.ts에 있다', () => {
    for (const i of items) {
      expect(DESTINATIONS as readonly string[]).toContain(i.screen);
      expect(ko.cycle.items[i.id], i.id).toBeTruthy();
    }
  });

  it('수강신청 준비: 꼭 넣을 과목·수업 스타일·수강신청 날짜·학점 한도. 날짜는 그 시기 안의 수강신청', () => {
    const n = cycleNow(cal, '2026-08-10');
    if (!n.known) throw new Error('known');
    const list = checklistFor(items, cal, n, []);
    expect(list.map((e) => e.id)).toEqual(['must-courses', 'style-conflict', 'registration-dates', 'credit-limit']);
    expect(list.find((e) => e.id === 'registration-dates')?.event).toMatchObject({ start: '2026-08-18' });
  });

  it('학기 중: 트랙변경·다전공 신청 기간(트랙선택 11.2~11.20)이 있으면 그 항목을 보인다. 지난 중간고사보다 다가올 기말고사를 붙인다', () => {
    const n = cycleNow(cal, '2026-11-27');
    if (!n.known) throw new Error('known');
    const list = checklistFor(items, cal, n, ['drop-deadline'], '2026-11-27');
    expect(list.map((e) => e.id)).toEqual(['drop-deadline', 'exam-dates', 'recruiting', 'change-apply']);
    expect(list.find((e) => e.id === 'exam-dates')?.event?.kind).toBe('final');
    // AC-1: 기간이 지났는데 체크하지 않은 항목(트랙선택 11.2~11.20)은 진행 수에서 뺀다. 지났어도 체크한 항목(수강 포기)은 한 것으로 센다
    expect(list.filter((e) => e.past).map((e) => e.id)).toEqual(['drop-deadline', 'change-apply']);
    expect(checklistProgress(list)).toEqual({ done: 1, total: 3, percent: 33 });
    // today를 주지 않으면 지남을 가리지 않는다(예전 셈 그대로)
    expect(checklistProgress(checklistFor(items, cal, n, ['drop-deadline']))).toEqual({ done: 1, total: 4, percent: 25 });
  });

  it('신청 기간이 없는 시기에는 change-period 항목이 빠진다', () => {
    const only: Calendar = { ...cal, events: cal.events.filter((e) => !['track-change', 'track-select', 'transfer', 'extra-unit'].includes(e.kind ?? '')) };
    const n = cycleNow(only, '2026-11-27');
    if (!n.known) throw new Error('known');
    expect(checklistFor(items, only, n, []).map((e) => e.id)).not.toContain('change-apply');
  });

  it('학기 마무리: 성적 입력·Wrapped·다음 학기 계획·상담 점검', () => {
    const n = cycleNow(cal, '2026-12-10');
    if (!n.known) throw new Error('known');
    expect(checklistFor(items, cal, n, []).map((e) => e.id)).toEqual(['grade-entry', 'wrapped', 'next-plan', 'consult-check']);
  });

  it('체크는 학기별로 저장한다(다른 학기 값은 그대로)', () => {
    let saved = toggleCheck({}, '2026-2', 'drop-deadline');
    saved = toggleCheck(saved, '2027-1', 'must-courses');
    expect(saved).toEqual({ '2026-2': ['drop-deadline'], '2027-1': ['must-courses'] });
    expect(toggleCheck(saved, '2026-2', 'drop-deadline')).toEqual({ '2026-2': [], '2027-1': ['must-courses'] });
  });
});
