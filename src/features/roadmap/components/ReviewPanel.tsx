'use client';

// 로드맵 진단 구역(RM-2) "이 로드맵, 잘 짰을까요?": 지도 옆(PC)·아래(휴대폰). 맨 위 한 문장 요약과 항목 카드.
// 카드를 누르면 지도에서 해당 학기가 강조되고, "고치기"가 그 동작을 실행한다(되돌리기 가능). 점수·등급은 없다. 값은 ../review.ts가 만든다.
import { ko } from '@/content/ko';
import { Icon, type IconName } from '@/components/icons';
import { SURFACE } from '@/components/ui';
import type { ReviewStatus } from '@/lib/roadmap';
import type { ReviewCard, ReviewView } from '../review';

const q = ko.roadmapReview;
const ICON: Record<ReviewStatus, IconName> = { good: 'check', look: 'info', fix: 'alert' };
const TONE: Record<ReviewStatus, string> = { good: 'text-success', look: 'text-blue', fix: 'text-warn' };

export function ReviewPanel({ view, focus, onFocus, onAct }: { view: ReviewView; /** 지도에서 강조 중인 항목 */ focus: string | null; onFocus: (card: ReviewCard) => void; onAct: (card: ReviewCard) => void }) {
  const good = view.cards.filter((c) => c.status === 'good');
  const todo = view.cards.filter((c) => c.status !== 'good');
  const card = (c: ReviewCard) => {
          const on = focus === c.id;
          return (
            <li key={c.id} data-review-item={c.id} data-review-status={c.status} className={`rounded-box py-1 ${on ? 'bg-tint' : ''}`}>
              <button type="button" aria-pressed={on} disabled={c.terms.length === 0} title={c.status === 'good' ? c.text : undefined} onClick={() => onFocus(c)} className="hdh-press flex min-h-[44px] w-full items-start gap-2 px-2 py-2 text-left disabled:cursor-default">
                <Icon name={ICON[c.status]} size={16} className={`mt-1 flex-none ${TONE[c.status]}`} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-caption font-bold text-deep">{c.name}</span>
                    <span className={`text-small font-bold ${TONE[c.status]}`}>{c.statusText}</span>
                  </span>
                  {/* AC-3: 좋아요인 항목은 이름과 상태만(풀이는 누르거나 화면 낭독기로). 살펴볼 것만 한 줄을 보인다 */}
                  <span className={c.status === 'good' && !on ? 'sr-only' : 'block text-caption text-ink'} data-review-text>{c.text}</span>
                  {c.detail && <span className={c.status === 'good' && !on ? 'sr-only' : 'block text-caption text-muted'}>{c.detail}</span>}
                  {c.terms.length > 0 && <span className="sr-only"> · {q.show(c.name)}</span>}
                </span>
              </button>
              {c.action && (
                <div className="px-2 pb-2 pl-8">
                  <button type="button" data-review-act={c.id} onClick={() => onAct(c)} className="hdh-press inline-flex min-h-[44px] items-center gap-1 rounded-box bg-tint px-3 text-caption font-bold text-blue">
                    {c.action.label}
                  </button>
                </div>
              )}
            </li>
          );
  };
  return (
    <section aria-label={q.label} data-roadmap-review data-guide="roadmap-review" className={`rounded-card p-4 ${SURFACE[1]}`}>
      <h2 className="text-section text-deep" title={q.sub}>{q.title}</h2>
      <p role="status" data-review-summary className="mt-1 flex items-start gap-1 text-body font-bold text-ink">
        <Icon name={ICON[view.worst]} size={16} className={`mt-1 flex-none ${TONE[view.worst]}`} />
        {view.summary}
      </p>
      {/* AC-3: "규칙으로만 봐요" 설명은 화면 낭독기와 제목의 풀이(title)로만 */}
      <p className="sr-only">{q.sub}</p>
      {todo.length > 0 && <ul className="mt-2 divide-y divide-line-soft">{todo.map(card)}</ul>}
      {/* D-044: 좋아요인 항목은 한 줄로 접는다. 고칠 것만 처음부터 보인다 */}
      {good.length > 0 && (
        <details className="group mt-2" data-review-good open={todo.length === 0 || undefined}>
          <summary className="hdh-press flex min-h-[44px] cursor-pointer list-none items-center gap-2 text-caption font-bold text-ink">
            <Icon name="check" size={16} className="flex-none text-success" />
            <span className="min-w-0 flex-1">{q.goodFold(good.length)}</span>
            <Icon name="chevron-down" size={16} className="flex-none text-muted group-open:rotate-180" />
          </summary>
          <ul className="divide-y divide-line-soft">{good.map(card)}</ul>
        </details>
      )}
      {view.off && <p className="mt-2 text-small text-muted">{view.off}</p>}
    </section>
  );
}
