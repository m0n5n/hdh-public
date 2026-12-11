// 홈페이지형 틀(D-017): 머리 가로 메뉴·펼침 메뉴·휴대폰 전체 메뉴·하위 메뉴·바닥 링크의 구성은 groups.ts 그대로이고,
// 펼침 메뉴 키보드 동작(menuKey)은 같은 상태 + 같은 키 → 같은 다음 상태.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { SCREEN_IDS } from '../src/features/demo/screens';
import { HUB_GROUPS, HUB_SCREEN, SCREEN_GROUP, groupFeatures, isHub, menuFeatures } from '../src/features/hub/groups';
import { FOOTER_LINKS, MENU_CLOSED, activeGroup, currentItem, menuKey, siteMenu, subNavOf, type MenuState } from '../src/features/hub/siteMenu';

describe('메뉴 구성 = groups.ts', () => {
  for (const isDept of [false, true]) {
    it(`가로 메뉴 4묶음(계획 · 현황 · 활동 · 도움)과 하위 메뉴는 허브 기능 목록 가운데 메뉴 기능 그대로(${isDept ? '학과 소속' : '트랙제'})`, () => {
      const menu = siteMenu(isDept);
      expect(menu.map((g) => g.label)).toEqual(['계획', '현황', '활동', '도움']);
      expect(menu.map((g) => g.id)).toEqual([...HUB_GROUPS]);
      const all = groupFeatures(isDept);
      for (const g of menu) {
        expect(g.hub).toBe(HUB_SCREEN[g.id]);
        expect(g.items.map((i) => [i.key, i.screen])).toEqual(all[g.id].filter((f) => f.menu && f.screen).map((f) => [f.key, f.screen]));
        expect(g.items.map((i) => i.key)).toEqual(menuFeatures(isDept)[g.id].map((f) => f.key));
        for (const i of g.items) expect(i.label).toBe(ko.hub.features[i.key as keyof typeof ko.hub.features].name);
      }
    });
  }

  // G-1: 도움 맨 앞은 사용 가이드. 기능 한눈에는 메뉴에서 내려 바닥·도움 첫 화면으로 간다(전체 메뉴 20개 이하를 지키려고)
  it('하위 메뉴(V-2): 계획 6 · 현황 3 · 활동 3 · 도움 2', () => {
    const labels = siteMenu(false).map((g) => g.items.map((i) => i.label));
    expect(labels).toEqual([
      ['진로 로드맵', '질문 3개로 계획 만들기', '트랙 추천', '트랙 바꾸면?', '만약에 비교함', '로드맵의 목표'],
      ['이수 현황', '졸업 내비', '학기 체크리스트'],
      ['비교과·자격증', '공지', '해외 프로그램'],
      ['사용 가이드', '상담'],
    ]);
  });

  it('학과 소속이면 트랙 추천 대신 전공 설계 화면(design)', () => {
    expect(siteMenu(true)[0].items.find((i) => i.key === 'explore')?.screen).toBe('design');
    expect(siteMenu(false)[0].items.find((i) => i.key === 'explore')?.screen).toBe('explore');
  });

  it('모든 메뉴 항목·바닥 링크는 실제 화면 id(주소를 바꾸지 않는다)', () => {
    for (const g of siteMenu(false)) for (const i of g.items) expect(SCREEN_IDS).toContain(i.screen);
    for (const l of FOOTER_LINKS) expect(SCREEN_IDS).toContain(l.screen);
  });

  it('바닥 링크: 자료 신뢰 · 개인정보 · 업데이트 노트 · 용어 사전 · 설정(같은 화면 두 번 없음)', () => {
    expect(FOOTER_LINKS.map((l) => ko.site.footerLinks[l.key])).toEqual(['자료 신뢰(출처·기준일)', '개인정보', '업데이트 노트', '용어 사전', '설정']);
    expect(new Set(FOOTER_LINKS.map((l) => l.screen)).size).toBe(FOOTER_LINKS.length);
  });
});

