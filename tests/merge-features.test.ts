// 기능 합치기·덜어내기(V-2, docs/decisions.md D-020, docs/feature-audit.md):
// 메뉴 크기 목표, 합친 화면의 탭과 옛 주소 이동표, 센터 요청 1~3순위 화면이 메뉴에 남는지 본다.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { DESTINATIONS, MERGED, MERGED_IDS, SCREEN_IDS, SCREEN_TABS, isMerged, screenOfDestination, tabOf, type TabHost } from '../src/features/demo/screens';
import { groupFeatures } from '../src/features/hub/groups';
import { FOOTER_LINKS, siteMenu } from '../src/features/hub/siteMenu';
import { mergedRedirects } from '../next.config';

/** 전체 메뉴(☰)에 보이는 화면: 홈 + 묶음 첫 화면 4개 + 하위 항목 + 알림함 (SiteFrame MobileMenu와 같은 구성) */
const fullMenuScreens = (isDept: boolean) => {
  const groups = siteMenu(isDept);
  return new Set(['home', ...groups.flatMap((g) => [g.hub, ...g.items.map((i) => i.screen)]), 'inbox']);
};

describe('메뉴 크기(V-2 목표)', () => {
  for (const isDept of [false, true]) {
    it(`위 메뉴 1단계 5개 이하, 전체 메뉴에 보이는 화면 20개 이하(${isDept ? '학과 소속' : '트랙제'})`, () => {
      expect(siteMenu(isDept).length).toBeLessThanOrEqual(5);
      expect(fullMenuScreens(isDept).size).toBeLessThanOrEqual(20);
    });
  }

  it('센터 요청 1~3순위 화면은 메뉴에 남는다: 진로 로드맵·트랙 추천(학과는 전공 설계)·트랙 바꾸면?. 관리자는 운영자 역할의 머리 메뉴', () => {
    const items = (isDept: boolean) => siteMenu(isDept).flatMap((g) => g.items.map((i) => i.screen));
    for (const s of ['roadmap', 'explore', 'change'] as const) expect(items(false)).toContain(s);
    expect(items(true)).toContain('design');
    expect(SCREEN_IDS).toContain('admin');
  });

  it('AK-1: 바닥은 소개 · 사용법 · 용어 사전 · 설정. 자료 신뢰 · 개인정보는 소개 안 구역, 업데이트 노트는 사용법 · 소개 안 링크', () => {
    const footer = FOOTER_LINKS.map((l) => l.screen);
    for (const s of ['settings', 'glossary', 'about', 'how-to-use'] as const) expect(footer).toContain(s);
  });
});

describe('합친 화면 = 품은 화면의 탭', () => {
  it('합친 화면마다 품은 화면의 탭 목록에 있고, 품은 화면은 메뉴에 있다', () => {
    const menu = new Set(siteMenu(false).flatMap((g) => g.items.map((i) => i.screen)));
    for (const id of MERGED_IDS) {
      const host = MERGED[id].screen as TabHost;
      expect(SCREEN_TABS[host] as readonly string[], id).toContain(id);
      expect(menu.has(host), host).toBe(true);
      expect(screenOfDestination(id)).toBe(host);
    }
  });

  it('탭 목록의 첫 탭은 화면 자신, 나머지는 모두 합친 화면이다', () => {
    for (const [host, tabs] of Object.entries(SCREEN_TABS)) {
      expect(tabs[0]).toBe(host);
      for (const t of tabs.slice(1)) expect(isMerged(t), t).toBe(true);
      for (const t of tabs) expect(ko.tabs[t].length, t).toBeGreaterThan(0);
    }
  });

  it('주소의 ?tab= 값: 아는 탭이면 그 탭, 없거나 모르는 값이면 첫 탭', () => {
    expect(tabOf('status', 'requirements')).toBe('requirements');
    expect(tabOf('status', null)).toBe('status');
    expect(tabOf('status', 'grad')).toBe('status');
    expect(tabOf('consult', 'consult-card')).toBe('consult-card');
  });

  it('합친 화면의 기능은 기능 목록(묶음 첫 화면·기능 한눈에·첫 화면 "더 있어요")에 남는다', () => {
    const listed = new Set(Object.values(groupFeatures(false)).flatMap((list) => list.map((f) => f.screen)));
    for (const id of MERGED_IDS) expect(listed.has(id), id).toBe(true);
    for (const list of Object.values(groupFeatures(false))) for (const f of list) if (f.screen) expect(DESTINATIONS).toContain(f.screen);
  });
});

describe('옛 주소 → 새 주소(next.config.ts redirects)', () => {
  it('합친 화면의 옛 주소마다 품은 화면의 탭 주소로 임시 이동(307)', () => {
    expect(mergedRedirects.map((r) => [r.source, r.destination])).toEqual([
      ['/roadmaps', '/roadmap?tab=roadmaps'],
      ['/shared', '/roadmap?tab=shared'],
      ['/requirements', '/status?tab=requirements'],
      ['/liberal-bingo', '/status?tab=liberal-bingo'],
      ['/timemachine', '/navigate?tab=timemachine'],
      ['/diploma-preview', '/navigate?tab=diploma-preview'],
      ['/calendar', '/todo?tab=calendar'],
      ['/wrapped', '/todo?tab=wrapped'],
      ['/grad', '/career?tab=grad'],
      ['/consult/card', '/consult?tab=consult-card'],
      ['/questions', '/consult?tab=questions'],
    ]);
    for (const r of mergedRedirects) expect(r.permanent).toBe(false);
  });

  it('옛 주소에는 화면 파일이 남아 있지 않고(이동이 먼저), 새 주소의 화면 파일은 있다', () => {
    for (const r of mergedRedirects) {
      expect(existsSync(join('src/app', r.source, 'page.tsx')), r.source).toBe(false);
      expect(existsSync(join('src/app', r.destination.split('?')[0], 'page.tsx')), r.destination).toBe(true);
    }
  });

  it('지운 화면(관심 분야 설문)과 합친 화면은 화면 id 목록에 없다', () => {
    expect(SCREEN_IDS as readonly string[]).not.toContain('survey');
    for (const id of MERGED_IDS) expect(SCREEN_IDS as readonly string[]).not.toContain(id);
    expect(existsSync('src/app/survey')).toBe(false);
  });
});
