'use client';

// 졸업장 미리보기(/diploma-preview): 지금 로드맵대로 졸업하면 받게 될 것을 한 장으로.
// 공식 문서처럼 보이지 않게 한다: 학교 로고·직인·문양·서명 모양을 쓰지 않고, 모든 쪽에 "미리보기 · 공식 증명서 아님" 워터마크를 넣는다(인쇄해도 남는다).
// "이렇게 바꾸면?"은 지금 로드맵을 바꾸지 않고 비교용 사본으로 계산한다. 계산은 lib/roadmap/diploma.ts, 문장은 ../viewModel.ts.
import { useMemo, useState } from 'react';
import { ko } from '@/content/ko';
import { BASIS_DATE } from '@/features/sources/basisDate';
import { buildTalentViewModel } from '@/features/extracurricular/viewModel';
import { calendarLabel, calendarOf, diplomaPreview, withCombination, withExchangeTerm, withPracticumTerm, type Roadmap } from '@/lib/roadmap';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { Bar, Button, Chip, FIELD, PageTitle, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { Illustration } from '@/components/illustrations/Isometric';
import { buildDiplomaViewModel } from '../viewModel';
import { AddToCompare } from '@/features/compare/components/AddToCompare';

const d = ko.diploma;
type WhatIf = 'now' | 'exchange' | 'practicum';
const num = (v: string) => Math.max(0, Math.min(60, Number(v.replace(/\D/g, '') || 0)));

/** 쪽 전체에 비스듬히 반복하는 워터마크. 화면에서는 종이 위에, 인쇄하면 모든 쪽에(position: fixed, globals.css) */
function Watermark({ text }: { text: string }) {
  return (
    <div className="print-watermark pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className="absolute -inset-1/4 flex rotate-[-24deg] flex-col justify-around">
        {Array.from({ length: 9 }, (_, i) => (
          <p key={i} className="whitespace-nowrap text-center text-title font-bold text-line opacity-70">
            {`${text}   ·   ${text}   ·   ${text}`}
          </p>
        ))}
      </div>
    </div>
  );
}

export function DiplomaPreview() {
  const { student, representative, log, showToast } = useApp();
  const [whatIf, setWhatIf] = useState<WhatIf>('now');
  const [industry, setIndustry] = useState('0');
  const [exchange, setExchange] = useState('0');
  const variant = useMemo((): { roadmap: Roadmap; term: number | null } | null => {
    if (whatIf === 'now') return { roadmap: representative, term: null };
    const v = whatIf === 'exchange' ? withExchangeTerm(student, representative, cur) : withPracticumTerm(student, representative, cur);
    return v ? { roadmap: v.roadmap, term: v.term } : null;
  }, [whatIf, student, representative]);
  const roadmap = variant?.roadmap ?? representative;
  const preview = useMemo(() => diplomaPreview(student, roadmap, cur, { industryCreditsEarned: num(industry), exchangeCreditsEarned: num(exchange) }), [student, roadmap, industry, exchange]);
  const vm = useMemo(() => buildDiplomaViewModel(preview, BASIS_DATE.latest), [preview]);
  const talent = useMemo(() => buildTalentViewModel(student), [student]);
  const termName = (term: number) => ko.nav.termText(calendarLabel(calendarOf(withCombination(student, roadmap), term)));
  const pick = (w: WhatIf) => {
    setWhatIf(w);
    log('diploma_what_if', { what: w });
  };

  return (
    <div>
      <div className="no-print">
        <PageTitle title={d.title} sub={d.sub} crumb={d.crumb} />
        <div className="mb-4 grid gap-2 sm:grid-cols-2">
          <label className="text-caption text-muted">
            {d.industryInput}
            <input value={industry} inputMode="numeric" onChange={(e) => setIndustry(e.target.value.replace(/\D/g, ''))} className={`mt-1 w-full ${FIELD}`} />
          </label>
          <label className="text-caption text-muted">
            {d.exchangeInput}
            <input value={exchange} inputMode="numeric" onChange={(e) => setExchange(e.target.value.replace(/\D/g, ''))} className={`mt-1 w-full ${FIELD}`} />
          </label>
        </div>
        <p className="text-caption font-bold text-deep">{d.whatIfTitle}</p>
        <p className="mb-1 text-caption text-muted">{d.whatIfSub}</p>
        <div className="mb-2 flex flex-wrap gap-2">
          <Chip on={whatIf === 'now'} onClick={() => pick('now')}>
            {d.whatIfReset}
          </Chip>
          <Chip on={whatIf === 'exchange'} onClick={() => pick('exchange')}>
            {d.whatIfExchange}
          </Chip>
          <Chip on={whatIf === 'practicum'} onClick={() => pick('practicum')}>
            {d.whatIfPracticum}
          </Chip>
          <span className="ml-auto" />
          <Button
            kind="secondary"
            icon="download"
            onClick={() => {
              log('diploma_print');
              try {
                window.print();
              } catch {
                showToast(d.printError);
              }
            }}
          >
            {d.print}
          </Button>
        </div>
        {whatIf !== 'now' && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <p className="text-caption text-blue">{variant?.term ? d.whatIfOn(whatIf === 'exchange' ? d.whatIfExchange : d.whatIfPracticum, termName(variant.term)) : d.whatIfNone}</p>
            <AddToCompare
              name={whatIf === 'exchange' ? d.whatIfExchange : d.whatIfPracticum}
              tweaks={variant?.term ? [whatIf === 'exchange' ? { kind: 'study-abroad' } : { kind: 'practicum', id: 'domestic-4m' }] : []}
            />
          </div>
        )}
      </div>

      {/* 졸업장 종이(D-013 L-2): PC 마우스로는 포인터를 따라 살짝 기울고 옅은 빛이 비친다. 휴대폰은 누를 때 눌림만 */}
      <div className="mx-auto max-w-[820px]">
      <article className="print-sheet relative mx-auto max-w-[820px] overflow-hidden rounded-card border border-edge bg-raised p-4 lg:p-8">
        <Watermark text={vm.watermark} />
        <div className="relative">
          <header className="border-b border-line pb-4">
            {/* 직접 그린 학사모(D-013 L-2). 종이가 기울어 움직이므로 떠 있지 않는다(한 화면에 크게 움직이는 것은 하나) */}
            <Illustration name="cap" size={96} className="float-right ml-4 hidden sm:block" />
            <Tag tone="warn" icon="alert">
              {vm.watermark}
            </Tag>
            <h1 className="mt-2 text-title text-deep">{vm.title}</h1>
            <p className="text-caption text-muted">
              {student.name} · {vm.program}
            </p>
            <p key={vm.when} className="mt-2 text-section text-deep hdh-blink">
              {vm.when}
            </p>
            <p className={`mt-1 flex items-center gap-1 text-body font-bold ${vm.outcome.tone === 'ok' ? 'text-success' : 'text-warn'}`}>
              <Icon name={vm.outcome.tone === 'ok' ? 'check' : 'alert'} size={16} />
              {vm.outcome.text}
            </p>
          </header>

          <section className="mt-4">
            <h2 className="text-section text-deep">{d.degreesTitle}</h2>
            {vm.degreeRule && <p className="text-caption text-muted">{vm.degreeRule}</p>}
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {vm.degrees.map((x) => (
                <li key={x.key} className="rounded-box border border-line bg-card px-4 py-2">
                  <p className="text-body font-bold text-ink">{x.title}</p>
                  <p className="text-caption text-muted">{x.credits}</p>
                  {x.name && (
                    <p className="mt-1 rounded-box border border-dashed border-line px-2 py-1 text-caption text-muted">
                      {x.name}
                    </p>
                  )}
                  <p className={`mt-1 text-caption font-semibold ${x.noDegree ? 'text-muted' : x.met ? 'text-success' : 'text-warn'}`}>{x.status}</p>
                </li>
              ))}
            </ul>
            {vm.deepSpecial && <p className="mt-2 text-caption text-muted">{vm.deepSpecial}</p>}
          </section>

          <section className="mt-6">
            <h2 className="text-section text-deep">{d.notesTitle}</h2>
            <p className="text-caption text-muted">{d.notesSub}</p>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {vm.notes.map((x) => (
                <li key={x.label} className="rounded-box border border-line bg-card px-4 py-2">
                  <p className="flex items-center justify-between text-body font-bold text-ink">
                    <span>{x.label}</span>
                    <span className="text-caption tabular-nums text-muted">{x.credits}</span>
                  </p>
                  <div className="my-1">
                    <Bar value={x.percent} max={100} label={x.label} />
                  </div>
                  <p className={`text-caption font-semibold ${x.earned ? 'text-success' : 'text-ink'}`}>{x.text}</p>
                </li>
              ))}
            </ul>
          </section>

          {vm.additions.length > 0 && (
            <section className="mt-6">
              <h2 className="text-section text-deep">{d.mdTitle}</h2>
              <ul className="mt-2 space-y-1">
                {vm.additions.map((a) => (
                  <li key={a.key} className="text-caption">
                    <b className={a.met ? 'text-success' : 'text-ink'}>{a.text}</b> · {a.sub}
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-caption text-muted">{d.mdIssued}</p>
            </section>
          )}

          <section className="mt-6">
            <h2 className="text-section text-deep">{d.reqTitle}</h2>
            <ul className="mt-2 space-y-1">
              {vm.requirements.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2 border-b border-line-soft py-1 text-caption">
                  <Tag tone={r.tone === 'ok' ? 'success' : r.tone === 'warn' ? 'warn' : 'gray'} icon={r.tone === 'ok' ? 'check' : r.tone === 'warn' ? 'alert' : 'info'}>
                    {r.status}
                  </Tag>
                  <span className="min-w-0 flex-1 basis-48 text-ink">{r.text}</span>
                  {r.ifUnmet && <span className="text-muted">{r.ifUnmet}</span>}
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-6 rounded-box border border-dashed border-line px-4 py-2">
            <h2 className="text-body font-bold text-deep">{d.talentTitle}</h2>
            <ul className="mt-1 space-y-1 text-caption">
              {talent.areas.map((a) => (
                <li key={a.id}>
                  <span className="font-semibold">{a.label}</span> · {a.status}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-caption text-muted">{d.talentNote}</p>
          </section>

          <footer className="mt-6 border-t border-line pt-2 text-caption text-muted">
            <p>{vm.basis}</p>
            <details className="no-print mt-1">
              <summary className="min-h-[44px] cursor-pointer py-2 font-semibold">{d.sources}</summary>
              <ul className="space-y-1">
                {vm.sources.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </details>
          </footer>
        </div>
      </article>
      </div>
    </div>
  );
}