describe('켜지는 메뉴와 하위 메뉴', () => {
  it('화면이 속한 묶음의 메뉴가 켜진다. 홈 묶음·묶음 없는 화면은 없음', () => {
    expect(activeGroup('change')).toBe('plan');
    expect(activeGroup('status')).toBe('check');
    expect(activeGroup('notices')).toBe('act');
    expect(activeGroup('glossary')).toBe('help');
    expect(activeGroup('home')).toBeNull();
    expect(activeGroup('inbox')).toBeNull();
    expect(activeGroup('admin')).toBeNull();
  });

  it('하위 메뉴는 묶음 안 화면에만(묶음 첫 화면·홈 묶음·운영자 화면은 없음)', () => {
    for (const s of SCREEN_IDS) {
      const sub = subNavOf(s, false);
      const g = SCREEN_GROUP[s];
      if (isHub(s) || !g || g === 'home') expect(sub, s).toBeNull();
      else expect(sub?.id, s).toBe(g);
    }
  });

  it('하위 메뉴에서 지금 화면 강조: 이수 현황은 현황 묶음 첫째, 다른 묶음 화면(진로 로드맵)은 현황 묶음에서 켜지지 않는다', () => {
    const check = subNavOf('status', false)!;
    expect(currentItem(check, 'status')).toBe(0);
    expect(currentItem(check, 'roadmap')).toBe(-1);
    const plan = subNavOf('roadmap', false)!;
    expect(plan.items[currentItem(plan, 'roadmap')].key).toBe('roadmap');
  });
});

