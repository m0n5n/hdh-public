'use client';

// 진로 로드맵 졸업 점검판(M-0) "이 로드맵대로 하면". 값은 모두 viewModel(../checkPanel.ts)이 만든다. 이 파일은 그리기만 한다.
// D-044: 목표 머리의 "점검 보기"로 여는 시트 하나(CheckPanelBody). 같은 내용이던 PC 오른쪽 접힌 칸은 뺐다.
import { isRetired } from '@/features/demo/screens';
import { type ReactNode } from 'react';
import { ko } from '@/content/ko';
import { useAfterFirstPaint, useEnterClass } from '@/components/motion';
import { CATEGORY, creditDotClass } from '@/components/palette';
import { Icon } from '@/components/icons';
import { Dot, Segmented, SegBar } from '@/components/ui';
import { KEY_OF, type CheckPanelView, type RoadmapBasis } from '@/features/roadmap/checkPanel';
import { shortKind } from '@/features/roadmap/viewModel';
import type { Area } from '@/lib/curriculum/schema';

export interface CheckPanelActions {
  onBasis: (b: RoadmapBasis) => void;
  onAdd: (term: number, code: string, area: Area, toast: string) => void;
  onJump: (term: number) => void;
  onChange: () => void;
  onCompare: () => void;
}

/** 값이 바뀌면 한 번 옅게 깜빡인다(처음 그릴 때는 그대로). key를 값으로 주어 바뀔 때만 다시 그린다 */
function Changed({ ready, children, className = '' }: { ready: boolean; children: ReactNode; className?: string }) {
  const blink = useEnterClass(ready, 'hdh-blink');
  return <span className={`${className} ${blink}`}>{children}</span>;
}

