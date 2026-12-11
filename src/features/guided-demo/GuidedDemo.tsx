'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ko } from '@/content/ko';
import { Button, buttonClass } from '@/components/ui';
import { useApp } from '@/features/demo/appContext';
import { useSiteBasis } from '@/features/demo/siteBasis';
import { whenText } from '@/features/timetable/viewModel';
import { guidedDemoView } from './viewModel';

const t = ko.guidedDemo;

export function GuidedDemo() {
  const [view] = useState(guidedDemoView);
  const [selected, setSelected] = useState<'full' | 'light'>('full');
  const [applied, setApplied] = useState(false);
  const resultTitle = useRef<HTMLHeadingElement>(null);
  const planTitle = useRef<HTMLHeadingElement>(null);
  const basis = useSiteBasis();
  const { signIn } = useApp();
  const plan = view?.plans.find((item) => item.id === selected);

  useEffect(() => {
    if (applied) resultTitle.current?.focus();
  }, [applied]);

  if (!view || !plan) {
    return <div className="space-y-4"><p role="status">{t.unavailable}</p><Link href="/login" className="contest-action">{t.other}</Link></div>;
  }

  const selectedTerm = plan.roadmap.terms.find((term) => term.term === view.term.term);
  const covered = [...new Set(view.before.missingRequired)].filter((code) => !plan.after.missingRequired.includes(code));
  const coveredNames = plan.courses.filter((course) => covered.includes(course.code)).map((course) => course.name);
  const rows = [
    [t.scenario, t.creditPair(view.before.total.earned, view.before.total.required), t.creditPair(plan.after.total.earned, plan.after.total.required)],
    [t.remaining, t.credits(view.before.remaining), t.credits(plan.after.remaining)],
    [t.missing, t.count(new Set(view.before.missingRequired).size), t.count(new Set(plan.after.missingRequired).size)],
    [t.points, t.pointCount(view.before.points), t.pointCount(plan.after.points)],
  ];

  return (
    <div className="mx-auto max-w-[880px] space-y-5" data-guided-demo>
      <header className="rounded-panel border border-line bg-tint p-5 sm:p-7">
        <p className="text-caption font-bold text-blue">{t.context}</p>
        <h1 className="mt-1 font-display text-screen text-deep">{t.title}</h1>
        <p className="mt-2 text-body text-ink">{t.intro}</p>
        <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
          <div><dt className="text-caption text-muted">{t.scenario}</dt><dd className="text-section font-bold tabular-nums text-deep">{t.creditPair(view.before.total.earned, view.before.total.required)}</dd></div>
          <div><dt className="text-caption text-muted">{t.remaining}</dt><dd className="text-section font-bold tabular-nums text-deep">{t.credits(view.before.remaining)}</dd></div>
        </dl>
      </header>

      <section aria-labelledby="guided-plan-title" className="space-y-3" hidden={applied}>
        <h2 ref={planTitle} id="guided-plan-title" tabIndex={-1} className="scroll-mt-24 text-heading text-deep">{t.plans} <span className="text-caption text-muted">{t.term(view.term.year, view.term.semester)}</span></h2>
        <div role="group" aria-labelledby="guided-plan-title" className="grid gap-3 sm:grid-cols-2">
          {view.plans.map((item) => (
            <article key={item.id} data-guided-plan={item.id} className={`min-w-0 rounded-card border p-4 ${selected === item.id ? 'border-blue bg-tint' : 'border-line bg-card'}`}>
              <h3 className="text-section font-bold text-deep">{t[item.id]}</h3>
              <p className="mt-1 text-body font-semibold text-ink">{t.credits(item.summary.credits)} · {item.summary.daysOff.length ? t.daysOff(item.summary.daysOff.map((day) => ko.timetable.days[day]).join(' · ')) : t.noDaysOff}</p>
              <ul className="my-3 space-y-1 text-caption text-ink">
                {item.courses.map((course) => (
                  <li key={course.code} className="flex flex-wrap items-baseline gap-x-2"><span>{course.name}</span>{course.required && <span className="font-semibold text-blue">{t.required}</span>}</li>
                ))}
              </ul>
              <details className="mb-3 text-caption text-muted">
                <summary className="flex min-h-[44px] cursor-pointer items-center font-semibold text-blue">{t.meetingDetails}</summary>
                <ul className="space-y-1 pb-2">
                  {item.courses.map((course) => <li key={course.code}>{course.name} · {course.meetings.map(whenText).join(', ')}</li>)}
                </ul>
              </details>
              <button type="button" className={buttonClass(selected === item.id ? 'primary' : 'secondary', 'sm')} aria-pressed={selected === item.id} aria-label={`${t[item.id]} ${selected === item.id ? t.selected : t.select}`} onClick={() => setSelected(item.id)}>
                {selected === item.id ? t.selected : t.select}
              </button>
            </article>
          ))}
        </div>
        <button type="button" className="contest-action hdh-press w-full sm:w-auto" onClick={() => setApplied(true)}>{t.apply}</button>
      </section>

      {applied && (
        <section aria-labelledby="guided-result-title" className="space-y-4 rounded-panel border border-line bg-card p-4 sm:p-6" data-guided-result>
          <div>
            <h2 id="guided-result-title" ref={resultTitle} tabIndex={-1} className="scroll-mt-24 text-heading text-deep">{t.result}</h2>
            <p className="text-body text-muted">{t.projected}</p>
          </div>
          <table className="w-full text-left text-caption tabular-nums">
            <thead className="bg-band"><tr>{[t.metric, t.before, t.after].map((label) => <th scope="col" key={label} className="px-2 py-2">{label}</th>)}</tr></thead>
            <tbody>
              {rows.map(([label, before, after]) => <tr key={label} className="border-b border-line"><th scope="row" className="px-2 py-2">{label}</th><td className="px-2 py-2">{before}</td><td className="px-2 py-2 font-bold text-blue">{after}</td></tr>)}
            </tbody>
          </table>
          {coveredNames.length > 0 && <p className="rounded-box bg-tint p-3 text-body text-ink"><strong>{t.filled}</strong><br />{coveredNames.join(', ')}</p>}
          <div>
            <h3 className="text-section font-bold text-deep">{t.semesterRoadmap}</h3>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {plan.courses.filter((course) => selectedTerm?.items.some((item) => item.kind === 'course' && item.code === course.code)).map((course) => (
                <li key={course.code} className="flex justify-between gap-2 rounded-box bg-band px-3 py-2 text-caption"><span>{course.name}</span><span className="shrink-0 text-muted">{t.credits(course.credits)}</span></li>
              ))}
            </ul>
          </div>
          <Button kind="secondary" onClick={() => { setApplied(false); requestAnimationFrame(() => planTitle.current?.focus()); }}>{t.restart}</Button>
        </section>
      )}

      <div className="border-t border-line pt-3 text-caption text-muted">
        <p>{t.basis(view.admissionYear, basis.updatedAt)}</p>
        <p>{t.timetable(view.timetable.term)}</p>
        <div className="mt-2 flex flex-wrap gap-x-4">
          <Link href="/login" className="inline-flex min-h-[44px] items-center font-bold text-blue underline underline-offset-4">{t.other}</Link>
          <Link href="/roadmap#kim/roadmap" prefetch={false} onNavigate={(event) => { event.preventDefault(); signIn('kim', 'roadmap'); }} className="inline-flex min-h-[44px] items-center font-bold text-blue underline underline-offset-4">{t.fullApp}</Link>
        </div>
      </div>
    </div>
  );
}
