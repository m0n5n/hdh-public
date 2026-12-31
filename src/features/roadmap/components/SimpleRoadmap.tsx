'use client';

// 간단히 보기의 로드맵(AO-5 → D-078 퍼즐): 퍼즐 판 하나 → 지금 맞추는 학기의 과목 → 다 맞추면 완성.
// 값은 ../puzzle.ts · ../tray.ts · ../board.ts가 만들고 여기서는 그리기만 한다. 여덟 학기 전체와 나머지 기능은 ⋯ 메뉴와 화면 아래에 있다.
import { useState, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref } from 'react';
import { build } from '@/content/build';
import { simple } from '@/content/simple';
import { Icon } from '@/components/icons';
import { Button } from '@/components/ui';
import type { BoardCell, BoardTone, BoardYear, NextIssue } from '../board';
import type { Finish, GuideTerm, NeedLeft, PuzzlePiece, PuzzleView } from '../puzzle';
import type { TrayItem } from '../tray';
import { TrayRow } from './CourseTray';
import { toneOf } from './RoadmapBoard';

const t = simple.road;
const SMALL = 'hdh-press inline-flex min-h-[44px] items-center justify-center text-caption font-bold';

// ---------- 퍼즐 판 ----------
const W = 100;
const NECK = 6;
const KNOB = 9;

/** 조각 하나의 테두리. 열이 학년, 행이 학기. 이웃이 있는 변에만 볼록 · 오목을 번갈아 둔다 */
function outline(col: number, row: number, h: number, has: (col: number, row: number) => boolean): string {
  const even = (col + row) % 2 === 0;
  const x = col * W;
  const y = row * h;
  const bump = (out: boolean, dx: number, dy: number) => `a ${KNOB} ${KNOB} 0 1 ${out ? 1 : 0} ${dx} ${dy}`;
  // 짝수 칸은 양옆이 볼록하고 위아래가 오목하다. 홀수 칸은 그 반대라 마주 보는 변끼리 맞는다
  const top = has(col, row - 1) ? `H ${x + W / 2 - NECK} ${bump(!even, NECK * 2, 0)}` : '';
  const right = has(col + 1, row) ? `V ${y + h / 2 - NECK} ${bump(even, 0, NECK * 2)}` : '';
  const bottom = has(col, row + 1) ? `H ${x + W / 2 + NECK} ${bump(!even, -NECK * 2, 0)}` : '';
  const left = has(col - 1, row) ? `V ${y + h / 2 + NECK} ${bump(even, 0, -NECK * 2)}` : '';
  return `M ${x} ${y} ${top} H ${x + W} ${right} V ${y + h} ${bottom} H ${x} ${left} Z`;
}

const isDone = (p: PuzzlePiece) => p.state !== 'todo';

