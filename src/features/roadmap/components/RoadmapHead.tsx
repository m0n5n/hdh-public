'use client';

// 진로 로드맵 머리(D-015): 제목 줄의 "⋯ 더보기" 메뉴(휴대폰 아래 시트, PC 드롭다운). 판정 한 줄은 RM-1에서 목표 머리(GoalHead)의 결론 한 문장으로 옮겼다.
// P-4(D-016): 더보기 맨 아래 기준일 배지는 뺐다. 적용 학번·규칙 갱신일·자료 출처는 화면 머리 ⓘ(기준·출처 시트) 맨 위 줄에 있다.
// 항목 표는 ../menu.ts가 만든다. 이 파일은 그리기와 누르기만 한다.
import { useEffect, useId, useRef, useState } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { Sheet, useSheetState } from '@/components/sheet';
import { useMedia } from '@/components/depth';
import type { RoadmapMenuGroup, RoadmapMenuItem } from '@/features/roadmap/menu';

const ROW = 'hdh-press flex min-h-[48px] w-full items-center gap-2 rounded-box px-2 text-left text-body text-ink hover:bg-tint2';

/** 더보기 안의 내용(시트·드롭다운 같은 것) */
function MenuBody({ groups, onPick }: { groups: RoadmapMenuGroup[]; onPick: (item: RoadmapMenuItem) => void }) {
  return (
    <div className="space-y-4 p-4">
      {groups.map((g) => (
        <section key={g.id} aria-label={g.title}>
          <h3 className="mb-1 text-caption font-bold text-muted">{g.title}</h3>
          <ul>
            {g.items.map((it) => (
              <li key={it.id}>
                <button type="button" data-menu={it.id} onClick={() => onPick(it)} className={ROW}>
                  <Icon name={it.icon} size={20} className="flex-none text-blue" />
                  <span className="min-w-0 flex-1">{it.label}</span>
                  {it.action.kind === 'go' || it.action.kind === 'prepare' ? <Icon name="chevron-right" size={16} className="flex-none text-muted" /> : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/**
 * "⋯ 더보기" 아이콘과 그 메뉴. 휴대폰(1024px 미만)은 아래에서 올라오는 시트(뒤로 가기로 닫힘), PC는 아이콘 아래 드롭다운.
 * run(item)은 항목의 일을 한다. 다른 화면으로 가는 항목은 시트 기록을 되돌린 뒤에 간다(closeThen).
 */
export function MoreMenu({ groups, run }: { groups: RoadmapMenuGroup[]; run: (item: RoadmapMenuItem) => void }) {
  const pc = useMedia('(min-width: 1024px)');
  const sheet = useSheetState();
  const [drop, setDrop] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const open = pc ? drop : sheet.open;
  // PC 드롭다운: 열리면 첫 항목으로 초점, Esc·바깥 누르기로 닫고 초점을 아이콘으로 돌린다
  useEffect(() => {
    if (!drop) return;
    wrap.current?.querySelector<HTMLElement>('[data-menu]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrop(false);
        opener.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setDrop(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [drop]);
  const pick = (item: RoadmapMenuItem) => {
    if (pc) {
      setDrop(false);
      run(item);
    } else sheet.closeThen(() => run(item));
  };
  const body = <MenuBody groups={groups} onPick={pick} />;
  return (
    <div ref={wrap} className="relative">
      <button
        ref={opener}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={ko.roadmapSimple.more}
        title={ko.roadmapSimple.more}
        onClick={() => (pc ? setDrop((d) => !d) : sheet.show())}
        className="hdh-press inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-box border border-line bg-card text-blue"
      >
        <Icon name="more" size={20} />
      </button>
      {pc && drop && (
        <div id={panelId} role="dialog" aria-label={ko.roadmapSimple.moreTitle} className="absolute right-0 top-full z-40 mt-2 max-h-[75vh] w-80 overflow-y-auto rounded-card border border-line-soft bg-overlay shadow-e3">
          {body}
        </div>
      )}
      {!pc && (
        <Sheet open={sheet.open} onClose={sheet.close} title={ko.roadmapSimple.moreTitle} closeLabel={ko.roadmapSimple.close}>
          <div id={panelId}>{body}</div>
        </Sheet>
      )}
    </div>
  );
}
