// 내린 기능(AN-4, docs/decisions.md 66): 메뉴 · 탭 · 검색 · 기능 목록에 없고, 옛 주소는 대신 여는 곳으로 옮겨 가며, 화면 파일은 그대로 남아 있다(되살리기 = RETIRED에서 한 줄 지우기).
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mergedRedirects, retiredRedirects } from '../next.config';
import { isMerged, isRetired, liveOf, MERGED, ownPathOf, pathOf, RETIRED, SCREEN_IDS, type Destination, type ScreenId } from '../src/features/demo/screens';
import { allFeatures, groupFeatures } from '../src/features/hub/groups';
import { FOOTER_LINKS, siteMenu } from '../src/features/hub/siteMenu';
import { moreGroups, sectionTabs, tabsOf, TOP_IDS, whereOf } from '../src/features/hub/wayfinding';
import { roadmapMenu } from '../src/features/roadmap/menu';
import { HOW_TO_MORE } from '../src/features/howto/steps';

const ids = Object.keys(RETIRED) as Destination[];

describe('내린 기능(AN-4)', () => {
  it('프롬프트가 정한 기능이 모두 표에 있다', () => {
    expect([...ids].sort()).toEqual(['changes', 'compare', 'diploma-preview', 'lab', 'liberal-bingo', 'notices', 'overseas', 'plan-quick', 'roadmap-compare', 'whatif', 'wrapped']);
  });

  it('어느 메뉴 · 탭 · 바닥 · 더보기에도 없다', () => {
    for (const isDept of [false, true]) {
      const seen: Destination[] = [
        ...siteMenu(isDept).flatMap((g) => g.items.map((i) => i.screen)),
        ...FOOTER_LINKS.map((l) => l.screen),
        ...TOP_IDS.flatMap((id) => [...(sectionTabs(id, isDept)?.main ?? []), ...(sectionTabs(id, isDept)?.more ?? [])].map((t) => t.to)),
        ...(tabsOf('todo')?.main.map((t) => t.to) ?? []),
        ...moreGroups().flatMap((g) => g.items.map((i) => i.to)),
        ...roadmapMenu({ isDept, representative: false }).flatMap((g) => g.items.flatMap((i) => (i.action.kind === 'go' ? [i.action.screen] : []))),
        ...HOW_TO_MORE,
        ...Object.values(groupFeatures(isDept)).flatMap((l) => l.flatMap((f) => (f.screen ? [f.screen] : []))),
      ];
      for (const s of seen) expect(isRetired(s), s).toBe(false);
      for (const id of ids) expect(whereOf(id, isDept), id).toBeNull();
    }
  });

  it('대신 여는 곳은 살아 있는 화면이고, 화면 안 이동(pathOf)도 그리로 간다', () => {
    for (const id of ids) {
      expect(isRetired(liveOf(id)), id).toBe(false);
      expect(pathOf(id)).toBe(ownPathOf(liveOf(id)));
    }
  });

  it('옛 주소마다 임시 이동(307)이 하나씩 있고, 합친 화면의 이동표와 겹치지 않는다', () => {
    const plain = retiredRedirects.filter((r) => !('has' in r));
    expect(plain.map((r) => r.source).sort()).toEqual(ids.map((id) => (isMerged(id) ? MERGED[id].oldPath : ownPathOf(id))).sort());
    for (const r of retiredRedirects) expect(r.permanent).toBe(false);
    for (const r of plain) expect(mergedRedirects.some((m) => m.source === r.source), r.source).toBe(false);
    // 옮겨 간 곳이 다시 옮겨 가지 않는다
    for (const r of retiredRedirects) expect(plain.some((p) => p.source === r.destination), r.destination).toBe(false);
  });

  it('탭이던 기능은 탭 주소도 넘긴다', () => {
    const tabs = retiredRedirects.flatMap((r) => ('has' in r ? (r.has as { value: string }[]).map((h) => `${r.source}?tab=${h.value}`) : []));
    expect(tabs.sort()).toEqual(['/navigate?tab=diploma-preview', '/status?tab=liberal-bingo', '/todo?tab=wrapped']);
  });

  it('코드는 남아 있다: 기능 목록(allFeatures)과 화면 파일', () => {
    const all = new Set(Object.values(allFeatures(false)).flatMap((l) => l.map((f) => f.screen)));
    for (const id of ['liberal-bingo', 'diploma-preview', 'compare', 'overseas', 'plan-quick', 'wrapped', 'changes', 'notices'] as const) expect(all.has(id), id).toBe(true);
    for (const id of ids) if (!isMerged(id) && (SCREEN_IDS as readonly string[]).includes(id)) expect(existsSync(`src/app${ownPathOf(id as ScreenId)}/page.tsx`), id).toBe(true);
  });
});
