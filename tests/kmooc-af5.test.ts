// AF-5(2026-12-04): K-MOOC 학점 반영. 원문은 학교 K-MOOC 학점인정 안내(hansung/6241, 2026.11.17 수정).
// 이수 시간 → 학점(1 = 375분 · 15시간, 2 = 750분 · 30시간, 3 = 1,125분 · 45시간), 진행 단계별로 세는 기준, 한도를 넘는 학점은 세지 않음,
// 수강신청 18/21학점 밖, 평점 밖(P/F), 초과학기 불가. 송바름(song)의 데이터 시각화 기초(K-MOOC)가 0학점 · 심의 전으로만 보이던 문제를 다시 보지 않게 한다.
import { describe, expect, it } from 'vitest';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { basisAssessment } from '../src/features/status/basis';
import { assess } from '../src/lib/engine';
import { checkRoadmap, kmoocCountsIn, kmoocDeadlineOn, kmoocEstimate, kmoocStepOf, kmoocTodos, newKmoocItem, withRecognizedKmooc, type KmoocStep, type PlanItem, type Roadmap } from '../src/lib/roadmap';
import { demoStudents } from '../src/lib/school';
import { cur } from './fixtures';

const song = demoStudents().song;
const base = buildInitialRoadmap('song', song);
const NOW = song.completedTerms + 1;
const AI = 'custom-kmooc-data-viz';

/** 송바름 로드맵의 데이터 시각화 기초 칸을 바꾼 로드맵 */
const withAi = (patch: Partial<Extract<PlanItem, { kind: 'custom' }>>): Roadmap => ({
  ...base,
  terms: base.terms.map((t) => ({ ...t, items: t.items.map((i) => (i.kind === 'custom' && i.id === AI ? { ...i, ...patch } : i)) })),
});
const withoutAi: Roadmap = { ...base, terms: base.terms.map((t) => ({ ...t, items: t.items.filter((i) => !(i.kind === 'custom' && i.id === AI)) })) };
const earned = (r: Roadmap, mode: 'now' | 'current' | 'plan') => basisAssessment(song, r, cur, mode).assessment.report.total.earned;

describe('이수 시간 → 예상 학점(6241 표)', () => {
  const est = (videoMinutes?: number, studyHours?: number) => kmoocEstimate({ credits: 0, videoMinutes, studyHours });
  it('374분은 인정 기준 미달(0학점, 1분 모자람), 375분 1학점, 750분 2학점, 1,125분 3학점', () => {
    expect(est(374)).toEqual({ credits: 0, basis: 'below', short: { videoMinutes: 1 } });
    expect([est(375).credits, est(749).credits, est(750).credits, est(1125).credits, est(5000).credits]).toEqual([1, 1, 2, 3, 3]);
    expect(est(375).basis).toBe('time');
  });
  it('학습인정 시간도 같은 표(15 · 30 · 45시간), 둘 다 적으면 적은 쪽', () => {
    expect([est(undefined, 14).credits, est(undefined, 15).credits, est(undefined, 30).credits, est(undefined, 45).credits]).toEqual([0, 1, 2, 3]);
    expect(est(1125, 20).credits).toBe(1);
  });
  it('시간을 모르면 1학점으로 어림(default), 인정 학점을 적었으면 그 값', () => {
    expect(est()).toEqual({ credits: 1, basis: 'default' });
    expect(kmoocEstimate({ credits: 2 })).toEqual({ credits: 2, basis: 'entered' });
  });
  it('새 칸: 이수 시간을 칸에 남긴다(학점을 몰라도 시간이 있으면 정확)', () => {
    const item = newKmoocItem(base, 7, { name: 'AI 입문', studyHours: 31, inHouse: true });
    expect(item).toMatchObject({ credits: 2, studyHours: 31, inHouse: true, recognition: 'liberal', grade: 'P' });
  });
});

