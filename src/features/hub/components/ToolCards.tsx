'use client';

// 골라 쓰기(D-078, 결정 91): 로드맵을 완성하면 큰 카드 네 장과 "모두 보기". 완성 전에는 "나중에 쓸 기능" 한 줄로 접어 두되 잠그지 않는다.
// 모두 보기의 목록은 ../groups.ts(메뉴와 같은 기능 표) 그대로라 기능이 늘면 여기에도 같이 늘어난다.
import { useId, useState } from 'react';
import { ko } from '@/content/ko';
import { simple } from '@/content/simple';
import { Icon, type IconName } from '@/components/icons';
import { useApp } from '@/features/demo/appContext';
import type { Destination } from '@/features/demo/screens';
import { HUB_GROUPS, groupFeatures } from '../groups';

const t = simple.tools;

export function ToolCards({ ready, lead = false }: { /** 로드맵을 완성했는지 */ ready: boolean; /** 첫 카드(시간표)를 "다음 할 일"로 크게, 나머지는 작게(D-082) */ lead?: boolean }) {
  const { go, isDept } = useApp();
  const [shown, setShown] = useState(false);
  const [all, setAll] = useState(false);
  const id = useId();
  const open = ready || shown;
  // 시간표는 주소에 학기를 주지 않으면 다음에 다닐 학기의 로드맵 과목으로 열린다
  const cards: { to: Destination; icon: IconName; name: string; desc: string }[] = [
    { to: 'timetable', icon: 'calendar', name: t.timetable.name, desc: t.timetable.desc },
    { to: 'activities', icon: 'award', name: t.activities.name, desc: t.activities.desc },
    { to: 'change', icon: 'swap', name: isDept ? t.change.dept : t.change.name, desc: t.change.desc },
    { to: 'consult-card', icon: 'community', name: t.consult.name, desc: t.consult.desc },
  ];
  const groups = groupFeatures(isDept);
  return (
    <section aria-label={ready ? t.title : t.later} data-tools={ready ? 'ready' : 'later'} className="mt-4">
      {ready ? (
        <h2 className="mb-3 text-section font-bold text-deep">{lead ? t.next : t.title}</h2>
      ) : (
        <button type="button" aria-expanded={shown} aria-controls={id} onClick={() => setShown((x) => !x)} data-tools-open className="hdh-press flex min-h-[48px] w-full items-center gap-2 rounded-card bg-card px-4 text-left text-body font-bold text-muted">
          <span className="flex-1">{t.later}</span>
          <Icon name="chevron-down" size={20} className={shown ? 'rotate-180' : ''} />
        </button>
      )}
      <div id={id} hidden={!open} className={ready ? undefined : 'mt-3'}>
        {open && (
          <>
            <ul className={`grid gap-3 ${lead ? 'grid-cols-3' : 'grid-cols-2 lg:grid-cols-4'}`}>
              {cards.map((c, i) => lead ? (
                <li key={c.to} className={i === 0 ? 'col-span-3' : undefined}>
                  {i === 0 ? (
                    <button type="button" onClick={() => go(c.to)} data-tool={c.to} data-tool-lead className="hdh-press hdh-btn-primary flex min-h-[72px] w-full items-center gap-3 rounded-card px-4 py-3 text-left text-on-blue">
                      <Icon name={c.icon} size={24} className="flex-none" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-section font-bold">{c.name}</span>
                        <span className="block text-caption">{c.desc}</span>
                      </span>
                      <Icon name="chevron-right" size={24} className="flex-none" />
                    </button>
                  ) : (
                    <button type="button" onClick={() => go(c.to)} data-tool={c.to} className="hdh-press flex h-full min-h-[52px] w-full items-center justify-center rounded-card bg-card px-2 py-2 text-center text-caption font-bold text-deep hover:bg-tint">
                      {c.name}
                    </button>
                  )}
                </li>
              ) : (
                <li key={c.to}>
                  <button type="button" onClick={() => go(c.to)} data-tool={c.to} className="hdh-press flex h-full min-h-[120px] w-full flex-col items-start gap-1 rounded-card bg-card p-4 text-left hover:bg-tint">
                    <Icon name={c.icon} size={24} className="mb-1 flex-none text-blue" />
                    <span className="text-body font-bold text-deep">{c.name}</span>
                    <span className="text-caption text-muted">{c.desc}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-center">
              <button type="button" aria-expanded={all} aria-controls={`${id}-all`} onClick={() => setAll((x) => !x)} data-tools-all className="hdh-press inline-flex min-h-[44px] items-center gap-1 px-4 text-body font-bold text-blue">
                {all ? t.less : t.all}
                <Icon name="chevron-down" size={16} className={all ? 'rotate-180' : ''} />
              </button>
            </p>
            <div id={`${id}-all`} hidden={!all} data-tools-list className="grid gap-4 rounded-card bg-card p-4 md:grid-cols-2">
              {all &&
                HUB_GROUPS.map((g) => (
                  <section key={g} aria-labelledby={`${id}-${g}`}>
                    <h3 id={`${id}-${g}`} className="mb-1 px-2 text-caption font-bold text-muted">
                      {ko.hub.groups[g].name}
                    </h3>
                    <ul>
                      {groups[g].map(
                        (f) =>
                          f.screen && (
                            <li key={f.key}>
                              <button type="button" onClick={() => go(f.screen!)} data-tool-row={f.key} className="hdh-press flex min-h-[52px] w-full items-center gap-3 rounded-box px-2 py-1 text-left hover:bg-tint2">
                                <Icon name={f.icon} size={20} className="flex-none text-blue" />
                                <span className="min-w-0">
                                  <span className="block text-body font-bold text-ink">{ko.hub.features[f.key].name}</span>
                                  <span className="block text-caption text-muted">{ko.hub.features[f.key].desc}</span>
                                </span>
                              </button>
                            </li>
                          ),
                      )}
                    </ul>
                  </section>
                ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
