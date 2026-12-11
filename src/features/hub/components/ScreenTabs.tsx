'use client';

// 합친 화면의 탭(V-2 → AC-2): 탭 줄은 이제 화면 제목 아래 한 줄(features/demo/SiteFrame.tsx WayTabsRow, 구성은 features/hub/wayfinding.ts)이 그린다.
// 이 틀은 탭을 가진 화면의 표시로만 남는다(둘째 탭 줄을 그리지 않는다). 탭은 여전히 주소(?tab=)로 바뀐다.
import type { ReactNode } from 'react';
import type { TabHost } from '@/features/demo/screens';

/** 탭을 가진 화면의 틀 */
export function TabbedScreen({ children }: { host: TabHost; children: ReactNode }) {
  return <>{children}</>;
}
