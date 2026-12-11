'use client';

// 공통 부품이 화면 상태(features/demo/state)를 직접 가져오지 않도록, "뒤로" 동작만 이 컨텍스트로 받는다.
import { createContext, useContext, type ReactNode } from 'react';

export interface Nav {
  canGoBack: boolean;
  back: () => void;
  /** 다른 화면의 추가 기능인 화면(예: 진로 로드맵 › 트랙 바꾸면?)에서 돌아갈 상위 화면 */
  parent?: { label: string; go: () => void };
  /** 경로 표시(M-2): 묶음 허브부터 가까운 윗단계까지(예: 계획 › 진로 로드맵). 끝 것이 parent와 같다. href는 링크 주소(D-017) */
  trail?: { label: string; go: () => void; href?: string }[];
  /** 경로 맨 앞 "홈"(D-017, 학생만). 없으면 경로를 묶음부터 */
  home?: { label: string; go: () => void; href?: string };
}

export const NavContext = createContext<Nav>({ canGoBack: false, back: () => {} });
export const useNav = (): Nav => useContext(NavContext);

/** 화면 제목 아래 하위 메뉴 한 줄(D-017, 1280px 미만): 체험 틀(Shell)이 넣고 PageTitle이 제목 아래에 그린다 */
export const SubNavContext = createContext<ReactNode>(null);
export const useSubNav = (): ReactNode => useContext(SubNavContext);

/** 화면 안 탭 한 줄(V-2, 합친 화면): 탭을 가진 화면이 넣고 PageTitle이 제목 아래(하위 메뉴 다음)에 그린다 */
export const PageTabsContext = createContext<ReactNode>(null);
export const usePageTabs = (): ReactNode => useContext(PageTabsContext);
