// 홈페이지형 틀(D-017): 머리 가로 메뉴 4개(계획 · 현황 · 활동 · 도움)와 펼침 메뉴, 휴대폰 전체 메뉴, 왼쪽 하위 메뉴, 바닥 링크.
// 메뉴 구성은 groups.ts(묶음과 화면 목록)를 그대로 쓴다. 화면 id·주소는 바꾸지 않는다(tests/site-menu.test.ts).
// 키보드 동작(menuKey)은 화면 부품과 떼어 순수 함수로 둔다: 같은 상태 + 같은 키 → 같은 다음 상태.
import { ko } from '../../content/ko';
import type { IconName } from '../../components/icons';
import type { ScreenId } from '../demo/screens';
import { HUB_GROUPS, HUB_SCREEN, groupOf, isHub, menuFeatures, type HubGroupId } from './groups';

export interface SiteMenuItem {
  /** 기능 이름 키(ko.hub.features) */
  key: string;
  label: string;
  screen: ScreenId;
  icon: IconName;
}
export interface SiteMenuGroup {
  id: HubGroupId;
  label: string;
  /** 묶음 첫 화면(/plan, /check, /act, /help) */
  hub: ScreenId;
  items: SiteMenuItem[];
}

/** 머리 가로 메뉴 4묶음과 하위 메뉴. 메뉴 기능(groups.ts menu)만, 순서는 groups.ts 그대로(V-2: 전체 메뉴에 보이는 화면 20개 이하) */
export function siteMenu(isDept: boolean): SiteMenuGroup[] {
  const all = menuFeatures(isDept);
  return HUB_GROUPS.map((g) => ({
    id: g,
    label: ko.hub.groups[g].name,
    hub: HUB_SCREEN[g],
    items: all[g].map((f) => ({ key: f.key, label: ko.hub.features[f.key].name, screen: f.screen, icon: f.icon })),
  }));
}

/** 지금 화면이 켤 머리 메뉴(묶음). 홈 묶음·묶음 없는 화면은 null */
export function activeGroup(screen: ScreenId): HubGroupId | null {
  const g = groupOf(screen);
  return g && g !== 'home' ? g : null;
}

/**
 * 왼쪽 하위 메뉴(PC)·제목 아래 가로 하위 메뉴(휴대폰): 지금 화면이 속한 묶음의 하위 화면 목록.
 * 묶음 첫 화면(허브)은 그 화면이 같은 목록을 본문으로 보여 주므로 하위 메뉴를 두지 않는다. 홈 묶음·묶음 없는 화면도 없음
 */
export function subNavOf(screen: ScreenId, isDept: boolean): SiteMenuGroup | null {
  if (isHub(screen)) return null;
  const g = activeGroup(screen);
  if (!g) return null;
  return siteMenu(isDept).find((x) => x.id === g) ?? null;
}

/** 하위 메뉴에서 켤 항목: 같은 화면을 가리키는 첫 항목(수업 스타일처럼 다른 묶음 화면을 가리키는 항목은 그 묶음에서만 켜진다) */
export function currentItem(group: SiteMenuGroup, screen: ScreenId): number {
  return group.items.findIndex((i) => i.screen === screen);
}

/**
 * 바닥 링크(모든 화면 공통): 자료 신뢰(기준·출처·자료 기준일이 한 화면, /sources), 개인정보, 업데이트 노트, 용어 사전, 설정.
 * "자료 기준일"은 자료 신뢰 화면의 확인일·다음 확인 줄이라 따로 두지 않는다(같은 화면 링크 두 번 금지).
 * 설정은 V-2에서 메뉴에서 내려 여기로 옮겼다(내 데이터는 설정 화면 안 링크)
 */
export const FOOTER_LINKS: readonly { key: 'sources' | 'privacy' | 'changes' | 'glossary' | 'settings'; screen: ScreenId }[] = [
  { key: 'sources', screen: 'sources' },
  { key: 'privacy', screen: 'privacy' },
  { key: 'changes', screen: 'changes' },
  { key: 'glossary', screen: 'glossary' },
  { key: 'settings', screen: 'settings' },
];

/** 로그인 전 위 메뉴(D-022): 가운데 메뉴(서비스 소개·기능·자료 신뢰·도움) */
export const GUEST_MENU: readonly { key: 'about' | 'features' | 'sources' | 'help'; screen: ScreenId }[] = [
  { key: 'about', screen: 'about' },
  { key: 'features', screen: 'help-features' },
  { key: 'sources', screen: 'sources' },
  { key: 'help', screen: 'help' },
];

/** 맨 위 얇은 바로가기 줄(D-023) */
export const UTILITY_LINKS: readonly { key: 'about' | 'sources' | 'changes'; screen: ScreenId }[] = [
  { key: 'about', screen: 'about' },
  { key: 'sources', screen: 'sources' },
  { key: 'changes', screen: 'changes' },
];

