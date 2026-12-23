'use client';

// 한 장 지도(RM-1): 1-1 … 마지막 학기 → 졸업 → 졸업 후 5년 → 목표까지 가로로 이어지는 길과 줄 4개.
// PC는 한 화면에 전부(가로 스크롤 없음, 칸이 좁으면 글자를 줄여 표시), 휴대폰은 학년 단위로 옆으로 넘기는 카드(위에 전체 미니 지도).
// "표로 보기"는 같은 내용을 표로(화면 낭독기·인쇄용). 값은 ../map.ts(viewModel)가 만들고 이 파일은 그리기와 누르기만 한다.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { creditDotClass } from '@/components/palette';
import { useMedia } from '@/components/depth';
import { motionMs } from '@/components/motion';
import { Button, CHIP_FACE, Dot } from '@/components/ui';
import { Sheet, useSheetState } from '@/components/sheet';
import { LANES, type CellState, type LaneId, type MapCell, type MapChip, type MapFix, type MapTerm, type RoadmapMapView } from '../map';
import { DROP_ATTR } from './pickUp';

const m = ko.roadmapMap;

export interface MapActions {
  onSelect: (term: number) => void;
  onAdd: (term: number, lane: LaneId) => void;
  onFix: (fix: MapFix) => void;
  onAfter: () => void;
  onGoal: () => void;
}

const CELL_FACE: Record<CellState, string> = {
  done: 'bg-band text-muted',
  enrolled: 'bg-tint text-ink',
  planned: 'border border-line bg-card text-ink',
  empty: 'border border-dashed border-line text-muted',
};
const LANE_MIN: Record<LaneId, string> = { course: 'min-h-[104px]', activity: 'min-h-[60px]', program: 'min-h-[60px]', external: 'min-h-[60px]' };

/** 칸 상태 아이콘(색만으로 뜻을 전하지 않는다) */
function StateMark({ state }: { state: CellState }) {
  if (state === 'done') return <Icon name="check" size={16} className="flex-none text-success" />;
  if (state === 'enrolled') return <span aria-hidden className="h-2 w-2 flex-none rounded-full bg-blue" />;
  return null;
}

/** 목표와 이어진 항목의 작은 표시(칸이 좁아 아이콘 대신 파란 고리 점) */
function GoalDot() {
  return (
    <span className="inline-flex flex-none items-center">
      <span aria-hidden className="h-2 w-2 rounded-full border-2 border-blue bg-card" />
      <span className="sr-only">{m.goalLinked}</span>
    </span>
  );
}

function Cell({ cell, term, actions }: { cell: MapCell; term: MapTerm; actions: MapActions }) {
  if (cell.canAdd)
    return (
      <button type="button" aria-label={cell.addAria} title={cell.addAria} onClick={() => actions.onAdd(term.term, cell.lane)} className={`hdh-press flex w-full items-center justify-center rounded-box ${CELL_FACE.empty} ${LANE_MIN[cell.lane]} hover:border-blue hover:text-blue`}>
        <Icon name="plus" size={16} />
      </button>
    );
  if (cell.state === 'empty')
    return (
      <div role="img" aria-label={cell.aria} className={`flex items-center justify-center rounded-box ${CELL_FACE.empty} ${LANE_MIN[cell.lane]}`}>
        <span aria-hidden className="block h-px w-3 bg-line" />
      </div>
    );
  return (
    <button type="button" onClick={() => actions.onSelect(term.term)} className={`hdh-press flex w-full flex-col items-stretch gap-0.5 rounded-box p-1.5 text-left ${CELL_FACE[cell.state]} ${LANE_MIN[cell.lane]}`}>
      {/* 화면 낭독기에는 "3학년 1학기 교과 · 계획"을 먼저 읽고, 보이는 글자(학점·과목)가 이어진다 */}
      <span className="sr-only">{cell.label}</span>
      {(cell.summary || cell.state !== 'planned') && (
        <span className="flex items-center gap-1 text-small font-bold tabular-nums">
          <StateMark state={cell.state} />
          <span className="truncate">{cell.summary ?? m.state[cell.state]}</span>
        </span>
      )}
      {cell.chips.map((c) => (
        <span key={c.key} title={c.name} className={`flex items-center gap-1 text-small ${c.notice ? 'text-muted' : ''}`}>
          {c.dot && <Dot className={creditDotClass(c.dot)} />}
          {c.dot && <span className="sr-only">{m.dotName[c.dot]}</span>}
          <span className="min-w-0 flex-1 truncate max-md:whitespace-normal max-md:break-keep">{c.name}</span>
          {c.goal && <GoalDot />}
        </span>
      ))}
      {cell.more > 0 && <span className="text-small font-semibold tabular-nums text-muted">{m.more(cell.more)}</span>}
    </button>
  );
}

