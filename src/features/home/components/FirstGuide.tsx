'use client';

// 처음이에요 안내(T-2): 로그인 뒤 첫 방문 한 번만 홈 위에 3장(이 화면이 답이에요 / 과목은 여기서 바꿔요 / 궁금하면 검색).
// 손가락으로 넘기거나 이전·다음, 건너뛰기. 처음 보인 때 본 것으로 적고(../guide.ts), 도움 › 기능 한눈에·도움 첫 화면에서 다시 볼 수 있다.
// 시연 투어가 켜져 있으면 투어가 같은 일을 하므로 보이지 않는다. 장 넘김 규칙은 ../viewModel.ts(guideMove·swipeAction).
import { useEffect, useId, useRef, useState } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { useApp } from '@/features/demo/appContext';
import { openSearch } from '@/features/search/components/Search';
import { useTourState } from '@/features/guide/coach/store';
import { GUIDE_STEPS, guideMove, swipeAction } from '../viewModel';
import { guideSeen, markGuideSeen } from '../guide';

const g = ko.guide;

export function FirstGuide() {
  const { go, inScene } = useApp();
  const tour = useTourState();
  const [first] = useState(() => !guideSeen());
  const [index, setIndex] = useState<number | null>(first ? 0 : null);
  const startX = useRef<number | null>(null);
  const titleId = useId();
  useEffect(() => {
    if (first) markGuideSeen();
  }, [first]);
  if (index === null || tour.active || inScene) return null;
  const card = g.cards[index];
  const step = GUIDE_STEPS[index];
  const last = index === GUIDE_STEPS.length - 1;
  const move = (a: 'next' | 'prev' | 'skip') => setIndex((i) => (i === null ? null : guideMove(i, a)));
  const act = () => {
    if (step.action === 'roadmap') go('roadmap');
    else if (step.action === 'search') openSearch();
  };
  return (
    <section
      aria-labelledby={titleId}
      data-first-guide
      className="mt-6 rounded-card border border-line bg-raised p-4 lg:mt-0 lg:p-6"
      onTouchStart={(e) => (startX.current = e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        const x = e.changedTouches[0]?.clientX;
        if (startX.current === null || x === undefined) return;
        const a = swipeAction(x - startX.current);
        startX.current = null;
        if (a) move(a);
      }}
    >
      <div className="flex items-center gap-2">
        {/* U-2: 진행 표시는 회색 글자 두 칸(가운뎃점·주색 라벨 없음) */}
        <p className="flex gap-2 text-caption tabular-nums text-muted" aria-live="polite">
          <span>{g.label}</span>
          <span className="font-bold text-ink">{g.step(index + 1, GUIDE_STEPS.length)}</span>
        </p>
        <span aria-hidden className="flex gap-1">
          {GUIDE_STEPS.map((s, i) => (
            <span key={s.id} className={`h-2 rounded-full ${i === index ? 'w-4 bg-blue' : 'w-2 bg-line'}`} />
          ))}
        </span>
        <button type="button" onClick={() => move('skip')} className="hdh-press -mr-2 ml-auto inline-flex min-h-[44px] items-center px-2 text-caption font-bold text-muted">
          {g.skip}
        </button>
      </div>
      <h2 id={titleId} className="mt-1 text-section text-deep">
        {card.title}
      </h2>
      <p className="measure mt-1 text-body text-ink">{card.body}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {'action' in card && step.action && (
          <button type="button" onClick={act} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
            {card.action}
            <Icon name="chevron-right" size={16} />
          </button>
        )}
        <span className="ml-auto flex gap-2">
          {index > 0 && (
            <button type="button" onClick={() => move('prev')} className="hdh-press inline-flex min-h-[44px] items-center rounded-box px-4 text-caption font-bold text-deep">
              {g.prev}
            </button>
          )}
          <button type="button" onClick={() => move('next')} className="hdh-press hdh-btn-quiet inline-flex min-h-[44px] items-center gap-1 rounded-box border border-line px-4 text-caption font-bold text-deep hover:bg-band">
            {last ? g.done : g.next}
            {!last && <Icon name="chevron-right" size={16} />}
          </button>
        </span>
      </div>
    </section>
  );
}
