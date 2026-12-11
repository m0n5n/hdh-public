// 숫자마다 "왜?"(M-4): 엔진이 함께 돌려준 설명용 기록(trace)이 계산 결과와 맞는지, 화면 설명(features/explain)의 숫자가 화면 숫자와 같은지.
// 계산 결과는 바꾸지 않는다(tests/engine.test.ts 기대값 그대로). 여기서는 기록과 결과가 서로 맞는지만 본다.
import { describe, expect, it } from 'vitest';
import { selectBundle } from '../src/lib/curriculum/load';
import { CATEGORIES } from '../src/lib/curriculum/schema';
import { assess, type Assessment } from '../src/lib/engine';
import { explainExtracurricular, explainGraduation, explainLiberalAreas, explainRemaining, explainSlot, explainTermCap, RULES } from '../src/features/explain/viewModel';
import { choi, cur, econ, han, kim, lee, park, withStudent, song } from './fixtures';

const students = { kim, park, lee, han, choi, song, econ };
const sumTo = (a: Assessment, pred: (x: Assessment['report']['trace']['entries'][number]) => boolean) => a.report.trace.entries.filter(pred).reduce((s, x) => s + x.credits, 0);

describe('엔진 설명용 기록(trace)', () => {
  for (const [name, s] of Object.entries(students)) {
    const a = assess(s, cur);
    const r = a.report;
    it(`${name}: 기록 합이 총 학점·영역 학점과 같다`, () => {
      expect(sumTo(a, () => true)).toBe(r.total.earned);
      expect(sumTo(a, (x) => x.to.area === 'liberal')).toBe(r.liberal.earned);
      expect(sumTo(a, (x) => x.to.area === 'free')).toBe(r.free.earned);
      r.slots.forEach((slot, i) => {
        expect(sumTo(a, (x) => x.to.area === 'slot' && x.to.index === i)).toBe(slot.earned);
        for (const c of CATEGORIES) expect(sumTo(a, (x) => x.to.area === 'slot' && x.to.index === i && x.to.category === c)).toBe(slot.byCategory[c].earned);
      });
    });
    it(`${name}: 남은 학점 단계가 결과와 같다`, () => {
      const t = r.trace.remaining;
      expect(t.credits).toBe(r.remaining.credits);
      expect(t.majorGap).toBe(r.remaining.majorCredits);
      expect(t.totalEarned).toBe(r.total.earned);
      expect(Math.max(t.totalGap, t.areasGap)).toBe(r.remaining.credits);
      expect(t.areasGap).toBe(t.majorGap + t.liberalGap + t.freeGap);
      expect(t.major.reduce((sum, m) => sum + m.remaining, 0)).toBe(t.majorGap);
      r.trace.slots.forEach((x, i) => expect(x.remaining).toBe(r.slots[i].remaining));
    });
    it(`${name}: 졸업 시기 단계가 결과와 같다`, () => {
      const g = a.graduation.trace;
      expect(g.termsNeeded).toBe(a.graduation.termsNeeded);
      expect(g.graduationTerm).toBe(a.graduation.graduationTerm);
      expect(g.byCredits).toBe(Math.ceil(r.remaining.credits / g.termCreditCap));
      expect(g.termsNeeded).toBe(Math.max(g.byCredits, g.byPoints));
      expect(g.finishTerm + g.heldToNormal).toBe(g.graduationTerm);
      expect(g.termCreditCap).toBe(selectBundle(cur, s).common.termCreditCap);
    });
  }

  it('F 받은 과목은 넣지 않은 기록(skipped)으로 남는다', () => {
    const failed = withStudent(kim, { extraRecords: [{ code: 'R013009', term: '2025-2', grade: 'F' }] });
    const a = assess(failed, cur);
    expect(a.report.trace.skipped).toContainEqual({ code: 'R013009', term: '2025-2', reason: 'failed' });
    expect(sumTo(a, () => true)).toBe(a.report.total.earned);
  });
});

describe('"왜?" 화면 설명', () => {
  for (const [name, s] of Object.entries(students)) {
    const a = assess(s, cur);
    it(`${name}: 설명하는 숫자가 화면 숫자와 같고 기록 합이 맞다`, () => {
      const rem = explainRemaining(a, cur);
      expect(rem.value).toBe(a.report.remaining.credits);
      expect(rem.result).toContain(String(a.report.remaining.credits));
      expect(rem.recordsTotal).toBe(a.report.total.earned);
      expect(rem.steps[0].rule).toEqual(RULES.total);
      a.report.slots.forEach((slot, i) => {
        const v = explainSlot(a, cur, i);
        expect(v.value).toBe(slot.earned);
        expect(v.recordsTotal).toBe(slot.earned);
        expect(v.result).toBe(`${slot.earned} / ${slot.required}학점`);
        expect(v.steps.every((x) => !x.rule || x.rule.url.startsWith('https://'))).toBe(true);
      });
      const g = explainGraduation(a);
      expect(g.value).toBe(a.graduation.label);
      expect(g.steps.some((x) => x.text.includes(a.graduation.label))).toBe(true);
      const ex = explainExtracurricular(a);
      expect(ex.value).toBe(a.report.extracurricular.earned);
      expect(ex.steps[0].text).toContain(`${a.report.extracurricular.remaining}점`);
      const cap = explainTermCap(a, selectBundle(cur, s).common);
      expect(cap.value).toBe(a.graduation.trace.termCreditCap);
      const areas = explainLiberalAreas(a);
      const d = a.report.liberalDetail?.distribution;
      if (d) expect(areas?.value).toBe(d.doneAreas);
      else expect(areas).toBeNull();
    });
  }

  it('김상상: 남은 학점 45 = 총 학점 기준(130 − 85)', () => {
    const v = explainRemaining(assess(kim, cur), cur);
    expect(v.value).toBe(45);
    expect(v.steps[0].text).toBe('졸업 학점 130학점 − 지금까지 85학점 = 45학점 모자라요');
    expect(v.steps.at(-1)?.text).toContain('45학점');
  });

  it('트랙을 바꿔 일반선택으로 넘어간 과목은 기록에 그 사실을 적는다', () => {
    const moved = assess({ ...han, slots: { ...han.slots } }, cur);
    const v = explainRemaining(moved, cur);
    const converted = moved.report.trace.entries.filter((x) => x.to.area === 'free' && x.to.reason === 'converted').length;
    expect(v.records.filter((x) => x.sub.includes('바뀐 트랙')).length).toBe(converted);
  });
});
