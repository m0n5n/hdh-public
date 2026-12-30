'use client';

// "과목 고르기"를 펼친 목록(AO-4): 넣을 수 있는 과목을 모두, 영역마다 묶어 이 칸 안에서 내려 본다. 과목 옆에 학점과 대면 · 온라인 시간.
import { useMemo, useRef, useState } from 'react';
import { courseRows } from '@/content/courseRows';
import { liberalAreaClass } from '@/components/palette';
import { Chip, FIELD } from '@/components/ui';
import { groupPicks, type GapPickView } from '../gapViewModel';

const t = courseRows.picks;
/** 일반선택처럼 천 과목이 넘는 목록은 이만큼만 그리고 이름으로 찾게 한다 */
const MAX_ROWS = 200;
/** 이보다 짧은 목록에는 찾기 칸을 두지 않는다 */
const SEARCH_FROM = 12;
const flat = (x: string) => x.replace(/\s/g, '').toLowerCase();

export function GapPicks({ title, picks, onPut }: { title: string; picks: readonly GapPickView[]; onPut: (v: GapPickView) => void }) {
  const [word, setWord] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const found = useMemo(() => (word.trim() ? picks.filter((p) => flat(p.name).includes(flat(word))) : picks), [picks, word]);
  const all = useMemo(() => groupPicks(found), [found]);
  const groups = useMemo(() => groupPicks(found.slice(0, MAX_ROWS)), [found]);
  const count = new Map(all.map((g) => [g.name, g.picks.length]));
  const jump = (index: number) => {
    const el = box.current?.querySelector<HTMLElement>(`[data-pick-group="${index}"]`);
    if (el && box.current) box.current.scrollTop = el.offsetTop;
  };
  return (
    <div className="mt-2 rounded-box border border-line p-2" data-gap-picks>
      {picks.length >= SEARCH_FROM && <input type="search" value={word} onChange={(e) => setWord(e.target.value)} placeholder={t.search} aria-label={t.search} className={`w-full ${FIELD}`} />}
      {groups.length > 1 && (
        <div role="group" aria-label={t.areas} className="mt-1 flex flex-wrap gap-x-2">
          {groups.map((g, i) => (
            <Chip key={g.name} onClick={() => jump(i)}>
              {t.group(g.name, count.get(g.name) ?? g.picks.length)}
            </Chip>
          ))}
        </div>
      )}
      <p className="my-1 text-caption text-muted">{found.length > MAX_ROWS ? t.capped(MAX_ROWS, found.length) : courseRows.hoursBasis}</p>
      <div ref={box} role="group" aria-label={t.label(title)} className="relative max-h-[420px] overflow-y-auto overscroll-contain" data-pick-scroll>
        {found.length === 0 && <p className="py-2 text-caption text-muted">{t.none}</p>}
        {groups.map((g, i) => (
          <section key={g.name} data-pick-group={i} aria-label={t.group(g.name, count.get(g.name) ?? g.picks.length)} className="pb-2">
            <h3 className="sticky top-0 z-10 flex items-center gap-2 bg-card py-2 text-body font-bold text-deep">
              <span aria-hidden className={`h-2 w-2 flex-none rounded-full ${liberalAreaClass(g.name)?.dot ?? 'bg-blue'}`} />
              {t.group(g.name, count.get(g.name) ?? g.picks.length)}
            </h3>
            <ul className="grid gap-2 lg:grid-cols-2">
              {g.picks.map((v) => (
                <li key={v.pick.code} className="flex items-center justify-between gap-2 rounded-box bg-band px-3 py-1">
                  <span className="min-w-0">
                    <span className="block text-body font-semibold text-ink [word-break:keep-all] [overflow-wrap:anywhere]">{v.name}</span>
                    <span className="block text-caption tabular-nums text-muted">{v.line}</span>
                  </span>
                  <span className="flex-none">
                    <Chip tone="action" onClick={() => onPut(v)}>
                      <span className="sr-only">{v.name}</span>
                      {v.button}
                    </Chip>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
