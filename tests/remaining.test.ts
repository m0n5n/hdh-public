// AO-4: 넣을 수 있는 과목이 모두 보이고(선택필수교양 영역마다), 트랙별 남은 과목이 빠짐없이 나오고, 대면 · 온라인 시간은 학교 시간표 표기 그대로다.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import periods from '../src/data/rules/class-periods.json';
import { classHours, parseClassroom } from '../scripts/timetable/classroom.mjs';
import { courseRows } from '../src/content/courseRows';
import { blankRoadmap, buildInitialRoadmap, cur } from '../src/features/demo/data';
import { STUDENTS, STUDENT_ORDER } from '../src/features/demo/state';
import { buildRemaining } from '../src/features/roadmap/remaining';
import { basisAssessment } from '../src/features/status/basis';
import { buildGapRows, groupPicks } from '../src/features/status/gapViewModel';
import { classHoursOf } from '../src/lib/curriculum/class-hours';
import { selectBundle } from '../src/lib/curriculum/load';
import { hasPassed, passedCodes } from '../src/lib/engine/evaluate';
import { checkRoadmap, inProgressOf, placeRemaining, remainingMajors, remainingTerms, requirementGaps, withCombination } from '../src/lib/roadmap';

const NOW = { year: 2026, semester: 2 } as const;
const hoursOf = (raw: string) => {
  const i = parseClassroom(periods, raw);
  return [classHours(i.meetings), i.onlineHours];
};

describe('대면 · 온라인 시간', () => {
  it('교시를 학교 시간으로 센다(75분 = 1.5시간, 50분 = 1시간)', () => {
    expect(hoursOf('온라인강좌 1.5시간 / 탐구관307  목2M~3M')).toEqual([1.5, 1.5]);
    expect(hoursOf('상상관204 금5~7M')).toEqual([3, null]);
    expect(hoursOf('탐구관307 화10~12M')).toEqual([3, null]);
    expect(hoursOf('상상관503 수7~8M')).toEqual([2, null]);
  });
  it('자료의 값이 원자료와 같다: Business English는 온라인 1.5시간 + 목 75분', () => {
    expect(classHoursOf('P010138')).toEqual({ face: 1.5, online: 1.5, varies: false });
    expect(courseRows.hours(classHoursOf('P010138'))).toBe('대면 1.5시간 · 온라인 1.5시간');
    expect(classHoursOf('없는코드')).toBeNull();
    expect(readFileSync('src/data/timetable/hours.json', 'utf8').length).toBeLessThan(40_000);
  });
  it('한쪽뿐이면 그쪽만, 시간이 적혀 있지 않은 온라인 수업은 시간을 지어내지 않는다', () => {
    expect(courseRows.hours({ face: 3, online: 0, varies: false })).toBe('대면 3시간');
    expect(courseRows.hours({ face: 0, online: 3, varies: true })).toBe('온라인 3시간(분반마다 달라요)');
    expect(courseRows.hours({ face: 0, online: null, varies: false })).toBe('온라인 100%');
  });
});

describe('과목 고르기: 펼치면 넣을 수 있는 과목이 모두', () => {
  it('이새로이 선택필수교양: 세 과목이 아니라 못 채운 네 영역의 과목 전부', () => {
    const s = STUDENTS.lee;
    const roadmap = buildInitialRoadmap('lee', s);
    const b = basisAssessment(s, roadmap, cur, null, NOW);
    const input = { student: s, roadmap, cur, report: b.assessment.report, attending: !!b.basis.current };
    const rows = (allFor?: string) => buildGapRows(requirementGaps({ ...input, allFor }), s, roadmap, cur, 0);
    const few = rows().find((r) => r.id === 'liberal:areas')!;
    const all = rows('liberal:areas').find((r) => r.id === 'liberal:areas')!;
    expect(few.picks).toHaveLength(3);
    expect(all.picks.length).toBeGreaterThan(100);
    // 처음 세 과목은 그대로 앞에 있고, 다른 줄은 바뀌지 않는다
    expect(all.picks.slice(0, 3)).toEqual(few.picks);
    expect(rows('liberal:areas').filter((r) => r.id !== 'liberal:areas')).toEqual(rows().filter((r) => r.id !== 'liberal:areas'));
    const groups = groupPicks(all.picks);
    expect(groups.map((g) => g.name)).toEqual(['사회과학', '자연과학 및 정보기술', '예술과 체육', '융합교양']);
    expect(groups.reduce((n, g) => n + g.picks.length, 0)).toBe(all.picks.length);
    for (const g of groups) for (const p of g.picks) expect(cur.catalog.get(p.pick.code)?.liberalArea).toBe(g.name);
  });
});

describe('트랙별 남은 과목', () => {
  it.each(STUDENT_ORDER)('%s: 과목표에서 마친 과목과 듣는 중인 과목만 빠진다', (id) => {
    const s = STUDENTS[id];
    const roadmap = buildInitialRoadmap(id, s);
    const units = remainingMajors(s, roadmap, cur, checkRoadmap(s, roadmap, cur));
    const c = withCombination(s, roadmap);
    const passed = passedCodes(cur, c);
    const taking = new Set(inProgressOf(s, roadmap).map((x) => x.code));
    const bundle = selectBundle(cur, c);
    expect(units.slice(0, bundle.slots.length).map((u) => u.unitId)).toEqual(bundle.slots.map((x) => x.unit.id));
    bundle.slots.forEach((slot, i) => {
      const want = slot.version.courses.filter((x) => cur.catalog.has(x.code) && !hasPassed(cur, passed, x.code) && !taking.has(x.code)).map((x) => x.code);
      const got = units[i].groups.flatMap((g) => g.courses.map((x) => x.code));
      for (const code of got) expect(want).toContain(code);
      // 수강 중 과목의 대체 과목까지 빠질 수 있어 개수는 같거나 적다
      expect(want.length - got.length).toBeLessThanOrEqual(taking.size);
    });
  });

  it.each(['lee', 'kim', 'song', 'park', 'oh'] as const)('%s: 넣을 수 있다고 한 학기에 넣으면 새 오류가 없다(다 짠 로드맵 · 빈 로드맵)', (id) => {
    const s = STUDENTS[id];
    const full = buildInitialRoadmap(id, s);
    let tried = 0;
    for (const roadmap of [full, blankRoadmap(s, full)]) {
      const check = checkRoadmap(s, roadmap, cur);
      const hard = (r: typeof check) => r.problems.filter((p) => p.kind === 'over-credit-cap' || p.kind === 'not-offered' || p.kind === 'prerequisite' || p.kind === 'duplicate').length;
      for (const u of buildRemaining(s, roadmap, cur, check))
        for (const row of u.groups.flatMap((g) => g.rows).filter((r) => !r.planned).slice(0, 12)) {
          const to = remainingTerms({ student: s, roadmap, cur, check }, row)[0];
          if (!to) continue;
          tried++;
          const next = placeRemaining(roadmap, row, to.term, cur);
          expect(next.terms.find((t) => t.term === to.term)?.items.some((i) => i.kind === 'course' && i.code === row.code), row.name).toBe(true);
          expect(hard(checkRoadmap(s, next, cur)), `${row.name} ${to.term}학기`).toBeLessThanOrEqual(hard(check));
        }
    }
    expect(tried).toBeGreaterThan(0);
  });
});
