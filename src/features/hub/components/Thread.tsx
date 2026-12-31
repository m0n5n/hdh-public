'use client';

// 하나로 이어지는 길(D-082): 화면 위 네 단계 한 줄(누르지 않는 표시)과 화면 끝의 "다음" 하나. 값은 ../thread.ts.
// 완성했는지 세는 계산 모듈이 커서 틀(Shell)을 그린 뒤에 받는다(처음 받는 JS 예산). 받는 동안 자리는 Shell이 비워 둔다.
import { useMemo } from 'react';
import { thread } from '@/content/thread';
import { Icon } from '@/components/icons';
import { useApp } from '@/features/demo/appContext';
import type { Destination } from '@/features/demo/screens';
import { cur } from '@/features/demo/data';
import { roadmapComplete } from '@/features/roadmap/puzzle';
import { roadmapGoal } from '@/lib/career';
import { checkRoadmap } from '@/lib/roadmap';
import { nextOf, threadSteps } from '../thread';

function useComplete(): boolean {
  const { student, representative } = useApp();
  return useMemo(() => {
    const check = checkRoadmap(student, representative, cur);
    return !check.combinationError && roadmapComplete({ student, roadmap: representative, cur, check });
  }, [student, representative]);
}

export function ThreadBar() {
  const { representative } = useApp();
  const steps = threadSteps({ goal: roadmapGoal(representative).kind !== 'none', complete: useComplete() });
  return (
    <ol aria-label={thread.label} data-thread className="flex h-6 items-center gap-1 text-caption">
      {steps.map((s, i) => (
        <li key={s.id} data-thread-step={s.id} data-state={s.state} aria-current={s.state === 'now' ? 'step' : undefined} className="flex min-w-0 items-center gap-1">
          {i > 0 && <Icon name="chevron-right" size={16} className="flex-none text-muted" />}
          <span className={`inline-flex items-center gap-0.5 whitespace-nowrap ${s.state === 'now' ? 'font-bold text-blue' : s.state === 'done' ? 'font-semibold text-ink' : 'text-muted'}`}>
            {s.state === 'done' && <Icon name="check" size={16} className="flex-none text-success" />}
            {s.label}
            <span className="sr-only"> {thread.state[s.state]}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function NextStep({ here }: { here: Destination }) {
  const { go } = useApp();
  const to = nextOf(here, useComplete());
  if (!to) return null;
  const t = thread.to[to];
  return (
    <button type="button" data-next-step={to} onClick={() => go(to)} className="no-print hdh-press mt-6 flex min-h-[72px] w-full items-center gap-3 rounded-card border-2 border-blue bg-card px-4 py-3 text-left hover:bg-tint">
      <span className="min-w-0 flex-1">
        <span className="block text-caption font-bold text-blue">{thread.next}</span>
        <span className="block text-section font-bold text-deep">{t.name}</span>
        <span className="block text-caption text-muted">{t.desc}</span>
      </span>
      <Icon name="chevron-right" size={24} className="flex-none text-blue" />
    </button>
  );
}
