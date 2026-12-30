// AF-1 휴대폰 성능: 가볍게 바꾼 자리가 전과 같은 값을 내는지.
import { describe, expect, it } from 'vitest';
import { schoolDate } from '../src/lib/calendar/today';
import { siteBasis } from '../src/features/demo/siteBasis.server';
import { DEFAULT_STUDENT } from '../src/features/demo/defaults';
import { loadCurriculum } from '../src/lib/curriculum/load';
import { demoStudents } from '../src/lib/school/demo';
import { assess } from '../src/lib/engine';
import { isLitePath } from '../src/features/demo/LiteProvider';

const intlDate = (ms: number) => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
};

describe('한국 날짜(schoolDate) 빠른 길', () => {
  it('Intl로 센 날짜와 같다(자정 앞뒤, 해 바뀜, 윤년)', () => {
    const points = [Date.UTC(2026, 10, 27, 14, 59, 59, 999), Date.UTC(2026, 10, 27, 15), Date.UTC(2026, 11, 31, 14, 59), Date.UTC(2026, 11, 31, 15), Date.UTC(2028, 1, 28, 15), Date.UTC(1990, 5, 1, 3)];
    for (let ms = Date.UTC(2025, 0, 1); ms < Date.UTC(2028, 0, 1); ms += 37 * 60 * 60 * 1000 + 17 * 60 * 1000) points.push(ms);
    for (const ms of points) expect(schoolDate(ms)).toBe(intlDate(ms));
  });
  it('다른 시간대는 그대로 Intl로 센다', () => {
    expect(schoolDate(Date.UTC(2026, 10, 27, 20), 'America/Los_Angeles')).toBe('2026-11-27');
  });
});

describe('처음 방문자 화면의 기준 값(siteBasis)', () => {
  it('체험 상태가 로그인 전 기본 학생으로 세는 값과 같다', () => {
    const cur = loadCurriculum();
    const report = assess(demoStudents()[DEFAULT_STUDENT], cur).report;
    expect(siteBasis()).toEqual({
      // AL-1: 규칙 갱신일은 common.json이 아니라 자료 목록에서 가장 최근 확인일(자격증 시험 일정을 다시 확인한 12월 28일)
      updatedAt: '2026-12-30',
      mixedDates: true,
      fromYear: Math.min(...cur.commons.map((c) => c.years.from)),
      admissionYear: report.admissionYear,
      isDept: report.slots[0]?.unitKind === 'department',
    });
  });
});

describe('가벼운 상태로 그리는 주소', () => {
  it('첫 화면 · 서비스 소개 · 사용 가이드만', () => {
    expect(['/', '/about', '/guide', '/about/'].map(isLitePath)).toEqual([true, true, true, true]);
    expect(['/roadmap', '/status', '/consult', '/help', '/sources'].map(isLitePath)).toEqual([false, false, false, false, false]);
  });
});
