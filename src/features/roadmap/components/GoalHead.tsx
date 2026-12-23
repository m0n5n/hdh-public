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
  onGoal,
  onUnsure,
  onCheck,
  onAdd,
  onFit,
  onTimetable,
}: {
  view: GoalHeadView;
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
  /** 다음 학기 시간표 짜 보기(AL-5: 상자 밖 남색 버튼을 이 안의 보조 버튼으로) */
  onTimetable?: () => void;
}) {
  // AL-5: 목표 상자는 두 줄(① 목표 · 결론 · 준비 정도 ② 버튼 한 줄). 1440×900에서 지도 첫 줄(학기와 교과)까지 첫 화면에 보이게
  return (
    <section aria-label={g.label} data-goal-head data-guide="roadmap-goal" className="hdh-wash mb-4 rounded-panel px-4 py-3 sm:px-5 lg:px-6">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="font-display text-heading text-deep [text-wrap:balance] [word-break:keep-all]">{view.title}</h2>
        <p role="status" aria-live="polite" data-roadmap-conclusion className="flex items-start gap-1 text-body font-semibold text-ink">
          <Icon name={view.tone === 'ok' ? 'check' : 'alert'} size={20} className={`mt-0.5 flex-none ${view.tone === 'ok' ? 'text-success' : 'text-warn'}`} />
          <span className="min-w-0">{view.conclusion}</span>
        </p>
        {view.note && <p className="text-caption text-muted">{view.note}</p>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 lg:gap-x-6">
        {view.hasGoal ? (
          <Button size="sm" icon="plus" onClick={onAdd} guide="roadmap-add">
            {ko.roadmapSimple.addCourse}
          </Button>
        ) : (
          <>
            <Button size="sm" icon="target" onClick={onGoal} guide="roadmap-goal-pick">
              {g.pick}
            </Button>
            <Button size="sm" kind="secondary" icon="plus" onClick={onAdd} guide="roadmap-add">
              {ko.roadmapSimple.addCourse}
            </Button>
          </>
        )}
        {onTimetable && (
          <Button size="sm" kind="secondary" icon="calendar" onClick={onTimetable} guide="roadmap-timetable">
            {ko.contestDesign.timetable}
          </Button>
        )}
        {view.hasGoal ? (
          <>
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
          <ArrowButton onClick={onUnsure}>{g.unsure}</ArrowButton>
        )}
        <ArrowButton onClick={onCheck} data-guide="roadmap-check">
          {g.checkOpen}
        </ArrowButton>
      </div>
    </section>
  );
}
