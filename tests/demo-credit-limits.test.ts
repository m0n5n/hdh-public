// AK-2 체험 학생 학기 학점이 학점 한도 규칙(lib/roadmap/check.ts termCreditLimit)에 맞는지: 첫 화면 복도 · 로드맵이 보이는 처음 로드맵에 한도 넘는 학기가 없어야 한다.
import { describe, expect, it } from 'vitest';
import { buildInitialRoadmap, cur } from '../src/features/demo/data';
import { STUDENT_ORDER } from '../src/features/demo/appContext';
import { checkRoadmap } from '../src/lib/roadmap';
import { demoStudents } from '../src/lib/school';

const STUDENTS = demoStudents();

describe('체험 학생의 처음 로드맵은 학기 학점 한도 안', () => {
  for (const id of STUDENT_ORDER)
    for (const today of ['2026-12-21', '2026-07-15'])
      it(`#${id} (${today})`, () => {
        const s = STUDENTS[id];
        const check = checkRoadmap(s, buildInitialRoadmap(id, s, undefined, today), cur);
        const over = check.problems.filter((i) => i.kind === 'over-credit-cap' && i.term > s.completedTerms);
        expect(over).toEqual([]);
      });
});
