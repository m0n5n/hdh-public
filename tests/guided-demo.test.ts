import { describe, expect, it } from 'vitest';
import { guidedDemoView } from '../src/features/guided-demo/viewModel';

describe('대표 학생 수강 계획 체험', () => {
  it('공식 분반으로 겹침 없는 두 안을 만들고 서로 다른 졸업요건 결과를 보여 준다', () => {
    const view = guidedDemoView();
    expect(view).not.toBeNull();
    const { before, plans, term } = view!;
    expect(plans.map((plan) => plan.id)).toEqual(['full', 'light']);
    const [full, light] = plans;
    expect(full.summary.credits).toBeGreaterThan(light.summary.credits);
    expect(full.after.remaining).toBeLessThan(light.after.remaining);
    for (const plan of plans) {
      expect(plan.summary.over).toBe(0);
      expect(plan.summary.conflicts).toBe(0);
      expect(plan.summary.unplaced).toBe(0);
      expect(plan.after.remaining).toBeLessThan(before.remaining);
      const applied = plan.roadmap.terms.find((item) => item.term === term.term);
      expect(applied?.items.map((item) => item.kind === 'course' && item.code)).toEqual(plan.courses.map((course) => course.code));
    }
  });
});