/** 길 위의 학기 표지: 점 + "3-1" + 달력 학기 + 지금 여기 + 경고 하나 */
function RailNode({ term, selected, actions, onWarn }: { term: MapTerm; selected: boolean; actions: MapActions; onWarn: (t: MapTerm) => void }) {
  return (
    <div className="relative flex min-h-[72px] flex-col items-center">
      <button type="button" aria-pressed={selected} data-map-term={term.term} onClick={() => actions.onSelect(term.term)} className="hdh-press flex min-h-[72px] w-full flex-col items-center rounded-box pt-2 text-center">
        <span aria-hidden className={`relative z-10 h-4 w-4 rounded-full border-2 ${term.now ? 'border-blue bg-blue ring-4 ring-tint' : term.past ? 'border-muted bg-muted' : 'border-field bg-card'}`} />
        <span className={`mt-1 text-chip font-bold tabular-nums ${term.now || selected ? 'text-blue' : 'text-deep'}`}>{term.short}</span>
        <span className="text-small tabular-nums text-muted">{term.calendar}</span>
        {term.now && <span className={`${CHIP_FACE} mt-0.5 min-h-0 bg-blue py-0 text-small text-on-blue`}>{m.now}</span>}
        <span className="sr-only">{term.aria}</span>
      </button>
      {term.warning && (
        <button type="button" aria-haspopup="dialog" aria-label={m.warn.label(term.title)} title={term.warning.text} onClick={() => onWarn(term)} className="hdh-press absolute -top-1 right-0 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full bg-warn-bg text-warn">
          <Icon name="alert" size={16} />
        </button>
      )}
    </div>
  );
}

const SUB = 'grid grid-cols-[minmax(0,1fr)] [grid-row:1/span_5] [grid-template-rows:subgrid]';

function TermColumn({ term, selected, marked, actions, onWarn }: { term: MapTerm; selected: boolean; /** 진단 카드가 가리키는 학기 */ marked: boolean; actions: MapActions; onWarn: (t: MapTerm) => void }) {
  return (
    <div {...{ [DROP_ATTR]: term.term }} data-selected={selected ? '' : undefined} data-marked={marked ? '' : undefined} className={`hdh-drop hdh-map-col min-w-0 gap-y-1 ${SUB}`}>
      <RailNode term={term} selected={selected} actions={actions} onWarn={onWarn} />
      {LANES.map((lane) => (
        <Cell key={lane} cell={term.cells[lane]} term={term} actions={actions} />
      ))}
    </div>
  );
}

function LaneLabels({ short = false }: { short?: boolean }) {
  return (
    <div className={`gap-y-1 ${SUB}`} aria-hidden>
      <span />
      {LANES.map((lane) => (
        <span key={lane} className="flex items-start pt-1.5 text-small font-bold text-muted">
          {(short ? m.laneShort : m.lanes)[lane]}
        </span>
      ))}
    </div>
  );
}

/** 휴학: 길 위의 쉼표(좁은 점선 칸) */
function LeaveColumn({ text }: { text: string }) {
  return (
    <div className={`gap-y-1 ${SUB}`}>
      <span className="flex min-h-[72px] items-start justify-center pt-2">
        <span aria-hidden className="relative z-10 h-4 w-1.5 border-x-2 border-muted bg-page" />
      </span>
      <span className="flex items-center justify-center rounded-box border border-dashed border-line text-small font-semibold text-muted [grid-row:2/span_4] [writing-mode:vertical-rl]">{text}</span>
    </div>
  );
}

/**
 * 졸업 뒤의 길(지도의 둘째 줄): 졸업 후 1~5년 → 목표. PC는 가로 한 줄(첫 줄의 길이 이어진다), 휴대폰 카드는 세로 목록.
 * 연차 칸을 누르면 졸업 후 5년을 적는 시트, 목표 칸을 누르면 목표 시트
 */
