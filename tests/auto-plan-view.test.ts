// 자동 배치 화면 값(features/roadmap/autoPlan.ts): 송바름(#song) 기준 전환·결론 한 줄·학기별 과목 한 줄·대안·다른 기준 한 줄·다른 점·홈 카드.
// 대표 로드맵은 체험 모드와 같은 방법(2026-2 수강 중 7과목 + 그 뒤 초안)으로 만든다.
import { describe, expect, it } from 'vitest';
import { buildAutoPlan, diffCount, swapChoices } from '../src/features/roadmap/autoPlan';
import { draftPlan, withInProgress, type InProgressCourse, type Roadmap } from '../src/lib/roadmap';
import { cur, kim, park, roadmapFor, song } from './fixtures';

const NOW: InProgressCourse[] = [
  { code: 'R01F004', area: 'primary' },
  { code: 'R013014', area: 'primary' },
  { code: 'R010012', area: 'primary' },
  { code: 'R010090', area: 'primary' },
  { code: 'R013009', area: 'secondary' },
  { code: 'Y040005', area: 'free' },
  { code: 'Y040004', area: 'free' },
];
const roadmap: Roadmap = roadmapFor(song, [
  { term: 6, items: NOW.map((c) => ({ kind: 'course' as const, code: c.code, area: c.area ?? ('primary' as const), status: 'enrolled' as const })) },
  ...draftPlan(withInProgress(song, NOW, cur), cur).terms,
]);

