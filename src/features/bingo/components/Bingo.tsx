'use client';

// 교양 빙고판(/liberal-bingo). 칸·줄·문장은 bingo/viewModel이 만든다(판정은 엔진의 교양 세부 요건 그대로).
// 휴대폰(D-012): 3열(아주 좁으면 2열), 칸에는 짧은 이름과 상태 아이콘만, 다 찬 줄은 칸 위로 선이 한 번 그어진다. 칸을 누르면 자세한 이름.
// 이 파일은 판을 그리고, 빈칸을 누르면 "이 칸을 채우는 과목"과 "로드맵에 넣기"를 보여 준다.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { haptic } from '@/components/haptics';
import { Button, Card, Chip, Collapse, Lead, PageTitle, SectionTitle, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { DrawCheck, motionMs } from '@/components/motion';
import { CATEGORY } from '@/components/palette';
import { ko } from '@/content/ko';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { Basis } from '@/features/demo/Basis';
import { StyleCaution, courseStyles } from '@/features/courseStyle/components/CourseStyle';
import { useStyleStore } from '@/features/courseStyle/store';
import { withCourse } from '@/lib/roadmap';
import type { BingoLineId } from '@/lib/engine';
import { bingoPicks, buildBingoViewModel, type BingoCellView, type BingoPick } from '../viewModel';

const b = ko.bingo;
/** 줄마다 색(D-011 범주 색). 색만으로 뜻을 전하지 않게 줄 이름과 상태 글자를 함께 쓴다 */
const LINE_HUE: Record<BingoLineId, keyof typeof CATEGORY> = { required: 'blue', areas: 'violet', free: 'teal' };
/** PC·태블릿은 판 크기 그대로, 휴대폰은 3열(아주 좁으면 2열). 휴대폰에서는 빈칸을 숨긴다(D-012) */
const COLS: Record<number, string> = { 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-4', 5: 'sm:grid-cols-5' };
const STATE_ICON = { done: null, planned: 'calendar', empty: 'plus', info: 'info' } as const;

function cellClass(c: BingoCellView): string {
  if (c.kind === 'blank') return 'border border-dashed border-line-soft bg-transparent';
  const hue = c.line ? CATEGORY[LINE_HUE[c.line]] : null;
  const base = '';
  if (c.state === 'done') return `${base}border-2 ${hue ? `${hue.border} ${hue.bg}` : 'border-line bg-tint'} text-ink`;
  if (c.state === 'planned') return `${base}border-2 border-dashed ${hue ? hue.border : 'border-line'} bg-card text-ink`;
  if (c.state === 'info') return 'border border-line bg-tint2 text-ink';
  return 'border border-line bg-card text-ink';
}

export function LiberalBingo() {
  const { student, representative, updateRoadmap, showToast, log, go } = useApp();
  const { studyStyle } = useStyleStore();
  const vm = useMemo(() => buildBingoViewModel({ student, roadmap: representative, cur }), [student, representative]);
  const [open, setOpen] = useState<string | null>(null);
  // 빙고 줄이 새로 완성되는 순간 짧은 진동(D-013). 처음 그릴 때 이미 찬 줄은 떨지 않는다.
  // D-014: 선 긋기(hdh-strike)가 시작하는 순간(--duration-fast 뒤)에 맞춰 떤다
  const doneLines = vm ? vm.lines.filter((l) => l.done).length : 0;
  const shownLines = useRef(doneLines);
  useEffect(() => {
    const grew = doneLines > shownLines.current;
    shownLines.current = doneLines;
    if (!grew) return;
    const id = window.setTimeout(haptic, motionMs('fast'));
    return () => window.clearTimeout(id);
  }, [doneLines]);
  const picks = useMemo(
    () => (vm && open && vm.cells.find((c) => c.id === open)?.pickable ? bingoPicks(open, vm, { student, roadmap: representative, cur, styles: courseStyles, studyStyle }) : null),
    [vm, open, student, representative, studyStyle],
  );
  if (!vm) {
    return (
      <div className="lg:max-w-[760px]">
        <PageTitle title={b.title} crumb={b.crumb} />
        <Card>
          <p className="text-body text-ink">{b.noRules(student.admissionYear)}</p>
        </Card>
        <Basis />
      </div>
    );
  }
  const bingo = new Set(vm.bingoCells);
  // 빙고 줄의 칸마다 선이 차례로 그어진다(줄 안에서 몇 번째 칸인지)
  const strikeIndex = (id: string) => vm.lines.find((l) => l.cells.includes(id))?.cells.indexOf(id) ?? 0;
  const add = (p: BingoPick) => {
    if (!p.addTo) return;
    const { term, area, toast } = p.addTo;
    updateRoadmap(representative.id, (r) => withCourse(r, term, p.code, area));
    log('bingo_add_course', { code: p.code, term });
    showToast(toast);
  };
  const openCell = vm.cells.find((c) => c.id === open) ?? null;
  return (
    <div className="lg:max-w-[760px]">
      <PageTitle title={b.title} crumb={b.crumb} sub={vm.basis} />
      <Lead tag={ko.liberal.title}>{vm.headline}</Lead>

      <ul className="mb-2 flex flex-wrap gap-2" aria-label={b.title}>
        {vm.lines.map((l) => (
          <li key={l.id}>
            <Tag tone={l.done ? 'success' : l.plannedDone ? 'blue' : 'gray'} icon={l.done ? 'check' : undefined}>
              <span className={`mr-1 inline-block h-2 w-2 rounded-full ${CATEGORY[LINE_HUE[l.id]].solid}`} aria-hidden />
              {l.label} · {l.stateText}
            </Tag>
          </li>
        ))}
      </ul>

      <div className={`grid grid-cols-3 gap-2 max-[339px]:grid-cols-2 ${COLS[vm.size]}`} role="list">
        {vm.cells.map((c) =>
          c.kind === 'blank' ? (
            <div key={c.id} role="listitem" aria-hidden className={`hidden min-h-24 rounded-box sm:block ${cellClass(c)}`} />
          ) : (
            <div key={c.id} role="listitem" className="min-w-0">
              <button
                type="button"
                aria-label={c.aria}
                aria-expanded={open === c.id}
                aria-controls={c.pickable ? 'bingo-picks' : 'bingo-cell'}
                onClick={() => setOpen(open === c.id ? null : c.id)}
                className={`hdh-press relative flex h-full min-h-20 w-full flex-col items-start gap-1 overflow-hidden rounded-box p-2 pb-4 text-left sm:min-h-24 ${cellClass(c)} ${open === c.id ? 'ring-2 ring-blue' : ''}`}
              >
                <span className="flex w-full items-start justify-between gap-1">
                  <b className="min-w-0 break-keep text-caption text-ink">
                    <span className="sm:hidden">{c.short}</span>
                    <span className="hidden sm:inline">{c.title}</span>
                  </b>
                  {c.state === 'done' ? <DrawCheck className="text-success" /> : <Icon name={STATE_ICON[c.state]} size={16} className="text-muted" />}
                </span>
                {c.sub && <span className="hidden break-keep text-caption text-muted sm:line-clamp-2">{c.sub}</span>}
                <span className="mt-auto hidden text-caption font-semibold text-muted sm:block">{c.stateText}</span>
                {bingo.has(c.id) && c.line && (
                  <span aria-hidden className={`hdh-strike pointer-events-none absolute inset-x-0 bottom-2 h-1 ${CATEGORY[LINE_HUE[c.line]].solid}`} style={{ '--strike-i': strikeIndex(c.id) } as CSSProperties} />
                )}
              </button>
            </div>
          ),
        )}
      </div>

      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted" aria-hidden>
        <li className="flex items-center gap-1">
          <span className="h-3 w-4 rounded-sm border-2 border-cat-blue-line bg-cat-blue-bg" />
          {b.legend.done}
        </li>
        <li className="flex items-center gap-1">
          <span className="h-3 w-4 rounded-sm border-2 border-dashed border-cat-blue-line bg-card" />
          {b.legend.planned}
        </li>
        <li className="flex items-center gap-1">
          <span className="h-3 w-4 rounded-sm border border-line bg-card" />
          {b.legend.empty}
        </li>
      </ul>
      <p className="mt-1 flex items-start gap-1 text-caption text-ink">
        <Icon name="info" size={16} className="mt-1 text-info" />
        {vm.oneCourse}
      </p>

      <Collapse open={!!openCell && !openCell.pickable} id="bingo-cell">
        {openCell && !openCell.pickable && (
          <Card className="mt-4">
            <SectionTitle right={<Chip onClick={() => setOpen(null)}>{ko.ui.less}</Chip>}>{openCell.title}</SectionTitle>
            <p className="mt-1 flex items-center gap-1 text-body font-semibold text-ink">
              {openCell.state === 'done' ? <DrawCheck className="text-success" /> : <Icon name={STATE_ICON[openCell.state]} size={16} className="text-muted" />}
              {openCell.stateText}
            </p>
            {openCell.sub && <p className="mt-1 text-caption text-muted">{openCell.sub}</p>}
          </Card>
        )}
      </Collapse>
      <Collapse open={!!openCell && !!picks} id="bingo-picks">
        {picks && openCell && (
          <Card className="mt-4">
            <SectionTitle right={<Chip onClick={() => setOpen(null)}>{ko.ui.less}</Chip>}>{picks.title}</SectionTitle>
            {picks.empty ? (
              <p className="text-caption text-muted">{picks.empty}</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {picks.picks.map((p) => (
                  <li key={p.code} className="rounded-box bg-tint2 p-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 basis-48">
                        <p className="text-body font-bold text-ink">
                          {p.name} <span className="text-caption font-normal tabular-nums text-muted">{p.credits}학점</span>
                        </p>
                        <p className={`text-caption ${p.offeredNext ? 'text-ink' : 'text-warn'}`}>{p.offered}</p>
                        {p.areaText && (
                          <p className="text-caption text-muted">
                            {p.areaText}
                            {p.areaWarn && <span className="ml-1 font-semibold text-warn">{p.areaWarn}</span>}
                          </p>
                        )}
                        {p.recent && <p className="text-caption text-warn">{p.recent}</p>}
                        <p className="mt-1 flex flex-wrap gap-1">
                          {p.chips.map((ch) => (
                            <Tag key={ch.text} tone={ch.tone}>
                              {ch.text}
                            </Tag>
                          ))}
                        </p>
                      </div>
                      {p.addTo ? (
                        <Button size="sm" icon="plus" onClick={() => add(p)}>
                          {p.addTo.label}
                        </Button>
                      ) : (
                        p.status && <Tag tone="gray">{p.status}</Tag>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {picks.more && <p className="mt-1 text-caption text-muted">{picks.more}</p>}
            <StyleCaution className="mt-1" />
          </Card>
        )}
      </Collapse>

      <div className="mt-4">
        <Chip tone="action" onClick={() => go('requirements')}>
          {b.toRequirements}
          <Icon name="chevron-right" size={16} />
        </Chip>
      </div>
      <Basis>{vm.caution}</Basis>
    </div>
  );
}
