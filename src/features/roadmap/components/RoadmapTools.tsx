'use client';

// 진로 로드맵 화면 위쪽의 추가 기능 버튼(D-009): 로드맵 목록, 트랙 추천, 트랙 바꾸면?, 선배 로드맵 가져오기, 해외 프로그램 비교, 졸업 내비, 휴학하면?, 졸업 미리보기.
import { Icon, type IconName } from '@/components/icons';
import { ko } from '@/content/ko';
import { useApp, type Destination } from '@/features/demo/appContext';

export function RoadmapTools({ here }: { here: 'roadmap' | 'roadmaps' }) {
  const { go, isDept } = useApp();
  const t = ko.roadmapTools;
  const items: { id: Destination; label: string; icon: IconName }[] = [
    here === 'roadmap' ? { id: 'roadmaps', label: t.list, icon: 'list' } : { id: 'roadmap', label: t.open, icon: 'star' },
    { id: isDept ? 'design' : 'explore', label: t.explore(isDept), icon: 'compass' },
    { id: 'change', label: t.change(isDept), icon: 'swap' },
    { id: 'shared', label: t.shared, icon: 'download' },
    { id: 'overseas', label: ko.overseas.tool, icon: 'compass' },
    { id: 'navigate', label: ko.nav.tool, icon: 'roadmap' },
    { id: 'timemachine', label: ko.timemachine.tool, icon: 'calendar' },
    { id: 'diploma-preview', label: ko.diploma.tool, icon: 'award' },
  ];
  return (
    <nav aria-label={t.label} className="mb-4 grid grid-cols-2 gap-2 lg:flex lg:flex-wrap">
      {items.map((it) => (
        <button key={it.id} type="button" onClick={() => go(it.id)} className="flex min-h-[48px] items-center gap-2 rounded-box border border-blue bg-card px-2 py-1 text-left text-caption font-bold text-blue lg:px-4">
          <Icon name={it.icon} />
          {it.label}
        </button>
      ))}
    </nav>
  );
}