function AfterStrip({ view, actions, vertical = false }: { view: RoadmapMapView; actions: MapActions; vertical?: boolean }) {
  const goal = (
    <button type="button" data-map-goal onClick={actions.onGoal} className={`hdh-press flex min-h-[72px] min-w-0 flex-col items-start justify-center gap-1 rounded-box p-2 text-left ${view.goal ? 'bg-tint text-deep' : 'border border-dashed border-blue text-blue'}`}>
      <span className="inline-flex items-center gap-1 text-small font-bold text-blue">
        <Icon name="target" size={16} />
        {m.goal}
      </span>
      <span className="line-clamp-2 text-small font-bold [word-break:keep-all]">{view.goal ?? m.goalEmpty}</span>
    </button>
  );
  const years = view.after.map((a) => (
    <button key={a.year} type="button" data-map-after={a.year} onClick={actions.onAfter} className={`hdh-press flex min-h-[72px] min-w-0 flex-col items-start gap-1 rounded-box p-2 text-left ${a.text.trim() ? 'border border-line bg-card' : 'border border-dashed border-line'}`}>
      <span className="inline-flex items-center gap-1 text-small font-bold tabular-nums text-muted">
        <span aria-hidden className={`h-3 w-3 rounded-full border-2 ${a.text.trim() ? 'border-blue bg-blue' : 'border-field bg-card'}`} />
        <span className="sr-only">{m.after}</span>
        {a.label}
      </span>
      {a.text.trim() ? (
        <span className="line-clamp-2 text-small text-ink">{a.text}</span>
      ) : (
        <>
          <Icon name="plus" size={16} className="text-muted" />
          <span className="sr-only">{m.afterEmpty}</span>
        </>
      )}
    </button>
  ));
  if (vertical)
    return (
      <div className="grid gap-1.5" data-map-after-strip>
        <p className="inline-flex items-center gap-1 px-1 text-small font-bold text-deep">
          <Icon name="award" size={16} />
          {m.graduation}
        </p>
        {years}
        {goal}
      </div>
    );
  return (
    <div className="relative mt-3" data-map-after-strip>
      <div className="grid items-stretch gap-x-1.5 [grid-template-columns:64px_repeat(5,minmax(0,1fr))_minmax(0,1.3fr)]">
        <span className="flex flex-col justify-center text-small font-bold text-muted">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-deep text-on-blue">
            <Icon name="award" size={16} />
          </span>
          <span className="mt-1 text-deep">{m.graduation}</span>
          {m.after}
        </span>
        {years}
        {goal}
      </div>
    </div>
  );
}

function Legend() {
  const face: Record<CellState, string> = { done: 'bg-band', enrolled: 'bg-tint', planned: 'border border-line bg-card', empty: 'border border-dashed border-line' };
  return (
    <details className="text-small text-muted" data-map-legend>
      {/* AC-3: 범례는 접어 둔다(색 뜻은 칸의 화면 낭독기 글자에도 있다) */}
      <summary className="inline-flex min-h-[44px] cursor-pointer items-center font-bold">{m.legend}</summary>
    <ul aria-label={m.legend} className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-2">
      {(['done', 'enrolled', 'planned', 'empty'] as const).map((s) => (
        <li key={s} className="inline-flex items-center gap-1">
          <span aria-hidden className={`h-3 w-3 rounded-sm ${face[s]}`} />
          {m.state[s]}
        </li>
      ))}
      <li className="inline-flex items-center gap-1">
        <span aria-hidden className="h-2 w-2 rounded-full border-2 border-blue bg-card" />
        {m.goalLinked}
      </li>
    </ul>
    </details>
  );
}

