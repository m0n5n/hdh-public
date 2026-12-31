'use client';

// 방학에 학점 채우기(결정 85): 정규 학기만으로 졸업 학점이 모자란 학생에게만 보인다. 모자란 학점과 방법은 lib/change creditFillPlan,
// 계절학기 시기와 공지는 SeasonalCard, 학점교류 자격은 lib/engine이 센 값이다.
import dynamic from 'next/dynamic';
import { useId, useMemo, useState } from 'react';
import { ko } from '@/content/ko';
import { vacation as t } from '@/content/vacation';
import { Icon } from '@/components/icons';
import { Button, Collapse } from '@/components/ui';
import { buildFillViewModel, reasonText } from '@/features/creditSources/viewModel';
import { useApp } from '@/features/demo/appContext';
import { cur } from '@/features/demo/data';
import { creditFillPlan, graduationOutlook } from '@/lib/change';
import { exchangeEligibilityFor, inProgressOf, seasonAfter, type Roadmap } from '@/lib/roadmap';

// 펼칠 때 받는다
const FillCard = dynamic(() => import('@/features/creditSources/components/CreditSources').then((m) => m.FillCard));
const SeasonalCard = dynamic(() => import('@/features/creditSources/components/SeasonalCard').then((m) => m.SeasonalCard));

export function VacationHelp({ roadmap, onTerm }: { roadmap: Roadmap; onTerm: (term: number) => void }) {
  const { student } = useApp();
  const [open, setOpen] = useState(false);
  const id = useId();
  const plan = useMemo(() => {
    try {
      return creditFillPlan(graduationOutlook(student, cur, { inProgress: inProgressOf(student, roadmap) }), student);
    } catch {
      return null;
    }
  }, [student, roadmap]);
  if (!plan?.needed) return null;
  const now = student.completedTerms + 1;
  let exchange: { ok: boolean; reasons: Parameters<typeof reasonText>[0][] };
  try {
    exchange = exchangeEligibilityFor(student, roadmap, cur, now, true);
  } catch {
    return null;
  }
  const why = exchange.reasons.map(reasonText).join(' · ');
  return (
    <section aria-label={t.title} data-vacation-help className="mb-2 rounded-card bg-tint px-4 py-1">
      <div className="flex flex-wrap items-center gap-x-3">
        <Icon name="calendar" size={20} className="flex-none text-blue" />
        <p className="min-w-[12rem] flex-1 py-2 text-body font-semibold text-deep">{t.lead(plan.gap)}</p>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((x) => !x)} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-left text-caption font-bold text-blue">
          {open ? t.close : t.help}
          <Icon name="chevron-down" size={16} className="hdh-chevron flex-none" />
        </button>
      </div>
      <Collapse open={open} id={id}>
        {open && <div className="space-y-3 pb-3">
          <div className="space-y-1 rounded-box bg-card p-4 text-caption text-ink" data-exchange-check>
            <p className="font-bold">{exchange.ok ? (why ? t.exchangeCheck(why) : t.exchangeOk) : t.exchangeNo(why)}</p>
            <p className="text-muted">{t.exchangeTip}</p>
          </div>
          <Button size="sm" icon="plus" onClick={() => onTerm(now)}>
            {t.put(ko.seasonal.season[seasonAfter(student, now)])}
          </Button>
          <SeasonalCard baseTerm={plan.regularOnly.graduationTerm} />
          <FillCard vm={buildFillViewModel(plan)} />
        </div>}
      </Collapse>
    </section>
  );
}
