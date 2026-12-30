// 처음부터 다니는 4년 계획의 과목 순서(D-058): 703짝을 모두 돌려 먼저 들을 과목이 앞에 있는지, 이수 학년보다 이른 과목이 몇 개인지 본다.
import { describe, expect, it } from 'vitest';
import { courseYearOf, gradeOfTerm } from '../src/lib/curriculum/course-year';
import { loadTrackCareers } from '../src/lib/career/trackCareers';
import { loadDirectory } from '../src/lib/curriculum/directory';
import { loadCurriculum } from '../src/lib/curriculum/load';
import { freshPairPlan, pairUnits } from '../src/lib/pairs';
import { namedInSyllabus } from '../src/lib/roadmap/terms';
import { freshPairStudent } from '../src/features/explore/pairs';

const cur = loadCurriculum();
const dir = loadDirectory();
const placeOf = (id: string) => dir.byUnit.get(id);
const units = pairUnits(cur, loadTrackCareers(), (id) => placeOf(id)?.college ?? null).filter((u) => !u.needsCheck);
const nameOf = (code: string) => cur.catalog.get(code)!.name;

function audit(a: string, b: string) {
  const at = new Map<string, number>();
  for (const t of freshPairPlan(freshPairStudent(a, b, 2026, placeOf), cur).terms) for (const i of t.items) if (i.code) at.set(i.code, t.term);
  const codes = [...at.keys()];
  const late = codes.flatMap((c) => namedInSyllabus(cur, c, codes).filter((r) => at.get(r)! >= at.get(c)!).map((r) => `${nameOf(c)}(${at.get(c)}) ≤ ${nameOf(r)}(${at.get(r)})`));
  const early = codes.filter((c) => (courseYearOf(c) ?? 0) > gradeOfTerm(at.get(c)!)).map((c) => `${nameOf(c)}(${at.get(c)}, ${courseYearOf(c)}학년)`);
  return { at, late, early };
}

describe('4년 계획의 과목 순서', () => {
  it('703짝: 수업계획서가 먼저 들으라고 한 과목은 늘 앞 학기에 있고, 2학년 과목이 1학년에 놓이는 일이 드물다', { timeout: 60_000 }, () => {
    const late: string[] = [];
    const freshman: string[] = [];
    let pairs = 0;
    for (let i = 0; i < units.length; i++)
      for (let j = i + 1; j < units.length; j++) {
        const key = `${units[i].name}+${units[j].name}`;
        const r = audit(units[i].id, units[j].id);
        pairs++;
        late.push(...r.late.map((x) => `${key}: ${x}`));
        if (r.early.some((x) => /\([12], /.test(x))) freshman.push(key);
      }
    expect(pairs).toBe(703);
    expect(late).toEqual([]);
    // 고치기 전 524짝. 남은 것은 그 학기 말고는 놓을 곳이 없는 경우다
    expect(freshman.length).toBeLessThanOrEqual(70);
  });
  it('비즈니스애널리틱스 + 빅데이터: 자료구조(2학년)는 컴퓨터프로그래밍(1학년) 뒤, 2학년부터', () => {
    const { at, early } = audit('track-sclscn-5338', 'track-bigdata');
    const term = (name: string) => [...at].find(([c]) => nameOf(c) === name)?.[1];
    expect(term('컴퓨터프로그래밍')).toBeLessThanOrEqual(2);
    if (term('자료구조')) expect(term('자료구조')).toBeGreaterThanOrEqual(3);
    expect(early.filter((x) => /\([1-4], /.test(x))).toEqual([]);
  });
});