describe('#song 데이터 시각화 기초: 진행 단계별로 세는 기준', () => {
  it('단계를 적지 않은 칸은 상태로 어림: 수강 중 → taking', () => {
    const item = base.terms.find((t) => t.term === NOW)!.items.find((i) => i.kind === 'custom' && i.id === AI)!;
    expect(item.kind === 'custom' && kmoocStepOf(item)).toBe('taking');
  });
  it('표: 인정은 모든 기준, 이수증 · 심의 중은 이번 학기 포함 · 로드맵대로, 신청 · 수강 중은 로드맵대로만', () => {
    const table = (['applied', 'taking', 'certified', 'reviewing', 'recognized'] as KmoocStep[]).map((s) => [s, kmoocCountsIn(s, 'now'), kmoocCountsIn(s, 'current'), kmoocCountsIn(s, 'plan')]);
    expect(table).toEqual([
      ['applied', false, false, true],
      ['taking', false, false, true],
      ['certified', false, true, true],
      ['reviewing', false, true, true],
      ['recognized', true, true, true],
    ]);
  });
  it('수강 중(시간 모름, 예상 1학점): 직전 학기 80 · 이번 학기 포함 101 그대로, 로드맵대로만 +1', () => {
    expect([earned(base, 'now'), earned(base, 'current')]).toEqual([80, 101]);
    expect(earned(base, 'plan') - earned(withoutAi, 'plan')).toBe(1);
  });
  it('이수증 · 심의 중: 이번 학기 포함 101 → 102, 직전 학기는 80 그대로', () => {
    for (const kmoocStep of ['certified', 'reviewing'] as const) {
      const r = withAi({ kmoocStep });
      expect([earned(r, 'now'), earned(r, 'current')]).toEqual([80, 102]);
    }
  });
  it('인정(750분 → 2학점): 세 기준 모두 +2', () => {
    const r = withAi({ kmoocStep: 'recognized', videoMinutes: 750 });
    expect([earned(r, 'now'), earned(r, 'current'), earned(r, 'plan') - earned(withoutAi, 'plan')]).toEqual([82, 103, 2]);
  });
  it('374분(인정 기준 미달)이면 어느 기준에서도 0', () => {
    const r = withAi({ kmoocStep: 'recognized', videoMinutes: 374 });
    expect([earned(r, 'now'), earned(r, 'current'), earned(r, 'plan')]).toEqual([80, 101, earned(withoutAi, 'plan')]);
  });
  it('평점은 그대로(P/F), 자율교양으로만 들어간다', () => {
    const r = withAi({ kmoocStep: 'recognized', videoMinutes: 1125 });
    const before = assess(song, cur).report;
    const after = assess(withRecognizedKmooc(song, r), cur).report;
    expect(after.gpa.value).toBe(before.gpa.value);
    expect(after.total.earned - before.total.earned).toBe(3);
    expect(after.slots.map((s) => s.earned)).toEqual(before.slots.map((s) => s.earned));
  });
});

describe('한도 · 수강신청 학점 · 초과학기', () => {
  const add = (r: Roadmap, term: number, items: PlanItem[]): Roadmap => ({ ...r, terms: r.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, ...items] } : t)) });
  it('수강신청 18/21학점에 넣지 않는다(학기 학점은 그대로, 밖 학점으로)', () => {
    const r = withAi({ kmoocStep: 'certified', videoMinutes: 1125 });
    const a = checkRoadmap(song, withoutAi, cur).terms.find((t) => t.term === NOW)!;
    const b = checkRoadmap(song, r, cur).terms.find((t) => t.term === NOW)!;
    expect(b.credits).toBe(a.credits);
    expect(b.outsideCapCredits - a.outsideCapCredits).toBe(3);
  });
  it('한도를 넘는 학점은 세지 않고 알린다: 학기 3학점에 3 + 2를 넣으면 3만 센다', () => {
    const r3 = withAi({ kmoocStep: 'certified', credits: 3 });
    const extra = newKmoocItem(r3, NOW, { name: '둘째 강좌', credits: 2 });
    const r5 = add(r3, NOW, [{ ...extra, status: 'enrolled', kmoocStep: 'certified' }]);
    const c = checkRoadmap(song, r5, cur);
    expect(c.terms.find((t) => t.term === NOW)!.outsideCapCredits).toBe(3);
    expect(c.problems.filter((p) => p.kind === 'source-over-limit' && p.source === 'kmooc').map((p) => p.kind === 'source-over-limit' && [p.scope, p.credits, p.limit])).toEqual([
      ['term', 5, 3],
      ['total', 5, 3],
    ]);
    expect(earned(r5, 'current')).toBe(earned(r3, 'current'));
  });
  it('초과학기(9학기부터)는 인정 신청 불가: 세지 않고 막는다', () => {
    const late = newKmoocItem(base, 9, { name: '늦은 강좌', credits: 1 });
    const r = { ...withoutAi, terms: [...withoutAi.terms.filter((t) => t.term !== 9), { term: 9, items: [late] }].sort((a, b) => a.term - b.term) };
    const c = checkRoadmap(song, r, cur);
    expect(c.problems.some((p) => p.kind === 'source-ineligible' && p.source === 'kmooc' && p.term === 9)).toBe(true);
    expect(c.terms.find((t) => t.term === 9)!.outsideCapCredits).toBe(0);
  });
});

