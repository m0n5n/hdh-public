'use client';

// 로드맵 고르기(AL-2, D-040): 제목 옆 지금 로드맵 이름을 누르면 내 로드맵 목록(최대 10개)이 열린다.
// 여기서는 고르기 · 새로 만들기 · 복사 · 대표로 지정만. 이름 바꾸기와 지우기(되돌리기)는 전체 관리(/roadmap?tab=roadmaps)에서 한다.
import { ko } from '@/content/ko';
import { Icon, type IconName } from '@/components/icons';
import { Sheet, useSheetState } from '@/components/sheet';
import { Tag } from '@/components/ui';
import { comboText } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { MAX_ROADMAPS, pickerOrder, type Roadmap } from '@/lib/roadmap';
import { requestNewRoadmap } from '../onePageRequest';

const p = ko.roadmapPicker;
const ROW = 'hdh-press flex min-h-[48px] w-full items-center gap-2 rounded-box px-2 text-left text-body text-ink hover:bg-tint2 disabled:opacity-50';

export function RoadmapPicker({ roadmap }: { roadmap: Roadmap }) {
  const { roadmaps, openRoadmap, copyRoadmap, setRepresentative, showToast, go, log } = useApp();
  const sheet = useSheetState();
  const full = roadmaps.length >= MAX_ROADMAPS;
  const action = (id: string, icon: IconName, label: string, run: () => void, disabled = false) => (
    <li key={id}>
      <button type="button" data-picker={id} disabled={disabled} onClick={() => sheet.closeThen(run)} className={ROW}>
        <Icon name={icon} size={20} className="flex-none text-blue" />
        {label}
      </button>
    </li>
  );
  return (
    <>
      <button
        type="button"
        data-roadmap-picker
        aria-haspopup="dialog"
        aria-expanded={sheet.open}
        aria-label={p.open(roadmap.title)}
        onClick={sheet.show}
        className="hdh-press inline-flex min-h-[44px] min-w-0 max-w-full items-center gap-1 rounded-box border border-line bg-card px-3 text-body font-semibold text-ink"
      >
        {roadmap.representative && <Icon name="star" size={16} className="flex-none text-blue" />}
        <span className="max-w-[52vw] truncate sm:max-w-[280px]">{roadmap.title}</span>
        <Icon name="chevron-down" size={16} className="flex-none text-muted" />
      </button>
      <Sheet open={sheet.open} onClose={sheet.close} title={p.title} closeLabel={ko.roadmapSimple.close}>
        <div className="space-y-4 p-4">
          <div>
            <p className="mb-1 px-2 text-caption text-muted">{p.count(roadmaps.length, MAX_ROADMAPS)}</p>
            <ul aria-label={p.title}>
              {pickerOrder(roadmaps).map((r) => {
                const on = r.id === roadmap.id;
                return (
                  <li key={r.id}>
                    <button type="button" data-picker-item={r.id} aria-current={on ? 'true' : undefined} onClick={() => sheet.closeThen(() => openRoadmap(r.id))} className={`${ROW} py-2 ${on ? 'bg-tint2' : ''}`}>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate font-semibold">{r.title}</span>
                          {r.representative && (
                            <Tag tone="strong" icon="star">
                              {ko.roadmapSimple.representativeTag}
                            </Tag>
                          )}
                        </span>
                        <span className="block truncate text-caption text-muted">{comboText(r)}</span>
                      </span>
                      {on && <span className="flex-none text-caption font-bold text-blue">{p.opened}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          <ul className="border-t border-line-soft pt-2">
            {action('new', 'plus', p.create, () => {
              requestNewRoadmap();
              go('roadmaps');
            }, full)}
            {action('copy', 'list', p.copy, () => {
              if (!copyRoadmap(roadmap.id)) return;
              log('roadmap_copy');
              showToast(p.copied);
            }, full)}
            {!roadmap.representative &&
              action('representative', 'star', p.representative, () => {
                setRepresentative(roadmap.id);
                showToast(p.representativeDone(roadmap.title));
              })}
            {action('manage', 'settings', p.manage, () => go('roadmaps'))}
          </ul>
        </div>
      </Sheet>
    </>
  );
}
