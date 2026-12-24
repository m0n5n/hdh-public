// 내비게이션 다섯 묶음(M-2): 홈 · 계획 · 현황(확인) · 활동 · 도움. 주소는 그대로 두고, 화면마다 속한 묶음만 정한다.
// 머리 가로 메뉴·펼침 메뉴·휴대폰 전체 메뉴(D-017, siteMenu.ts)·화면 머리의 경로 표시·묶음 첫 화면이 이 표 하나를 쓴다(tests/home-hub.test.ts가 모든 화면이 한 묶음에 있는지 본다).
import { ko } from '../../content/ko';
import type { IconName } from '../../components/icons';
import type { SectionId } from '../../components/palette';
import { isRetired, screenOfDestination, type Destination, type ScreenId } from '../demo/screens';

export const GROUP_IDS = ['home', 'plan', 'check', 'act', 'help'] as const;
export type GroupId = (typeof GROUP_IDS)[number];
/** 홈을 뺀 네 묶음(홈의 묶음 카드, 허브 화면) */
export type HubGroupId = Exclude<GroupId, 'home'>;
export const HUB_GROUPS: readonly HubGroupId[] = ['plan', 'check', 'act', 'help'];

/** 묶음 허브 화면(주소 /plan, /check, /act, /help) */
export const HUB_SCREEN: Record<GroupId, ScreenId> = { home: 'home', plan: 'plan', check: 'check', act: 'act', help: 'help' };
/** 묶음의 섹션 색(D-014, tokens.css sec-*). 홈은 섹션 색이 없다(파랑 기본) */
export const GROUP_SECTION: Record<GroupId, SectionId | null> = { home: null, plan: 'plan', check: 'check', act: 'act', help: 'help' };
/** 화면 → 섹션. 묶음이 없거나 홈 묶음이면 null */
export const sectionOf = (s: ScreenId): SectionId | null => {
  const g = SCREEN_GROUP[s];
  return g ? GROUP_SECTION[g] : null;
};

type FeatureKey = keyof typeof ko.hub.features;
export interface HubFeature {
  key: FeatureKey;
  /** 연결 화면(합친 화면이면 품은 화면의 탭). 아직 없는 화면은 null: "곧 열려요"로 보인다 */
  screen: Destination | null;
  icon: IconName;
  /**
   * 머리 메뉴·전체 메뉴(☰)·하위 메뉴에 두는지(V-2, D-020). 아니면 묶음 첫 화면 목록·기능 한눈에·검색·화면 안 링크로만 간다(내리기),
   * 또는 품은 화면의 탭으로 간다(합치기)
   */
  menu: boolean;
}

const f = (key: FeatureKey, screen: Destination | null, icon: IconName, menu = false): HubFeature => ({ key, screen, icon, menu });
/** 메뉴에 두는 기능 */
const m = (key: FeatureKey, screen: ScreenId, icon: IconName): HubFeature => f(key, screen, icon, true);

/**
 * 묶음마다 기능 목록(허브 화면의 한 줄 목록·기능 한눈에·첫 화면 "더 있어요"·검색이 쓴다). 홈 묶음 카드는 D-016 P-3에서 뺐다(머리 메뉴가 같은 일).
 * 메뉴에는 m(메뉴 기능)만 보인다(V-2: 전체 메뉴에 보이는 화면 20개 이하). f는 탭으로 합친 기능과 메뉴에서 내린 기능.
 * isDept: 학과 소속이면 트랙 추천 대신 전공 설계(design) 화면
 */
export function groupFeatures(isDept: boolean): Record<HubGroupId, HubFeature[]> {
  const all = allFeatures(isDept);
  const live = (list: HubFeature[]) => list.filter((x) => x.screen === null || !isRetired(x.screen));
  return { plan: live(all.plan), check: live(all.check), act: live(all.act), help: live(all.help) };
}

