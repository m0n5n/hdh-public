// D-087 로드맵 옆 시간표: 시간표 짜 보기의 추천 미리보기와 같은 답이고, 과목이 빠짐없이 놓이거나 까닭과 함께 남는다.
import { describe, expect, it } from 'vitest';
import { buildInitialRoadmap, cur } from '../src/features/demo/data';
import { STUDENTS, STUDENT_ORDER } from '../src/features/demo/state';
import { limitOf, previewView, timetableCards } from '../src/features/timetable/viewModel';
import { buildWeek } from '../src/features/timetable/weekView';
import { calendarOf, checkRoadmap } from '../src/lib/roadmap';
import { conflictsOf, timetableData, type PlanEntry } from '../src/lib/timetable';

const setup = (id: (typeof STUDENT_ORDER)[number]) => {
  const student = STUDENTS[id];
  const roadmap = buildInitialRoadmap(id, student);
  const term = student.completedTerms + 1;
  const base = { roadmap, term, cur, data: timetableData(calendarOf(student, term).semester), path: null, goalCodes: [] };
  return { base, limit: limitOf(checkRoadmap(student, roadmap, cur), term) };
};

describe('학기 옆 시간표', () => {
  it.each(STUDENT_ORDER)('%s: 시간표 짜 보기의 미리보기와 같고 겹치지 않는다', (id) => {
    const { base, limit } = setup(id);
    const cards = timetableCards({ ...base, extra: [], entries: [] });
    const preview = previewView([{ id: 'A', entries: [] }], cards, limit)?.entries ?? [];
    const week = buildWeek({ ...base, saved: [], limit });
    expect(week.blocks.map((b) => [b.code, b.day, b.start])).toEqual(preview.flatMap((e) => e.meetings.map((m) => [e.code, m.day, m.start])));
    expect(conflictsOf(preview)).toEqual([]);
    expect([...week.lines, ...week.left].map((x) => x.code).sort()).toEqual(cards.map((c) => c.code).sort());
  });

  it('학생이 놓아 둔 시간은 그대로 쓰고, 로드맵에서 뺀 과목은 그리지 않는다', () => {
    const { base, limit } = setup(STUDENT_ORDER.find((id) => buildWeek({ ...setup(id).base, saved: [], limit: 18 }).lines.length > 0)!);
    const code = buildWeek({ ...base, saved: [], limit }).lines[0].code;
    const mine: PlanEntry[] = [
      { code, credits: 3, sectionId: null, meetings: [{ day: 5, start: 600, end: 675 }] },
      { code: 'V-gone', credits: 3, sectionId: null, meetings: [{ day: 0, start: 600, end: 675 }] },
    ];
    const week = buildWeek({ ...base, saved: mine, limit });
    expect(week.blocks.filter((b) => b.code === code)).toMatchObject([{ day: 5, start: 600 }]);
    expect(week.days).toContain(5);
    expect(week.blocks.some((b) => b.code === 'V-gone')).toBe(false);
  });
});
