// 화면 id 목록(주소 /<화면>). 상태(state.tsx)와 테스트가 함께 쓴다(React·Next.js를 가져오지 않는다).
export const SCREEN_IDS = [
  'home',
  'input',
  'login',
  'status',
  'activities',
  'notices',
  'todo',
  'roadmap',
  'overseas',
  'change',
  'explore',
  'community',
  'design',
  'career',
  'portfolio',
  'admin',
  'consult',
  'consult-view',
  'advisor',
  'navigate',
  // 내비게이션 다섯 묶음의 허브와 알림함·설정(M-2, features/hub)
  'plan',
  'check',
  'act',
  'help',
  'inbox',
  'settings',
  // "만약에" 비교함(M-3, features/compare)
  'compare',
  // 용어 사전·자료 신뢰(M-4, features/glossary·features/sources)
  'glossary',
  'sources',
  // 내 데이터·개인정보·업데이트 노트(M-6, features/mydata·features/changes)
  'my-data',
  'privacy',
  'changes',
  // 질문 3개로 끝나는 계획 만들기(T-1, features/quickPlan, 주소 /plan/quick)
  'plan-quick',
  // 도움 › 기능 한눈에(T-2, features/hub uses.ts, 주소 /help/features)
  'help-features',
  // 서비스 소개(W-2, features/about, 주소 /about)
  'about',
  // 사용 가이드(G-1, features/guide, 주소 /guide)
  'guide',
  // 시간표 짜 보기(AF-6, features/timetable, 주소 /timetable)
  'timetable',
  // AK-1 간소화: 사용법 한 장(/how-to-use), 로드맵 › 비교하기(/roadmap/compare), 졸업요건 › 만약에(/whatif), 전체 메뉴 › 더 보기(/lab)
  'how-to-use',
  'roadmap-compare',
  'whatif',
  'lab',
  // AK-3 재수강 계산기(졸업요건 › 만약에 › 재수강, features/retake, 주소 /retake)
  'retake',
] as const;
export type ScreenId = (typeof SCREEN_IDS)[number];

/**
 * 합친 화면(V-2, docs/decisions.md D-020): 예전에는 따로 있던 화면이 이제 다른 화면의 탭이다.
 * 옛 이름은 그대로 쓸 수 있다(go('requirements') → /status?tab=requirements). 옛 주소(/requirements)는 next.config.ts가 새 주소로 넘기고,
 * 바로가기(#kim/requirements)는 state.tsx가 같은 표로 옮긴다. 탭 이름(tab)은 옛 화면 id 그대로다.
 */
export const MERGED = {
  roadmaps: { screen: 'roadmap', oldPath: '/roadmaps' },
  shared: { screen: 'roadmap', oldPath: '/shared' },
  requirements: { screen: 'status', oldPath: '/requirements' },
  'liberal-bingo': { screen: 'status', oldPath: '/liberal-bingo' },
  timemachine: { screen: 'navigate', oldPath: '/timemachine' },
  'diploma-preview': { screen: 'navigate', oldPath: '/diploma-preview' },
  calendar: { screen: 'todo', oldPath: '/calendar' },
  wrapped: { screen: 'todo', oldPath: '/wrapped' },
  grad: { screen: 'career', oldPath: '/grad' },
  'consult-card': { screen: 'consult', oldPath: '/consult/card' },
  questions: { screen: 'consult', oldPath: '/questions' },
} as const satisfies Record<string, { screen: ScreenId; oldPath: string }>;
export type MergedId = keyof typeof MERGED;
export const MERGED_IDS = Object.keys(MERGED) as MergedId[];

/** 옮겨 갈 곳: 화면 하나이거나 합친 화면(다른 화면의 탭) */
export type Destination = ScreenId | MergedId;

export const isMerged = (d: string): d is MergedId => Object.prototype.hasOwnProperty.call(MERGED, d);
/** 옮겨 갈 곳이 그리는 화면(합친 화면이면 그 화면을 품은 화면) */
export const screenOfDestination = (d: Destination): ScreenId => (isMerged(d) ? MERGED[d].screen : d);

/** 탭을 가진 화면과 탭 순서(첫 탭 = 화면 자신). 탭 이름은 ko.tabs */
export const SCREEN_TABS = {
  roadmap: ['roadmap', 'roadmaps', 'shared'],
  status: ['status', 'requirements', 'liberal-bingo'],
  navigate: ['navigate', 'timemachine', 'diploma-preview'],
  todo: ['todo', 'calendar', 'wrapped'],
  career: ['career', 'grad'],
  consult: ['consult', 'consult-card', 'questions'],
} as const satisfies Partial<Record<ScreenId, readonly Destination[]>>;
export type TabHost = keyof typeof SCREEN_TABS;
export type TabId = (typeof SCREEN_TABS)[TabHost][number];

/** 주소의 ?tab= 값 → 지금 탭. 모르는 값이면 첫 탭(화면 자신) */
export function tabOf(host: TabHost, tab: string | null): TabId {
  const list = SCREEN_TABS[host] as readonly string[];
  return (tab && list.includes(tab) ? tab : host) as TabId;
}

/** 옮겨 갈 수 있는 곳 전부(화면 + 합친 화면). 테스트가 링크·할 일의 연결 화면을 확인할 때 쓴다 */
export const DESTINATIONS: readonly Destination[] = [...SCREEN_IDS, ...MERGED_IDS];
