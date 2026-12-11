'use client';

// 질문 3개로 끝나는 계획 만들기(/plan/quick, T-1): 한 화면에 질문 하나씩(바꿀 건가요 → 언제 졸업 → 한 학기 몇 학점) → 결과 한 화면
// (결론 한 줄 + 학기별 과목표 + "이대로 내 로드맵으로" 하나 + "조금 바꿀래요"). 옮긴 뒤에는 되돌리기로 돌아간다.
// 값은 ../viewModel.ts(→ 자동 배치 buildAutoPlan)가 만들고, 이 파일은 그리기와 누르기만 한다.
import { useId, useMemo, useState, type ReactNode } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { PageHeader } from '@/components/page';
import { Button, CHIP_FACE, FIELD, StepProgress } from '@/components/ui';
import { adoptAutoPlan } from '@/lib/change';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { UndoBar } from '@/features/demo/Undo';
import { BACKUP_VARIANT_ID, compareActions } from '@/features/compare/store';
import { useCompareEntry } from '@/features/compare/useCompare';
import { buildQuickResult, changeOptions, CREDIT_CHOICES, isPrefilled, prefillAnswers, QUICK_STEPS, whenOptions, type QuickAnswers } from '../viewModel';

const q = ko.quickPlan;

/** 고르기 하나(라디오처럼): 큰 줄 버튼 */
function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={`hdh-press flex min-h-[56px] w-full items-center gap-2 rounded-box border px-4 text-left text-body font-bold ${on ? 'border-blue bg-tint text-blue' : 'border-line bg-card text-ink'}`}
    >
      <span aria-hidden className={`flex h-5 w-5 flex-none items-center justify-center rounded-full border-2 ${on ? 'border-blue' : 'border-line'}`}>{on && <span className="h-2.5 w-2.5 rounded-full bg-blue" />}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

