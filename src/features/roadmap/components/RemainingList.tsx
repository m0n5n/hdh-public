'use client';

// 트랙별 남은 과목(AO-4): 트랙 고르기 → 전공기초 · 전공필수 · 전공선택 묶음 → 과목마다 학년 · 열리는 학기 · 대면/온라인 시간과 넣기. 값은 ../remaining.ts가 만든다.
import { useState, type PointerEvent as ReactPointerEvent } from 'react';
import { courseRows } from '@/content/courseRows';
import { vacation } from '@/content/vacation';
import { Icon } from '@/components/icons';
import type { BoardTone } from '../board';
import type { RemainingRow, RemainingUnitView } from '../remaining';
import { toneOf } from './RoadmapBoard';

const t = courseRows.remaining;
const s = vacation.semester;

export function RemainingList({ units, tones, onAdd, onGrab, addLabel = t.addTo, startSemester = 0 }: {
  /** 처음 고른 학기: 한 학기에 넣는 중이면 그 학기에 열리는 과목부터 */
  startSemester?: 0 | 1 | 2;
  units: readonly RemainingUnitView[];
  /** 자리 → 색. 보드의 칸과 같은 색 */
  tones: Record<string, BoardTone>;
  onAdd: (row: RemainingRow) => void;
  onGrab?: (e: ReactPointerEvent<HTMLElement>, row: RemainingRow) => void;
  /** 단추가 하는 일(화면 낭독기) */
  addLabel?: string;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [semester, setSemester] = useState<0 | 1 | 2>(startSemester);
  const unit = units.find((u) => u.id === picked) ?? units[0];
  if (!unit) return <p className="px-1 py-2 text-caption text-muted">{t.empty}</p>;
  const c = toneOf(tones[unit.area] ?? 'free');
  // 두 학기 모두 열리는 과목은 양쪽에 다 보인다
  const groups = semester === 0 ? unit.groups : unit.groups.map((g) => ({ ...g, rows: g.rows.filter((r) => r.offered.includes(semester)) })).filter((g) => g.rows.length > 0);
  return (
    <div data-remaining={unit.id}>
      {units.length > 1 && (
        <div role="group" aria-label={t.units} className="mb-2 grid gap-1">
          {units.map((u) => {
            const on = u.id === unit.id;
            const tone = toneOf(tones[u.area] ?? 'free');
            return (
              <button key={u.id} type="button" aria-pressed={on} data-remaining-unit={u.id} onClick={() => setPicked(u.id)} className={`hdh-press flex min-h-[44px] items-center gap-2 rounded-box border px-3 py-1 text-left text-caption font-bold ${on ? `${tone.border} ${tone.bg} text-ink` : 'border-line bg-card text-muted'}`}>
                <span aria-hidden className={`h-2 w-2 flex-none rounded-full ${tone.solid}`} />
                <span className="min-w-0 [word-break:keep-all]">{u.name}</span>
              </button>
            );
          })}
        </div>
      )}
      {unit.groups.length === 0 && <p className="px-1 py-2 text-caption text-muted">{t.empty}</p>}
      {unit.groups.length > 0 && (
        <div role="group" aria-label={s.label} className="mb-1 grid grid-cols-3 gap-1 rounded-box bg-band p-1" data-remaining-semester={semester}>
          {([0, 1, 2] as const).map((n) => (
            <button key={n} type="button" aria-pressed={semester === n} onClick={() => setSemester(n)} className={`hdh-press min-h-[44px] rounded-box text-caption font-bold ${semester === n ? 'bg-card text-deep' : 'text-muted'}`}>
              {n === 0 ? s.all : s.of(n)}
            </button>
          ))}
        </div>
      )}
      {/* 목록이 길어도 보드가 옆에 남게 이 칸 안에서만 내려간다 */}
      <div className="max-h-[min(60vh,560px)] overflow-y-auto overscroll-contain" data-remaining-scroll>
        {semester > 0 && groups.length === 0 && <p className="px-1 py-2 text-caption text-muted">{s.none}</p>}
        {groups.map((g) => (
          <details key={`${unit.id}:${g.category}`} open={!g.done} data-remaining-group={g.category} className="group mb-1">
            <summary className="sticky top-0 z-10 flex min-h-[44px] cursor-pointer list-none items-center gap-2 bg-card py-1">
              <span className="min-w-0 flex-1">
                <span className={`block text-body font-bold ${c.text}`}>{g.category}</span>
                <span className="block text-caption text-muted">{g.left}</span>
              </span>
              <Icon name="chevron-down" size={16} className="flex-none text-muted group-open:rotate-180" />
            </summary>
            <ul className="space-y-1 pb-1">
              {g.rows.map((r) => {
                const body = (
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-semibold text-ink [overflow-wrap:anywhere] [word-break:keep-all]">{r.name}</span>
                    <span className="block text-caption text-muted">{r.line}</span>
                    {r.teacher && <span data-teacher className="block text-caption text-muted">{r.teacher}</span>}
                    {r.blocked && <span className="block text-caption font-bold text-warn">{r.blocked}</span>}
                    {r.hours && <span className="block text-caption text-muted">{r.hours}</span>}
                    {r.planned && <span className="block text-caption font-bold text-success">{r.planned}</span>}
                  </span>
                );
                return (
                  <li key={r.code} data-remaining-course={r.code}>
                    {r.planned || r.blocked ? (
                      <div className="flex items-center gap-2 rounded-box border border-line px-3 py-1">{body}</div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAdd(r)}
                        onPointerDown={onGrab ? (e) => onGrab(e, r) : undefined}
                        className={`hdh-press flex min-h-[52px] w-full select-none items-center gap-2 rounded-box border border-transparent px-3 py-1 text-left hover:border-blue ${c.bg} ${onGrab ? 'lg:cursor-grab' : ''}`}
                      >
                        {body}
                        <Icon name="plus" size={16} className="flex-none text-blue" />
                        <span className="sr-only">{addLabel}</span>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </details>
        ))}
      </div>
      <p className="mt-1 text-caption text-muted">{courseRows.hoursBasis}</p>
    </div>
  );
}
