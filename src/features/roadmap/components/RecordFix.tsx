'use client';

// 들은 과목 고치기(결정 78): 지난 학기 시트에서 과목의 학기를 옮기고 · 빼고 · 빠진 과목을 넣는다. 내 정보로 시작한 학생만. 저장은 한 번에 하고 되돌리기로 돌아간다.
import { useMemo, useState } from 'react';
import { records as t } from '@/content/records';
import { Icon } from '@/components/icons';
import { Button, FIELD, Select } from '@/components/ui';
import { useApp } from '@/features/demo/appContext';
import { cur, seasonHome, thisSemester, todayIso } from '@/features/demo/data';
import { searchCourses } from '@/features/entry/viewModel';
import { courseName } from '@/features/names';
import { GradeSchema, type Area, type Grade } from '@/lib/curriculum/schema';
import { semesterKeys } from '@/lib/entry/edit-records';
import { calendarLabel, calendarOf, type Roadmap } from '@/lib/roadmap';
import { termLabel } from '@/lib/engine';
import { applyRecordFix, finishTerm, placeOf, recordKey, type FixTo } from '../recordFix';

const f = t.fix;

export function RecordFix({ term, roadmap, onDone }: { term: number; roadmap: Roadmap; onDone: () => void }) {
  const { me, student, fixMe, showToast } = useApp();
  const here = calendarLabel(calendarOf(student, term));
  const sem = thisSemester(todayIso());
  const keys = useMemo(() => semesterKeys(student, `${sem.year}-${sem.semester}`), [student, sem.year, sem.semester]);
  const rows = student.records.filter((r) => (r.season ? Math.max(1, seasonHome(student, r.term)) === term : r.term === here));
  const [moves, setMoves] = useState<Record<string, FixTo>>({});
  const [areas, setAreas] = useState<Record<string, Area>>({});
  const [added, setAdded] = useState<{ code: string; grade: Grade; to: string }[]>([]);
  const [query, setQuery] = useState('');
  const placeAt = (code: string) => placeOf(rows.find((r) => r.code === code)!);
  // 제자리로 돌리면 고친 것에서 뺀다
  const move = (codes: string[], to: FixTo) => setMoves((m) => ({ ...Object.fromEntries(Object.entries(m).filter(([c]) => !codes.includes(c))), ...Object.fromEntries(codes.filter((c) => placeAt(c) !== to).map((c) => [c, to])) }));
  const changed = Object.keys(moves).length + Object.keys(areas).length + added.length > 0;
  // 학기마다 그 뒤의 계절학기도. 지금 학기 뒤의 계절학기는 아직 마치지 않았다
  const places = keys.flatMap((k, i) => (i === keys.length - 1 ? [k] : [k, `${k}:s`]));
  const semesters = (
    <>
      {places.map((k) => (
        <option key={k} value={k}>
          {f.sem(k)}
        </option>
      ))}
    </>
  );
  const options = (
    <>
      {semesters}
      <option value="now">{f.now}</option>
    </>
  );
  const save = () => {
    if (!me) return;
    if (!changed) return showToast(f.none);
    let next = null;
    try {
      next = applyRecordFix(me, student, roadmap, cur, { rows: rows.map(recordKey), moves, areas, added });
    } catch {
      next = null;
    }
    if (!next) return showToast(f.failed);
    fixMe(next.info, next.roadmap);
    showToast(next.refilled ? f.refilled : f.saved);
    onDone();
  };
  const found = query.trim() ? searchCourses(cur, query).filter((o) => !rows.some((r) => r.code === o.id) && !added.some((a) => a.code === o.id)) : [];
  return (
    <section aria-label={f.title} data-record-fix={here}>
      <h3 className="text-body font-bold text-deep">{f.title}</h3>
      <p className="mb-2 text-caption text-muted">{f.lead}</p>
      {rows.length > 1 && (
        <label className="mb-2 flex flex-wrap items-center gap-2 text-caption font-bold text-ink">
          {f.all}
          <Select label={f.all} value="" onChange={(v) => v && move(rows.map((r) => r.code), v)} className="min-w-[160px]">
            <option value="">{f.allPick}</option>
            {options}
          </Select>
        </label>
      )}
      <ul className="divide-y divide-line-soft">
        {rows.map((r) => {
          const from = placeOf(r);
          const to = moves[r.code] ?? from;
          const name = courseName(cur, r.code);
          return (
            <li key={r.code} data-record={r.code} className="flex flex-wrap items-center gap-2 py-1">
              <span className={`min-w-0 flex-1 basis-40 text-body text-ink ${to === 'drop' ? 'line-through' : ''}`}>
                {name} <span className="text-caption text-muted">{r.grade}</span>
                {to === 'drop' && <span className="sr-only"> · {f.removed}</span>}
              </span>
              <button type="button" onClick={() => move([r.code], to === 'drop' ? from : 'drop')} aria-label={`${name} ${to === 'drop' ? f.keep : f.remove}`} className="hdh-press min-h-[44px] px-2 text-caption font-bold text-blue">
                {to === 'drop' ? f.keep : f.remove}
              </button>
              {to !== 'drop' && (
                <span className="grid basis-full grid-cols-2 gap-2">
                <Select label={f.termOf(name)} value={to} onChange={(v) => move([r.code], v)} className={`w-full min-w-0 ${to !== from ? 'font-bold' : ''}`}>
                  {options}
                </Select>
                <Select label={f.area(name)} value={areas[r.code] ?? r.area ?? 'free'} onChange={(v) => setAreas((a) => ({ ...Object.fromEntries(Object.entries(a).filter(([k]) => k !== r.code)), ...(v === (r.area ?? 'free') ? {} : { [r.code]: v as Area }) }))} className={`w-full min-w-0 ${areas[r.code] ? 'font-bold' : ''}`}>
                  {(['primary', 'secondary', 'minor'] as const).map((role) => student.slots[role] && (
                    <option key={role} value={role}>
                      {cur.units.get(student.slots[role]!)?.name}
                    </option>
                  ))}
                  <option value="liberal">{f.areas.liberal}</option>
                  <option value="free">{f.areas.free}</option>
                </Select>
                </span>
              )}
            </li>
          );
        })}
        {added.map((a) => (
          <li key={a.code} data-record-added={a.code} className="flex flex-wrap items-center gap-2 py-1">
            <span className="min-w-0 flex-1 basis-40 text-body font-semibold text-ink">{courseName(cur, a.code)}</span>
            <Select label={f.termOf(courseName(cur, a.code))} value={a.to} onChange={(v) => setAdded((x) => x.map((y) => (y.code === a.code ? { ...y, to: v } : y)))}>
              {semesters}
            </Select>
            <Select label={`${courseName(cur, a.code)} ${f.grade}`} value={a.grade} onChange={(v) => setAdded((x) => x.map((y) => (y.code === a.code ? { ...y, grade: v as Grade } : y)))}>
              {GradeSchema.options.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </Select>
            <button type="button" onClick={() => setAdded((x) => x.filter((y) => y.code !== a.code))} aria-label={`${courseName(cur, a.code)} ${f.remove}`} className="hdh-press min-h-[44px] px-2 text-caption font-bold text-blue">
              {f.remove}
            </button>
          </li>
        ))}
      </ul>
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={f.add} aria-label={f.add} className={`mt-2 w-full ${FIELD}`} />
      {found.length > 0 && (
        <ul className="mt-1 space-y-1">
          {found.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                onClick={() => {
                  setAdded((x) => [...x, { code: o.id, grade: 'A0', to: here }]);
                  setQuery('');
                }}
                className="hdh-press flex min-h-[44px] w-full items-center gap-2 rounded-box border border-line px-3 text-left text-caption text-ink"
              >
                <Icon name="plus" size={16} className="flex-none text-blue" />
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="sticky bottom-0 mt-3 bg-card py-2">
        <Button onClick={save} disabled={!changed}>
          {f.save}
        </Button>
      </div>
    </section>
  );
}

const c = t.closed;

/** 끝난 학기: 성적을 모두 고르면 마친 학기가 된다 */
export function FinishTerm({ roadmap, onDone }: { roadmap: Roadmap; onDone: () => void }) {
  const { me, student, fixMe, showToast } = useApp();
  const term = student.completedTerms + 1;
  const [open, setOpen] = useState(false);
  const [grades, setGrades] = useState<Record<string, Grade>>({});
  const items = (roadmap.terms.find((x) => x.term === term)?.items ?? []).flatMap((i) => (i.kind === 'course' && i.status === 'enrolled' && !i.season ? [i.code] : []));
  if (items.length === 0) return null;
  const save = () => {
    const next = me && finishTerm(me, student, roadmap, calendarLabel(calendarOf(student, term)), grades);
    if (!next) return showToast(f.failed);
    fixMe(next.info, next.roadmap);
    showToast(c.saved(termLabel(term)));
    onDone();
  };
  return (
    <div data-finish-term>
      <button type="button" aria-expanded={open} onClick={() => setOpen((x) => !x)} className="hdh-press flex min-h-[44px] w-full items-center gap-2 text-left text-caption font-bold text-blue">
        <Icon name="check" size={16} className="flex-none" />
        <span className="flex-1">{c.finish}</span>
        <Icon name="chevron-down" size={16} className="hdh-chevron flex-none" />
      </button>
      {open && (
        <div className="rounded-box border border-line p-3">
          <p className="mb-2 text-caption text-muted">{c.finishLead}</p>
          <ul className="divide-y divide-line-soft">
            {items.map((code) => (
              <li key={code} className="flex items-center gap-2 py-1">
                <span className="min-w-0 flex-1 text-body text-ink">{courseName(cur, code)}</span>
                <Select label={c.gradeOf(courseName(cur, code))} value={grades[code] ?? ''} onChange={(v) => setGrades((g) => ({ ...g, [code]: v as Grade }))}>
                  <option value="" disabled>
                    {c.pick}
                  </option>
                  {GradeSchema.options.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </Select>
              </li>
            ))}
          </ul>
          <div className="mt-2">
            <Button size="sm" onClick={save} disabled={items.some((code) => !grades[code])}>
              {c.save}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
