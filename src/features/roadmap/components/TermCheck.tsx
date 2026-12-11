'use client';

// 학기 중 점검(RM-3): 지도의 "지금 여기" 학기 상세 맨 위. 한 것 · 하는 중 · 아직, 달성률, 이번 학기에 못 하면 뒤로 밀리는 것.
// 학기 체크리스트(할 일)와 이수 현황의 이번 학기 보기는 여기서 잇는다. 값은 ../termCheck.ts가 만든다.
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { Bar } from '@/components/ui';
import type { TermCheckView, TermRecordView } from '../termCheck';

const q = ko.roadmapTerm;

export function TermCheck({ view, onChecklist, onStatus }: { view: TermCheckView; onChecklist: () => void; onStatus: () => void }) {
  return (
    <section aria-label={q.title} data-term-check className="mb-3 rounded-box bg-tint p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="text-chip font-bold text-deep">{q.title}</h3>
        {/* 학기 중의 상태 개수는 아래 세 묶음("하는 중 8")이 이미 말한다. 달성률은 학기가 끝난 뒤에만 */}
        {view.rate.final && <span className="text-caption font-bold tabular-nums text-blue" data-term-rate>{view.rate.text}</span>}
      </div>
      {/* AC-1: 학기 중에는 위 상태 개수("하는 중 8")가 답이다. 같은 말을 문장으로 되풀이하지 않고(D-016), 달성률 막대는 학기가 끝난 뒤에만 */}
      {(view.rate.total === 0 || view.rate.final) && <p className="text-caption text-ink">{view.lead}</p>}
      {view.rate.final && (
        <div className="mt-1">
          <Bar value={view.rate.done} max={view.rate.total} label={view.rate.text} />
        </div>
      )}
      {/* AC-3: 낱말 + 숫자 한 줄("한 것 0 · 하는 중 8 · 아직 0"). 과목 이름은 바로 아래 표에 있어 되풀이하지 않고 화면 낭독기에만 */}
      <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {view.groups.map((g) => (
          <div key={g.id} data-term-check-group={g.id} className="flex items-baseline gap-1" title={g.items.map((i) => i.name).join(', ') || undefined}>
            <dt className="text-small font-bold text-muted">{g.label}</dt>
            <dd className="text-small font-bold tabular-nums text-ink">
              {g.items.length}
              {g.items.length > 0 && <span className="sr-only"> · {g.items.map((i) => i.name).join(', ')}</span>}
            </dd>
          </div>
        ))}
      </dl>
      {view.slips.length > 0 && (
        <div className="mt-2" data-term-slips>
          <p className="flex items-center gap-1 text-small font-bold text-warn">
            <Icon name="alert" size={16} />
            {q.slipTitle}
          </p>
          <ul className="text-small text-ink">
            {view.slips.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-1 flex flex-wrap gap-x-4">
        <button type="button" onClick={onChecklist} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
          {q.checklist}
          <Icon name="chevron-right" size={16} />
        </button>
        <button type="button" onClick={onStatus} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
          {q.monitor}
          <Icon name="chevron-right" size={16} />
        </button>
      </div>
    </section>
  );
}

/** 지난 학기의 "계획과 기록" 한 줄: 로드맵이 계획에서 기록으로 쌓인다 */
export function TermRecord({ view }: { view: TermRecordView }) {
  return (
    <p data-term-record className="mb-2 flex items-start gap-1 rounded-box bg-band px-2 py-2 text-caption text-ink">
      <Icon name={view.same ? 'check' : 'info'} size={16} className={`mt-0.5 flex-none ${view.same ? 'text-success' : 'text-blue'}`} />
      <span>
        <b>{q.recordLabel}</b> · {view.text}
      </span>
    </p>
  );
}
