// 기준일 배지 화면 값(M-6): 같은 모양, 기간이 지나면 "새로 받아야 해요"와 자료 신뢰 표시
import { describe, expect, it } from 'vitest';
import { buildFreshBadge, buildSourcesView, DATASETS, FRESH_DATASET } from '../src/features/sources/viewModel';
import { FRESH_KINDS } from '../src/lib/freshness';

const checked = (id: string) => DATASETS.find((d) => d.id === id)!.checkedAt!;

describe('기준일 배지', () => {
  it('모든 배지 종류가 자료 신뢰의 자료와 이어진다', () => {
    for (const k of FRESH_KINDS) expect(DATASETS.some((d) => d.id === FRESH_DATASET[k]), k).toBe(true);
  });
  it('공지: 확인일 + 7일부터 새로 받아야 해요', () => {
    const basis = checked('notices');
    const fresh = buildFreshBadge('notice', basis);
    expect(fresh.stale).toBe(false);
    expect(fresh.text).toMatch(/^공지 기준 \d+\.\d+$/);
    expect(fresh.href).toBe('/sources#src-notices');
    const late = buildFreshBadge('notice', '2030-01-01');
    expect(late.stale).toBe(true);
    expect(late.staleText).toBe('새로 받아야 해요');
  });
  it('자격증 일정은 30일', () => {
    const basis = checked('certifications');
    const [y, m, d] = basis.split('-').map(Number);
    const day29 = new Date(Date.UTC(y, m - 1, d + 29)).toISOString().slice(0, 10);
    const day30 = new Date(Date.UTC(y, m - 1, d + 30)).toISOString().slice(0, 10);
    expect(buildFreshBadge('cert', day29).stale).toBe(false);
    expect(buildFreshBadge('cert', day30).stale).toBe(true);
  });
  it('학사일정은 담긴 마지막 날까지를 보인다', () => {
    expect(buildFreshBadge('calendar', '2026-11-27').text).toMatch(/^학사일정 \d+\.\d+까지 담음$/);
  });
  it('기간이 지나면 자료 신뢰 페이지에도 "새로 받아야 해요"', () => {
    const now = buildSourcesView(checked('notices'));
    expect(now.rows.find((r) => r.id === 'notices')!.refreshNow).toBeNull();
    const later = buildSourcesView('2030-01-01');
    for (const k of FRESH_KINDS.filter((k) => k !== 'calendar' || buildFreshBadge(k, '2030-01-01').stale)) expect(later.rows.find((r) => r.id === FRESH_DATASET[k])!.refreshNow, k).toBe('새로 받아야 해요');
  });
});
