'use client';

// "만약에" 비교함(/compare): 판(지금 로드맵 + 바꾼 것 목록)을 최대 3개까지 나란히 본다.
// 계산은 lib/compare, 문장과 강조는 ../viewModel.ts. 판은 이 브라우저에만 저장한다(../store.ts).
import { useId, useMemo, useState } from 'react';
import { ko } from '@/content/ko';
import { loadCalendar } from '@/lib/calendar';
import { changeTargets } from '@/lib/change';
import { adoptVariant, compareVariants, MAX_SIDE_BY_SIDE, MAX_VARIANTS, restoreVariant, TWEAK_KINDS, type PlanVariant, type Tweak } from '@/lib/compare';
import { calendarLabel, calendarOf, withCombination } from '@/lib/roadmap';
import { cur, courseName } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { Basis } from '@/features/demo/Basis';
import { consultActions } from '@/features/consult/store';
import { Button, Card, Chip, Collapse, EmptyState, FIELD, SectionTitle, Select, SURFACE } from '@/components/ui';
import { Icon } from '@/components/icons';
import { PageHeader, Section } from '@/components/page';
import { PageInfoPortal } from '@/components/pageInfo';
import { AxisBars } from '@/components/charts';
import { ILLUSTRATION_SLOT } from '@/components/illustrations/slots';
import { startOptions } from '@/features/timemachine/viewModel';
import { BACKUP_VARIANT_ID, compareActions } from '../store';
import { newVariantId, useCompareEntry } from '../useCompare';
import { buildCompareViewModel, splitCompareRows, termName, tweakText, type CompareViewModel } from '../viewModel';
import { UndoIcons } from '@/features/demo/Undo';
import { GuideLink } from '@/features/guide/components/GuideLink';

const w = ko.whatIf;
const events = loadCalendar().events;
const BACKUP_ID = BACKUP_VARIANT_ID;

