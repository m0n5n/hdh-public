'use client';

// 처음이에요 안내(T-2 → AK-1): 로그인 뒤 첫 방문 한 번만 홈 위에 한 장. 사용법(/how-to-use)과 같은 3단계(목표 → 내 상태 → 로드맵).
// 처음 보인 때 본 것으로 적고(../guide.ts) 닫으면 다시 뜨지 않는다. 시연 투어가 켜져 있으면 보이지 않는다.
import { useEffect, useId, useState } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { useApp, pathOf } from '@/features/demo/appContext';
import { useTourState } from '@/features/guide/coach/store';
import { HOW_TO_STEPS } from '@/features/howto/steps';
import { guideSeen, markGuideSeen } from '../guide';
import { firstStepsDone } from '../viewModel';

const h = ko.howTo;

export function FirstGuide() {
  const { go, inScene, student, representative } = useApp();
  const tour = useTourState();
  const [open, setOpen] = useState(() => !guideSeen());
  // 목표 · 이수 내역 · 과목이 이미 있는 학생에게는 띄우지 않는다(본 것으로 적지도 않는다)
  const done = firstStepsDone(student, representative);
  const show = open && !done;
  const titleId = useId();
  useEffect(() => {
    if (show) markGuideSeen();
  }, [show]);
  if (!show || tour.active || inScene) return null;
  return (
    <section aria-labelledby={titleId} data-first-guide className="mt-6 rounded-card border border-line bg-raised p-4 lg:mt-0 lg:p-6">
      <div className="flex items-center gap-2">
        <h2 id={titleId} className="text-section text-deep">
          {h.card.label} · {h.lead}
        </h2>
        <button type="button" onClick={() => setOpen(false)} aria-label={h.card.close} className="hdh-press -mr-2 ml-auto inline-flex h-11 w-11 flex-none items-center justify-center text-muted" data-first-guide-close>
          <Icon name="x" size={20} />
        </button>
      </div>
      <ol className="mt-2 grid gap-2 md:grid-cols-3">
        {/* 네 번째 "이번 학기 할 일"은 이 홈 화면이라 뺀다 */}
        {HOW_TO_STEPS.filter((s) => s.to !== 'home').map((s, i) => (
          <li key={s.id}>
            <a
              href={pathOf(s.to)}
              onClick={(e) => {
                e.preventDefault();
                go(s.to);
              }}
              className="hdh-press flex min-h-[56px] items-center gap-2 rounded-box bg-band px-3 py-2 hover:bg-tint"
            >
              <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-deep text-caption font-bold tabular-nums text-on-blue">{i + 1}</span>
              <span className="text-body font-semibold text-deep">{h.steps[s.id].title}</span>
            </a>
          </li>
        ))}
      </ol>
      <a
        href={pathOf('how-to-use')}
        onClick={(e) => {
          e.preventDefault();
          go('how-to-use');
        }}
        className="mt-2 inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue"
      >
        {h.card.open}
        <Icon name="chevron-right" size={16} />
      </a>
    </section>
  );
}