/** 내린 기능까지 모두(기능 목록 데이터 features.json과 맞춰 볼 때) */
export function allFeatures(isDept: boolean): Record<HubGroupId, HubFeature[]> {
  return {
    plan: [
      m('roadmap', 'roadmap', 'roadmap'),
      // T-1: 질문 3개로 끝나는 계획 만들기(/plan/quick). 홈·로드맵·온보딩에서도 들어간다
      m('quickPlan', 'plan-quick', 'check'),
      m('explore', isDept ? 'design' : 'explore', 'compass'),
      m('change', 'change', 'swap'),
      m('compare', 'compare', 'list'),
      // AF-6: 시간표 짜 보기(로드맵 학기 시트 · 홈 "다음 학기 과목"에서도 들어간다)
      f('timetable', 'timetable', 'calendar'),
      m('career', 'career', 'target'),
      // 진로 로드맵의 탭(V-2)
      f('roadmaps', 'roadmaps', 'list'),
      f('shared', 'shared', 'download'),
    ],
    check: [
      m('status', 'status', 'credits'),
      m('navigate', 'navigate', 'roadmap'),
      m('checklist', 'todo', 'check'),
      // 이수 현황·졸업 내비·할 일의 탭과 화면 안 구역(V-2)
      f('requirements', 'requirements', 'list'),
      f('bingo', 'liberal-bingo', 'check'),
      f('timemachine', 'timemachine', 'calendar'),
      // AK-3 재수강 계산기(졸업요건 › 만약에)
      f('retake', 'retake', 'credits'),
      f('fill', 'navigate', 'plus'),
      f('diploma', 'diploma-preview', 'award'),
      f('calendar', 'calendar', 'calendar'),
      f('wrapped', 'wrapped', 'star'),
      f('style', 'roadmap', 'star'),
    ],
    act: [
      m('activities', 'activities', 'award'),
      m('notices', 'notices', 'news'),
      m('overseas', 'overseas', 'compass'),
      // 진로 목표의 탭(V-2)
      f('grad', 'grad', 'target'),
      // 비교과·자격증에서 이어지는 화면(V-2 내리기: 진로 로드맵 더보기·기능 한눈에·검색)
      f('portfolio', 'portfolio', 'portfolio'),
    ],
    help: [
      // T-2: 모든 기능을 "이럴 때 써요" 문장으로 찾는 목록(/help/features)
      // G-1: 메뉴의 도움 맨 앞은 사용 가이드. 기능 한눈에는 메뉴에서 내려(전체 메뉴 20개 이하, V-2) 도움 첫 화면·바닥·검색·가이드에서 간다
      f('features', 'help-features', 'search'),
      // G-1: 사용 가이드(/guide). 실제 화면을 움직여 보여 주는 재현 장면
      m('guide', 'guide', 'compass'),
      m('consult', 'consult', 'community'),
      // 상담의 탭(V-2)
      f('consultCard', 'consult-card', 'list'),
      f('questions', 'questions', 'question'),
      // 바닥 링크로 가는 화면(V-2 내리기)
      f('glossary', 'glossary', 'list'),
      f('sources', 'sources', 'info'),
      f('settings', 'settings', 'settings'),
      f('myData', 'my-data', 'download'),
      f('privacy', 'privacy', 'info'),
      f('changes', 'changes', 'news'),
      // 서비스 소개(W-2): 바닥·로그인 전 위 메뉴로 가는 화면
      f('about', 'about', 'info'),
      // 트랙 바꾸면?에서 이어지는 화면(V-2 내리기)
      f('community', 'community', 'community'),
    ],
  };
}

/** 메뉴(머리 메뉴·전체 메뉴·하위 메뉴)에 두는 기능만 */
export function menuFeatures(isDept: boolean): Record<HubGroupId, (HubFeature & { screen: ScreenId })[]> {
  const all = groupFeatures(isDept);
  const pick = (list: HubFeature[]) => list.filter((x): x is HubFeature & { screen: ScreenId } => x.menu && x.screen !== null && screenOfDestination(x.screen) === x.screen);
  return { plan: pick(all.plan), check: pick(all.check), act: pick(all.act), help: pick(all.help) };
}

/**
 * 화면 → 묶음. 머리 메뉴의 켜짐과 경로 표시(홈 › 묶음 › 화면)에 쓴다.
 * 홈 묶음: 처음 화면·알림함·시작 흐름. 운영자·교수 화면은 묶음이 없다(null).
 */
export const SCREEN_GROUP: Record<ScreenId, GroupId | null> = {
  home: 'home',
  inbox: 'home',
  input: 'home',
  login: 'home',
  plan: 'plan',
  roadmap: 'plan',
  explore: 'plan',
  design: 'plan',
  change: 'plan',
  career: 'plan',
  compare: 'plan',
  timetable: 'plan',
  'plan-quick': 'plan',
  check: 'check',
  status: 'check',
  todo: 'check',
  navigate: 'check',
  act: 'act',
  activities: 'act',
  notices: 'act',
  overseas: 'act',
  help: 'help',
  consult: 'help',
  community: 'help',
  portfolio: 'act',
  settings: 'help',
  glossary: 'help',
  sources: 'help',
  'my-data': 'help',
  privacy: 'help',
  changes: 'help',
  'help-features': 'help',
  guide: 'help',
  about: 'help',
  'how-to-use': 'help',
  'roadmap-compare': 'plan',
  whatif: 'check',
  retake: 'check',
  lab: 'help',
  'consult-view': null,
  advisor: null,
  admin: null,
};

export const groupOf = (s: ScreenId): GroupId | null => SCREEN_GROUP[s];
export const isHub = (s: ScreenId): boolean => (Object.values(HUB_SCREEN) as ScreenId[]).includes(s);

/**
 * 경로 표시의 윗단계(가까운 것이 끝): 묶음 허브, 그리고 진로 로드맵의 추가 기능이면 진로 로드맵.
 * 묶음 허브·홈 자신과 묶음이 없는 화면은 빈 목록.
 */
export function trailOf(s: ScreenId, roadmapTools: readonly ScreenId[]): ScreenId[] {
  const g = SCREEN_GROUP[s];
  if (!g || isHub(s)) return [];
  const hub = HUB_SCREEN[g];
  if (roadmapTools.includes(s) && g === 'plan') return [hub, 'roadmap'];
  // 졸업 내비는 확인 묶음이지만 진로 로드맵에서 들어오는 일이 많아 묶음 허브만 둔다
  return [hub];
}

export const groupName = (g: GroupId): string => ko.hub.groups[g].name;
