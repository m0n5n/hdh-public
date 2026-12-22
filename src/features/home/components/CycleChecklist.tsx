'use client';

// 이번 학기 체크리스트(홈과 졸업요건 화면이 함께 쓴다). 홈 전체(HomeHub.tsx)를 받지 않게 따로 둔다.
import { useState } from 'react';
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import { Icon } from '@/components/icons';
import { haptic } from '@/components/haptics';
import { motionMs, useAfterFirstPaint, useEnterClass } from '@/components/motion';
import { compactCycleRows, splitCycleRows, type CycleView } from '../viewModel';
import { hubActions } from '../store';

/**
 * 이번 학기 학기 사이클: 시기·남은 날·체크 진행 + 체크리스트(compact면 아직 안 한 것 3개, viewModel compactCycleRows).
 * 홈(compact)에서 체크하면 줄이 그어지고(base) 아래로 접힌 뒤(base) 체크가 반영되어 다음 항목이 올라온다(D-014). 움직임 줄이기면 바로 반영
 */
export function CycleChecklist({ cycle, compact = false, bare = false }: { cycle: CycleView; compact?: boolean; /** 제목 줄을 그리지 않는다(홈 카드가 맨 위 답으로 이미 보인다, D-016) */ bare?: boolean }) {
  const { go, studentId } = useApp();
  const [leaving, setLeaving] = useState<string | null>(null);
  const painted = useAfterFirstPaint();
  if (!cycle.known) return <p className="text-caption text-muted">{cycle.title}</p>;
  const split = splitCycleRows(cycle);
  // AC-1: 기간이 지난 항목(예: 12월의 "수강 포기 기한 확인 9.9~9.10")은 할 일로 보이지 않는다. 홈은 빼고, 체크리스트 전체에서는 "지남 n"으로 접는다
  const rows = compact ? compactCycleRows(cycle, 3) : split.live;
  const toggle = (id: string, done: boolean) => {
    if (!cycle.termKey) return;
    const termKey = cycle.termKey;
    if (!compact || done || leaving) return hubActions.toggleCheck(studentId, termKey, id);
    haptic();
    const wait = motionMs('base') * 2;
    if (wait === 0) return hubActions.toggleCheck(studentId, termKey, id);
    setLeaving(id);
    window.setTimeout(() => {
      hubActions.toggleCheck(studentId, termKey, id);
      setLeaving(null);
    }, wait);
  };
  return (
    <div>
      {!bare && <p className="text-body font-bold text-deep">{cycle.title}</p>}
      <p className="text-caption text-muted">{cycle.until}</p>
      <div className="mt-2 flex items-center gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuenow={cycle.progress.done} aria-valuemin={0} aria-valuemax={cycle.progress.total} aria-label={cycle.progress.text}>
          <div className="h-full rounded-full bg-blue" style={{ width: `${cycle.progress.percent}%` }} />
        </div>
        <span className="text-caption font-bold tabular-nums text-ink">{cycle.progress.text}</span>
      </div>
      {compact && rows.length === 0 ? (
        <p className="mt-2 text-caption text-muted">{ko.cycle.allChecked}</p>
      ) : (
        <ul aria-label={ko.cycle.listLabel} className="mt-2 space-y-1">
          {rows.map((r) => (
            <CycleRow key={r.id} row={r} leaving={leaving === r.id} enter={painted && compact} onToggle={() => toggle(r.id, r.done)} onGo={() => go(r.to)} />
          ))}
        </ul>
      )}
      {!compact && split.past.length > 0 && (
        <details className="mt-1" data-cycle-past>
          <summary className="hdh-press inline-flex min-h-[44px] cursor-pointer items-center text-caption font-bold text-muted">{ko.cycle.past(split.past.length)}</summary>
          <ul className="space-y-1">
            {split.past.map((r) => (
              <li key={r.id} className="flex min-h-[44px] flex-col justify-center px-2 text-caption text-muted">
                <span>{r.label}</span>
                {r.date && <span className="text-small">{r.date}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function CycleRow({ row: r, leaving, enter, onToggle, onGo }: { row: CycleView['rows'][number]; leaving: boolean; enter: boolean; onToggle: () => void; onGo: () => void }) {
  // 체크로 빠진 항목 대신 새로 올라온 항목만 아래에서 올라온다(처음부터 있던 항목은 그대로)
  const enterClass = useEnterClass(enter, 'hdh-rise-in');
  const checked = r.done || leaving;
  return (
    <li className={`flex min-h-[48px] items-center gap-1 ${leaving ? 'hdh-fold-out' : enterClass}`}>
      <button type="button" role="checkbox" aria-checked={checked} aria-label={ko.cycle.check(r.label)} onClick={onToggle} className="hdh-press flex min-h-[44px] min-w-[44px] flex-none items-center justify-center">
        <span className={`flex h-6 w-6 items-center justify-center rounded-chip border ${checked ? 'border-blue bg-blue text-on-blue' : 'border-field bg-card'}`}>{checked && <Icon name="check" size={16} />}</span>
      </button>
      <button type="button" onClick={onGo} className="hdh-press flex min-h-[44px] min-w-0 flex-1 flex-col justify-center rounded-box px-1 text-left hover:bg-tint2">
        <span className={`self-start text-caption font-semibold ${r.done ? 'text-muted line-through' : leaving ? 'hdh-strike-line text-muted' : 'text-ink'}`}>{r.label}</span>
        {r.date && <span className="text-small text-muted">{r.date}</span>}
      </button>
    </li>
  );
}
