'use client';

// 합친 화면의 탭을 처음 열 때 그 화면 코드를 받는 동안(V-2). 불러오는 중 모양은 다른 화면과 같다(D-018)
import { LoadingState } from '@/components/ui';
import { ko } from '@/content/ko';

export function TabLoading() {
  return (
    <div className="mx-auto max-w-[420px] pt-16">
      <LoadingState title={ko.ui.loadingText} />
    </div>
  );
}
