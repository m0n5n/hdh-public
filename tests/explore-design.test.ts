// 전공 설계(/design) 화면 값(#75): 체험 학생 8명 모두에서 오류 없이 값이 나오는지.
import { describe, expect, it } from 'vitest';
import { buildDesign, designPartners } from '../src/features/explore/viewModel';
import { assess } from '../src/lib/engine';
import { demoStudents, DEMO_STUDENT_IDS } from '../src/lib/school';
import { cur } from './fixtures';

const STUDENTS = demoStudents();
const isDeptOf = (id: (typeof DEMO_STUDENT_IDS)[number]) => assess(STUDENTS[id], cur).report.slots[0]?.unitKind === 'department';

describe('전공 설계 화면 값', () => {
  it('#han(빅데이터트랙 학생): 트랙제라 계산하지 않고 안내문만(null). 전에는 기본 비교 대상 빅데이터트랙이 제1트랙과 같아 BundleError로 화면이 멈췄다', () => {
    expect(isDeptOf('han')).toBe(false);
    expect(buildDesign({ student: STUDENTS.han, cur, isDept: false })).toBeNull();
    // 이미 고른 전공은 함께 이수할 전공 후보에서 빠진다
    expect(designPartners(STUDENTS.han).map(([id]) => id)).not.toContain(STUDENTS.han.slots.primary);
  });

  it.each(DEMO_STUDENT_IDS.map((id) => [id]))('#%s: 화면이 쓰는 값이 오류 없이 나온다(학과 소속이면 세 방식, 아니면 null)', (id) => {
    const s = STUDENTS[id];
    const view = buildDesign({ student: s, cur, isDept: isDeptOf(id) });
    if (!isDeptOf(id)) return expect(view).toBeNull();
    expect(view!.options.map((o) => o.id)).toEqual(['deep', 'convergence-2', 'convergence-1']);
    for (const p of view!.partners) {
      for (const withMd of [false, true]) expect(buildDesign({ student: s, cur, isDept: true, partner: p[0], withMd })!.options.length, `${p[0]} ${withMd}`).toBe(3);
    }
  });

  it('학과 소속으로 잘못 넘겨도(트랙제 학생) 멈추지 않는다: 만들 수 없는 조합은 목록에서 빠진다', () => {
    for (const id of DEMO_STUDENT_IDS) expect(() => buildDesign({ student: STUDENTS[id], cur, isDept: true, partner: 'track-bigdata', withMd: true }), id).not.toThrow();
  });

  it('후보에 없는 전공을 고르면 첫 후보로 계산한다', () => {
    const id = DEMO_STUDENT_IDS.find(isDeptOf)!;
    const view = buildDesign({ student: STUDENTS[id], cur, isDept: true, partner: 'track-none' })!;
    expect(view.partner).toBe(view.partners[0][0]);
  });
});
