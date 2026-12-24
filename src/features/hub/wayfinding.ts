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
  portfolio: 'roadmap',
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
  // AK-1: 사용법·더 보기은 전체 메뉴(더 보기)에서만, 비교하기·만약에는 로드맵·졸업요건의 탭
  'how-to-use': null,
  lab: null,
  'roadmap-compare': 'roadmap',
  whatif: 'grad',
  retake: 'grad',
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

/**
 * 위 메뉴 한 곳의 화면 안 탭 한 줄(AK-1 간소화: 위 메뉴마다 탭 둘, 모두 8개). "더 보기" 칸은 비워 둔다.
 * 예전 탭의 기능은 지우지 않고 카드 화면(비교하기 · 만약에)이나 더 보기(/lab)로 옮겼다(CARD_PAGES). 주소는 그대로 열린다.
 * isDept: 학과 소속이면 트랙 추천 대신 전공 설계(카드에서)
 */
export function sectionTabs(top: TopId): WayTabs | null {
  const w = ko.way.tabs;
  switch (top) {
    case 'roadmap':
      return { main: [t('roadmap', w.roadmap), t('roadmap-compare', w.compareHub)], more: [] };
    case 'grad':
      return { main: [t('requirements', w.requirements), t('whatif', w.whatif)], more: [] };
    case 'activities':
      return { main: [t('activities', w.activities), t('notices', w.notices)], more: [] };
    case 'consult':
      return { main: [t('consult', w.consult), t('consult-card', w.card)], more: [] };
    case 'home':
      return null;
  }
}

/** 지금 화면의 탭 한 줄. 홈 묶음에서는 할 일 화면만 탭(할 일 · 학사일정 · 학기 돌아보기)이 있다 */
export function tabsOf(screen: ScreenId): WayTabs | null {
  if (screen === 'todo') return { main: [t('todo', ko.tabs.todo), t('calendar', ko.tabs.calendar), t('wrapped', ko.tabs.wrapped)], more: [] };
  const top = SCREEN_TOP[screen];
  return top ? sectionTabs(top) : null;
}

/**
 * 지금 자리(화면 + 탭) → 켜질 탭(AK-1). 카드 화면 안의 기능에 있으면 그 카드 화면의 탭이 켜진다.
 * 예전 탭 주소(/status = 이수 현황, /consult?tab=questions = 질문 찾기)는 새 자리(졸업요건 아래 펼침, 물어볼 곳 안 검색)의 탭이 켜진다.
 * 더 보기의 기능(교양 빙고 · 졸업장 미리보기 등)은 켜지는 탭이 없다(null)
 */
export function activeTabOf(screen: ScreenId, tab: string): Destination | null {
  const here = (tab || screen) as Destination;
  if (here in TAB_OWNER) return TAB_OWNER[here] ?? null;
  if (screen in TAB_OWNER) return TAB_OWNER[screen] ?? null;
  return here;
}
const TAB_OWNER: Partial<Record<Destination, Destination | null>> = {
  // 로드맵 › 비교하기 카드
  change: 'roadmap-compare',
  shared: 'roadmap-compare',
  explore: 'roadmap-compare',
  design: 'roadmap-compare',
  'plan-quick': 'roadmap-compare',
  // 로드맵 › 내 로드맵(목표 줄 · 시간표는 내 로드맵에서 들어간다)
  career: 'roadmap',
  grad: 'roadmap',
  timetable: 'roadmap',
  plan: 'roadmap',
  // 졸업요건 › 만약에 카드
  navigate: 'whatif',
  timemachine: 'whatif',
  retake: 'whatif',
  // 졸업요건 아래 펼침(예전 이수 현황 탭)
  status: 'requirements',
  check: 'requirements',
  // 물어볼 곳 안 검색(예전 질문 찾기 탭)
  questions: 'consult',
  act: 'activities',
  // 더 보기로 옮긴 기능
  'liberal-bingo': null,
  'diploma-preview': null,
  compare: null,
  overseas: null,
  // AL-2: 로드맵 고르기 · 내보내기 · 물어볼 곳 카드 안으로
  roadmaps: 'roadmap',
  portfolio: 'roadmap',
  community: 'consult',
};

