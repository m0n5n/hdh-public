// AE-1 원인 1: 옛 체험 저장값(경제 트랙 + 지금 데이터에 없는 임시 코드)을 읽으면 지금 시드로 다시 만든다.
import { describe, expect, it } from 'vitest';
import stale from '../e2e/fixtures/stale-han.json';
import { reconcileDemoRoadmaps, SEED_VERSION, staleReason, unknownCodesOf } from '../src/features/demo/seed';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { RoadmapSchema } from '../src/lib/roadmap';
import { cur, han } from './fixtures';

const known = (code: string) => cur.catalog.has(code);
const old = stale.roadmaps.han.map((r) => RoadmapSchema.parse(r));
const fresh = () => buildInitialRoadmap('han', han);

describe('체험 저장값 버전 맞추기', () => {
  it('옛 로드맵의 임시 코드는 지금 교육과정에 없다', () => {
    expect(unknownCodesOf(old[0], known)).toEqual(expect.arrayContaining(['GE100', 'EC305', 'EF220', 'CS101']));
  });

  it('버전이 없으면 version, 버전이 맞아도 조합이 다르면 slots, 없는 코드면 unknown-code', () => {
    expect(staleReason(old, han, undefined, known)).toBe('version');
    expect(staleReason(old, han, SEED_VERSION, known)).toBe('slots');
    const sameSlots = [{ ...old[0], slots: han.slots }];
    expect(staleReason(sameSlots, han, SEED_VERSION, known)).toBe('unknown-code');
    expect(staleReason([fresh()], han, SEED_VERSION, known)).toBeNull();
    // 트랙 바꾸면? → 내 로드맵으로 고른 계획(조합만 다르고 지난 학기는 학생 기록 그대로)은 그대로 둔다
    expect(staleReason([{ ...fresh(), slots: { primary: 'track-bigdata', secondary: 'track-ai' } }], han, SEED_VERSION, known)).toBeNull();
  });

  it('다시 만든 로드맵은 학생 조합(빅데이터 + 웹공학)이고 없는 코드가 없으며, 제목·졸업 후 계획은 옮긴다', () => {
    const r = reconcileDemoRoadmaps(old, han, undefined, known, fresh);
    expect(r.reason).toBe('version');
    expect(r.roadmaps).toHaveLength(1);
    const rm = r.roadmaps[0];
    expect(rm.slots).toEqual(han.slots);
    expect(unknownCodesOf(rm, known)).toEqual([]);
    expect(rm.afterGraduation[0].text).toBe('옛 계획 메모');
    expect(rm.representative).toBe(true);
  });

  it('지금 버전·조합·코드가 맞으면 그대로 둔다', () => {
    const list = [fresh()];
    const r = reconcileDemoRoadmaps(list, han, SEED_VERSION, known, fresh);
    expect(r.reason).toBeNull();
    expect(r.roadmaps).toBe(list);
  });
});