/** 표로 보기: 같은 내용을 표로(화면 낭독기·인쇄용) */
export function MapTable({ view }: { view: RoadmapMapView }) {
  return (
    <div className="relative overflow-x-auto">
      <table data-map-table className="w-full min-w-[640px] border-collapse text-left text-small">
        <caption className="sr-only">{m.tableCaption}</caption>
        <thead>
          <tr className="border-b border-line text-muted">
            <th scope="col" className="px-2 py-2 font-bold">
              {m.tableTerm}
            </th>
            {LANES.map((lane) => (
              <th key={lane} scope="col" className="px-2 py-2 font-bold">
                {m.lanes[lane]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {view.terms.map((t) => (
            <tr key={t.term} className="border-b border-line-soft align-top">
              <th scope="row" className="whitespace-nowrap px-2 py-2 font-bold text-deep">
                {t.title}
                <span className="block font-normal tabular-nums text-muted">
                  {t.calendar}
                  {t.now ? ` · ${m.now}` : ''}
                  {t.leaveText ? ` · ${t.leaveText}` : ''}
                </span>
              </th>
              {LANES.map((lane) => {
                const c = t.cells[lane];
                return (
                  <td key={lane} className="px-2 py-2 text-ink">
                    {c.state === 'empty' ? (
                      <span className="text-muted">{m.state.empty}</span>
                    ) : (
                      <>
                        <span className="font-bold tabular-nums">{[m.state[c.state], c.summary].filter(Boolean).join(' · ')}</span>
                        <span className="block">{[...c.chips.map((x) => x.name), ...c.names.slice(c.chips.length)].join(', ')}</span>
                      </>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          {view.after.map((a) => (
            <tr key={`a${a.year}`} className="border-b border-line-soft align-top">
              <th scope="row" className="whitespace-nowrap px-2 py-2 font-bold text-deep">
                {m.after} {a.label}
              </th>
              <td colSpan={4} className={`px-2 py-2 ${a.text.trim() ? 'text-ink' : 'text-muted'}`}>
                {a.text.trim() || m.afterEmpty}
              </td>
            </tr>
          ))}
          <tr className="align-top">
            <th scope="row" className="px-2 py-2 font-bold text-deep">
              {m.goal}
            </th>
            <td colSpan={4} className="px-2 py-2 text-ink">
              {view.goal ?? m.goalEmpty}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function WideMap({ view, selected, highlight, actions, onWarn }: { view: RoadmapMapView; selected: number; highlight: ReadonlySet<number>; actions: MapActions; onWarn: (t: MapTerm) => void }) {
  const cols = ['64px', ...view.terms.flatMap((t) => (t.leaveBefore > 0 ? ['24px', 'minmax(0,1fr)'] : ['minmax(0,1fr)']))].join(' ');
  return (
    <div className="relative" data-map-wide>
      {/* 길: 표지 점들을 잇는 선 하나(처음 열릴 때 왼쪽부터 한 번 그려진다) */}
      <span aria-hidden className="hdh-map-line pointer-events-none absolute left-[76px] right-0 top-[15px] h-0.5 bg-line" />
      <div className="grid gap-x-1.5" style={{ gridTemplateColumns: cols, gridTemplateRows: 'auto repeat(4, auto)' }}>
        <LaneLabels />
        {view.terms.flatMap((t) => [
          ...(t.leaveBefore > 0 && t.leaveText ? [<LeaveColumn key={`l${t.term}`} text={t.leaveText} />] : []),
          <TermColumn key={t.term} term={t} selected={selected === t.term} marked={highlight.has(t.term)} actions={actions} onWarn={onWarn} />,
        ])}
      </div>
      {/* 길은 둘째 줄로 이어진다: 졸업 → 졸업 후 5년 → 목표 */}
      <AfterStrip view={view} actions={actions} />
    </div>
  );
}

/**
 * 휴대폰: 위에 전체 미니 지도(학년 버튼), 아래에 학년 단위로 옆으로 넘기는 카드.
 * 넘기는 칸과 카드는 relative: 화면 낭독기용 글자(sr-only, absolute)가 칸 밖으로 새어 문서에 가로 스크롤을 만들지 않게 가둔다
 */
function NarrowMap({ view, selected, highlight, actions, onWarn }: { view: RoadmapMapView; selected: number; highlight: ReadonlySet<number>; actions: MapActions; onWarn: (t: MapTerm) => void }) {
  const rail = useRef<HTMLDivElement>(null);
  const byTerm = new Map(view.terms.map((t) => [t.term, t]));
  const jump = (key: string) => rail.current?.querySelector(`[data-map-card="${key}"]`)?.scrollIntoView({ behavior: motionMs('base') === 0 ? 'auto' : 'smooth', inline: 'start', block: 'nearest' });
  const nowYear = view.years.find((y) => y.terms.includes(view.current))?.key;
  // 처음에는 지금 학기가 든 학년 카드부터 보인다(움직임 없이 바로)
  useEffect(() => {
    const el = rail.current;
    const card = nowYear ? el?.querySelector<HTMLElement>(`[data-map-card="${nowYear}"]`) : null;
    if (el && card) el.scrollLeft += card.getBoundingClientRect().left - el.getBoundingClientRect().left - 16;
    // 처음 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div data-map-narrow>
      <nav aria-label={m.mini} className="mb-2 flex items-stretch gap-1">
        {view.years.map((y) => (
          <button key={y.key} type="button" onClick={() => jump(y.key)} data-marked={y.terms.some((t) => highlight.has(t)) ? '' : undefined} className={`hdh-map-year hdh-press flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center rounded-box ${y.key === nowYear ? 'bg-tint' : 'bg-band'}`}>
            <span aria-hidden className="flex gap-1">
              {y.terms.map((t) => {
                const x = byTerm.get(t)!;
                return <span key={t} className={`h-2.5 w-2.5 rounded-full border-2 ${x.now ? 'border-blue bg-blue' : x.past ? 'border-muted bg-muted' : 'border-field bg-card'}`} />;
              })}
            </span>
            <span className={`text-small font-bold ${y.key === nowYear ? 'text-blue' : 'text-muted'}`}>{y.label}</span>
          </button>
        ))}
        <button type="button" onClick={() => jump('after')} className="hdh-press flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center rounded-box bg-band">
          <Icon name="target" size={16} className="text-blue" />
          <span className="text-small font-bold text-muted">{m.goal}</span>
        </button>
      </nav>
      <div ref={rail} className="relative -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]" tabIndex={0} role="group" aria-label={m.title}>
        {view.years.map((y) => (
          <section key={y.key} data-map-card={y.key} aria-label={y.label} className="relative w-[88%] flex-none snap-start scroll-ml-4 rounded-card border border-line bg-card p-2">
            <h3 className="mb-1 px-1 text-chip font-bold text-deep">{y.label}</h3>
            <div className="grid gap-x-1.5" style={{ gridTemplateColumns: `36px repeat(${y.terms.length}, minmax(0,1fr))`, gridTemplateRows: 'auto repeat(4, auto)' }}>
              <LaneLabels short />
              {y.terms.map((t) => {
                const x = byTerm.get(t)!;
                return <TermColumn key={t} term={x} selected={selected === t} marked={highlight.has(t)} actions={actions} onWarn={onWarn} />;
              })}
            </div>
            {y.terms.map((t) => byTerm.get(t)!).filter((x) => x.leaveText).map((x) => (
              <p key={x.term} className="mt-1 flex items-center gap-1 px-1 text-small text-muted">
                <Icon name="calendar" size={16} />
                {x.short} 앞 {x.leaveText}
              </p>
            ))}
          </section>
        ))}
        <section data-map-card="after" aria-label={m.afterCard} className="relative w-[88%] flex-none snap-start scroll-ml-4 rounded-card border border-line bg-card p-2">
          <h3 className="mb-1 px-1 text-chip font-bold text-deep">{m.afterCard}</h3>
          <AfterStrip view={view} actions={actions} vertical />
        </section>
      </div>
    </div>
  );
}

/**
 * 휴대폰(768px 미만, AF-2 결정 49): 학기를 위에서 아래로 한 줄씩. 고른 학기(처음엔 지금 학기)만 펼쳐 줄마다 칩을 보이고, 나머지는 학점 한 줄.
 * 칩을 누르면 아래 시트(이름 · 이수구분 · 상태 · 목표 연결)와 "이 학기 표 열기". 졸업 뒤 길은 맨 아래 세로 목록
 */
function PhoneMap({ view, selected, highlight, actions, onWarn }: { view: RoadmapMapView; selected: number; highlight: ReadonlySet<number>; actions: MapActions; onWarn: (t: MapTerm) => void }) {
  const sheet = useSheetState();
  const [picked, setPicked] = useState<{ chip: MapChip; term: MapTerm; lane: LaneId } | null>(null);
  const open = (chip: MapChip, term: MapTerm, lane: LaneId) => {
    setPicked({ chip, term, lane });
    sheet.show();
  };
  return (
    <div data-map-phone>
      <ol aria-label={m.phone.timeline} className="relative ml-2 border-l-2 border-line pl-4">
        {view.terms.map((t) => {
          const wide = t.term === selected;
          const course = t.cells.course;
          return (
            <li key={t.term} {...{ [DROP_ATTR]: t.term }} data-selected={wide ? '' : undefined} data-marked={highlight.has(t.term) ? '' : undefined} className="hdh-drop relative pb-4">
              {t.leaveText && (
                <p className="mb-1 flex items-center gap-1 text-small text-muted">
                  <Icon name="calendar" size={16} />
                  {t.leaveText}
                </p>
              )}
              <span aria-hidden className={`absolute -left-[25px] top-4 h-4 w-4 rounded-full border-2 ${t.now ? 'border-blue bg-blue ring-4 ring-tint' : t.past ? 'border-muted bg-muted' : 'border-field bg-card'}`} />
              <div className={`rounded-card ${wide ? 'border border-blue bg-card p-2' : highlight.has(t.term) ? 'bg-warn-bg' : 'bg-band'}`}>
                <div className="flex items-center gap-2">
                  <button type="button" aria-pressed={wide} data-map-term={t.term} onClick={() => actions.onSelect(t.term)} className="hdh-press flex min-h-[48px] min-w-0 flex-1 flex-wrap items-center gap-x-2 px-2 text-left">
                    <span className={`whitespace-nowrap text-body font-bold tabular-nums ${t.now || wide ? 'text-blue' : 'text-deep'}`}>{t.short}</span>
                    <span className="whitespace-nowrap text-small tabular-nums text-muted">{t.calendar}</span>
                    {t.now && <span className={`${CHIP_FACE} min-h-0 whitespace-nowrap bg-blue py-0 text-small text-on-blue`}>{m.now}</span>}
                    <span className="ml-auto flex items-center gap-1 text-small font-bold tabular-nums text-muted">
                      <StateMark state={course.state} />
                      {course.summary ?? m.state[course.state]}
                    </span>
                    <span className="sr-only">{t.aria}</span>
                  </button>
                  {t.warning && (
                    <button type="button" aria-haspopup="dialog" aria-label={m.warn.label(t.title)} onClick={() => onWarn(t)} className="hdh-press inline-flex h-11 w-11 flex-none items-center justify-center rounded-full bg-warn-bg text-warn">
                      <Icon name="alert" size={16} />
                    </button>
                  )}
                </div>
                {wide && (
                  <div className="space-y-2 px-2 pb-1 pt-1" data-map-phone-open>
                    {LANES.map((lane) => {
                      const cell = t.cells[lane];
                      if (cell.chips.length === 0 && !cell.canAdd) return null;
                      return (
                        <div key={lane} className="flex items-start gap-2">
                          <span className="w-10 flex-none pt-3 text-small font-bold text-muted">{m.laneShort[lane]}</span>
                          <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                            {cell.chips.map((c) => (
                              <button key={c.key} type="button" aria-haspopup="dialog" onClick={() => open(c, t, lane)} className={`hdh-press inline-flex min-h-[44px] max-w-full items-center gap-1 rounded-chip border border-line bg-card px-3 text-small max-md:py-1 max-md:text-left ${c.notice ? 'text-muted' : 'text-ink'}`}>
                                {c.dot && <Dot className={creditDotClass(c.dot)} />}
                                {c.dot && <span className="sr-only">{m.dotName[c.dot]}</span>}
                                <span className="truncate max-md:whitespace-normal max-md:break-keep">{c.name}</span>
                                {c.goal && <GoalDot />}
                              </button>
                            ))}
                            {cell.more > 0 && (
                              <button type="button" onClick={() => actions.onSelect(t.term)} className="hdh-press inline-flex min-h-[44px] items-center rounded-chip px-2 text-small font-semibold tabular-nums text-muted">
                                {m.more(cell.more)}
                              </button>
                            )}
                            {cell.canAdd && (
                              <button type="button" aria-label={cell.addAria} onClick={() => actions.onAdd(t.term, lane)} className="hdh-press inline-flex h-11 w-11 items-center justify-center rounded-chip border border-dashed border-line text-muted">
                                <Icon name="plus" size={16} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 rounded-card border border-line bg-card p-2">
        <AfterStrip view={view} actions={actions} vertical />
      </div>
      <Sheet open={sheet.open && picked !== null} onClose={sheet.close} title={picked ? picked.chip.name : ''} closeLabel={ko.roadmapSimple.close}>
        {picked && (
          <div className="space-y-4 p-4" data-map-chip-sheet>
            <p className="flex flex-wrap items-center gap-2 text-body text-ink">
              <span className="font-bold">{picked.term.title}</span>
              <span className="text-muted">{m.lanes[picked.lane]}</span>
              {picked.chip.dot && (
                <span className="inline-flex items-center gap-1">
                  <Dot className={creditDotClass(picked.chip.dot)} />
                  {m.dotName[picked.chip.dot]}
                </span>
              )}
              <span className="text-muted">{m.state[picked.chip.state]}</span>
            </p>
            {picked.chip.sub && (
              <p className="text-caption text-ink" data-map-chip-sub>
                {picked.chip.sub}
              </p>
            )}
            {picked.chip.goal && (
              <p className="flex items-center gap-1 text-body font-semibold text-blue">
                <span aria-hidden className="h-2 w-2 rounded-full border-2 border-blue bg-card" />
                {m.goalLinked}
              </p>
            )}
            <Button full onClick={() => sheet.closeThen(() => actions.onSelect(picked.term.term))}>
              {m.phone.open}
            </Button>
          </div>
        )}
      </Sheet>
    </div>
  );
}

const NONE: ReadonlySet<number> = new Set();

export function RoadmapMap({ view, selected, actions, highlight = NONE, exportMenu, noteSlot, below }: { /** 머리의 작은 글자 자리(자동 배치와 같을 때, AL-5) */ noteSlot?: (el: HTMLElement | null) => void; /** 머리와 지도 사이(자동 배치 제안) */ below?: ReactNode; view: RoadmapMapView; selected: number; actions: MapActions; /** 진단 카드가 가리키는 학기들(강조) */ highlight?: ReadonlySet<number>; /** 내보내기(AL-2): 이미지 · 주소 · 포트폴리오 PDF */ exportMenu?: ReactNode }) {
  const pc = useMedia('(min-width: 1024px)');
  const phone = useMedia('(max-width: 767.98px)');
  const [table, setTable] = useState(false);
  const warnSheet = useSheetState();
  const [warnTerm, setWarnTerm] = useState<MapTerm | null>(null);
  const onWarn = (t: MapTerm) => {
    setWarnTerm(t);
    warnSheet.show();
  };
  return (
    <section aria-labelledby="roadmap-map-h" data-guide="roadmap-map" data-roadmap-map className="mb-6">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 id="roadmap-map-h" className="text-heading text-deep">
          {m.title}
        </h2>
        <span className="hidden min-w-0 lg:block">
          <Legend />
        </span>
        <span ref={noteSlot} className="contents" data-map-note />
        <span aria-hidden className="flex-1" />
        {exportMenu}
        <button type="button" aria-pressed={table} onClick={() => setTable((x) => !x)} className={`hdh-press no-print inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue `}>
          <Icon name="list" size={16} />
          {table ? m.asMap : m.asTable}
        </button>
      </div>
      {below}
      {table ? <MapTable view={view} /> : pc ? <WideMap view={view} selected={selected} highlight={highlight} actions={actions} onWarn={onWarn} /> : phone ? <PhoneMap view={view} selected={selected} highlight={highlight} actions={actions} onWarn={onWarn} /> : <NarrowMap view={view} selected={selected} highlight={highlight} actions={actions} onWarn={onWarn} />}
      {!table && !pc && (
        <div className="mt-2">
          <Legend />
        </div>
      )}
      <Sheet open={warnSheet.open && !!warnTerm} onClose={warnSheet.close} title={warnTerm ? m.warn.label(warnTerm.title) : ''} closeLabel={ko.roadmapSimple.close}>
        {warnTerm?.warning && (
          <div className="space-y-4 p-4">
            <p className="flex items-start gap-2 text-body font-semibold text-ink">
              <Icon name="alert" size={20} className="mt-0.5 flex-none text-warn" />
              {warnTerm.warning.text}
            </p>
            <Button
              full
              onClick={() => {
                const fix = warnTerm.warning!.fix;
                warnSheet.closeThen(() => actions.onFix(fix));
              }}
            >
              {warnTerm.warning.fix.label}
            </Button>
          </div>
        )}
      </Sheet>
    </section>
  );
}