/**
 * 예전 탭 주소 → 새 자리(AK-1 리다이렉트 표). 주소는 그대로 열리고, 그 화면이 새 자리를 그린다(켜지는 탭은 activeTabOf).
 * docs/measure/ia-before-after.md 표와 e2e(e2e/simplify-ia.e2e.ts)가 이 표를 쓴다
 */
export const OLD_TAB_MOVES: readonly { from: string; to: string; tab: Destination | null }[] = [
  { from: '/status', to: '졸업요건 › 이수 현황 펼침', tab: 'requirements' },
  { from: '/status?tab=liberal-bingo', to: '전체 메뉴 › 더 보기 › 교양 빙고', tab: null },
  { from: '/navigate', to: '졸업요건 › 만약에 › 졸업 내비', tab: 'whatif' },
  { from: '/navigate?tab=timemachine', to: '졸업요건 › 만약에 › 휴학하면?', tab: 'whatif' },
  { from: '/navigate?tab=diploma-preview', to: '전체 메뉴 › 더 보기 › 졸업장 미리보기', tab: null },
  { from: '/roadmap?tab=shared', to: '로드맵 › 비교하기 › 선배 로드맵', tab: 'roadmap-compare' },
  { from: '/roadmap?tab=roadmaps', to: '로드맵 › 이름 고르기 › 전체 관리', tab: 'roadmap' },
  { from: '/change', to: '로드맵 › 비교하기 › 트랙 바꾸면?', tab: 'roadmap-compare' },
  { from: '/explore', to: '로드맵 › 비교하기 › 트랙 조합', tab: 'roadmap-compare' },
  { from: '/plan/quick', to: '로드맵 › 비교하기 › 질문 3개로 만들기', tab: 'roadmap-compare' },
  { from: '/compare', to: '전체 메뉴 › 더 보기 › 비교함', tab: null },
  { from: '/career', to: '로드맵 › 내 로드맵의 목표 줄', tab: 'roadmap' },
  { from: '/overseas', to: '전체 메뉴 › 더 보기 › 해외', tab: null },
  { from: '/portfolio', to: '로드맵 › 내보내기 › 포트폴리오 PDF', tab: 'roadmap' },
  { from: '/consult?tab=questions', to: '상담 › 물어볼 곳 안 질문 찾기', tab: 'consult' },
  { from: '/community', to: '상담 › 물어볼 곳 › 같은 조합 학생에게 묻기', tab: 'consult' },
];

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

/** 기능 목록에 없는 들어가는 길(AK-1 사용법 · 더 보기) */
const entry = (to: Destination, name: string, desc: string, icon: IconName): WayItem => ({ to, name, desc, icon });

/** 전체 메뉴(☰) 맨 위의 다섯: 위 메뉴와 같은 이름 + 한 줄 설명 */
export function topItems(): (WayItem & { id: TopId })[] {
  const f = ko.hub.features;
  const desc: Record<TopId, string> = { home: ko.way.homeDesc, roadmap: f.roadmap.desc, grad: f.requirements.desc, activities: f.activities.desc, consult: f.consult.desc };
  return TOP_IDS.map((id) => ({ id, to: TOP[id].to, name: topName(id), desc: desc[id], icon: TOP[id].icon }));
}

/** 전체 메뉴(☰)의 "더 보기" 묶음 둘(AK-1): 자주 쓰는 곳 · 도움·자료. 메뉴에서 뺀 기능은 더 보기 한 줄로 */
export function moreGroups(): WayGroup[] {
  const g = ko.way.groups;
  return [
    {
      id: 'plan',
      label: g.plan,
      items: [entry('how-to-use', ko.howTo.title, ko.howTo.desc, 'question'), item('timetable', 'timetable', 'calendar'), item('checklist', 'todo', 'check'), item('calendar', 'calendar', 'calendar'), entry('lab', ko.cardPages.lab.title, ko.cardPages.lab.lead, 'star')],
    },
    {
      id: 'help',
      label: g.help,
      items: [item('about', 'about', 'info'), item('glossary', 'glossary', 'list'), item('settings', 'settings', 'settings'), item('myData', 'my-data', 'download')],
    },
  ];
}

/**
 * 카드 화면(AK-1): 비교하기 · 만약에 · 더 보기. 카드를 누르면 그 기능으로 간다(기능 코드는 그대로, 들어가는 길만 모았다).
 * 재수강 계산기(AK-3)는 만약에의 셋째 카드
 */