/** 바닥 "관련 사이트"(D-023): 저장소의 출처 기록(docs/verified-facts.md, src/data/sources)에 있는 학교 주소만 */
export const RELATED_SITES: readonly { key: 'haksa' | 'timetable' | 'portal'; url: string }[] = [
  { key: 'haksa', url: 'https://www.hansung.ac.kr/hansung/6234/subview.do' },
  { key: 'timetable', url: 'https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp' },
  { key: 'portal', url: 'https://hsportal.hansung.ac.kr/ko/program/all' },
];

/** 큰 바닥 4단(D-022)의 링크 세 단. FOOTER_LINKS의 화면은 모두 여기에 들어 있다 */
export const FOOTER_COLUMNS = {
  service: [
    { key: 'home', screen: 'home' },
    { key: 'about', screen: 'about' },
    { key: 'changes', screen: 'changes' },
  ],
  features: [
    { key: 'guide', screen: 'guide' },
    { key: 'features', screen: 'help-features' },
    { key: 'help', screen: 'help' },
    { key: 'glossary', screen: 'glossary' },
  ],
  data: [
    { key: 'sources', screen: 'sources' },
    { key: 'privacy', screen: 'privacy' },
    { key: 'settings', screen: 'settings' },
  ],
} as const satisfies Record<string, readonly { key: string; screen: ScreenId }[]>;

// ---------- 펼침 메뉴 키보드(학교 홈페이지의 펼침 메뉴, WAI-ARIA disclosure navigation) ----------

/** open: 펼친 묶음 순서(없으면 null). focus: 펼친 묶음 안에서 포커스가 있는 하위 항목(-1이면 머리 메뉴 단추) */
export interface MenuState {
  open: number | null;
  focus: number;
  /** 머리 메뉴 단추 가운데 포커스가 있는 것 */
  top: number;
}
export const MENU_CLOSED: MenuState = { open: null, focus: -1, top: 0 };

/**
 * 키 하나에 대한 다음 상태. sizes[i]는 i번째 묶음의 하위 항목 수(묶음 첫 화면 항목 포함).
 * - 머리 단추에서: Enter·Space·↓ 펼치고 첫 항목으로, ↑ 펼치고 끝 항목으로, ←·→ 옆 단추로(펼쳐 있으면 옆 묶음을 펼친 채), Home·End 처음·끝 단추
 * - 하위 항목에서: ↓·↑ 다음·앞 항목(끝에서 돌아감), Home·End 처음·끝 항목, ←·→ 옆 묶음을 펼치고 첫 항목
 * - Esc: 닫고 머리 단추로. Tab: 닫는다(포커스는 브라우저가 옮긴다)
 * 처리하지 않은 키는 null(기본 동작 그대로)
 */
export function menuKey(state: MenuState, key: string, sizes: readonly number[]): MenuState | null {
  const n = sizes.length;
  if (n === 0) return null;
  const wrap = (i: number) => (i + n) % n;
  const inItems = state.open !== null && state.focus >= 0;
  if (key === 'Escape') return state.open === null ? null : { open: null, focus: -1, top: state.open };
  if (key === 'Tab') return state.open === null ? null : { ...MENU_CLOSED, top: state.top };
  if (!inItems) {
    const t = state.top;
    switch (key) {
      case 'Enter':
      case ' ':
        return state.open === t ? { open: null, focus: -1, top: t } : { open: t, focus: 0, top: t };
      case 'ArrowDown':
        return { open: t, focus: 0, top: t };
      case 'ArrowUp':
        return { open: t, focus: Math.max(0, sizes[t] - 1), top: t };
      case 'ArrowRight':
      case 'ArrowLeft': {
        const next = wrap(t + (key === 'ArrowRight' ? 1 : -1));
        return { open: state.open === null ? null : next, focus: -1, top: next };
      }
      case 'Home':
        return { open: null, focus: -1, top: 0 };
      case 'End':
        return { open: null, focus: -1, top: n - 1 };
      default:
        return null;
    }
  }
  const g = state.open as number;
  const size = sizes[g];
  switch (key) {
    case 'ArrowDown':
      return { ...state, focus: (state.focus + 1) % size };
    case 'ArrowUp':
      return { ...state, focus: (state.focus - 1 + size) % size };
    case 'Home':
      return { ...state, focus: 0 };
    case 'End':
      return { ...state, focus: size - 1 };
    case 'ArrowRight':
    case 'ArrowLeft': {
      const next = wrap(g + (key === 'ArrowRight' ? 1 : -1));
      return { open: next, focus: 0, top: next };
    }
    default:
      return null;
  }
}
