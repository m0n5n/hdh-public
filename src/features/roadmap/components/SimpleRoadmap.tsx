'use client';

// 간단히 보기의 로드맵(AO-5): 더 넣을 학점 · 지금 할 일 한 줄 · 학기 상자 하나. 처음에는 한 학기만 있고, 채우면 다음 학기가 새로 생긴다.
// 나중 학기를 먼저 짜고 싶으면 "다른 학기 만들기"에서 그 학기만 만든다. 여덟 학기 전체와 나머지 기능은 ⋯ 메뉴에 있다.
import { simple } from '@/content/simple';
import { Icon } from '@/components/icons';
import { Button } from '@/components/ui';
import type { BoardTerm, NextIssue } from '../board';

const t = simple.road;

export function SimpleTop({ left, total, building, term, issue, onRun }: { /** 더 넣을 학점 */ left: number; total: number; building: boolean; term: string; issue: NextIssue | null; onRun: (i: NextIssue) => void }) {
  const percent = total > 0 ? Math.min(100, Math.round(((total - left) / total) * 100)) : 0;
  return (
    <div className="mb-3 grid gap-3 lg:grid-cols-2">
      <section data-simple="left" className="rounded-card bg-card p-4">
        <h2 className="text-caption font-bold text-muted">{t.left}</h2>
        <p role="status" className="text-section font-bold text-deep">{left > 0 ? simple.home.credits(left) : t.full}</p>
        <span aria-hidden className="mt-2 block h-2 overflow-hidden rounded-full bg-band">
          <span className="block h-full bg-blue" style={{ width: `${percent}%` }} />
        </span>
      </section>
      <section data-simple="now" className="flex flex-wrap items-center gap-3 rounded-card bg-card p-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-caption font-bold text-muted">{t.now}</h2>
          <p className="text-body font-bold text-ink">{building ? t.put(term) : (issue?.text ?? t.ok)}</p>
        </div>
        {!building && issue?.action && (
          <Button size="sm" onClick={() => onRun(issue)}>
            {issue.action.label}
          </Button>
        )}
      </section>
    </div>
  );
}

export function TermStrip({ terms, hidden, focus, onPick, onAll }: { /** 만든 학기 */ terms: readonly BoardTerm[]; /** 아직 만들지 않은 학기 */ hidden: readonly BoardTerm[]; focus: number; onPick: (term: number) => void; onAll: () => void }) {
  return (
    <div className="mb-3">
      <div role="group" aria-label={t.terms} data-term-strip className="flex flex-wrap items-center gap-2">
        {terms.map((x) => {
          const on = x.term === focus;
          return (
            <button key={x.term} type="button" aria-pressed={on} data-term-chip={x.term} onClick={() => onPick(x.term)} className={`hdh-press min-h-[44px] rounded-box border px-3 text-caption font-bold ${on ? 'border-blue bg-tint text-deep' : 'border-line bg-card text-muted'}`}>
              {t.chip(x.label, x.credits)}
            </button>
          );
        })}
        <button type="button" data-view-full onClick={onAll} className="hdh-press ml-auto inline-flex min-h-[44px] items-center px-2 text-caption font-bold text-muted underline underline-offset-4">
          {t.all}
        </button>
      </div>
      {hidden.length > 0 && (
        <details key={focus} data-term-make className="mt-1">
          <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center gap-1 text-caption font-bold text-blue">
            <Icon name="plus" size={16} />
            {t.other}
          </summary>
          <div className="flex flex-wrap gap-2 pb-1">
            {hidden.map((x) => (
              <button key={x.term} type="button" data-term-new={x.term} onClick={() => onPick(x.term)} className="hdh-press min-h-[44px] rounded-box border border-dashed border-line bg-card px-3 text-caption font-bold text-ink">
                {x.label}
              </button>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
