// 길 안내는 두 겹(AC-2, design.md "길 안내는 두 겹"): ① 위 메뉴 한 줄(누르면 바로 가는 5개) ② 화면 안 탭 한 줄(최대 3개 + "더 보기").
// 그 밖의 화면은 전체 메뉴(☰)의 "더 보기" 묶음 셋에 한 줄 설명과 함께 둔다. 화면 id·주소는 바꾸지 않는다(옛 주소 그대로 열린다).
// 이 표 하나를 위 메뉴·휴대폰 아래 탭·화면 탭·전체 메뉴·검색 결과의 위치가 함께 쓴다(tests/wayfinding.test.ts).
// 묶음 허브(/plan · /check · /act · /help)와 groups.ts는 그대로 둔다(허브 화면·기능 한눈에·가이드가 쓴다).
import { ko } from '../../content/ko';
import type { IconName } from '../../components/icons';
import { screenOfDestination, type Destination, type ScreenId } from '../demo/screens';

export const TOP_IDS = ['home', 'roadmap', 'grad', 'activities', 'consult'] as const;
export type TopId = (typeof TOP_IDS)[number];

/** 위 메뉴 다섯: 누르면 바로 가는 곳과 아이콘(휴대폰 아래 탭) */
export const TOP: Record<TopId, { to: Destination; icon: IconName }> = {
  home: { to: 'home', icon: 'home' },
  roadmap: { to: 'roadmap', icon: 'roadmap' },
  grad: { to: 'requirements', icon: 'credits' },
  activities: { to: 'activities', icon: 'award' },
  consult: { to: 'consult', icon: 'community' },
};
export const topName = (id: TopId): string => ko.way.top[id];

/**
 * 화면 → 위 메뉴에서 밑줄이 그어질 곳. null이면 전체 메뉴에서만 들어가는 깊은 화면("← 돌아가기" 하나만 보인다).
 * 예전 4묶음(계획 · 현황 · 활동 · 도움)의 화면이 어디로 갔는지는 docs/feature-audit.md "AC-2" 표와 같다.
 */
export const SCREEN_TOP: Record<ScreenId, TopId | null> = {
  home: 'home',
  inbox: 'home',
  todo: 'home',
  input: 'home',
  login: 'home',
  // 예전 "계획"
  plan: 'roadmap',
  roadmap: 'roadmap',
  'plan-quick': 'roadmap',
  explore: 'roadmap',
  design: 'roadmap',
  change: 'roadmap',
  compare: 'roadmap',
  timetable: 'roadmap',
  career: 'roadmap',
  // 예전 "현황"
  check: 'grad',
  status: 'grad',
  navigate: 'grad',
  // 예전 "활동"
  act: 'activities',
  activities: 'activities',
  notices: 'activities',
  overseas: 'activities',
  portfolio: 'activities',
  // 예전 "도움" 가운데 상담
  consult: 'consult',
  community: 'consult',
  // 전체 메뉴에서만 들어가는 화면
  help: null,
  guide: null,
  'help-features': null,
  glossary: null,
  sources: null,
  settings: null,
  'my-data': null,
  privacy: null,
  changes: null,
  about: null,
  'consult-view': null,
  advisor: null,
  admin: null,
};
export const topOf = (s: ScreenId): TopId | null => SCREEN_TOP[s];
/** "← 돌아가기"를 보일 깊은 화면(학생 화면 가운데 위 메뉴에 속하지 않는 곳) */
export const isDeep = (s: ScreenId): boolean => SCREEN_TOP[s] === null;

export interface WayTab {
  to: Destination;
  label: string;
}
export interface WayTabs {
  /** 한 줄에 늘 보이는 탭(최대 3개) */
  main: WayTab[];
  /** "더 보기" 안 */
  more: WayTab[];
}

const t = (to: Destination, label: string): WayTab => ({ to, label });

/** 위 메뉴 한 곳의 화면 안 탭 한 줄. isDept: 학과 소속이면 트랙 추천 대신 전공 설계 */
export function sectionTabs(top: TopId, isDept: boolean): WayTabs | null {
  const w = ko.way.tabs;
  switch (top) {
    case 'roadmap':
      return {
        main: [t('roadmap', w.roadmap), t('change', isDept ? w.changeDept : w.change), t('shared', w.shared)],
        more: [t('plan-quick', w.quick), t(isDept ? 'design' : 'explore', isDept ? w.design : w.explore), t('compare', w.compare), t('roadmaps', w.roadmaps), t('career', w.career)],
      };
    case 'grad':
      return { main: [t('requirements', w.requirements), t('status', w.status), t('navigate', w.navigate)], more: [t('liberal-bingo', w.bingo), t('timemachine', w.timemachine), t('diploma-preview', w.diploma)] };
    case 'activities':
      return { main: [t('activities', w.activities), t('notices', w.notices), t('overseas', w.overseas)], more: [t('portfolio', w.portfolio)] };
    case 'consult':
      return { main: [t('consult', w.consult), t('consult-card', w.card), t('questions', w.questions)], more: [t('community', w.community)] };
    case 'home':
      return null;
  }
}

