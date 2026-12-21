// 재수강 계산기 화면 값(features/retake/viewModel.ts)과 상담 카드 한 줄(AK-3). 숫자는 tests/retake.test.ts와 같은 손 계산.
import { describe, expect, it } from 'vitest';
import { selectBundle } from '../src/lib/curriculum/load';
import type { Student } from '../src/lib/curriculum/schema';
import { evaluate } from '../src/lib/engine';
import { makeSnapshot, pack, unpack } from '../src/lib/consult';
import { buildRetakeViewModel, retakeChip } from '../src/features/retake/viewModel';
import { consultCardOf } from '../src/features/consult/card';
import { buildCardViewModel } from '../src/features/consult/viewModel';
import { loadConsultData } from '../src/lib/consult';
import { assess } from '../src/lib/engine';
import { cur, kim, oh, roadmapFor, withStudent } from './fixtures';

const s: Student = withStudent(kim, {
  records: [
    { term: '2024-1', code: 'CTS0013', grade: 'C+', area: 'primary' },
    { term: '2024-1', code: 'R013012', grade: 'B0', area: 'primary' },
    { term: '2024-2', code: 'R013013', grade: 'C0', area: 'primary' },
    { term: '2024-2', code: 'R013008', grade: 'D0', area: 'primary' },
    { term: '2025-1', code: 'R013009', grade: 'F', area: 'primary' },
    { term: '2025-1', code: 'CAA0004', grade: 'D+', area: 'free' },
    { term: '2025-1', code: 'P020027', grade: 'C0', area: 'free' },
  ],
});
const bundle = selectBundle(cur, s);
const report = evaluate(cur, bundle, s);
const vm = (o: Partial<Parameters<typeof buildRetakeViewModel>[0]> = {}) =>
  buildRetakeViewModel({ cur, bundle, student: s, report, roadmap: roadmapFor(s), expected: {}, picked: [], target: '', ...o })!;

describe('재수강 계산기 화면 값', () => {
  it('맨 위 한 줄과 한도: 5과목, 12학점 중 12학점 남음, 지금 평점 1.71(32.5/19를 셋째 자리에서 버림)', () => {
    const v = vm();
    expect(v.lead).toBe('다시 들을 수 있는 과목이 5개 있어요');
    expect(v.limit.text).toBe('재수강 12학점 중 12학점 남았어요');
    expect(v.now).toBe('1.71');
  });
  it('오르는 순서: 조세경제학(F, +0.63) → 산업조직이론(+0.47) → 재정학(+0.31) → 경제원론I(+0.23) → 무용사(+0.21)', () => {
    // 1.71 → 44.5/19 = 2.342(+0.63), 41.5/19 = 2.184(+0.47), 38.5/19 = 2.026(+0.31), 37/19 = 1.947(+0.23), 36.5/19 = 1.921(+0.21)
    expect(vm().rows.map((r) => [r.code, r.gain])).toEqual([
      ['R013009', '평점 +0.63'],
      ['R013008', '평점 +0.47'],
      ['R013013', '평점 +0.31'],
      ['CTS0013', '평점 +0.23'],
      ['P020027', '평점 +0.21'],
    ]);
    expect(vm().rows[0].tag).toBe('12학점 밖');
  });
  it('폐지 과목은 아래 "재수강할 수 없는 과목"으로', () => {
    expect(vm().blocked).toEqual([{ code: 'CAA0004', name: '무용의 이해', grade: 'D+', reason: '폐지된 과목이라 재수강 불가' }]);
  });
  it('여러 과목 합: 다섯 과목 모두 고르면 1.71 → 3.57(68/19), 한도 11학점 사용 · 남은 1학점', () => {
    const v = vm({ picked: ['R013009', 'R013008', 'R013013', 'CTS0013', 'P020027'] });
    expect(v.selection.text).toBe('1.71 → 3.57');
    expect(v.selection.credits).toBe('재수강 한도 11학점 사용 · 남은 1학점');
  });
  it('12학점으로 가장 많이 올리기 줄과 A0 가정 문장', () => {
    const v = vm();
    expect(v.best.line).toBe('조세경제학 · 경제원론I(미시경제기초) · 무용사 · 산업조직이론 · 재정학 → 1.71 → 3.57');
    expect(v.assume).toBe('A0를 받았다고 가정한 계산이에요');
  });
  it('예상 성적을 B+로 바꾸면 그 과목의 오름이 줄고 문장이 바뀐다: 산업조직이론 40/19 = 2.105(+0.39)', () => {
    const v = vm({ expected: { R013008: 'B+' } });
    expect(v.rows.find((r) => r.code === 'R013008')!.gain).toBe('평점 +0.39');
    expect(v.assume).toBe('과목마다 고른 예상 성적으로 계산했어요');
  });
  it('목표 평점 2.5: 무용사 · 조세경제학(5학점)만 다시 들으면 2.55(48.5/19)', () => {
    expect(vm({ target: '2.5' }).target).toBe('무용사 · 조세경제학(5학점)만 다시 들으면 2.55예요');
  });
  it('다음 개설 학기: 이 학생의 기록은 2025-1까지라 다음 학기는 2025-2, 재정학은 1학기만 열려 2026-1 · 산업조직이론은 2학기라 2025-2', () => {
    expect(vm().rows.find((r) => r.code === 'R013013')!.next).toBe('다음 개설 2026-1');
    expect(vm().rows.find((r) => r.code === 'R013008')!.next).toBe('다음 개설 2025-2');
  });
  it('지금 학기를 다니는 중이면 그다음 학기부터(from): 7학기(2026-1)부터 보면 산업조직이론(2학기)은 2026-2', () => {
    expect(vm({ from: 7 }).rows.find((r) => r.code === 'R013008')!.next).toBe('다음 개설 2026-2');
  });
  it('졸업요건 칩: "재수강 가능 5과목", C+ 이하가 없으면 없음', () => {
    expect(retakeChip(cur, bundle, s)).toBe('재수강 가능 5과목');
    expect(retakeChip(cur, selectBundle(cur, kim), withStudent(kim, { records: [{ term: '2024-1', code: 'CTS0013', grade: 'B0', area: 'primary' }] }))).toBeNull();
  });
});

describe('상담 카드: 남은 재수강 학점만(평점 없음)', () => {
  it('가상 학생 오누리(D0 한 과목, 재수강 기록 없음): 재수강 12학점 중 12학점 남음, 공유 링크로 옮겨도 같다', () => {
    const roadmap = roadmapFor(oh);
    const card = consultCardOf({ student: oh, assessment: assess(oh, cur), representative: roadmap, cur });
    expect(card.credits.retake).toEqual([12, 12]);
    const snap = makeSnapshot(card, { id: 'abcdef12', now: 0, days: 7, scopes: ['credits'], questions: [] });
    const back = unpack(JSON.parse(JSON.stringify(pack(snap))));
    expect(back.credits?.retake).toEqual([12, 12]);
    const view = buildCardViewModel(cur, loadConsultData(), back);
    expect(view.credits!.rows.at(-1)).toEqual({ label: '재수강', value: '재수강 12학점 중 12학점 남음' });
    expect(JSON.stringify(view)).not.toContain('평점');
  });
});