/** 퍼즐 판: 학기 하나가 조각 하나. 맞춘 조각은 색이 차고, 보고 있는 학기는 테두리, 나머지는 빈 조각. 누르면 그 학기로 간다 */
export function PuzzleBoard({ view, focus, left, needs, onPick }: { /** 전공마다 더 넣을 학점(D-087) */ needs: readonly NeedLeft[]; view: PuzzleView; /** 완성하면 null: 학기는 아래 4년 전체에서 고르고 퍼즐은 그림으로만 둔다(D-083) */ focus: number | null; /** 더 넣을 학점 */ left: number; onPick: (term: number) => void }) {
  // 처음 그릴 때 이미 맞춰져 있던 조각은 움직이지 않는다
  const [before] = useState(() => new Set(view.pieces.filter(isDone).map((p) => p.term)));
  const cols = Math.ceil(view.pieces.length / 2);
  // 320px 휴대폰에서도 조각 높이가 44px보다 작아지지 않게 학년이 늘면 조각을 길게
  const h = Math.max(62, Math.ceil(17.6 * cols));
  const has = (col: number, row: number) => col >= 0 && row >= 0 && row < 2 && col * 2 + row < view.pieces.length;
  const at = view.pieces.map((p, i) => ({ p, col: Math.floor(i / 2), row: i % 2 }));
  // 볼록한 곳과 테두리가 가려지지 않게: 빈 조각 → 맞춘 조각 → 보고 있는 조각
  const order = (p: PuzzlePiece) => (p.term === focus ? 2 : isDone(p) ? 1 : 0);
  return (
    <section aria-label={t.board} data-puzzle={`${view.done}/${view.total}`} className="mb-3 scroll-mt-20 rounded-card bg-card p-3 lg:grid lg:grid-cols-[420px_minmax(0,1fr)] lg:items-center lg:gap-x-8 lg:p-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 lg:col-start-2 lg:row-start-1 lg:mb-0 lg:self-end">
        <h2 role="status" data-puzzle-text className="text-section font-bold text-deep">
          {view.text}
        </h2>
        <p data-simple="left" className="text-caption font-semibold text-muted">
          {left > 0 ? t.left(left) : t.full}
        </p>
        {focus !== null && (
          <p data-puzzle-rule className="w-full text-caption text-muted">
            {t.rule}
          </p>
        )}
      </div>
      <div className="relative w-full lg:col-start-1 lg:row-span-2 lg:row-start-1" style={{ aspectRatio: `${cols * W} / ${2 * h}` }}>
        <svg aria-hidden viewBox={`0 0 ${cols * W} ${2 * h}`} className="absolute inset-0 h-full w-full overflow-visible">
          {[...at]
            .sort((a, b) => order(a.p) - order(b.p))
            .map(({ p, col, row }) => {
              const done = isDone(p);
              const on = p.term === focus;
              return <path key={`${p.term}-${done}`} d={outline(col, row, h, has)} strokeWidth={on ? 3 : 1.5} vectorEffect="non-scaling-stroke" strokeDasharray={done || on ? undefined : '4 4'} className={`${done ? 'fill-blue' : on ? 'fill-tint' : 'fill-card'} ${on ? (done ? 'stroke-deep' : 'stroke-blue') : done ? 'stroke-card' : 'stroke-field'} ${done && !before.has(p.term) ? 'hdh-piece' : ''}`} />;
            })}
        </svg>
        {at.map(({ p, col, row }) => {
          const place = { left: `${(col / cols) * 100}%`, top: `${row * 50}%`, width: `${100 / cols}%`, height: '50%' };
          const look = 'absolute flex min-h-[44px] items-center justify-center rounded-box';
          const face = (
            <span className={`inline-flex items-center gap-0.5 px-1 text-caption font-bold tabular-nums ${isDone(p) ? 'bg-blue text-on-blue' : p.term === focus ? 'bg-tint text-deep' : 'bg-card text-muted'}`}>
              {isDone(p) && <Icon name="check" size={16} />}
              {p.short}
            </span>
          );
          return focus === null ? (
            <span key={p.term} data-piece={p.term} data-state={p.state} aria-hidden className={look} style={place}>
              {face}
            </span>
          ) : (
            <button key={p.term} type="button" data-piece={p.term} data-state={p.state} aria-label={p.aria} aria-current={p.term === focus ? 'step' : undefined} onClick={() => onPick(p.term)} className={look} style={place}>
              {face}
            </button>
          );
        })}
      </div>
      <NeedsLeft needs={needs} />
    </section>
  );
}