function Body({ view, actions }: { view: CheckPanelView; actions: CheckPanelActions }) {
  const q = ko.checkPanel;
  const ready = useAfterFirstPaint();
  const basisBlock = view.basis ? (
    <div className="space-y-2">
      <Segmented label={q.basisLabel} value={view.basis.selected} options={view.basis.options} onChange={actions.onBasis} />
      <p className="text-caption font-semibold text-ink">{view.basis.note}</p>
      <div className="flex flex-wrap gap-x-4">
        <button type="button" onClick={actions.onChange} className="inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
          <Icon name="swap" size={16} />
          {q.toChange}
        </button>
        {!isRetired('compare') && <button type="button" onClick={actions.onCompare} className="inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
          <Icon name="list" size={16} />
          {q.toCompare}
        </button>}
      </div>
    </div>
  ) : null;
  const toFreeLine = view.toFree ? (
    <p className="flex items-start gap-1 text-caption text-ink">
      <Icon name="info" size={16} className="mt-1 flex-none text-blue" />
      {view.toFree}
    </p>
  ) : null;
  return (
    <div className="space-y-4">
      {basisBlock}

      {/* 판정 상자: 이 시트에서만(로드맵 화면의 결론은 목표 머리 한 문장) */}
      <div className={`rounded-box border p-2 ${view.verdict.tone === 'ok' ? 'border-success-line bg-success-bg' : 'border-warn-line bg-warn-bg'}`} role="status">
        <p className={`flex items-start gap-1 text-body font-bold ${view.verdict.tone === 'ok' ? 'text-success' : 'text-warn'}`}>
          <Icon name={view.verdict.tone === 'ok' ? 'check' : 'alert'} size={16} className="mt-1" />
          <Changed key={view.verdict.text} ready={ready}>
            {view.verdict.text}
          </Changed>
        </p>
        {view.verdict.detail && <p className="mt-1 text-caption text-ink">{view.verdict.detail}</p>}
      </div>

      {toFreeLine}

      {view.required.map((r) => (
        <section key={r.unitId} aria-label={`${r.unitName} ${r.title}`} className="space-y-1">
          <p className={`text-caption font-bold ${CATEGORY[r.hue].text}`}>
            {r.unitName} · {r.title}
          </p>
          {r.hint && <p className="text-caption text-ink">{r.hint}</p>}
          {r.done && (
            <p className="flex items-center gap-1 text-caption font-semibold text-success">
              <Icon name="check" size={16} />
              {q.requiredDone}
            </p>
          )}
          <ul className="space-y-1">
            {r.items.map((c) => (
              <li key={c.code} className="rounded-box bg-tint2 px-2 py-1 text-caption">
                <div className="flex items-center gap-2 pt-1">
                  {c.category && (
                    // 이수구분은 점 + 짧은 글자만(P-4: D-011b 색은 점과 짧은 글자에만, 칩 바탕색 없음)
                    <span className="inline-flex flex-none items-center gap-1 text-small font-bold text-muted">
                      <Dot className={creditDotClass(KEY_OF[c.category])} />
                      {shortKind(c.category)}
                    </span>
                  )}
                  <b className="min-w-0 text-ink">{c.name}</b>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-2">
                  <span className="text-muted">{c.offered}</span>
                  {c.placed !== null && c.placedTerm !== null ? (
                    <button type="button" onClick={() => actions.onJump(c.placedTerm!)} className="inline-flex min-h-[44px] items-center gap-1 font-semibold text-ink" aria-label={q.jump(c.placed)}>
                      <Icon name="check" size={16} className="text-success" />
                      {c.placed}
                    </button>
                  ) : c.addTo ? (
                    <button type="button" onClick={() => actions.onAdd(c.addTo!.term, c.code, c.addTo!.area, c.addTo!.toast)} aria-label={c.addTo.aria} className="hdh-press my-1 inline-flex min-h-[44px] items-center gap-1 rounded-box border border-blue bg-card px-2 font-bold text-blue">
                      <Icon name="plus" size={16} />
                      {q.add} · {c.addTo.label}
                    </button>
                  ) : (
                    <span className="inline-flex min-h-[44px] items-center text-muted">{c.noTerm ? q.noTerm : q.notPlaced}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div className="space-y-4">
                  {view.units.length > 0 && (
        <section aria-label={q.unitsTitle} className="space-y-2">
          {view.units.map((u) => (
            <div key={u.id} className={`rounded-box border border-line-soft border-l-4 bg-card p-2 ${CATEGORY[u.hue].stripe}`}>
              <p className="text-caption font-bold text-ink">
                <span className={CATEGORY[u.hue].text}>{u.label}</span> {u.unitName}
              </p>
              <ul className="mt-1 space-y-1">
                {[...u.bars, { ...u.total, label: q.subtotal }].map((b) => (
                  <li key={b.label}>
                    <div className="flex items-baseline justify-between gap-2 text-caption">
                      <span className="text-ink">{b.label}</span>
                      <Changed key={b.text} ready={ready} className="font-bold tabular-nums text-ink">
                        {b.text}
                      </Changed>
                    </div>
                    <SegBar earnedPercent={b.earnedPercent} enrolledPercent={b.enrolledPercent} plannedPercent={b.plannedPercent} label={b.aria} hue={u.hue} />
                    {b.partsText && <p className="text-caption tabular-nums text-muted">{b.partsText}</p>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {view.liberal && (
        <section aria-label={q.liberalTitle} className="rounded-box bg-tint2 p-2 text-caption">
          <p className="flex items-center gap-1 font-bold text-ink">
            {view.liberal.done ? <Icon name="check" size={16} className="text-success" /> : <Icon name="alert" size={16} className="text-warn" />}
            {q.liberalTitle}
          </p>
          <p className="tabular-nums text-ink">{view.liberal.lines.join(' · ')}</p>
          {view.liberal.missing && <p className="text-ink">{view.liberal.missing}</p>}
        </section>
      )}

      {view.rows.length > 0 && (
        <ul className="divide-y divide-line-soft">
          {view.rows.map((row) => {
            const inner = (
              <>
                {row.ok ? <Icon name="check" size={16} className="text-success" /> : <Icon name="alert" size={16} className="text-warn" />}
                <span className="flex-1 text-ink">{row.label}</span>
                <Changed key={row.text} ready={ready} className="font-bold tabular-nums text-ink">
                  {row.text}
                </Changed>
                {row.term !== null && <Icon name="chevron-right" size={16} className="text-blue" />}
              </>
            );
            return (
              <li key={row.id}>
                {row.term !== null ? (
                  <button type="button" onClick={() => actions.onJump(row.term!)} className="hdh-press flex min-h-[44px] w-full items-center gap-2 text-left text-caption">
                    {inner}
                  </button>
                ) : (
                  <div className="flex min-h-[44px] items-center gap-2 text-caption">{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      </div>
    </div>
  );
}

/** 점검판 내용(D-015: 로드맵 머리의 판정 한 줄을 누르면 올라오는 시트 안) */
export function CheckPanelBody({ view, actions }: { view: CheckPanelView; actions: CheckPanelActions }) {
  return <Body view={view} actions={actions} />;
}
