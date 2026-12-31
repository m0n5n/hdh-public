'use client';

// 과목 시트(AM-2): 보드에서 과목을 누르면 PC는 가운데에 뜨고 휴대폰은 아래에서 올라온다. 옮길 학기 단추가 먼저(누르기 두 번으로 옮긴다), 못 고른 칸이면 고를 과목이 먼저.
// 상태 · 수업 스타일 · 확인할 점 같은 것은 아래에 둔다. 값은 ../board.ts가 만든다.
import { useState, type ReactNode } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { Chip, FIELD } from '@/components/ui';
import type { StyleFilter } from '@/lib/curriculum/style';
import { CourseFilter, courseStyles } from '@/features/courseStyle/components/CourseStyle';
import { filterByStyle, type StyleSort } from '@/features/courseStyle/viewModel';
import { matchName, type MoveChoice, type MoveView, type PickChoice, type PickView } from '../board';

const b = ko.roadmapBoard;

function MoveChoices({ view, onMove, onExtra }: { view: MoveView; onMove: (c: MoveChoice) => void; onExtra: (term: number) => void }) {
  return (
    <div data-move-choices>
      <h3 className="mb-1 text-caption font-bold text-muted">{b.sheet.terms}</h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {view.choices.map((c) => {
          const off = c.state === 'same' || c.state === 'no';
          return (
            <button key={c.term} type="button" data-move-to={c.term} data-move-state={c.state} disabled={off} onClick={() => onMove(c)} className={`hdh-press min-h-[48px] rounded-box border px-3 py-2 text-left ${off ? 'border-transparent bg-band' : 'border-line bg-card hover:bg-tint2'}`}>
              <span className={`block text-body font-semibold ${off ? 'text-muted' : 'text-ink'}`}>{c.label}</span>
              <span className={`block text-caption ${off ? 'text-muted' : 'text-blue'}`}>{c.note}</span>
            </button>
          );
        })}
      </div>
      {view.stuck && (
        <div className="mt-2 text-caption text-ink" data-move-stuck>
          <p>{view.stuck.text}</p>
          {view.stuck.extra && (
            <button type="button" onClick={() => onExtra(view.stuck!.extra!.term)} className="hdh-press inline-flex min-h-[44px] items-center font-bold text-blue underline underline-offset-4">
              {view.stuck.extra.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** 과목 고르기: 검색 한 줄과 바로 보이는 목록 */
export function PickList({ view, onPick, startArea = null }: { /** 처음 고른 선필교 영역(D-088): 누른 칸의 영역. 그 영역에 고를 과목이 없으면 전체 */ startArea?: string | null; view: PickView; onPick: (c: PickChoice) => void }) {
  const [text, setText] = useState('');
  const [filters, setFilters] = useState<StyleFilter[]>([]);
  const [sort, setSort] = useState<StyleSort>('default');
  const [area, setArea] = useState(() => (startArea && view.choices.some((c) => c.liberalArea === startArea) ? startArea : ''));
  const areas = [...new Set(view.choices.flatMap((c) => (c.liberalArea ? [c.liberalArea] : [])))];
  const shown = matchName(filterByStyle(area ? view.choices.filter((c) => c.liberalArea === area) : view.choices, courseStyles, filters, sort).items, text);
  if (view.choices.length === 0) return <p className="text-body text-ink">{b.pick.none}</p>;
  return (
    <div data-pick-list>
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={b.pick.search} aria-label={b.pick.search} className={`w-full ${FIELD}`} />
      {areas.length > 1 && (
        <div role="group" aria-label={ko.liberal.filterTitle} data-pick-areas className="mt-2 flex flex-wrap gap-x-2">
          {['', ...areas].map((a) => (
            <Chip key={a} on={area === a} onClick={() => setArea(a)}>
              {a || ko.liberal.filterAll}
            </Chip>
          ))}
        </div>
      )}
      <CourseFilter filters={filters} onFilters={setFilters} sort={sort} onSort={setSort} />
      <p className="mb-1 text-caption text-muted">
        {view.lead} · {b.pick.count(shown.length)}
      </p>
      {shown.length === 0 && <p className="text-caption text-muted">{b.pick.noMatch}</p>}
      <ul className="grid gap-1 sm:grid-cols-2">
        {shown.map((c) => (
          <li key={c.code}>
            <button type="button" data-pick-course={c.code} onClick={() => onPick(c)} className="hdh-press flex min-h-[48px] w-full items-center gap-2 rounded-box border border-line bg-card px-3 py-1 text-left hover:bg-tint2">
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold text-ink">{c.name}</span>
                <span className="block text-caption tabular-nums text-muted">{c.line}</span>
                {c.hours && <span className="block text-caption tabular-nums text-muted">{c.hours}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const ROW = 'hdh-press inline-flex min-h-[44px] items-center gap-1 rounded-box border border-line bg-card px-4 text-caption font-bold text-ink';

export function BoardItemSheet({
  slot,
  facts,
  move,
  pick,
  onMove,
  onExtra,
  onPick,
  onRemove,
  startPick,
  startArea,
  children,
}: {
  /** 못 고른 칸이면 고르기부터 */
  slot: boolean;
  facts: string;
  /** 지난 학기면 null */
  move: MoveView | null;
  pick: PickView | null;
  onMove: (c: MoveChoice) => void;
  onExtra: (term: number) => void;
  onPick: (c: PickChoice) => void;
  onRemove: (() => void) | null;
  startPick?: boolean;
  startArea?: string | null;
  /** 상태 · 스타일 · 확인할 점 */
  children: ReactNode;
}) {
  const [picking, setPicking] = useState(slot || !!startPick);
  return (
    <div className="space-y-3 p-4" data-item-sheet>
      {picking && pick ? (
        <PickList view={pick} onPick={onPick} startArea={startArea} />
      ) : (
        <>
          {facts && <p className="text-caption text-muted">{facts}</p>}
          {move && <MoveChoices view={move} onMove={onMove} onExtra={onExtra} />}
        </>
      )}
      {move && (
        <div className="flex flex-wrap gap-2">
          {pick && (
            <button type="button" data-pick-toggle onClick={() => setPicking((x) => !x)} className={ROW}>
              <Icon name="swap" size={16} className="text-blue" />
              {picking ? (slot ? b.pick.moveSlot : b.sheet.terms) : slot ? pick.title : b.sheet.replace}
            </button>
          )}
          {onRemove && (
            <button type="button" data-item-remove onClick={onRemove} className={ROW}>
              {b.sheet.remove}
            </button>
          )}
        </div>
      )}
      {!picking && children}
    </div>
  );
}