export function Compare() {
  const { student, studentId, representative, updateRoadmap, showToast, log, go } = useApp();
  const entry = useCompareEntry();
  // "지금"(바꾼 것이 없는 판)을 맨 앞에 두어 차이의 기준으로 쓴다
  const ordered = useMemo(
    () =>
      entry.variants
        .filter((v) => entry.selected.includes(v.id))
        .slice(0, MAX_SIDE_BY_SIDE)
        .sort((a, b) => Number(a.tweaks.length > 0 || !!a.base) - Number(b.tweaks.length > 0 || !!b.base)),
    [entry],
  );
  const results = useMemo(() => compareVariants(student, representative, ordered, cur, { events }), [student, representative, ordered]);
  const vm = useMemo(() => buildCompareViewModel(results, student, cur), [results, student]);
  const backup = entry.variants.find((v) => v.id === BACKUP_ID && v.base);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);

  const toggle = (id: string) => {
    if (!compareActions.toggle(studentId, entry, id)) showToast(w.pickMax(MAX_SIDE_BY_SIDE));
  };
  const adopt = (v: PlanVariant) => {
    const r = adoptVariant(student, representative, v, cur, { id: BACKUP_ID, name: w.backupName }, { events });
    updateRoadmap(representative.id, () => r.roadmap);
    compareActions.keepBackup(studentId, entry, r.backup);
    log('compare_adopt', { tweaks: v.tweaks.length });
    showToast(w.adopted(v.name));
  };
  const restore = () => {
    if (!backup) return;
    const r = restoreVariant(representative, backup);
    if (!r) return;
    updateRoadmap(representative.id, () => r);
    compareActions.remove(studentId, entry, BACKUP_ID);
    log('compare_restore');
    showToast(w.restored);
  };
  const attach = () => {
    consultActions.attachCompare(studentId, vm.columns.map((c) => c.brief));
    log('compare_attach', { n: vm.columns.length });
    showToast(w.attached);
    go('consult-card');
  };

  return (
    <div>
      {/* D-016 P-5: 머리(되돌리기·다시하기는 할 것이 있을 때만 아이콘) → 한 줄 결론 → 고를 판 → 표. 메타 설명·계산 기준은 ⓘ 시트 */}
      <div data-tour="compare">
        <PageHeader title={w.title} crumb={w.crumb} primary={<div className="flex items-center gap-1"><UndoIcons /></div>} />
        <PageInfoPortal>
          <p>{w.summaryDetail}</p>
          <p>{w.basis}</p>
        </PageInfoPortal>
        <section className={`mb-4 rounded-card p-4 lg:p-6 ${SURFACE[1]}`} data-main-content>
          <p className="measure text-section text-deep">{vm.summary}</p>
          {backup && (
            <div className="mt-4">
              <Button kind="secondary" size="sm" icon="swap" onClick={restore}>
                {w.actions.restore}
              </Button>
            </div>
          )}
        </section>
      </div>

      {results.length === 0 && <EmptyState art={ILLUSTRATION_SLOT.compareEmpty} guide={<GuideLink chapter="change" />} title={w.emptyTitle} text={w.emptyText} />}

      {results.length > 0 && <CompareTable vm={vm} />}


      {results.length > 0 && (
        <Section title={w.variantsTitle} className="mt-4">
          {/* D-016 P-5: 판 카드 n장 → 면 하나 안의 목록(PC 2열). 3열 카드 나열 금지 */}
          <ul className={`grid gap-x-8 ${vm.columns.length > 1 ? 'lg:grid-cols-2' : ''}`}>
          {vm.columns.map((c, i) => {
            const v = ordered[i];
            return (
              <li key={c.id} className="border-b border-line-soft py-4 last:border-b-0">
                {renaming?.id === c.id ? (
                  <form
                    className="mb-2 flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const name = renaming.name.trim();
                      if (name) compareActions.rename(studentId, entry, c.id, name.slice(0, 40));
                      setRenaming(null);
                    }}
                  >
                    <input value={renaming.name} maxLength={40} aria-label={w.builderName} onChange={(e) => setRenaming({ id: c.id, name: e.target.value })} className={`min-w-0 flex-1 ${FIELD}`} />
                    <Button size="sm">{w.actions.renameSave}</Button>
                  </form>
                ) : (
                  <p className="mb-1 text-section text-deep">{c.name}</p>
                )}
                <p className="text-caption font-bold text-muted">{w.tweaksTitle}</p>
                <ul className="mb-2 list-disc pl-6 text-caption text-ink">
                  {c.tweaks.length === 0 && <li>{c.base ? w.baseNote : w.noTweaks}</li>}
                  {c.tweaks.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
                {c.skipped.map((s) => (
                  <p key={s} className="text-caption text-warn">
                    {s}
                  </p>
                ))}
                <div className="mt-2 flex flex-wrap gap-2">
                  {(v.tweaks.length > 0 || v.base) && (
                    <Button size="sm" onClick={() => adopt(v)}>
                      {w.actions.adopt}
                    </Button>
                  )}
                  <Button size="sm" kind="secondary" onClick={() => setRenaming({ id: c.id, name: c.name })}>
                    {w.actions.rename}
                  </Button>
                  {v.tweaks.length > 0 || v.base ? (
                    <Button size="sm" kind="ghost" onClick={() => compareActions.remove(studentId, entry, c.id)}>
                      {w.actions.delete}
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
          </ul>
        </Section>
      )}

      {/* 나란히 볼 판 고르기(최대 3개): 표 아래 접힌 줄. 접혔을 때 "고른 수 / 최대" */}
      <Section collapsible title={w.pickTitle} summary={`${ordered.length} / ${MAX_SIDE_BY_SIDE}`} className="mt-4">
        <p className="mb-2 text-caption text-muted">{w.pickSub(MAX_SIDE_BY_SIDE)}</p>
        <div className="flex flex-wrap gap-2">
          {entry.variants.map((v) => (
            <Chip key={v.id} on={entry.selected.includes(v.id)} onClick={() => toggle(v.id)}>
              {v.name}
            </Chip>
          ))}
        </div>
      </Section>


      {results.length > 0 && (
        <div className="no-print mt-4">
          <Button kind="secondary" icon="list" onClick={attach}>
            {w.actions.attach}
          </Button>
        </div>
      )}

      <Builder
        key={entry.variants.length}
        onSave={(name, tweaks) => {
          const v: PlanVariant = { id: newVariantId(), name, tweaks };
          if (!compareActions.add(studentId, entry, v)) {
            showToast(w.builderFull(MAX_VARIANTS));
            return;
          }
          log('compare_add', { kinds: tweaks.map((t) => t.kind).join(','), from: 'builder' });
          showToast(w.saved(name));
        }}
        count={entry.variants.length}
      />
      <Basis />
    </div>
  );
}

/** 줄(항목) × 칸(판) 표. 휴대폰에서는 항목 이름을 위에 두고 칸을 나란히(가로 스크롤 없이) */
function CompareTable({ vm }: { vm: CompareViewModel }) {
  const cols = vm.columns.length;
  const grid = cols === 3 ? 'grid-cols-3' : cols === 2 ? 'grid-cols-2' : 'grid-cols-1';
  // 예상 졸업·남은 학점·총학점만 처음부터, 나머지 줄과 학기별 학점은 "자세히"(D-016 P-5)
  const split = splitCompareRows(vm.rows);
  const [more, setMore] = useState(false);
  const moreId = useId();
  return (
    <Card>
      <div className={`grid gap-2 border-b border-line pb-2 lg:grid-cols-[180px_1fr]`}>
        <span className="hidden lg:block" />
        <div className={`grid ${grid} gap-2`}>
          {vm.columns.map((c) => (
            <p key={c.id} className="min-w-0 break-keep text-body font-bold text-deep">
              {c.name}
            </p>
          ))}
        </div>
      </div>
      <CompareRows list={split.key} grid={grid} />
      <button type="button" aria-expanded={more} aria-controls={moreId} onClick={() => setMore((o) => !o)} className="hdh-press flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-caption font-bold text-blue">
        {more ? ko.ui.less : ko.ui.more}
        <Icon name="chevron-down" size={16} className={more ? 'rotate-180' : ''} />
      </button>
      <Collapse open={more} id={moreId}>
        <CompareRows list={split.more} grid={grid} />
      <div className="grid gap-1 py-2 lg:grid-cols-[180px_1fr] lg:gap-2">
        <p className="text-caption font-bold text-muted">{w.row.loads}</p>
        <div className={`grid ${grid} gap-2`}>
          {vm.columns.map((c) => (
            <div key={c.id} className="flex h-20 items-end gap-1" role="img" aria-label={`${w.loadsAria(c.name)}: ${c.loads.map((l) => l.label).join(', ')}`}>
              {c.loads.map((l) => (
                <div key={l.term} className="flex min-w-0 flex-1 flex-col items-center justify-end" title={`${l.label}${l.extra ? ` ${l.extra}` : ''}`}>
                  <span className="text-chip leading-none text-muted">{l.credits}</span>
                  <span className={`mt-1 w-full max-w-4 rounded-t ${l.over ? 'bg-warn' : 'bg-blue'}`} style={{ height: `${Math.max(4, Math.round(l.ratio * 48))}px` }} />
                  {l.extra && <span className="mt-1 h-1 w-full max-w-4 rounded bg-cat-teal" aria-hidden />}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
        {/* 판별 총 학점 막대: 위 "총학점" 줄과 같은 숫자라 자세히 안에(같은 숫자는 한 화면에 한 번) */}
        <div className="border-t border-line-soft pt-2">
          <p className="mb-2 text-caption font-bold text-muted">{ko.charts.compareTitle}</p>
          <AxisBars rows={vm.axis.rows} max={vm.axis.max} target={vm.axis.target} targetLabel={ko.charts.compareTarget(vm.axis.target)} />
        </div>
      </Collapse>
    </Card>
  );
}

/** 표 한 줄(항목 이름 + 판마다 칸) */
function CompareRows({ list, grid }: { list: CompareViewModel['rows']; grid: string }) {
  return (
    <>
      {list.map((row) => (
        <div key={row.key} className="grid gap-1 border-b border-line-soft py-2 lg:grid-cols-[180px_1fr] lg:gap-2">
          <p className="text-caption font-bold text-muted">{row.label}</p>
          <div className={`grid ${grid} gap-2`}>
            {row.cells.map((cell, i) => (
              <p
                key={i}
                className={`min-w-0 break-words text-caption ${cell.strong ? 'rounded-box bg-tint px-1 font-bold text-deep' : 'text-ink'} ${cell.tone === 'warn' ? 'text-warn' : cell.tone === 'stop' ? 'text-danger' : ''}`}
              >
                {cell.text}
              </p>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

type Kind = (typeof TWEAK_KINDS)[number] | 'add';

/** 새 판 만들기: 이름과 바꾼 것 목록 */
function Builder({ onSave, count }: { onSave: (name: string, tweaks: Tweak[]) => void; count: number }) {
  const { student, representative } = useApp();
  const [name, setName] = useState(w.newName(count));
  const [tweaks, setTweaks] = useState<Tweak[]>([]);
  const [kind, setKind] = useState<Kind>('change');
  const first = student.completedTerms + 1;
  const last = Math.max(8, ...representative.terms.map((t) => t.term));
  const futureTerms = Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i);
  const [termNo, setTermNo] = useState(String(Math.min(last, first + 1)));
  const [slot, setSlot] = useState<'primary' | 'secondary'>(student.slots.secondary ? 'secondary' : 'primary');
  const slotUnits = changeTargets(student, cur, 'slot');
  const mdUnits = changeTargets(student, cur, 'md');
  const [unit, setUnit] = useState(student.plannedChange?.to ?? slotUnits[0]?.id ?? '');
  const [addition, setAddition] = useState<'minor' | 'md'>('minor');
  const [addUnit, setAddUnit] = useState('');
  const upcoming = calendarLabel(calendarOf(withCombination(student, representative), first));
  const starts = startOptions(upcoming, 6);
  const [start, setStart] = useState(starts[0]);
  const [count2, setCount2] = useState('1');
  const [credits, setCredits] = useState('3');
  const [area, setArea] = useState<'free' | 'liberal'>('free');
  const [season, setSeason] = useState(true);
  const planned = representative.terms.filter((t) => t.term >= first).flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.status === 'planned' ? [i.code] : [])));
  const [course, setCourse] = useState(planned[0] ?? '');
  const tn = (t: number) => termName(student, representative, t);
  const n = (v: string, max: number) => Math.max(1, Math.min(max, Number(v) || 1));
  const units = addition === 'md' ? mdUnits : slotUnits;

  const make = (): Tweak | null => {
    const term = Number(termNo);
    switch (kind) {
      case 'change':
        return unit ? { kind: 'change', request: { type: 'slot', role: slot, unit } } : null;
      case 'add': {
        const u = addUnit || units[0]?.id;
        return u ? { kind: 'change', request: { type: 'add', addition, unit: u } } : null;
      }
      case 'leave':
        return { kind: 'leave', leave: 'general', start, terms: n(count2, 6) };
      case 'seasonal':
        return { kind: 'seasonal', term, credits: n(credits, 6), area };
      case 'exchange':
        return { kind: 'exchange', term, credits: n(credits, 9), season };
      case 'kmooc':
        return { kind: 'kmooc', term, credits: n(credits, 3) };
      case 'study-abroad':
        return { kind: 'study-abroad' };
      case 'practicum':
        return { kind: 'practicum', id: 'domestic-4m' };
      case 'move-course':
        return course ? { kind: 'move-course', code: course, to: term } : null;
    }
    return null;
  };
  const kinds: Kind[] = ['change', 'add', 'leave', 'seasonal', 'exchange', 'kmooc', 'study-abroad', 'practicum', 'move-course'];
  const termSelect = (
    <Select label={w.builderTerm} value={termNo} onChange={setTermNo} className="w-full">
      {futureTerms.map((t) => (
        <option key={t} value={t}>
          {tn(t)}
        </option>
      ))}
    </Select>
  );
  const creditInput = (max: number) => (
    <label className="text-caption text-muted">
      {w.builderCredits}
      <input value={credits} inputMode="numeric" onChange={(e) => setCredits(String(n(e.target.value.replace(/\D/g, '') || '1', max)))} className={`mt-1 w-full ${FIELD}`} />
    </label>
  );

  return (
    <Card className="mt-6">
      <SectionTitle>{w.builderTitle}</SectionTitle>
      <p className="mb-2 text-caption text-muted">{w.builderSub}</p>
      <label className="mb-4 block text-caption text-muted">
        {w.builderName}
        <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className={`mt-1 w-full ${FIELD}`} />
      </label>
      <p className="mb-1 text-caption font-bold text-muted">{w.builderAdd}</p>
      <div className="mb-2 flex flex-wrap gap-2">
        {kinds.map((k) => (
          <Chip key={k} on={kind === k} onClick={() => setKind(k)}>
            {w.kinds[k]}
          </Chip>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {kind === 'change' && (
          <>
            <Select label={w.builderSlot} value={slot} onChange={(v) => setSlot(v as 'primary' | 'secondary')} className="w-full">
              <option value="primary">{ko.slotLabel.track.primary}</option>
              <option value="secondary">{ko.slotLabel.track.secondary}</option>
            </Select>
            <Select label={w.builderUnit} value={unit} onChange={setUnit} className="w-full">
              {slotUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </>
        )}
        {kind === 'add' && (
          <>
            <Select label={w.builderKind} value={addition} onChange={(v) => { setAddition(v as 'minor' | 'md'); setAddUnit(''); }} className="w-full">
              <option value="minor">{ko.slotLabel.track.minor}</option>
              <option value="md">{w.mdLabel}</option>
            </Select>
            <Select label={w.builderUnit} value={addUnit || units[0]?.id || ''} onChange={setAddUnit} className="w-full">
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </>
        )}
        {kind === 'leave' && (
          <>
            <Select label={w.builderStart} value={start} onChange={setStart} className="w-full">
              {starts.map((s) => (
                <option key={s} value={s}>
                  {ko.timemachine.termText(s)}
                </option>
              ))}
            </Select>
            <Select label={w.builderTerms} value={count2} onChange={setCount2} className="w-full">
              {[1, 2, 3, 4].map((x) => (
                <option key={x} value={x}>
                  {w.termsValue(x)}
                </option>
              ))}
            </Select>
          </>
        )}
        {(kind === 'seasonal' || kind === 'exchange' || kind === 'kmooc' || kind === 'move-course') && termSelect}
        {kind === 'seasonal' && (
          <>
            {creditInput(6)}
            <Select label={w.builderArea} value={area} onChange={(v) => setArea(v as 'free' | 'liberal')} className="w-full">
              <option value="free">{w.areaFree}</option>
              <option value="liberal">{w.areaLiberal}</option>
            </Select>
          </>
        )}
        {kind === 'exchange' && (
          <>
            {creditInput(9)}
            <label className="flex min-h-[48px] items-center gap-2 text-body">
              <input type="checkbox" checked={season} onChange={(e) => setSeason(e.target.checked)} className="h-5 w-5" />
              {w.builderSeason}
            </label>
          </>
        )}
        {kind === 'kmooc' && creditInput(3)}
        {kind === 'move-course' && (
          <Select label={w.builderCourse} value={course} onChange={setCourse} className="w-full">
            {planned.map((c) => (
              <option key={c} value={c}>
                {courseName(c)}
              </option>
            ))}
          </Select>
        )}
      </div>
      <div className="mt-2">
        <Button
          size="sm"
          kind="secondary"
          icon="plus"
          onClick={() => {
            const t = make();
            if (t) setTweaks((list) => [...list, t].slice(0, 8));
          }}
        >
          {w.builderAddTweak}
        </Button>
      </div>
      {tweaks.length > 0 ? (
        <ul className="mt-4 space-y-1">
          {tweaks.map((t, i) => (
            <li key={i} className="flex min-h-[44px] items-center justify-between gap-2 border-b border-line-soft text-body">
              <span className="min-w-0">{tweakText(t, student, representative, cur)}</span>
              <Button size="sm" kind="ghost" onClick={() => setTweaks((list) => list.filter((_, j) => j !== i))}>
                {w.builderRemove}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-caption text-muted">{w.builderEmpty}</p>
      )}
      <div className="mt-4">
        <Button disabled={tweaks.length === 0 || !name.trim()} onClick={() => onSave(name.trim().slice(0, 40), tweaks)}>
          {w.builderSave}
        </Button>
      </div>
    </Card>
  );
}