export function QuickPlan() {
  const { student, studentId, representative, isDept, updateRoadmap, showToast, log, go } = useApp();
  const entry = useCompareEntry();
  const [answers, setAnswers] = useState<QuickAnswers>(() => prefillAnswers(student));
  const [step, setStep] = useState(0);
  const [adopted, setAdopted] = useState(false);
  const titleId = useId();
  const options = useMemo(() => changeOptions(student, cur), [student]);
  const terms = useMemo(() => whenOptions(student, representative), [student, representative]);
  const result = useMemo(() => (step === QUICK_STEPS ? buildQuickResult({ student, roadmap: representative, cur, isDept, answers }) : null), [step, student, representative, isDept, answers]);
  const set = (patch: Partial<QuickAnswers>) => setAnswers((a) => ({ ...a, ...patch }));

  const adopt = () => {
    if (!result) return;
    const { screen } = result;
    const next = adoptAutoPlan(student, representative, screen.basis, screen.plan, cur);
    compareActions.keepBackup(studentId, entry, { id: BACKUP_VARIANT_ID, name: q.backupName, tweaks: [], base: representative });
    updateRoadmap(representative.id, () => ({ ...next, id: representative.id, title: representative.title, representative: representative.representative }));
    log('quick_plan_adopt', { basis: screen.basis.id, shown: screen.shown });
    showToast(q.adopted);
    setAdopted(true);
  };

  const questions = [
    {
      title: q.change.title(isDept),
      body: (
        <div role="radiogroup" aria-labelledby={titleId} className="space-y-2">
          <Choice on={answers.change === null} onClick={() => set({ change: null })}>
            {q.change.keep}
          </Choice>
          <Choice on={answers.change !== null} onClick={() => set({ change: answers.change ?? options[0]?.id ?? null })}>
            {q.change.pick}
          </Choice>
          {answers.change !== null && (
            <label className="block pt-2">
              <span className="text-caption font-bold text-ink">{q.change.pickLabel}</span>
              <select value={answers.change} onChange={(e) => set({ change: e.target.value })} className={`mt-1 w-full ${FIELD}`}>
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.planned ? `${o.name} · ${q.change.planned}` : o.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      ),
    },
    {
      title: q.when.title,
      body: (
        <div role="radiogroup" aria-labelledby={titleId} className="space-y-2">
          <Choice on={answers.when.kind === 'fastest'} onClick={() => set({ when: { kind: 'fastest' } })}>
            {q.when.fastest} · {terms[0]?.label}
          </Choice>
          <Choice on={answers.when.kind === 'slack'} onClick={() => set({ when: { kind: 'slack' } })}>
            {q.when.slack} · {terms[1]?.label}
          </Choice>
          <Choice on={answers.when.kind === 'term'} onClick={() => set({ when: { kind: 'term', term: terms.at(-1)?.term ?? 8 } })}>
            {q.when.pick}
          </Choice>
          {answers.when.kind === 'term' && (
            <div role="radiogroup" aria-label={q.when.pick} className="flex flex-wrap gap-2 pt-2">
              {terms.map((o) => {
                const on = answers.when.kind === 'term' && answers.when.term === o.term;
                return (
                  <button key={o.term} type="button" role="radio" aria-checked={on} onClick={() => set({ when: { kind: 'term', term: o.term } })} className="hdh-press inline-flex min-h-[44px] items-center">
                    <span className={`${CHIP_FACE} border ${on ? 'border-blue bg-blue text-on-blue' : 'border-line bg-card text-ink'}`}>{q.when.option(o.label)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ),
    },
    {
      title: q.credits.title,
      body: (
        <div className="space-y-3">
          <div role="radiogroup" aria-labelledby={titleId} className="grid grid-cols-3 gap-2">
            {CREDIT_CHOICES.map((n) => (
              <Choice key={n} on={answers.credits === n} onClick={() => set({ credits: n })}>
                {q.credits.option(n)}
              </Choice>
            ))}
          </div>
          {answers.credits === 21 && <p className="text-small text-muted">{q.credits.note21}</p>}
          <label className="flex min-h-[48px] items-center gap-2 text-body font-semibold text-ink">
            <input type="checkbox" className="h-5 w-5 accent-blue" checked={answers.seasonal} onChange={(e) => set({ seasonal: e.target.checked })} />
            {q.credits.seasonal}
          </label>
        </div>
      ),
    },
  ];

  return (
    <div className="lg:max-w-[760px]" data-quick-plan data-tour="quick-plan">
      <PageHeader title={q.title} crumb={q.crumb} sub={q.sub} />
      {result ? (
        <section aria-labelledby={titleId} className="mt-4 space-y-4" data-quick-result data-guide="quick-result">
          <p className="text-caption font-semibold text-muted">{result.answers}</p>
          <h2 id={titleId} className="flex items-start gap-2 font-display text-title text-deep">
            <Icon name={result.tone === 'ok' ? 'check' : 'alert'} size={24} className={`mt-1 flex-none ${result.tone === 'ok' ? 'text-success' : 'text-warn'}`} />
            <span aria-live="polite">{result.headline}</span>
          </h2>
          {result.toTarget && <p className="text-body font-semibold text-ink">{result.toTarget}</p>}
          {result.screen.pointsGo && (
            <button type="button" data-points-go onClick={() => go(result.screen.pointsGo!.to)} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-body font-bold text-blue">
              {result.screen.pointsGo.text}
              <Icon name="chevron-right" size={16} />
            </button>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            {result.screen.terms.map((t) => (
              <section key={t.key} aria-label={t.title} className="rounded-card bg-band p-4">
                <h3 className="flex items-center gap-2 text-caption font-bold text-deep">
                  <span className="min-w-0 flex-1">{t.title}</span>
                  <span className="flex-none tabular-nums text-muted">{t.credits}</span>
                </h3>
                <ul className="mt-2 space-y-1">
                  {t.rows.map((r) => (
                    <li key={r.key} className="flex items-center gap-2 text-body text-ink">
                      <span className="w-10 flex-none text-small font-bold text-muted">{r.short}</span>
                      <span data-course-name className="min-w-0 flex-1">
                        {r.name}
                      </span>
                      <span className="flex-none text-small tabular-nums text-muted">{r.credits}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          {adopted ? (
            <div className="space-y-2">
              <UndoBar />
              <Button onClick={() => go('home')} full>
                {ko.site.home}
              </Button>
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <Button onClick={adopt} full guide="quick-adopt">
                {q.adopt}
              </Button>
              <Button kind="secondary" onClick={() => setStep(0)} full>
                {q.tweak}
              </Button>
            </div>
          )}
        </section>
      ) : (
        <section aria-labelledby={titleId} className="mt-4 space-y-4" data-guide="quick-question">
          <StepProgress step={step + 1} total={QUICK_STEPS} label={q.step(step + 1, QUICK_STEPS)} />
          {step === 0 && isPrefilled(student) && <p className="text-small text-muted">{q.prefilled}</p>}
          <h2 id={titleId} className="font-display text-title text-deep">
            {questions[step].title}
          </h2>
          {questions[step].body}
          {/* D-018: 아래 "다음" 하나(크게). 이전은 작은 글자 버튼 */}
          <div className="space-y-2 pt-4">
            <Button onClick={() => setStep((s) => s + 1)} full guide="quick-next">
              {step === QUICK_STEPS - 1 ? q.see : q.next}
            </Button>
            {step > 0 && (
              <Button kind="ghost" size="sm" onClick={() => setStep((s) => Math.max(0, s - 1))} full>
                {q.prev}
              </Button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
