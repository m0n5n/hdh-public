'use client';

// 짜는 보드(AM-2, D-045): 남은 학점 막대 · 고칠 점 한 줄 · 학년 열 × 학기 칸. 값은 ../board.ts(viewModel)가 만들고 이 파일은 그리기와 누르기만 한다.
// PC(1024px부터)는 한 격자에 학년이 열, 1 · 2학기가 행이고 다 마친 학년은 좁은 열로 접힌다. 그보다 좁으면 학년 탭으로 한 학년씩.
import { useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { ko } from '@/content/ko';
import { build } from '@/content/build';
import { simple } from '@/content/simple';
import { careerGoal } from '@/content/careerGoal';
import { Icon } from '@/components/icons';
import { CATEGORY, type HueClasses } from '@/components/palette';
import type { BoardCell, BoardTerm, BoardTone, BoardYear, NeedBar, NextIssue, NextView } from '../board';
import { DROP_ATTR, PICK_ATTR } from './pickUp';

const b = ko.roadmapBoard;
const FREE: HueClasses = { text: 'text-ck-free', bg: 'bg-ck-free-bg', border: 'border-ck-free', solid: 'bg-ck-free', soft: 'bg-ck-free-line', mid: 'bg-ck-free/50', stripe: 'border-l-ck-free' };
export const toneOf = (t: BoardTone): HueClasses => (t === 'free' ? FREE : CATEGORY[t]);

/** 남은 학점 막대: 마침(진함) → 정한 과목(중간) → 못 고른 칸(빗금). 누르면 그 칸만 진하게 */
export function NeedBars({ bars, picked, onPick }: { bars: NeedBar[]; picked: string | null; onPick: (id: string | null) => void }) {
  return (
    <section aria-label={b.need.label} data-needs className="grid grid-cols-2 gap-2 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none lg:gap-3">
      {bars.map((x) => {
        const c = toneOf(x.tone);
        const on = picked === x.id;
        return (
          <button key={x.id} type="button" data-need={x.id} aria-pressed={on} aria-label={x.aria} onClick={() => onPick(on ? null : x.id)} className={`hdh-press min-h-[44px] rounded-card border-2 bg-card px-3 py-2 text-left ${on ? c.border : 'border-transparent'}`}>
            <span className="flex flex-wrap items-baseline justify-between gap-x-2 text-body font-semibold text-ink">
              <span className="min-w-0">{x.name}</span>{' '}
              <span className="flex-none tabular-nums" data-need-text>
                {x.text}
              </span>
            </span>{' '}
            <span aria-hidden className="my-1 flex h-2 overflow-hidden rounded-full bg-band">
              <span className={c.solid} style={{ width: `${x.parts[0]}%` }} />
              <span className={c.mid} style={{ width: `${x.parts[1]}%` }} />
              <span className={`hdh-hatch ${c.solid}`} style={{ width: `${x.parts[2]}%` }} />
            </span>
            <span data-need-note className={`block text-caption ${x.split ? 'font-semibold text-ink' : 'text-muted max-md:hidden'}`}>{x.note}</span>
          </button>
        );
      })}
    </section>
  );
}

/** 고칠 점 한 줄: 가장 급한 것 하나와 해결 단추 하나. 나머지는 "다른 점 n개"로 펼친다 */
export function NextLine({ view, onRun }: { view: NextView; onRun: (i: NextIssue) => void }) {
  const [open, setOpen] = useState(false);
  const [first, ...rest] = view.issues;
  const act = (i: NextIssue, main: boolean) =>
    i.action && (
      <button type="button" data-next-act={i.id} onClick={() => onRun(i)} className={`hdh-press inline-flex min-h-[44px] flex-none items-center justify-center rounded-box border px-4 text-caption font-bold ${main ? 'border-line bg-card text-ink max-md:w-full' : 'border-line bg-card text-blue'}`}>
        {i.action.label}
      </button>
    );
  return (
    <section aria-label={b.next.label} data-next={first?.id ?? 'none'} data-guide="roadmap-review" className={`my-2 rounded-card py-1 pl-4 pr-1 ${first ? 'bg-warn-bg text-warn' : 'bg-success-bg text-success'}`}>
      <div className="flex min-h-[44px] flex-wrap items-center gap-x-3 gap-y-1">
        <Icon name={first ? 'alert' : 'check'} size={20} className="flex-none" />
        <p role="status" className="min-w-0 flex-1 text-body font-semibold" data-next-text>
          {first ? first.text : b.next.none}
        </p>
        {(rest.length > 0 || view.good.length > 0) && (
          <button type="button" aria-expanded={open} onClick={() => setOpen((x) => !x)} data-next-more className="hdh-press inline-flex min-h-[44px] flex-none items-center gap-1 px-2 text-caption font-semibold">
            {open ? b.next.less : rest.length > 0 ? b.next.more(rest.length) : b.next.good(view.good.length)}
            <Icon name="chevron-down" size={16} className="hdh-chevron" />
          </button>
        )}
        {first && act(first, true)}
      </div>
      {open && (
        <div className="mb-1 mr-3 rounded-box bg-card px-3 text-ink">
          {first?.detail && <p className="py-2 text-caption">{first.detail}</p>}
          <ul className="divide-y divide-line-soft">
            {rest.map((i) => (
              <li key={i.id} data-next-item={i.id} className="flex flex-wrap items-center gap-x-3 py-1">
                <p className="min-w-0 flex-1 text-caption">
                  {i.text}
                  {i.detail && <span className="block text-muted">{i.detail}</span>}
                </p>
                {act(i, false)}
              </li>
            ))}
            {view.good.map((g) => (
              <li key={g.name} className="flex items-start gap-2 py-2 text-caption text-muted">
                <Icon name="check" size={16} className="mt-0.5 flex-none text-success" />
                <span>
                  <b className="text-ink">{g.name}</b> · {g.text}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export interface BoardActions {
  onOpen: (term: number, index: number) => void;
  onMenu: (term: number) => void;
  onGrab: (e: ReactPointerEvent<HTMLElement>, term: number, index: number) => void;
  /** 짜는 중(AO-1): 빈 학기에서 그 학기의 추천 과목을 연다. 추천이 있는 학기만 */
  /** 간단히 보기: 빈 상자에 적을 말(추천 과목은 이미 옆에 있다) */
  emptyHint?: ReactNode;
  onFillTerm?: { terms: ReadonlySet<number>; run: (term: number) => void };
}

function Cell({ cell, need, guide, actions, text = false }: { /** 목표 표시를 글로도(간단히 보기의 넓은 상자) */ text?: boolean; cell: BoardCell; need: string | null; guide: boolean; actions: BoardActions }) {
  const c = toneOf(cell.tone);
  const quiet = cell.state === 'done' || cell.state === 'missed' || cell.state === 'enrolled' || cell.state === 'dropped';
  const look = cell.slot ? `border border-dashed ${c.border} bg-card font-semibold ${c.text}` : quiet ? 'border border-transparent text-muted' : `border border-transparent ${c.bg} text-ink`;
  const face = `flex min-h-[26px] w-full items-center gap-2 rounded-chip px-2 py-[2px] text-left text-body leading-snug lg:text-caption lg:leading-snug max-lg:min-h-[44px] ${look} ${need && need !== cell.need ? 'opacity-30' : ''}`;
  /** 보이는 글자의 순서 = 화면 낭독기 이름의 순서(이름 · 이수구분 · 목표) */
  const shown = cell.tag ? `${cell.name} ${cell.tag}` : cell.name;
  const tag = cell.tag && <span className={`flex-none text-caption ${cell.state === 'missed' ? 'font-bold text-warn' : cell.strong ? `font-bold ${c.text}` : 'text-muted'}`}>{cell.tag}</span>;
  const body = (
    <>
      <span data-course-name className={`min-w-0 flex-1 [word-break:keep-all] [overflow-wrap:anywhere] ${cell.state === 'dropped' ? 'line-through' : ''}`}>
        {cell.name}
      </span>{' '}
      {text && tag}{' '}
      {cell.goal && (
        <span data-goal-mark className={`flex-none text-blue ${text ? 'inline-flex items-center gap-0.5' : ''}`}>
          <Icon name="target" size={16} />
          {text ? <span className="text-caption font-bold">{simple.road.goalShort}</span> : <span className="sr-only">{careerGoal.mark}</span>}
        </span>
      )}
      {!text && tag}
    </>
  );
  const key = { [PICK_ATTR]: `${cell.term}:${cell.index}` };
  if (cell.fix) return <button type="button" data-record-cell aria-haspopup="dialog" aria-label={cell.fix} onClick={() => actions.onMenu(cell.term)} className={`hdh-press ${face}`} data-state={cell.state}>{body}</button>;
  if (!cell.open) return <div className={face} data-state={cell.state}>{body}</div>;
  return (
    <button type="button" {...key} data-guide={guide ? 'roadmap-cell' : undefined} data-state={cell.state} data-slot={cell.slot ? '' : undefined} data-need-area={cell.need} aria-haspopup="dialog" aria-label={!cell.goal ? cell.aria : text ? cell.aria.replace(shown, `${shown} ${simple.road.goalShort}`) : `${cell.aria} · ${careerGoal.mark}`} onClick={() => actions.onOpen(cell.term, cell.index)} onPointerDown={(e) => actions.onGrab(e, cell.term, cell.index)} className={`${face} hdh-press select-none lg:cursor-grab`}>
      {body}
    </button>
  );
}

export function Term({ term, need, landed, guide, actions, alone = false, wide = false }: { /** 간단히 보기: 상자 하나만 있어 이름에 학년까지 적는다 */ alone?: boolean; /** 옆에 목록이 없어 넓을 때: 과목을 두 줄로 */ wide?: boolean; term: BoardTerm; need: string | null; landed: { term: number; n: number } | null; guide: boolean; actions: BoardActions }) {
  const [open, setOpen] = useState(false);
  return (
    <section
      {...{ [DROP_ATTR]: term.term }}
      data-board-term={term.term}
      aria-label={term.label}
      className={`hdh-drop flex flex-col ${alone ? '' : 'h-full'} rounded-card border-2 bg-card px-2 pb-1 lg:px-[10px] ${term.now ? 'border-blue' : 'border-transparent'}`}
    >
      {landed?.term === term.term && <span key={landed.n} aria-hidden className="hdh-land pointer-events-none absolute inset-0 z-10 rounded-card" />}
      <div className="flex min-h-[32px] items-center gap-x-2 max-lg:min-h-[44px]">
        {/* 칸이 좁으면 학점이 글자마다 꺾이지 않고 다음 줄로 내려간다 */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
          <h3 className="flex-none text-body font-bold text-ink">
            {alone ? term.label : term.short}
            {!alone && <span className="sr-only"> ({term.label})</span>}
          </h3>
          {term.state && <span className={`flex-none whitespace-nowrap text-caption ${term.now ? 'font-bold text-blue' : 'text-muted'}`}>{term.state}</span>}
          <span className="ml-auto text-right text-body font-bold tabular-nums">
            <span className={`whitespace-nowrap ${term.over ? 'text-warn' : 'text-ink'}`} data-term-credits>
              {term.credits}
            </span>
            {term.plus.map((p) => (
              <span key={p} className="ml-1 whitespace-nowrap text-caption font-semibold text-muted" data-term-plus>
                {p}
              </span>
            ))}
          </span>
        </div>
        <button type="button" data-term-menu={term.term} aria-haspopup="dialog" aria-label={term.menuAria} title={term.menuAria} onClick={() => actions.onMenu(term.term)} className="hdh-press -mr-1 inline-flex h-7 w-7 flex-none items-center justify-center rounded-box text-muted max-lg:h-11 max-lg:w-11">
          <Icon name={term.checks > 0 ? 'alert' : 'more'} size={16} className={term.checks > 0 ? 'text-warn' : ''} />
        </button>
      </div>
      <div className={`grid gap-[3px] max-lg:gap-[2px] ${wide && term.cells.length > 0 ? 'lg:grid-cols-2 lg:gap-2' : ''}`}>
        {term.cells.map((c, i) => (
          <Cell key={`${c.index}:${c.name}`} text={alone} cell={c} need={need} guide={guide && i === 0} actions={actions} />
        ))}
        {term.cells.length === 0 &&
          (actions.emptyHint ? (
            <p data-term-empty={term.term} className="flex min-h-[132px] items-center justify-center rounded-box border border-dashed border-line px-3 text-center text-caption text-muted">{actions.emptyHint}</p>
          ) : actions.onFillTerm?.terms.has(term.term) ? (
            <button type="button" data-term-empty={term.term} onClick={() => actions.onFillTerm!.run(term.term)} className="hdh-press flex min-h-[96px] w-full flex-col items-center justify-center gap-1 rounded-box border border-dashed border-line px-2 text-center lg:min-h-[132px]">
              <span className="text-caption text-muted max-lg:hidden">{build.term.empty}</span>
              <span className="inline-flex items-center gap-1 text-caption font-bold text-blue">
                <Icon name="plus" size={16} />
                {build.term.pick}
              </span>
            </button>
          ) : (
            <p className="px-2 py-2 text-caption text-muted">{b.empty}</p>
          ))}
      </div>
      {term.etc && (
        <div className="mt-auto pt-[2px]">
          <button type="button" aria-expanded={open} aria-label={!open && term.etc.career.length > 0 ? term.etc.aria.replace(term.etc.text, `${term.etc.text} ${term.etc.career[0]}`) : term.etc.aria} onClick={() => setOpen((x) => !x)} data-term-etc={term.term} className="hdh-press flex min-h-[26px] w-full items-center gap-1 px-2 text-left text-caption text-muted max-lg:min-h-[44px]">
            <span className="flex-none">{term.etc.text}</span>{' '}
            {/* PC: 한 화면에 8개 학기가 들어가게 같은 줄에 하나만. 휴대폰은 아래 두 줄 */}
            <span className="flex min-w-0 flex-1 items-center gap-1 text-ink max-lg:invisible" title={term.etc.career.join(', ') || undefined}>
              {!open && term.etc.career.length > 0 && (
                <>
                  <Icon name="target" size={16} className="ml-1 flex-none text-blue" />
                  <span className="truncate" data-career-first>
                    {term.etc.career[0]}
                  </span>
                </>
              )}
            </span>
            <Icon name="chevron-down" size={16} className="hdh-chevron flex-none" />
          </button>
          {!open && term.etc.career.length > 0 && (
            <ul data-career-line className="lg:hidden px-2 pb-1 text-caption text-ink">
              {term.etc.career.slice(0, 2).map((name) => (
                <li key={name} className="flex items-center gap-1">
                  <Icon name="target" size={16} className="flex-none text-blue" />
                  <span className="min-w-0 truncate">{name}</span>
                </li>
              ))}
            </ul>
          )}
          {open && (
            <ul className="border-t border-line-soft">
              {term.etc.items.map((i) => (
                <li key={i.index}>
                  <button type="button" {...(term.past ? {} : { [PICK_ATTR]: `${term.term}:${i.index}` })} aria-haspopup="dialog" onClick={() => actions.onOpen(term.term, i.index)} className="hdh-press flex min-h-[28px] w-full items-center gap-2 px-2 text-left text-caption text-ink max-lg:min-h-[44px]">
                    <span className="min-w-0 flex-1">{i.name}</span>
                    {i.note && <span className="flex-none tabular-nums text-muted">{i.note}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

/** 학년 × 학기 보드 */
export function Board({ years, need, landed, actions }: { years: BoardYear[]; need: string | null; landed: { term: number; n: number } | null; actions: BoardActions }) {
  // 휴대폰: 이번 학년 탭이 처음. PC: 펼쳐 본 마친 학년
  const [tab, setTab] = useState(() => years.find((y) => y.now)?.key ?? years[0]?.key);
  // 옮기거나 넣은 과목이 다른 학년으로 갔으면 휴대폰 탭도 그 학년으로 따라간다
  const [followed, setFollowed] = useState(landed?.n ?? 0);
  if (landed && landed.n !== followed) {
    setFollowed(landed.n);
    setTab(years.find((y) => y.terms.some((t) => t.term === landed.term))?.key ?? tab);
  }
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const shown = years.some((y) => y.key === tab) ? tab : years[0]?.key;
  const toggle = (key: string) => setOpened((s) => (s.has(key) ? new Set([...s].filter((k) => k !== key)) : new Set([...s, key])));
  // 열: 휴학 띠(학년 사이) · 접은 학년(좁게) · 학년
  const cols: string[] = [];
  const at = years.map((y) => {
    const leave = y.terms[0]?.leave ?? null;
    if (leave) cols.push('36px');
    const folded = !!y.finished && !opened.has(y.key);
    cols.push(folded ? '88px' : 'minmax(0, 1fr)');
    return { y, leave, folded, col: cols.length };
  });
  // 사용 가이드가 가리킬 칸: 다음 학기의 첫 과목
  const guideTerm = years.flatMap((y) => y.terms).find((t) => !t.past && !t.now && t.cells.length > 0)?.term;
  const place = (col: number, row: string): CSSProperties => ({ gridColumn: col, gridRow: row });
  return (
    <section aria-label={b.label} data-roadmap-board data-guide="roadmap-map">
      <div role="tablist" aria-label={b.label} className="mb-2 grid auto-cols-fr grid-flow-col gap-1 rounded-card bg-card p-1 lg:hidden">
        {years.map((y) => (
          <button key={y.key} type="button" role="tab" aria-selected={y.key === shown} data-year-tab={y.key} onClick={() => setTab(y.key)} className={`hdh-press min-h-[44px] rounded-box text-caption font-bold ${y.key === shown ? 'bg-blue text-on-blue' : 'text-ink'}`}>
            {y.label}
          </button>
        ))}
      </div>
      <div className="lg:grid lg:gap-x-3 lg:gap-y-2" style={{ gridTemplateColumns: cols.join(' '), gridTemplateRows: 'auto auto auto' }}>
        {at.map(({ y, leave, folded, col }) => (
          <div key={y.key} data-board-year={y.key} className={`lg:contents ${y.key === shown ? '' : 'max-lg:hidden'}`}>
            {leave && (
              <p style={place(col - 1, '1 / span 3')} data-leave className="mb-2 flex items-center justify-center rounded-card bg-band px-1 py-2 text-caption font-semibold text-muted lg:mb-0 lg:[writing-mode:vertical-rl] lg:[&:lang(ko)]:[text-orientation:upright]">
                {leave}
              </p>
            )}
            {folded && y.finished && (
              <button type="button" style={place(col, '1 / span 3')} aria-expanded={false} aria-label={y.finished.aria} onClick={() => toggle(y.key)} data-year-fold={y.key} className="hdh-press flex flex-col items-center justify-center gap-1 rounded-card bg-card px-1 text-center max-lg:hidden">
                <span className="text-body font-bold text-ink">{y.label}</span>{' '}
                <span className="text-caption text-muted">{b.yearDone}</span>{' '}
                <span className="text-caption font-bold tabular-nums text-ink">{y.finished.text}</span>{' '}
                {/* 접은 학년 안에서 쉰 학기 */}
                {y.terms.slice(1).map((t) => t.leave && (
                  <span key={t.term} data-leave className="rounded-chip bg-band px-1 text-caption text-muted">
                    {t.leave}
                  </span>
                ))}{' '}
                <Icon name="chevron-right" size={16} className="text-blue" />
              </button>
            )}
            <div style={place(col, '1')} className={`flex items-center gap-2 px-1 max-lg:hidden ${folded ? 'lg:hidden' : ''}`}>
              <h2 className="text-body font-bold text-ink">{y.label}</h2>
              {y.finished && !folded && (
                <button type="button" aria-expanded aria-label={b.yearClose(y.label)} onClick={() => toggle(y.key)} data-year-fold={y.key} className="hdh-press inline-flex min-h-[24px] items-center px-1 text-caption font-bold text-blue">
                  {b.next.less}
                </button>
              )}
            </div>
            {y.terms.map((t, i) => (
              <div key={t.term} style={place(col, String(i + 2))} className={`min-w-0 max-lg:mb-1 ${folded ? 'lg:hidden' : ''}`} data-guide={t.now ? 'roadmap-term' : undefined}>
                {i > 0 && t.leave && (
                  <p data-leave className="mb-2 rounded-card bg-band py-1 text-center text-caption font-semibold text-muted">
                    {t.leave}
                  </p>
                )}
                <Term term={t} need={need} landed={landed} guide={t.term === guideTerm} actions={actions} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
