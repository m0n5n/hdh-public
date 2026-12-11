'use client';

// 진로 로드맵 목표 머리(RM-1): 로드맵의 맨 위는 목표다. "목표: ○○" 큰 글자 + 결론 한 문장(졸업 시기 + 목표 준비 정도) + 주요 버튼 하나.
// 화면에서 졸업 시기를 말하는 곳은 이 결론 한 문장 하나다(자동 배치는 아래 "제안" 한 줄). 값은 ../goal.ts가 만든다.
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { Button } from '@/components/ui';
import { ArrowButton } from '@/components/site';
import type { GoalHeadView } from '../goal';

const g = ko.roadmapGoal;

export function GoalHead({
  view,
  roadmapTitle,
  representative,
  onGoal,
  onUnsure,
  onCheck,
  onAdd,
  onFit,
}: {
  view: GoalHeadView;
  roadmapTitle: string;
  representative: boolean;
  /** 목표 시트(목표 고르기·목표 준비 보기) */
  onGoal: () => void;
  /** 아직 모르겠어요: 트랙 추천·질문으로 찾기 */
  onUnsure: () => void;
  /** 졸업 점검판 시트 */
  onCheck: () => void;
  /** 과목 넣기 시트 */
  onAdd: () => void;
  /** 목표 준비 가운데 로드맵에 없는 것이 있을 때: 목표에 맞춰 놓아 본 안 보기(RM-2) */
  onFit?: () => void;
}) {
  return (
    <section aria-label={g.label} data-goal-head data-guide="roadmap-goal" className="hdh-wash mb-4 rounded-panel px-5 py-5 lg:px-8 lg:py-6">
      <p className="flex items-center gap-1 text-caption text-muted">
        {representative && (
          <span className="inline-flex flex-none items-center gap-1 font-bold text-blue">
            <Icon name="star" size={16} />
            {ko.roadmapSimple.representativeTag}
          </span>
        )}
        <span className="truncate">{roadmapTitle}</span>
      </p>
      <h2 className={`mt-1 font-display text-deep [text-wrap:balance] [word-break:keep-all] ${view.hasGoal ? 'text-screen' : 'text-heading'}`}>{view.title}</h2>
      <p role="status" aria-live="polite" data-roadmap-conclusion className="mt-2 flex items-start gap-2 text-lead font-semibold text-ink">
        <Icon name={view.tone === 'ok' ? 'check' : 'alert'} size={20} className={`mt-0.5 flex-none ${view.tone === 'ok' ? 'text-success' : 'text-warn'}`} />
        <span className="min-w-0">{view.conclusion}</span>
      </p>
      {view.note && <p className="mt-1 pl-7 text-caption text-muted">{view.note}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
        {view.hasGoal ? (
          <>
            <Button icon="plus" onClick={onAdd} guide="roadmap-add">
              {ko.roadmapSimple.addCourse}
            </Button>
            <ArrowButton onClick={onGoal} data-goal-open="">
              {view.linked ? g.prepOpen : g.change}
            </ArrowButton>
            {onFit && (
              <ArrowButton onClick={onFit} data-goal-fit="">
                {ko.roadmapReview.fit.button}
              </ArrowButton>
            )}
          </>
        ) : (
          <>
            <Button icon="target" onClick={onGoal} guide="roadmap-goal-pick">
              {g.pick}
            </Button>
            <ArrowButton onClick={onUnsure}>{g.unsure}</ArrowButton>
            <Button kind="secondary" icon="plus" onClick={onAdd} guide="roadmap-add">
              {ko.roadmapSimple.addCourse}
            </Button>
          </>
        )}
        <ArrowButton onClick={onCheck} data-guide="roadmap-check">
          {g.checkOpen}
        </ArrowButton>
      </div>
    </section>
  );
}