/** 전공필수 · 전공선택을 얼마나 더 넣어야 하는지. 휴대폰은 전공마다 한 줄, 교양 · 일반선택은 PC에서만 */
function NeedsLeft({ needs }: { needs: readonly NeedLeft[] }) {
  // 다 넣었으면 위의 한 줄(계획에 다 넣었어요)로 충분하다
  if (needs.every((x) => x.items.every((i) => i.done))) return null;
  return (
    <div data-needs-left className="mt-3 lg:col-start-2 lg:row-start-2 lg:mt-2 lg:self-start">
      <h3 className="mb-1 text-caption font-bold text-ink">{t.needs.title}</h3>
      <dl className="grid gap-x-6 gap-y-1 lg:grid-cols-2">
        {needs.map((x) => (
          <div key={x.id} data-need-left={x.id} className={`flex items-baseline justify-between gap-x-3 text-caption lg:border-t lg:border-line-soft lg:pt-1 ${x.id === 'liberal' || x.id === 'free' ? 'max-lg:hidden' : ''}`}>
            <dt className="flex min-w-0 items-baseline gap-1.5 font-semibold text-ink">
              <span aria-hidden className={`h-2 w-2 flex-none rounded-full ${toneOf(x.tone).solid}`} />
              <span className="min-w-0 [word-break:keep-all]">{x.name}</span>
            </dt>
            <dd className="flex flex-none flex-wrap justify-end gap-x-2.5 lg:flex-col">
              {x.items.map((i) => (
                <span key={i.id} data-need-kind={i.id} className="flex justify-between gap-x-1 tabular-nums lg:gap-x-2">
                  {i.name && (
                    <span className="text-muted">
                      <span className="max-lg:hidden">{i.prefix}</span>
                      {i.name}
                    </span>
                  )}
                  <b className={i.done ? 'text-success' : 'text-ink'}>{i.done && i.name ? <><span className="max-lg:hidden">{i.text}</span><span className="lg:hidden"><Icon name="check" size={16} className="inline" /><span className="sr-only">{i.text}</span></span></> : <>{i.short}<span className={i.name ? 'max-lg:hidden' : ''}>{i.unit}</span></>}</b>
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// ---------- 한 학기 채우기 ----------
/** 1학년의 4년 추천(D-088): 작업 칸 아래에 늘 펼쳐 두고 하나씩 눌러 넣는다. 넣은 과목은 체크로 남는다 */
export function GuideRoadmap({ terms, focus, tones, onAdd }: { terms: readonly GuideTerm[]; focus: number; tones: Record<string, BoardTone>; onAdd: (item: TrayItem) => void }) {
  return (
    <section aria-labelledby="road-guide" data-guide-road className="mb-3 mt-6">
      <h2 id="road-guide" className="text-section font-bold text-deep">
        {t.guide.title}
      </h2>
      <p className="mb-3 text-caption text-muted">{t.guide.hint}</p>
      <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {terms.map((x) => (
          <li key={x.term} data-guide-term={x.term} className={`rounded-card border-2 bg-card p-2 lg:p-3 ${x.term === focus ? 'border-blue' : 'border-transparent'}`}>
            <h3 tabIndex={-1} className="text-body font-bold text-deep outline-none">
              {x.label}
            </h3>
            <p className="mb-2 text-caption tabular-nums text-muted">{x.count}</p>
            <ul className="space-y-1">
              {x.put.map((c) => (
                <li key={`${c.index}:${c.name}`} data-guide-put={c.pinned ? 'pinned' : 'put'} className={`flex min-h-[44px] items-center gap-1 rounded-box px-2 py-1 text-caption ${c.pinned ? 'bg-band text-ink' : 'text-muted'}`}>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere] [word-break:keep-all]">
                    {c.name}
                    {c.pinned && <span className="block text-muted">{t.guide.pinned}</span>}
                  </span>
                  <Icon name="check" size={16} className="flex-none text-success" />
                  <span className="sr-only">{t.guide.put}</span>
                </li>
              ))}
              {x.items.map(({ item: i, note }) => (
                <li key={i.key}>
                  <button type="button" data-guide-add={i.key} onClick={() => onAdd(i)} className={`hdh-press flex min-h-[44px] w-full items-center gap-1 rounded-box border px-2 py-1 text-left text-caption hover:border-blue ${i.slot ? `border-dashed bg-card ${toneOf(tones[i.need] ?? 'free').border}` : `border-transparent ${toneOf(tones[i.need] ?? 'free').bg}`}`}>
                    <span className="min-w-0 flex-1 font-semibold text-ink [overflow-wrap:anywhere] [word-break:keep-all]">
                      {i.name}
                      {note && <span className="block font-normal text-muted">{note}</span>}
                    </span>
                    <Icon name="plus" size={16} className="flex-none text-blue" />
                    <span className="sr-only">{build.tray.addTo(x.label)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 추천 과목 · 직접 고르기(D-087): 추천에 얽매이지 않고 원하는 과목을 넣는 길을 늘 옆에 둔다 */
export function PanelTabs({ own, onPick }: { own: boolean; onPick: (own: boolean) => void }) {
  return (
    <div role="group" aria-label={t.tabs.label} className="mb-2 grid grid-cols-2 gap-1 rounded-box bg-band p-1">
      {([false, true] as const).map((on) => (
        <button key={String(on)} type="button" aria-pressed={own === on} data-panel-tab={on ? 'own' : 'recommend'} onClick={() => onPick(on)} className={`hdh-press min-h-[44px] rounded-box text-caption font-bold ${own === on ? 'bg-card text-deep' : 'text-muted'}`}>
          {on ? t.tabs.own : t.tabs.recommend}
        </button>
      ))}
    </div>
  );
}

interface FillProps {
  tabs: ReactNode;
  term: string;
  termNo: number;
  heading: Ref<HTMLHeadingElement>;
  /** 추천 과목(아직 로드맵에 없음) */
  items: readonly TrayItem[];
  /** 로드맵에 있지만 과목을 고르지 않은 칸 */
  slots: readonly BoardCell[];
  tones: Record<string, BoardTone>;
  /** 목표 진로의 이름. 이어진 과목에 글로 적는다 */
  goal: string | null;
  onAdd: (item: TrayItem) => void;
  onGrab: (e: ReactPointerEvent<HTMLElement>, index: number) => void;
  onSlot: (cell: BoardCell) => void;
  onAll: () => void;
  onFill: () => void;
  /** 처음 한 번 묻는 주간 · 야간 */
  ask: ReactNode;
  /** 접어 둔 주간 · 야간 */
  fold: ReactNode;
}

export function FillPanel({ tabs, term, termNo, heading, items, slots, tones, goal, onAdd, onGrab, onSlot, onAll, onFill, ask, fold }: FillProps) {
  return (
    <section aria-label={build.tray.label} data-tray={termNo} className="mb-3 self-start rounded-card bg-card p-3 lg:mb-0">
      {tabs}
      <h2 ref={heading} tabIndex={-1} className="scroll-mt-20 px-1 text-body font-bold text-deep outline-none">
        {items.length > 0 ? build.tray.title(term) : t.pickTitle(term)}
      </h2>
      <p className="mb-2 px-1 text-caption text-muted">
        {items.length === 0 ? (
          t.pickHint
        ) : (
          <>
            <span className="max-lg:hidden">{build.tray.hintDrag}</span>
            <span className="lg:hidden">{build.tray.hintTap}</span>
          </>
        )}
      </p>
      <ul className="space-y-1">
        {items.map((x, i) => (
          <li key={x.key}>
            <TrayRow item={x} goal={goal} tone={tones[x.need] ?? 'free'} addTo={build.tray.addTo(term)} onAdd={() => onAdd(x)} onGrab={(e) => onGrab(e, i)} />
          </li>
        ))}
        {slots.map((c) => (
          <li key={c.index}>
            <button type="button" data-slot-pick={c.index} aria-haspopup="dialog" aria-label={c.aria} onClick={() => onSlot(c)} className={`hdh-press flex min-h-[52px] w-full items-center gap-2 rounded-box border border-dashed bg-card px-3 py-1 text-left ${toneOf(c.tone).border}`}>
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold text-ink">{c.name}</span>
                {c.tag && <span className="block text-caption text-muted">{c.tag}</span>}
              </span>
              <Icon name="chevron-right" size={16} className="flex-none text-blue" />
            </button>
          </li>
        ))}
      </ul>
      {/* 과목이 먼저 보이게, 넣는 단추 바로 위에서 묻는다(D-087) */}
      {ask && <div className="mt-3">{ask}</div>}
      <div className="mt-3 grid gap-2">
        <Button onClick={onAll}>
          <span data-tray-all>{build.tray.all(items.length + slots.length)}</span>
        </Button>
        <FillAll onFill={onFill} />
        {fold}
      </div>
    </section>
  );
}

/** 자동으로 채우는 것은 늘 이 단추로만(D-079): 시작할 때 저절로 채우지 않는다 */
function FillAll({ onFill }: { onFill: () => void }) {
  return (
    <button type="button" onClick={onFill} data-tray-fill className="hdh-press inline-flex min-h-[48px] w-full items-center justify-center rounded-box border border-line bg-card px-4 text-body font-bold text-ink">
      {build.tray.fill}
    </button>
  );
}

/** 이 학기는 남은 것이 없다: 큰 단추 "다음 학기 맞추기" 하나 */
export function DonePanel({ tabs, room, piece, heading, onNext, onFill }: { tabs: ReactNode; /** "지금 12학점 · 6학점 더 넣을 수 있어요" */ room: string | null; piece: PuzzlePiece; heading: Ref<HTMLHeadingElement>; onNext: () => void; onFill: () => void }) {
  return (
    <section data-term-done={piece.term} className="mb-3 self-start rounded-card bg-card p-3 text-center lg:mb-0">
      {tabs}
      <h2 ref={heading} tabIndex={-1} className="mt-3 scroll-mt-20 text-section font-bold text-deep outline-none">
        {piece.state === 'past' ? t.past(piece.label) : piece.state === 'running' ? t.running(piece.label) : piece.state === 'done' ? t.done(piece.label) : t.nothing(piece.label)}
      </h2>
      <p data-term-why className="mb-3 text-caption text-muted">
        {piece.state === 'done' && <span className="block">{t.doneWhy}</span>}
        {(piece.state === 'done' || piece.state === 'todo') && room}
      </p>
      <Button full onClick={onNext}>
        <span data-term-next>{t.next}</span>
      </Button>
      <div className="mt-2">
        <FillAll onFill={onFill} />
      </div>
    </section>
  );
}

/** 완성한 뒤의 4년 전체(D-083): 학년이 한 줄, 학기가 한 칸. 누르면 그 학기 상자가 아래에 열린다. 목표와 이어진 과목은 굵은 파란 글자 + 과녁 */
export function Overview({ years, focus, onPick }: { years: readonly BoardYear[]; focus: number; onPick: (term: number) => void }) {
  return (
    <section aria-labelledby="road-overview" data-overview className="mb-3 mt-4">
      <h2 id="road-overview" className="text-section font-bold text-deep">
        {t.overview}
      </h2>
      <p className="mb-3 text-caption text-muted">{t.overviewHint}</p>
      <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {years.flatMap((y) =>
          y.terms.map((x) => (
            <li key={x.term}>
              <button type="button" data-overview-term={x.term} aria-pressed={x.term === focus} onClick={() => onPick(x.term)} className={`hdh-press flex h-full w-full flex-col rounded-card border-2 bg-card p-3 text-left hover:bg-tint ${x.term === focus ? 'border-blue' : 'border-transparent'}`}>
                <span className="block w-full">
                  <span className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="text-body font-bold text-deep">{x.label}</span>
                    <span className="text-caption tabular-nums text-muted">{x.credits}</span>
                  </span>
                  {x.cells.length === 0 && <span className="block text-caption text-muted">{t.empty}</span>}
                  {x.cells.map((c) => (
                    <span key={`${c.index}:${c.name}`} className={`block py-0.5 text-caption [overflow-wrap:anywhere] [word-break:keep-all] ${c.goal ? 'font-bold text-blue' : 'text-ink'}`}>
                      {c.name}
                      {c.goal && <span data-overview-goal> · {t.goalShort}</span>}
                    </span>
                  ))}
                </span>
                <span className="sr-only">{t.openTerm}</span>
              </button>
            </li>
          )),
        )}
      </ul>
    </section>
  );
}

/** 조각을 다 맞춘 뒤: 완성했으면 졸업 시기, 아니면 고칠 점 하나 */
export function FinishCard({ finish, date, heading, onRun, onConfirm }: { /** 학과에 확인하러: 상담 준비 */ onConfirm: () => void; finish: Finish; /** "2029년 2월" */ date: string | null; heading: Ref<HTMLHeadingElement>; onRun: (i: NextIssue) => void }) {
  if (finish.complete)
    return (
      <section data-finish="complete" className="mb-3 rounded-card bg-success-bg p-4 text-center lg:p-6">
        <h2 ref={heading} tabIndex={-1} className="scroll-mt-20 text-section font-bold text-success outline-none">
          {finish.confirm > 0 ? t.completeConfirm : t.complete}
        </h2>
        {date && <p className="font-display text-title text-deep">{t.graduate(date)}</p>}
        {finish.note && <p className="mt-1 text-caption text-ink">{t.note(finish.note)}</p>}
        {finish.confirm > 0 && (
          <button type="button" data-finish-confirm onClick={onConfirm} className={`${SMALL} mt-1 px-4 text-blue`}>
            {t.confirmGo}
            <Icon name="chevron-right" size={16} />
          </button>
        )}
      </section>
    );
  const issue = finish.issue;
  if (!issue) return null;
  return (
    <section data-finish="issue" className="mb-3 flex flex-wrap items-center gap-3 rounded-card bg-warn-bg p-4">
      <div className="min-w-0 flex-1 basis-60">
        <h2 ref={heading} tabIndex={-1} className="scroll-mt-20 text-caption font-bold text-warn outline-none">
          {t.almost}
        </h2>
        <p className="text-body font-bold text-ink">{issue.text}</p>
      </div>
      {issue.action && (
        <Button onClick={() => onRun(issue)}>
          <span data-finish-fix={issue.id}>{issue.action.label}</span>
        </Button>
      )}
    </section>
  );
}