/** 지금 화면의 탭 한 줄. 홈 묶음에서는 할 일 화면만 탭(할 일 · 학사일정 · 학기 돌아보기)이 있다 */
export function tabsOf(screen: ScreenId, isDept: boolean): WayTabs | null {
  if (screen === 'todo') return { main: [t('todo', ko.tabs.todo), t('calendar', ko.tabs.calendar), t('wrapped', ko.tabs.wrapped)], more: [] };
  const top = SCREEN_TOP[screen];
  return top ? sectionTabs(top, isDept) : null;
}

export interface WayItem {
  to: Destination;
  name: string;
  /** 한 줄 설명(기능 목록 데이터 src/data/guide/features.json의 desc) */
  desc: string;
  icon: IconName;
}
export interface WayGroup {
  id: 'plan' | 'act' | 'help';
  label: string;
  items: WayItem[];
}

type FeatureKey = keyof typeof ko.hub.features;
const item = (key: FeatureKey, to: Destination, icon: IconName): WayItem => ({ to, name: ko.hub.features[key].name, desc: ko.hub.features[key].desc, icon });

/** 전체 메뉴(☰) 맨 위의 다섯: 위 메뉴와 같은 이름 + 한 줄 설명 */
export function topItems(): (WayItem & { id: TopId })[] {
  const f = ko.hub.features;
  const desc: Record<TopId, string> = { home: ko.way.homeDesc, roadmap: f.roadmap.desc, grad: f.requirements.desc, activities: f.activities.desc, consult: f.consult.desc };
  return TOP_IDS.map((id) => ({ id, to: TOP[id].to, name: topName(id), desc: desc[id], icon: TOP[id].icon }));
}

/** 전체 메뉴(☰)의 "더 보기" 묶음 셋: 위 메뉴와 화면 탭에 없는 화면을 한 줄 설명과 함께 */
export function moreGroups(isDept: boolean): WayGroup[] {
  const g = ko.way.groups;
  return [
    {
      id: 'plan',
      label: g.plan,
      items: [item('quickPlan', 'plan-quick', 'check'), item('explore', isDept ? 'design' : 'explore', 'compass'), item('compare', 'compare', 'list'), item('checklist', 'todo', 'check'), item('calendar', 'calendar', 'calendar')],
    },
    { id: 'act', label: g.act, items: [item('notices', 'notices', 'news'), item('overseas', 'overseas', 'compass'), item('portfolio', 'portfolio', 'portfolio'), item('community', 'community', 'community')] },
    {
      id: 'help',
      label: g.help,
      items: [
        item('guide', 'guide', 'compass'),
        item('features', 'help-features', 'search'),
        item('glossary', 'glossary', 'list'),
        item('sources', 'sources', 'info'),
        item('changes', 'changes', 'news'),
        item('about', 'about', 'info'),
        item('settings', 'settings', 'settings'),
        item('myData', 'my-data', 'download'),
        item('privacy', 'privacy', 'info'),
      ],
    },
  ];
}

/**
 * 어디에 있는지 한 줄(검색 결과의 위치): "로드맵", "로드맵 > 더 보기", "전체 메뉴 > 도움·자료".
 * 길이 없는 곳(운영자·교수 화면 등)은 null
 */
export function whereOf(to: Destination, isDept: boolean): string | null {
  const screen = screenOfDestination(to);
  if (to === 'home') return topName('home');
  for (const id of TOP_IDS) {
    const tabs = sectionTabs(id, isDept);
    if (!tabs) continue;
    if (tabs.main.some((x) => x.to === to)) return topName(id);
    if (tabs.more.some((x) => x.to === to)) return ko.way.where(topName(id), ko.way.more);
  }
  if (to === 'todo' || to === 'calendar' || to === 'wrapped' || to === 'inbox') return ko.way.where(topName('home'), ko.tabs.todo);
  for (const g of moreGroups(isDept)) if (g.items.some((x) => x.to === to || x.to === screen)) return ko.way.where(ko.site.allMenu, g.label);
  const top = SCREEN_TOP[screen];
  if (!top) return null;
  // 탭에 없는 주소(예: 대학원 = 목표 화면의 한 탭)는 그 화면이 있는 자리로 말한다
  const inMore = sectionTabs(top, isDept)?.more.some((x) => screenOfDestination(x.to) === screen && screenOfDestination(x.to) !== screenOfDestination(TOP[top].to));
  return inMore ? ko.way.where(topName(top), ko.way.more) : topName(top);
}
