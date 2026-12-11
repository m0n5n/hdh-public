// 로드맵 과목 집어 올리기(D-013 L-2): 끄는 동안 학기 칸에 보이는 표시(놓을 수 있음·한도 넘음·지난 학기·지금 칸).
// 한도는 점검 결과(lib/roadmap checkRoadmap → buildRoadmapViewModel의 bar)를 그대로 쓰고, 화면은 그 표시만 그린다.
import { describe, expect, it } from 'vitest';
import { checkRoadmap } from '../src/lib/roadmap';
import { buildRoadmapViewModel, capCreditsOf, dropHints } from '../src/features/roadmap/viewModel';
import { cur, kim, roadmapFor } from './fixtures';

describe('로드맵 과목을 끌 때 학기 칸 표시', () => {
  const current = kim.completedTerms + 1;
  const roadmap = roadmapFor(kim, [
    {
      term: current,
      items: [
        { kind: 'course', code: 'R013009', area: 'primary', status: 'planned' },
        { kind: 'credits', area: 'primary', category: '전공선택', credits: 15 },
      ],
    },
    { term: current + 1, items: [{ kind: 'course', code: 'R01F004', area: 'secondary', status: 'planned' }] },
  ]);
  const vm = buildRoadmapViewModel(checkRoadmap(kim, roadmap, cur), roadmap, cur);
  const terms = [current - 1, current, current + 1, current + 2];

  it('한도에 들어가는 학점: 과목은 과목 학점, 과목 미정은 그 학점, 교과 밖 항목은 0', () => {
    expect(capCreditsOf({ kind: 'course', code: 'R01F004', area: 'secondary', status: 'planned' }, cur)).toBe(cur.catalog.get('R01F004')!.credits);
    expect(capCreditsOf({ kind: 'credits', area: 'primary', category: '전공선택', credits: 6 }, cur)).toBe(6);
    expect(capCreditsOf({ kind: 'activity', name: '비교과', points: 20, status: 'planned' } as never, cur)).toBe(0);
  });

  it('지난 학기는 past, 지금 있는 칸은 same, 한도를 넘는 칸은 over, 나머지는 ok', () => {
    const credits = cur.catalog.get('R01F004')!.credits;
    const now = vm.terms.find((t) => t.term === current)!.bar;
    // 지금 학기는 이미 한도 가까이 찼다(점검 결과의 숫자 그대로)
    expect(now.inCap + credits).toBeGreaterThan(now.cap);
    expect(dropHints(vm, terms, current, current + 1, credits)).toEqual({ [current - 1]: 'past', [current]: 'over', [current + 1]: 'same', [current + 2]: 'ok' });
  });

  it('학점이 없는 항목(비교과 등)은 한도와 상관없이 ok', () => {
    expect(dropHints(vm, terms, current, current + 1, 0)).toEqual({ [current - 1]: 'past', [current]: 'ok', [current + 1]: 'same', [current + 2]: 'ok' });
  });

  it('같은 입력에는 같은 표시', () => {
    expect(dropHints(vm, terms, current, current, 3)).toEqual(dropHints(vm, terms, current, current, 3));
  });
});
