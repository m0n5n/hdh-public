// 성능 시험(S-2): 더미 1,000명(생성기 --count 1000과 같은 값, 메모리에서만)을 판정(assess)·자동 배치(autoPlan)에 돌려 시간을 잰다.
// 실패 기준은 넉넉하게 둔다(느린 CI에서도 지나가게). 잰 값은 콘솔에 남기고 docs/dummy-data.md "성능"에 옮겨 적는다.
import { describe, expect, it } from 'vitest';
import { assess } from '../src/lib/engine';
import { autoPlan } from '../src/lib/roadmap';
import { generateDummyStudents } from '../src/lib/school/dummyGen';
import { buildDummyStats } from '../src/features/admin/dummyStats';
import { cur } from './fixtures';

const COUNT = 1000;

describe(`더미 ${COUNT}명 성능`, () => {
  const t0 = performance.now();
  const records = generateDummyStudents(cur, { count: COUNT, seed: 20261130, upcomingTerm: '2026-2' });
  const genMs = performance.now() - t0;

  it('판정(assess) 1,000명', () => {
    const start = performance.now();
    for (const { student } of records) assess(student, cur);
    const ms = performance.now() - start;
    console.log(`[perf] 생성 ${Math.round(genMs)}ms · 판정 ${Math.round(ms)}ms(한 명 ${(ms / COUNT).toFixed(2)}ms)`);
    // 넉넉한 기준: 한 명 50ms(화면이 한 번 판정에 쓰는 시간보다 훨씬 크다)
    expect(ms / COUNT).toBeLessThan(50);
  });

  it('운영자 통계 1,000명은 분류별 집계값만 만든다', () => {
    const start = performance.now();
    const stats = buildDummyStats(cur, records);
    console.log(`[perf] 운영자 통계 ${Math.round(performance.now() - start)}ms (가상 ${COUNT}명)`);
    expect(stats.errors).toBe(0);
    expect(stats.count).toBe(COUNT);
    expect(stats.combos.reduce((total, group) => total + group.count, 0)).toBe(COUNT);
    expect(stats.byYear.reduce((total, group) => total + group.count, 0)).toBe(COUNT);
    expect(Object.values(stats.outlook).reduce((total, count) => total + count, 0)).toBe(COUNT);
    expect(JSON.stringify(stats)).not.toContain(records[0].student.id);
  });

  it('자동 배치(autoPlan) 1,000명', () => {
    const start = performance.now();
    let slowest = { id: '', ms: 0 };
    for (const { student } of records) {
      const s = performance.now();
      autoPlan(student, cur);
      const d = performance.now() - s;
      if (d > slowest.ms) slowest = { id: student.id, ms: d };
    }
    const ms = performance.now() - start;
    console.log(`[perf] 자동 배치 ${Math.round(ms)}ms(한 명 ${(ms / COUNT).toFixed(2)}ms, 가장 느린 ${slowest.id} ${Math.round(slowest.ms)}ms)`);
    expect(ms / COUNT).toBeLessThan(500);
  }, 600_000);
});
