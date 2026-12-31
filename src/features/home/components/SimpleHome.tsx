'use client';

// 간단히 보기의 홈(AO-5): 졸업까지 남은 학점 · 지금 할 일 하나 · 다음 학기에 들을 과목. 나머지는 자세히 보기와 메뉴에 있다.
// 값은 전체 홈과 같은 계산(useHub · usePlanSummary)이고 여기서는 고르기만 한다.
import type { ReactNode } from 'react';
import { build } from '@/content/build';
import { simple } from '@/content/simple';
import { Icon } from '@/components/icons';
import type { PlanSummary } from '@/features/summary/viewModel';
import type { Destination } from '@/features/demo/appContext';
import type { CreditSplit, HomeTodo } from '../viewModel';

const t = simple.home;
const LINK = 'hdh-press mt-auto inline-flex min-h-[44px] items-center gap-1 self-start text-body font-bold text-blue';

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`simple-${id}`} data-simple={id} className="flex flex-col rounded-panel bg-card p-5 sm:p-6">
      <h2 id={`simple-${id}`} className="mb-2 text-body font-bold text-muted">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function SimpleHome({ plan, credits, building, top, action, go, onFull }: {
  plan: PlanSummary;
  /** 들은 학점과 계획한 학점 */
  credits: CreditSplit;
  /** 빈 로드맵에서 짜는 중 */
  building: boolean;
  top: HomeTodo | undefined;
  /** 지금 할 일 단추의 이름 */
  action: string;
  go: (to: Destination) => void;
  onFull: () => void;
}) {
  const { left, earned, planned, required } = credits;
  const width = (n: number) => `${Math.round((n / required) * 100)}%`;
  const next = plan.terms[0];
  return (
    <div data-simple-home>
      <h1 className="sr-only">{t.title}</h1>
      <div className="grid gap-4 lg:grid-cols-3">
        <Part id="left" title={t.left}>
          <p className="font-display text-title text-deep">{left > 0 ? t.credits(left) : t.done}</p>
          <span aria-hidden className="my-2 flex h-2 overflow-hidden rounded-full bg-band">
            <span className="block h-full bg-blue" style={{ width: width(earned) }} />
            <span className="hdh-hatch block h-full bg-blue-soft" style={{ width: width(planned) }} />
          </span>
          <p className="text-caption text-muted">{credits.text}</p>
          {credits.note && <p className="text-caption font-bold text-ink" data-credit-note>{credits.note}</p>}
          {!building && <p className="mt-1 text-body font-semibold text-ink">{plan.when.text}</p>}
          <button type="button" onClick={() => go('requirements')} className={LINK}>
            {t.leftGo}
            <Icon name="chevron-right" size={16} />
          </button>
        </Part>
        <Part id="now" title={t.now}>
          <p className="mb-3 text-section font-bold text-ink">{building ? build.home.now : plan.now.text}</p>
          <button type="button" data-build onClick={() => go(building ? 'roadmap' : (top?.to ?? 'roadmap'))} className="hdh-press hdh-btn-primary inline-flex min-h-[52px] items-center justify-center gap-1 rounded-box px-6 text-body font-bold text-on-blue">
            {building ? build.home.go : action}
            <Icon name="chevron-right" size={16} />
          </button>
          {!building && (
            <button type="button" onClick={() => go('todo')} className={LINK}>
              {t.all}
              <Icon name="chevron-right" size={16} />
            </button>
          )}
        </Part>
        <Part id="next" title={t.next}>
          {next && next.courses.length > 0 ? (
            <ul className="mb-2 space-y-1 text-body text-ink">
              {next.courses.map((c, i) => (
                <li key={`${c.name}-${i}`} data-course-name>
                  {c.name}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-2 text-body text-ink">{t.nextNone}</p>
          )}
          <button type="button" onClick={() => go('roadmap')} className={LINK}>
            {t.nextGo}
            <Icon name="chevron-right" size={16} />
          </button>
        </Part>
      </div>
      <p className="mt-4 text-center">
        <button type="button" data-view-full onClick={onFull} className="hdh-press inline-flex min-h-[44px] items-center px-4 text-caption font-bold text-muted underline underline-offset-4">
          {t.more}
        </button>
      </p>
    </div>
  );
}