describe('펼침 메뉴 키보드(menuKey)', () => {
  const sizes = [10, 9, 5, 13];
  const run = (keys: string[], from: MenuState = MENU_CLOSED) => keys.reduce<MenuState>((s, k) => menuKey(s, k, sizes) ?? s, from);

  it('단추에서 Enter·Space·↓: 펼치고 첫 항목, ↑: 펼치고 끝 항목', () => {
    expect(menuKey(MENU_CLOSED, 'Enter', sizes)).toEqual({ open: 0, focus: 0, top: 0 });
    expect(menuKey(MENU_CLOSED, ' ', sizes)).toEqual({ open: 0, focus: 0, top: 0 });
    expect(menuKey(MENU_CLOSED, 'ArrowDown', sizes)).toEqual({ open: 0, focus: 0, top: 0 });
    expect(menuKey(MENU_CLOSED, 'ArrowUp', sizes)).toEqual({ open: 0, focus: 9, top: 0 });
  });

  it('단추에서 ←·→는 옆 단추(끝에서 돌아감), 닫힌 채로. Home·End 처음·끝 단추', () => {
    expect(run(['ArrowRight'])).toEqual({ open: null, focus: -1, top: 1 });
    expect(run(['ArrowLeft'])).toEqual({ open: null, focus: -1, top: 3 });
    expect(run(['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight'])).toEqual({ open: null, focus: -1, top: 0 });
    expect(run(['End'])).toEqual({ open: null, focus: -1, top: 3 });
    expect(run(['End', 'Home'])).toEqual({ open: null, focus: -1, top: 0 });
  });

  it('항목에서 ↓·↑ 다음·앞(끝에서 돌아감), Home·End', () => {
    expect(run(['Enter', 'ArrowDown', 'ArrowDown'])).toEqual({ open: 0, focus: 2, top: 0 });
    expect(run(['Enter', 'ArrowUp'])).toEqual({ open: 0, focus: 9, top: 0 });
    expect(run(['ArrowUp', 'ArrowDown'])).toEqual({ open: 0, focus: 0, top: 0 });
    expect(run(['Enter', 'End'])).toEqual({ open: 0, focus: 9, top: 0 });
    expect(run(['Enter', 'End', 'Home'])).toEqual({ open: 0, focus: 0, top: 0 });
  });

  it('항목에서 ←·→는 옆 묶음을 펼치고 첫 항목', () => {
    expect(run(['Enter', 'ArrowDown', 'ArrowRight'])).toEqual({ open: 1, focus: 0, top: 1 });
    expect(run(['Enter', 'ArrowLeft'])).toEqual({ open: 3, focus: 0, top: 3 });
  });

  it('Esc: 닫고 펼쳤던 묶음의 단추로. 닫혀 있으면 처리하지 않음', () => {
    expect(run(['ArrowRight', 'Enter', 'ArrowDown', 'Escape'])).toEqual({ open: null, focus: -1, top: 1 });
    expect(menuKey(MENU_CLOSED, 'Escape', sizes)).toBeNull();
  });

  it('Tab: 펼쳐 있으면 닫기만(포커스는 브라우저가 옮김). 닫혀 있으면 처리하지 않음', () => {
    expect(run(['Enter', 'Tab'])).toEqual({ open: null, focus: -1, top: 0 });
    expect(menuKey(MENU_CLOSED, 'Tab', sizes)).toBeNull();
  });

  it('펼친 단추에서 Enter를 다시 누르면 닫는다. 모르는 키는 null(기본 동작)', () => {
    expect(menuKey({ open: 2, focus: -1, top: 2 }, 'Enter', sizes)).toEqual({ open: null, focus: -1, top: 2 });
    expect(menuKey(MENU_CLOSED, 'a', sizes)).toBeNull();
    expect(menuKey({ open: 0, focus: 3, top: 0 }, ' ', sizes)).toBeNull();
  });

  it('같은 상태 + 같은 키 → 같은 결과', () => {
    const s: MenuState = { open: 1, focus: 4, top: 1 };
    for (const k of ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape', 'Tab']) expect(menuKey(s, k, sizes)).toEqual(menuKey(s, k, sizes));
  });
});

describe('홈 바로 가기(D-017 R-2)', () => {
  it('AC-2: 위 메뉴와 같은 네 곳(로드맵 · 졸업요건 · 비교과 · 상담), 모두 실제로 갈 수 있는 곳', async () => {
    const { HOME_SHORTCUTS } = await import('../src/features/home/viewModel');
    const { DESTINATIONS } = await import('../src/features/demo/screens');
    expect(HOME_SHORTCUTS.map((x) => ko.way.top[x.key])).toEqual(['로드맵', '졸업요건', '비교과', '상담']);
    for (const x of HOME_SHORTCUTS) expect(DESTINATIONS).toContain(x.screen);
  });
});

describe('대학 사이트식 기본 구성(D-023)', () => {
  it('맨 위 바로가기 줄: 서비스 소개·자료 신뢰·업데이트 노트', async () => {
    const { UTILITY_LINKS } = await import('../src/features/hub/siteMenu');
    expect(UTILITY_LINKS.map((l) => l.screen)).toEqual(['about', 'sources', 'changes']);
  });

  it('관련 사이트 주소는 저장소의 출처 기록(확인한 학교 기준·자료 목록)에 있는 것만', async () => {
    const { RELATED_SITES } = await import('../src/features/hub/siteMenu');
    const { readFileSync } = await import('node:fs');
    const known = readFileSync('docs/verified-facts.md', 'utf8') + readFileSync('src/data/sources/sources.json', 'utf8') + readFileSync('scripts/sources-index.mts', 'utf8');
    expect(RELATED_SITES).toHaveLength(3);
    for (const r of RELATED_SITES) expect(known.includes(r.url), r.url).toBe(true);
  });

  it('글 줄이기: 첫 화면과 서비스 소개의 설명은 한 줄 길이(40자 이하)', () => {
    const l = ko.landing;
    const a = ko.about;
    const lines = [
      l.sub,
      ...Object.values(l.core).map((c) => c.line),
      ...l.differ.map((d) => d.line),
      ...l.trustPoints.map((p) => p.line),
      ...l.steps.map((s) => s.line),
      ...l.faq.map((f) => f.a),
      l.corridor.lead,
      ...a.how.steps.map((s) => s.line),
      ...a.how.rules,
      ...a.keep.items.map((k) => k.line),
      ...a.team.roles.map((r) => r.line),
    ];
    for (const text of lines) expect(text.length, text).toBeLessThanOrEqual(40);
    for (const text of a.why.body) expect(text.length, text).toBeLessThanOrEqual(60);
  });
});