describe('자동 배치 화면: 송바름', () => {
  const screen = buildAutoPlan({ student: song, roadmap, cur });

  it('바꿀 계획이 있으면 "융합보안학과로 바꾸면"이 기본', () => {
    expect(screen.bases).toEqual([
      { id: 'now', label: '지금 트랙', selected: false },
      { id: 'change', label: '융합보안학과로 바꾸면', selected: true },
    ]);
  });

  // T-1(답이 하나로): 학생이 켜지 않은 계절학기는 기본 안에 넣지 않는다. 목표 학기에 못 채우면 한 학기 늦춘 안을 보이고,
  // 결론은 한 가지만 말한다("어려워요"와 "가능"을 한 문장에 두지 않음). 2028년 2월에 마치는 방법(계절학기)은 따로 한 줄
  it('18학점 두 학기로는 어려워 한 학기 늦춘 안을 보이고, 결론은 "이 조건이면 2028년 8월 졸업" 한 가지 + 계절학기 방법 한 줄', () => {
    expect(screen.shown).toBe('later');
    expect(screen.headline).toBe('이 조건이면 2028년 8월 졸업');
    expect(screen.headline).not.toMatch(/어려워요.*가능|가능.*어려워요/);
    expect(screen.toTarget).toBe('2028년 2월에 졸업하려면 계절학기 6학점을 더 들어요');
    expect(screen.note).toBe('한 학기 늦춘 안이에요');
    expect(screen.plan.verdict.graduation.degree).toEqual({ year: 2028, month: 8 });
  });

  it('학기 칸: 4학년 1학기(2027-1) 18학점 → 4학년 2학기(2027-2) 18학점 → 추가 학기(2028-1) 6학점', () => {
    expect(screen.terms.map((t) => [t.title, t.credits])).toEqual([
      ['4학년 1학기(2027-1)', '18학점'],
      ['4학년 2학기(2027-2)', '18학점'],
      ['추가 학기(2028-1)', '6학점'],
    ]);
  });

  it('계절학기를 켜면(조건 바꾸기) 그 안이 기본: 2027 여름 계절학기 6학점, "4학년 두 학기에 이렇게 들으면 2028년 2월 졸업"', () => {
    const s = buildAutoPlan({ student: song, roadmap, cur, conditions: { extras: { seasonal: true, exchange: false, kmooc: false } } });
    expect(s.shown).toBe('main');
    expect(s.headline).toBe('4학년 두 학기에 이렇게 들으면 2028년 2월 졸업');
    expect(s.toTarget).toBeNull();
    expect(s.terms.map((t) => [t.title, t.credits])).toEqual([
      ['4학년 1학기(2027-1)', '18학점'],
      ['4학년 2학기(2027-2)', '18학점'],
      ['2027 여름 계절학기', '6학점'],
    ]);
    expect(s.terms[2].rows.map((r) => r.reason)).toEqual(['계절학기', '계절학기']);
  });

  it('과목 한 줄: 이수구분 짧은 글자 · 과목명 · 학점 · 이유 칩', () => {
    const first = screen.terms[0].rows;
    expect(first.find((r) => r.name === '암호프로그래밍 기초')).toMatchObject({ short: '전필', credits: '3학점', reason: '1학기만', dot: 'major-required', swappable: true });
    expect(first.find((r) => r.name === '경제수학')).toMatchObject({ short: '전선', credits: '3학점', reason: '1학기만', dot: 'major-elective', swappable: true });
    // 1학기·2학기 어느 때나 열리는 과목은 열리는 학기 대신 "전공 학점"
    expect(screen.terms[2].rows.find((r) => r.name === '미시경제학')).toMatchObject({ short: '전선', reason: '전공 학점' });
  });

  it('대안 두 줄: 계절학기 쓰기 2028년 2월, 한 학기 더 2028년 8월(보이는 안)', () => {
    expect(screen.alternatives).toEqual([
      { id: 'extras', text: '계절학기 쓰기 · 2028년 2월 · 18+18 +계절 6학점', ok: true, shown: false },
      { id: 'later', text: '한 학기 더 · 2028년 8월 · 18+18+6학점', ok: true, shown: true },
    ]);
  });

  it('다른 기준 한 줄: 지금 트랙 그대로면 2028년 8월 · 남은 전공 51학점', () => {
    expect(screen.other).toEqual({ basis: 'now', text: '지금 트랙 그대로면 2028년 8월 · 남은 전공 51학점' });
  });

  it('남은 정규 학기는 2, 내 로드맵(지금 트랙 초안)과 다른 점을 센다', () => {
    expect(screen.regularCount).toBe(2);
    expect(screen.diff.count).toBe(diffCount(screen.plan, roadmap));
    expect(screen.diff.count).toBeGreaterThan(0);
    expect(screen.diff.text).toBe(`내 로드맵과 다른 점 ${screen.diff.count}`);
  });

  it('조건 바꾸기: 21학점이면 계절학기 없이 "4학년 두 학기에 이렇게 들으면 2028년 2월 졸업" + 조건 안내', () => {
    const s = buildAutoPlan({ student: song, roadmap, cur, conditions: { termCredits: 21 } });
    expect(s.shown).toBe('main');
    expect(s.headline).toBe('4학년 두 학기에 이렇게 들으면 2028년 2월 졸업');
    expect(s.note).toBe('21학점은 성적 우수·학점이월 조건이 있어요');
    expect(s.tone).toBe('ok');
  });

  it('목표 졸업 고르기: 정규 2028년 2월부터', () => {
    expect(screen.targetOptions[0]).toEqual({ term: 8, label: '2028년 2월(정규)' });
    expect(screen.targetOptions[1]).toEqual({ term: 9, label: '2028년 8월' });
  });

  it('과목을 누르면 같은 자리·같은 이수구분·그 학기에 열리는 과목으로 바꿀 수 있고, 바꾸면 다시 계산한다', () => {
    const row = screen.terms[1].rows.find((r) => r.swappable && r.short === '전선')!;
    const choices = swapChoices(screen, cur, row.term, row.code!);
    expect(choices.length).toBeGreaterThan(0);
    const to = choices[0].code;
    expect(cur.catalog.get(to)!.offered).toContain(2);
    const s = buildAutoPlan({ student: song, roadmap, cur, swaps: [{ term: row.term, from: row.code!, to }] });
    const codes = s.plan.terms.flatMap((t) => t.items.map((i) => i.code));
    expect(codes).toContain(to);
    expect(codes).not.toContain(row.code);
    expect(s.terms.flatMap((t) => t.rows).find((r) => r.code === to)!.reason).toBe('직접 고름');
  });

  it('지금 트랙 기준: 한 학기 늦춘 안(추가 학기 2028-1)을 보이고 다른 기준 줄은 융합보안학과', () => {
    const s = buildAutoPlan({ student: song, roadmap, cur, basis: 'now' });
    expect(s.shown).toBe('later');
    expect(s.headline).toBe('이 조건이면 2028년 8월 졸업');
    // 지금 트랙은 계절학기를 넣어도 2028년 2월에 못 마쳐 방법 한 줄이 없다
    expect(s.toTarget).toBeNull();
    expect(s.terms.map((t) => t.title)).toEqual(['4학년 1학기(2027-1)', '4학년 2학기(2027-2)', '추가 학기(2028-1)']);
    expect(s.terms[2].extra).toBe(true);
    expect(s.other).toEqual({ basis: 'change', text: '융합보안학과로 바꾸면 2028년 8월 · 남은 전공 42학점' });
  });

});

describe('자동 배치 화면: 바꿀 계획이 없는 학생', () => {
  for (const s of [kim, park]) {
    it(`${s.name}: 기준은 하나(지금 트랙)`, () => {
      const screen = buildAutoPlan({ student: s, roadmap: roadmapFor(s), cur });
      expect(screen.bases).toHaveLength(1);
      expect(screen.other).toBeNull();
      expect(screen.terms.length).toBeGreaterThan(0);
    });
  }
});
