'use client';

// 졸업요건(/status?tab=requirements) = 졸업요건 + 아래 "자세한 표" 펼침 안의 이수 현황(AK-1 → AN-4).
// 합친 화면(V-2, docs/decisions.md D-020): 탭은 주소(?tab=)로 고른다. 예전 이수 현황 주소(/status)는 같은 화면을 펼친 채로 연다.
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import { TabbedScreen } from '@/features/hub/components/ScreenTabs';
import { Status, Requirements } from './Status';

export function StatusScreen() {
  const { tab } = useApp();
  return (
    <TabbedScreen host="status">
      <Requirements detailOpen={tab === 'status'}>
        <h2 className="mb-4 text-section text-deep">{ko.statusScreen.foldTitle}</h2>
        <Status embedded />
      </Requirements>
    </TabbedScreen>
  );
}