describe('할 일: 이수증 → 교학팀 제출(확인한 마감일만 마감으로, 결정 83)', () => {
  it('12월은 2학기분 제출 달', () => {
    expect(kmoocDeadlineOn('2026-12-04')).toEqual({ year: 2026, semester: 2, due: '2026-12-18', confirmed: true, dueMonth: true });
    expect(kmoocDeadlineOn('2027-03-02')).toEqual({ year: 2027, semester: 1, due: '2027-06-01', confirmed: false, dueMonth: false });
  });
  it('#song 수강 중 데이터 시각화 기초 → 할 일 하나, 마감까지 15일(12월 4일 기준, 마감일 포함)', () => {
    const items = base.terms.find((t) => t.term === NOW)!.items;
    expect(kmoocTodos(items, '2026-12-04').map((t) => [t.name, t.step, t.credits, t.deadline.due, t.daysLeft])).toEqual([['데이터 시각화 기초(K-MOOC)', 'taking', 1, '2026-12-18', 15]]);
    // 마감이 지나면 할 일이 아니다
    expect(kmoocTodos(items, '2026-12-19')).toEqual([]);
    // 심의 중 · 인정은 할 일이 없다
    expect(kmoocTodos(withAi({ kmoocStep: 'reviewing' }).terms.find((t) => t.term === NOW)!.items, '2026-12-04')).toEqual([]);
  });
});

describe('유의사항과 마감을 놓친 강좌(결정 83)', () => {
  it('마감 전에는 남은 날, 지난 뒤에는 실제 날짜와 다음 신청을 말한다. 모르는 학기의 마감일은 지어내지 않는다', async () => {
    const { kmoocGuideView } = await import('../src/features/creditSources/kmoocView');
    expect(kmoocGuideView('2026-12-10').lines).toEqual(['2026년 2학기분 서류 마감은 12월 18일이에요. 8일 남았어요']);
    expect(kmoocGuideView('2026-12-30').lines).toEqual(['2026년 2학기분 서류는 12월 18일에 마감했어요. 학교 안내에 적힌 "말"보다 빨라요', '다음 신청은 2027년 1학기분이에요. 1~6월에 이수하고, 마감 공지는 6월 1일부터 확인해요']);
    expect(kmoocGuideView('2027-03-02').lines[1]).toContain('2027년 1학기분');
  });
  it('마감을 놓친 강좌는 어느 기준에서도 세지 않고, 되돌리면 다시 센다', async () => {
    const { withKmoocStep } = await import('../src/features/creditSources/kmoocView');
    const change = (r: Roadmap, step: KmoocStep): Roadmap => ({ ...r, terms: r.terms.map((t) => ({ ...t, items: t.items.map((i) => (i.kind === 'custom' && i.id === AI ? withKmoocStep(i, step) : i)) })) });
    const missed = change(base, 'missed');
    for (const m of ['now', 'current', 'plan'] as const) expect(earned(missed, m), m).toBe(earned(withoutAi, m));
    expect(earned(change(missed, 'recognized'), 'now')).toBe(earned(withoutAi, 'now') + 1);
  });
});

describe('화면 값(kmoocView): 과목 줄 · 시트 · 지도 칩이 같은 문장', () => {
  it('시간 모름 → "예상 1학점 · 심의 전" + "시간을 넣으면 정확해져요", 750분 인정 → "2학점 인정", 374분 → 인정 기준 미달', async () => {
    const { kmoocItemView, withKmoocTime } = await import('../src/features/creditSources/kmoocView');
    const item = base.terms.find((t) => t.term === NOW)!.items.find((i) => i.kind === 'custom' && i.id === AI)!;
    if (item.kind !== 'custom') throw new Error('custom');
    const v = kmoocItemView(item);
    expect([v.sub, v.right, v.hint, v.counts]).toEqual(['자율교양 · 예상 1학점 · 심의 전 · P/F · 수강신청 학점 미포함', '예상 1학점', '시간을 넣으면 정확해져요', '로드맵대로에만 세요(이수증을 받으면 이번 학기 포함에도)']);
    expect(v.procedure).toHaveLength(5);
    expect(v.url).toBe('https://www.hansung.ac.kr/hansung/6241/subview.do');
    const done = kmoocItemView({ ...withKmoocTime(item, 'minutes', '750'), kmoocStep: 'recognized' });
    expect([done.sub, done.right, done.hint, done.counts]).toEqual(['자율교양 · 2학점 인정 · P/F · 수강신청 학점 미포함', '2학점', null, '직전 학기까지에도 세요']);
    expect(kmoocItemView(withKmoocTime(item, 'minutes', '374')).sub).toBe('자율교양 · 인정 기준 미달(375분 · 15시간부터 1학점) · P/F · 수강신청 학점 미포함');
    expect(withKmoocTime({ ...item, videoMinutes: 750 }, 'hours', '')).not.toHaveProperty('videoMinutes');
  });
});
