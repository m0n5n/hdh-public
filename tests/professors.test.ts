// 담당 교수와 주간 · 야간(결정 88). 규칙은 만든 자료로, 실제 파일은 모양만 본다(시험에 교수 이름을 적지 않는다).
import { describe, expect, it } from 'vitest';
import { teacherView } from '../src/features/roadmap/teachers';
import json from '../src/data/timetable/professors.json';
import { parseProfessors, sectionOpen, shiftOpen, teachersOf, type ProfessorFile } from '../src/lib/timetable/professors';
import { cur } from './fixtures';

const file: ProfessorFile = {
  checkedAt: '2026-12-30',
  courses: {
    BOTH: { 1: { y: 2027, s: [['d', 'A', '가'], ['n', 'N', '나']] } },
    DAY: { 1: { y: 2026, s: [['d', 'A', '가'], ['d', 'B', '가']] } },
    MIX: { 2: { y: 2026, s: [['b', '7', '']] } },
  },
};

describe('담당 교수', () => {
  it('학적을 고르면 그 분반의 교수만, 고르지 않으면 모두', () => {
    expect(teachersOf('BOTH', 1, 'day', file)?.names).toEqual(['가']);
    expect(teachersOf('BOTH', 1, 'night', file)?.names).toEqual(['나']);
    expect(teachersOf('BOTH', 1, undefined, file)?.names).toEqual(['가', '나']);
  });
  it('주간에만 열리면 야간 학생은 신청할 수 없고, 합반은 둘 다 된다. 시간표에 없으면 막지 않는다', () => {
    expect(teachersOf('DAY', 1, 'night', file)).toMatchObject({ open: false, shifts: ['day'] });
    expect(teachersOf('MIX', 2, 'night', file)).toMatchObject({ open: true, names: [] });
    expect(teachersOf('NONE', 1, 'day', file)).toBeNull();
    expect(shiftOpen('NONE', 1, 'day', file)).toBe(true);
  });
  it('실제 자료: 과목표에 있는 과목만, 융합보안학과 과목은 주간에만 열린다', () => {
    const f = parseProfessors(json);
    expect(Object.keys(f.courses).filter((c) => !cur.catalog.has(c))).toEqual([]);
    expect(shiftOpen('Y040006', 1, 'day', f)).toBe(true);
    expect(shiftOpen('Y040006', 1, 'night', f)).toBe(false);
    expect(teacherView('Y040006', 1, 'night', f)?.blocked).toContain('야간 학생은 신청할 수 없어요');
    expect(teacherView('R01F003', 1, 'night', f)?.blocked).toBeNull();
  });
  it('자료를 받기 전에는 이름을 비우고 과목을 막지 않는다', () => {
    expect(teacherView('Y040006', 1, 'night', null)).toBeNull();
    expect(shiftOpen('Y040006', 1, 'night', null)).toBe(true);
  });
  it('분반 이름: A는 주간, N은 야간, 숫자는 합반', () => {
    expect([sectionOpen('A', 'day'), sectionOpen('A', 'night'), sectionOpen('N', 'night'), sectionOpen('7', 'day'), sectionOpen('N', undefined)]).toEqual([true, false, true, true, true]);
  });
});
