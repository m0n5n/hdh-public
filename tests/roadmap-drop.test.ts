// 로드맵 과목 집어 올리기(D-013 L-2): 끄는 동안 학기 칸에 보이는 표시(놓을 수 있음·자리 바꾸기·못 놓음·지금 칸).
// AM-2: 표시를 화면의 dropHints 대신 lib/roadmap의 movePlan이 정한다. 같은 상황을 새 함수로 본다. 한도를 넘는 칸은 "넘어도 놓기"가 아니라
// 상대가 있으면 자리 바꾸기, 없으면 이유와 함께 못 놓는 칸이다(시안의 규칙).
import { describe, expect, it } from 'vitest';
import { capCredits, checkRoadmap, movePlan } from '../src/lib/roadmap';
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
  const check = checkRoadmap(kim, roadmap, cur);
  const context = { student: kim, roadmap, cur, check };

  it('한도에 들어가는 학점: 과목은 과목 학점, 과목 미정은 그 학점, 교과 밖 항목은 0', () => {
    expect(capCredits({ kind: 'course', code: 'R01F004', area: 'secondary', status: 'planned' }, cur)).toBe(cur.catalog.get('R01F004')!.credits);
    expect(capCredits({ kind: 'credits', area: 'primary', category: '전공선택', credits: 6 }, cur)).toBe(6);
    expect(capCredits({ kind: 'activity', name: '비교과', points: 20, status: 'planned' } as never, cur)).toBe(0);
  });

  it('지난 학기는 고를 수 없고, 지금 있는 칸은 same, 한도를 넘는 칸은 그냥 놓지 못한다, 나머지는 ok', () => {
    const credits = cur.catalog.get('R01F004')!.credits;
    const now = check.terms.find((t) => t.term === current)!;
    // 지금 학기는 이미 한도 가까이 찼다(점검 결과의 숫자 그대로)
    expect(now.credits + credits).toBeGreaterThan(now.creditCap);
    const { options } = movePlan(context, current + 1, 0);
    expect(options.some((o) => o.term < current)).toBe(false);
    const at = (term: number) => options.find((o) => o.term === term)!;
    expect(at(current).state).not.toBe('ok');
    expect(at(current + 1).state).toBe('same');
  });

  it('학점이 없는 항목(비교과 등)은 한도와 상관없이 ok', () => {
    const activity = { ...roadmap, terms: roadmap.terms.map((t) => (t.term === current + 1 ? { ...t, items: [...t.items, { kind: 'activity', name: '비교과', points: 20, status: 'planned' } as const] } : t)) };
    const { options } = movePlan({ ...context, roadmap: activity, check: checkRoadmap(kim, activity, cur) }, current + 1, 1);
    expect(options.filter((o) => o.term !== current + 1).every((o) => o.state === 'ok')).toBe(true);
  });

  it('같은 입력에는 같은 표시', () => {
    expect(movePlan(context, current, 0)).toEqual(movePlan(context, current, 0));
  });
});
