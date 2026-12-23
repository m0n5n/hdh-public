// AL-2 로드맵 여러 개 다루기: 사본 · 이름 · 순서, 그리고 카드 화면의 "내 결과 한 줄"이 그 기능 화면과 같은 값인지.
import { describe, expect, it } from 'vitest';
import { cleanTitle, copyOfRoadmap, criticalPath, pickerOrder, RoadmapSchema } from '../src/lib/roadmap';
import { assess } from '../src/lib/engine';
import { checkChangeWith } from '../src/lib/change';
import { cardResult } from '../src/features/hub/cardResults';
import { cur, kim, roadmapFor, song } from './fixtures';

const titleOf = (t: string) => `${t} 사본`;

describe('로드맵 사본 · 이름 · 순서', () => {
  const src = roadmapFor(song, [{ term: 8, goal: '', items: [{ kind: 'credits', area: 'free', credits: 3 }] } as never], { representative: true, visibility: 'anonymous' });

  it('사본은 내용이 같고 대표 · 공개가 꺼진다. 원본은 바뀌지 않는다', () => {
    const before = structuredClone(src);
    const copy = copyOfRoadmap(src, 'r-copy', titleOf);
    expect(copy.terms).toEqual(src.terms);
    expect([copy.id, copy.representative, copy.visibility]).toEqual(['r-copy', false, 'private']);
    copy.terms[0].items.pop();
    expect(src).toEqual(before);
  });

  it('이름이 60자여도 사본 이름은 60자 안이고 형식 검사를 지난다', () => {
    const copy = copyOfRoadmap({ ...src, title: '가'.repeat(60) }, 'r2', titleOf);
    expect(copy.title).toHaveLength(60);
    expect(copy.title.endsWith(' 사본')).toBe(true);
    expect(() => RoadmapSchema.parse(copy)).not.toThrow();
  });

  it('이름은 빈칸만으로 바꿀 수 없다', () => {
    expect(cleanTitle('   ')).toBeNull();
    expect(cleanTitle('  새 이름 ')).toBe('새 이름');
  });

  it('고르기 목록은 대표가 맨 위, 나머지는 만든 순서', () => {
    const list = ['a', 'b', 'c'].map((id) => ({ ...src, id, representative: id === 'c' }));
    expect(pickerOrder(list).map((r) => r.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('카드의 내 결과 한 줄', () => {
  const input = { student: song, representative: roadmapFor(song), assessment: assess(song, cur), cur };

  it('트랙 바꾸면?: 바꾸려는 계획의 남은 학점(트랙 바꾸면? 화면과 같은 계산)', () => {
    const plan = song.plannedChange!;
    const c = checkChangeWith(song, input.representative, { type: 'slot', role: plan.slot, unit: plan.to }, cur);
    expect(cardResult('change', input)).toContain(`남은 학점 ${c.before!.report.remaining.credits}학점 → ${c.after!.report.remaining.credits}학점`);
  });

  it('바꾸려는 계획이 없으면 숫자를 만들지 않는다', () => {
    expect(cardResult('change', { ...input, student: { ...song, plannedChange: undefined } })).toBe('아직 비교할 기록이 없어요');
  });

  it('졸업 내비: 놓치면 1년 밀리는 과목 수가 졸업 내비와 같다', () => {
    const n = criticalPath(song, input.representative, cur).nodes.filter((x) => x.oneYear).length;
    expect(cardResult('navigate', input)).toBe(n > 0 ? `놓치면 1년 밀리는 과목 ${n}개` : '놓치면 1년 밀리는 과목은 없어요');
  });

  it('재수강: 평점이 오르거나, 올릴 과목이 없다고 적는다', () => {
    for (const s of [song, kim]) {
      const text = cardResult('retake', { student: s, representative: roadmapFor(s), assessment: assess(s, cur), cur });
      const m = text.match(/^평점 (\d\.\d+) → (\d\.\d+)\(모두 A0면\)$/);
      if (m) expect(Number(m[2])).toBeGreaterThanOrEqual(Number(m[1]));
      else expect(text).toBe('평점을 올릴 재수강 과목이 없어요');
    }
  });
});