export type CardPageId = 'roadmap-compare' | 'whatif' | 'lab';
export function cardPage(id: CardPageId, isDept: boolean): WayItem[] {
  switch (id) {
    case 'roadmap-compare':
      return [item('change', 'change', 'swap'), item('shared', 'shared', 'download'), item('explore', isDept ? 'design' : 'explore', 'compass'), item('quickPlan', 'plan-quick', 'check')];
    case 'whatif':
      return [item('navigate', 'navigate', 'roadmap'), item('timemachine', 'timemachine', 'calendar'), item('retake', 'retake', 'credits')];
    case 'lab':
      return [
        item('bingo', 'liberal-bingo', 'check'),
        item('diploma', 'diploma-preview', 'award'),
        item('overseas', 'overseas', 'compass'),
        item('compare', 'compare', 'list'),
      ];
  }
}

/**
 * 어디에 있는지 한 줄(검색 결과의 위치): "로드맵", "로드맵 > 더 보기", "전체 메뉴 > 도움·자료".
 * 길이 없는 곳(운영자·교수 화면 등)은 null
 */
export function whereOf(to: Destination, isDept: boolean): string | null {
  // AK-1: 사용 가이드 · 기능 한눈에는 사용법으로 넘어간다(next.config.ts howToRedirects)
  if (to === 'guide' || to === 'help-features') return whereOf('how-to-use', isDept);
  const screen = screenOfDestination(to);
  if (to === 'home') return topName('home');
  for (const id of TOP_IDS) {
    const tabs = sectionTabs(id);
    if (!tabs) continue;
    if (tabs.main.some((x) => x.to === to)) return topName(id);
    if (tabs.more.some((x) => x.to === to)) return ko.way.where(topName(id), ko.way.more);
  }
  if (to === 'todo' || to === 'calendar' || to === 'wrapped' || to === 'inbox') return ko.way.where(topName('home'), ko.tabs.todo);
  for (const g of moreGroups()) if (g.items.some((x) => x.to === to)) return ko.way.where(ko.site.allMenu, g.label);
  // AK-1: 카드 화면 안의 기능(비교하기 · 만약에 · 더 보기)
  if (cardPage('roadmap-compare', isDept).some((x) => x.to === to)) return ko.way.where(topName('roadmap'), ko.way.tabs.compareHub);
  if (cardPage('whatif', isDept).some((x) => x.to === to)) return ko.way.where(topName('grad'), ko.way.tabs.whatif);
  if (cardPage('lab', isDept).some((x) => x.to === to)) return ko.way.where(ko.site.allMenu, ko.way.tabs.lab);
  // AL-2: 센터가 찾는 기능 셋은 가까운 화면 안에서 연다(로드맵 이름 고르기 · 내보내기 · 물어볼 곳 카드)
  if (to === 'roadmaps') return ko.way.where(topName('roadmap'), ko.roadmapPicker.title);
  if (to === 'portfolio') return ko.way.where(topName('roadmap'), ko.roadmapShare.title);
  if (to === 'community') return ko.way.where(topName('consult'), ko.way.tabs.consult);
  if (to === 'status') return ko.way.where(topName('grad'), ko.way.tabs.requirements);
  if (to === 'questions') return ko.way.where(topName('consult'), ko.way.tabs.consult);
  // 바닥에서 뺀 화면: 소개 안(자료 신뢰 · 개인정보 · 업데이트 노트)과 사용법 안(도움)
  if (to === 'sources' || to === 'privacy' || to === 'changes') return ko.way.where(ko.howTo.more.about, ko.hub.features[to].name);
  if (to === 'help') return ko.way.where(ko.howTo.title, ko.howTo.more.help);
  if (to === 'career') return ko.way.where(topName('roadmap'), ko.way.tabs.roadmap);
  const top = SCREEN_TOP[screen];
  if (!top) return null;
  // 탭에 없는 주소(예: 대학원 = 목표 화면의 한 탭)는 그 화면이 있는 자리로 말한다
  const inMore = sectionTabs(top)?.more.some((x) => screenOfDestination(x.to) === screen && screenOfDestination(x.to) !== screenOfDestination(TOP[top].to));
  return inMore ? ko.way.where(topName(top), ko.way.more) : topName(top);
}
