'use client';

// 해외 프로그램: 로드맵 안의 "졸업에 주는 영향"(OverseasPanel), 로드맵에 넣기(AddOverseas), 나에게 맞는 해외 프로그램(OverseasCompare).
// 계산은 lib/roadmap/overseas.ts, 문장과 표시 값은 features/overseas/viewModel.
import { PageInfoPortal } from '@/components/pageInfo';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { loadNotices } from '@/lib/notices';
import {
  checkOverseas,
  compareOverseas,
  newOverseasItem,
  overseasData,
  programOf,
  setOverseasCredits,
  setOverseasMajorArea,
  type LanguageScores,
  type OverseasInput,
  type OverseasItem,
  type PlanItem,
  type Roadmap,
} from '@/lib/roadmap';
import type { Area } from '@/lib/curriculum/schema';
import { termLabel } from '@/lib/engine';
import { buildOverseasCompare, buildOverseasPanel } from '@/features/overseas/viewModel';
import { areaName } from '@/features/names';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { ko } from '@/content/ko';
import { Button, Card, Chip, FIELD, Lead, MoreChip, Note, PageTitle, SectionTitle, Select, Tag } from '@/components/ui';
import { SourceBadge } from '@/components/source';
import { datasetHref } from '@/features/sources/viewModel';
import { Icon } from '@/components/icons';

const data = overseasData();
const notices = loadNotices();
const o = ko.overseas;

// ---------- 어학 성적 입력(이 화면에서만 쓰고 저장하지 않는다) ----------
let input: OverseasInput = {};
const listeners = new Set<() => void>();
const store = {
  get: () => input,
  set: (next: OverseasInput) => {
    input = next;
    listeners.forEach((l) => l());
  },
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};
const useOverseasInput = () => useSyncExternalStore(store.subscribe, store.get, store.get);

const SCORE_KEYS = ['TOEIC', 'iBT', 'IELTS', 'Duolingo'] as const;
function ScoreInputs() {
  const value = useOverseasInput();
  const scores = value.scores ?? {};
  const setScore = (k: (typeof SCORE_KEYS)[number], v: string) => {
    const n = v.trim() === '' ? undefined : Number(v);
    const next: LanguageScores = { ...scores, [k]: n !== undefined && Number.isFinite(n) ? n : undefined };
    store.set({ ...value, scores: next });
  };
  return (
    <Card className="mb-4">
      <SectionTitle as="h3">{o.scores.title}</SectionTitle>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SCORE_KEYS.map((k) => (
          <label key={k} className="text-caption text-muted">
            {o.scores[k]}
            <input inputMode="decimal" value={scores[k] ?? ''} onChange={(e) => setScore(k, e.target.value.replace(/[^\d.]/g, ''))} className={`mt-1 w-full ${FIELD}`} />
          </label>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Chip on={!!scores.일본어} onClick={() => store.set({ ...value, scores: { ...scores, 일본어: !scores.일본어 } })}>
          {o.scores.일본어}
        </Chip>
        <Chip on={!!scores.englishProgram} onClick={() => store.set({ ...value, scores: { ...scores, englishProgram: !scores.englishProgram } })}>
          {o.scores.englishProgram}
        </Chip>
      </div>
      <label className="mt-2 block text-caption text-muted">
        {o.scores.industry}
        <input inputMode="numeric" value={value.industryCredits ?? ''} onChange={(e) => store.set({ ...value, industryCredits: e.target.value === '' ? undefined : Number(e.target.value.replace(/\D/g, '')) })} className={`mt-1 w-32 ${FIELD}`} />
      </label>
      <p className="mt-1 text-caption text-muted">{o.scores.note}</p>
    </Card>
  );
}

const toneMark = (tone: 'ok' | 'warn' | 'info') => (tone === 'ok' ? { icon: 'check' as const, cls: 'text-success' } : tone === 'warn' ? { icon: 'alert' as const, cls: 'text-warn' } : { icon: 'info' as const, cls: 'text-info' });

// ---------- 로드맵 안: 해외 프로그램이 졸업에 주는 영향 ----------
export function OverseasPanel({ roadmap }: { roadmap: Roadmap }) {
  const { student, updateRoadmap, showToast } = useApp();
  const value = useOverseasInput();
  const check = useMemo(() => checkOverseas(student, roadmap, cur, value, data), [student, roadmap, value]);
  const [open, setOpen] = useState(false);
  if (check.items.length === 0) return null;
  const vm = buildOverseasPanel(check, roadmap, cur, data, notices);
  const replaceItem = (term: number, index: number, fn: (item: OverseasItem) => OverseasItem) =>
    updateRoadmap(roadmap.id, (r) => ({ ...r, terms: r.terms.map((t) => (t.term !== term ? t : { ...t, items: t.items.map((it, i) => (i === index && it.kind === 'overseas' ? fn(it) : it)) })) }));
  return (
    <Card className="mt-4">
      <SectionTitle>{o.panelTitle}</SectionTitle>
      <Lead tone={vm.lead.tone === 'warn' ? 'warn' : 'normal'} tag={vm.badge?.earned ? o.badge : undefined} detail={vm.lead.detail ?? undefined}>
        {vm.lead.text}
      </Lead>
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {vm.numbers.map((n) => (
          <div key={n.label} className="rounded-box bg-tint2 px-2 py-2">
            <p className="text-caption text-muted">{n.label}</p>
            <p className="flex items-center gap-1 text-body font-bold tabular-nums text-deep">
              {n.value}
              {n.warn && <Icon name="alert" size={16} className="text-warn" />}
            </p>
          </div>
        ))}
      </div>
      {vm.badge && (
        <p className="mb-2 flex items-start gap-2 text-caption text-ink">
          <Icon name={vm.badge.earned ? 'star' : 'info'} size={16} className={`mt-1 ${vm.badge.earned ? 'text-success' : 'text-info'}`} />
          {vm.badge.text}
        </p>
      )}
      {vm.notes.map((n) => (
        <p key={n} className="mb-1 flex items-start gap-2 text-caption text-ink">
          <Icon name="info" size={16} className="mt-1 text-info" />
          {n}
        </p>
      ))}
      {vm.moved.length > 0 && (
        <div className="mb-2 rounded-box bg-tint2 p-2">
          <p className="text-caption font-bold text-ink">{o.movedTitle}</p>
          <ul className="text-caption text-ink">
            {vm.moved.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          {vm.canApplyMoves && (
            <Button
              kind="secondary"
              onClick={() => {
                updateRoadmap(roadmap.id, () => check.adjustedRoadmap);
                showToast(o.applied);
              }}
            >
              {o.applyMoves}
            </Button>
          )}
        </div>
      )}
      {vm.warnings.length > 0 && (
        <div className="mb-2">
          <p className="text-caption font-bold text-ink">{o.warningsTitle}</p>
          <ul className="space-y-1">
            {vm.warnings.map((w) => (
              <li key={w} className="flex items-start gap-1 text-caption text-ink">
                <Icon name="alert" size={16} className="mt-1 text-warn" />
                {w}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex justify-end">
        <MoreChip open={open} onToggle={() => setOpen((x) => !x)} controls="overseas-detail" />
      </div>
      <div id="overseas-detail" hidden={!open} className="mt-2 space-y-4">
        <ScoreInputs />
        {vm.items.map((it) => (
          <div key={`${it.term}-${it.index}`} className="rounded-box border border-line p-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="text-body font-bold text-deep">
                {it.title}
                {it.variantLabel && <span className="ml-2 text-caption text-muted">{it.variantLabel}</span>}
                <span className="block text-caption font-normal text-muted">{it.when}</span>
              </p>
            </div>
            {it.bases.length > 0 && (
              <label className="mt-2 block text-caption text-muted">
                {o.basis}
                <Select
                  label={o.basis}
                  value={it.basis ?? ''}
                  onChange={(v) => replaceItem(it.term, it.index, (item) => ({ ...newOverseasItem(programOf(data, item.programId)!, { variant: item.variant, basis: v, majorArea: it.majorArea, partner: item.partner }), status: item.status }))}
                  className="mt-1 w-full"
                >
                  {it.bases.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {it.partners.length > 0 && (
              <label className="mt-2 block text-caption text-muted">
                {o.partner}
                <Select label={o.partner} value={it.partnerId ?? ''} onChange={(v) => replaceItem(it.term, it.index, (item) => ({ ...item, partner: v || undefined }))} className="mt-1 w-full">
                  <option value="">{o.partnerNone}</option>
                  {it.partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {it.majorAreas.length > 1 && it.terms.some((t) => t.cells.some((c) => c.bucket === 'major')) && (
              <label className="mt-2 block text-caption text-muted">
                {o.majorTo}
                <Select label={o.majorTo} value={it.majorArea} onChange={(v) => replaceItem(it.term, it.index, (item) => setOverseasMajorArea(item, v as Area))} className="mt-1 w-full">
                  {it.majorAreas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {it.terms.map((t, k) => (
              <div key={t.label} className="mt-2">
                <p className="flex flex-wrap items-center gap-2 text-caption font-bold text-ink">
                  {t.total}
                  {t.passFail && <Tag tone="gray">{o.passFail}</Tag>}
                  {t.fixed && <span className="font-normal text-muted">{o.fixed}</span>}
                </p>
                <div className="mt-1 grid grid-cols-3 gap-2">
                  {t.cells.map((c) => (
                    <label key={c.bucket} className="text-caption text-muted">
                      {c.label}
                      <input
                        inputMode="numeric"
                        value={c.value}
                        disabled={t.fixed}
                        onChange={(e) => replaceItem(it.term, it.index, (item) => setOverseasCredits(item, k, c.bucket, Number(e.target.value.replace(/\D/g, '') || 0), it.majorArea))}
                        className={`mt-1 w-full ${FIELD}`}
                        aria-label={`${it.title} ${t.label} ${c.label}`}
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
            {it.approval && <p className="mt-2 text-caption text-muted">{it.approval}</p>}
            <p className="mt-2 text-caption font-bold text-ink">{o.eligibilityTitle}</p>
            <ul className="space-y-1">
              {it.eligibility.map((e) => {
                const m = toneMark(e.tone);
                return (
                  <li key={e.text} className="flex items-start gap-1 text-caption text-ink">
                    <Icon name={m.icon} size={16} className={`mt-1 ${m.cls}`} />
                    {e.text}
                  </li>
                );
              })}
            </ul>
            {(it.selection || it.guide || it.timeline.length > 0) && (
              <>
                <p className="mt-2 text-caption font-bold text-ink">{o.timelineTitle}</p>
                {it.guide && <p className="text-caption text-ink">{it.guide}</p>}
                {it.selection && <p className="text-caption text-muted">{it.selection}</p>}
                <ul className="space-y-1">
                  {it.timeline.map((n) => (
                    <li key={n.url} className="text-caption">
                      <span className="mr-2 tabular-nums text-muted">{o.noticeAt(n.date)}</span>
                      <a href={n.url} target="_blank" rel="noreferrer" className="text-blue underline">
                        {n.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {it.unverified.length > 0 && (
              <div className="mt-2">
                <Tag tone="warn">{o.unverifiedTitle}</Tag>
                <ul className="mt-1 list-disc pl-4 text-caption text-muted">
                  {it.unverified.map((u) => (
                    <li key={u}>{u}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}
        {vm.checklist && (
          <Note title={vm.checklist.title}>
            <ol className="list-decimal pl-4">
              {vm.checklist.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <p className="mt-1 font-bold">{vm.checklist.warn}</p>
            <a href={vm.checklist.source} target="_blank" rel="noreferrer" className="text-blue underline">
              {o.checklistSource}
            </a>
          </Note>
        )}
      </div>
      <PageInfoPortal><p>{vm.basis}</p></PageInfoPortal>
    </Card>
  );
}

// ---------- 로드맵에 넣기 ----------
export function AddOverseas({ term, roadmap, onAdd }: { term: number; roadmap: Roadmap; onAdd: (item: PlanItem) => void }) {
  const plannable = data.programs.filter((p) => p.plan);
  const [id, setId] = useState(plannable[0].id);
  const program = programOf(data, id)!;
  const [variant, setVariant] = useState(program.plan!.variants[0].id);
  const v = program.plan!.variants.find((x) => x.id === variant) ?? program.plan!.variants[0];
  const majorAreas = (['primary', 'secondary', 'minor'] as const).filter((a) => !!roadmap.slots[a]);
  const [majorArea, setMajorArea] = useState<Area>(majorAreas[0]);
  return (
    <div className="space-y-2">
      <Select
        label={o.add.program}
        value={id}
        onChange={(x) => {
          setId(x);
          setVariant(programOf(data, x)!.plan!.variants[0].id);
        }}
        className="w-full"
      >
        {plannable.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </Select>
      {program.plan!.variants.length > 1 && (
        <Select label={o.add.variant} value={v.id} onChange={setVariant} className="w-full">
          {program.plan!.variants.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </Select>
      )}
      {majorAreas.length > 1 && (
        <label className="block text-caption text-muted">
          {o.add.majorArea}
          <Select label={o.add.majorArea} value={majorArea} onChange={(x) => setMajorArea(x as Area)} className="mt-1 w-full">
            {majorAreas.map((a) => (
              <option key={a} value={a}>
                {areaName(cur, roadmap, a)}
              </option>
            ))}
          </Select>
        </label>
      )}
      <p className="text-caption text-muted">
        {v.placement === 'vacation' ? o.add.vacationNote : o.add.termNote(v.terms.length)}
        {program.plan!.semester ? ` · ${o.add.semesterNote(program.plan!.semester)}` : ''}
      </p>
      <Button full onClick={() => onAdd(newOverseasItem(program, { variant: v.id, majorArea }))}>
        {o.add.add} · {termLabel(term)}
      </Button>
    </div>
  );
}

// ---------- 나에게 맞는 해외 프로그램 ----------
export function OverseasCompare() {
  const { student, representative, updateRoadmap, showToast, go } = useApp();
  const value = useOverseasInput();
  const fits = useMemo(() => compareOverseas(student, cur, value, data), [student, value]);
  const vm = buildOverseasCompare(fits, data);
  const addToRoadmap = (programId: string, term: number) => {
    const program = programOf(data, programId)!;
    const item = newOverseasItem(program, { majorArea: 'primary' });
    updateRoadmap(representative.id, (r) => ({
      ...r,
      terms: r.terms.some((t) => t.term === term) ? r.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, item] } : t)) : [...r.terms, { term, items: [item] }].sort((a, b) => a.term - b.term),
    }));
    showToast(o.compare.added(program.name, termLabel(term)));
    go('roadmap');
  };
  return (
    <div>
      <PageTitle title={o.title} sub={o.sub} />
      <ScoreInputs />
      <ul className="space-y-2">
        {vm.rows.map((r) => {
          const m = toneMark(r.tone);
          return (
            <li key={r.id}>
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="mb-1 flex flex-wrap gap-1">
                      <Tag tone="gray">{r.group}</Tag>
                    </p>
                    <p className="text-body font-bold text-deep">{r.name}</p>
                    <p className={`flex items-center gap-1 text-caption font-bold ${m.cls}`}>
                      <Icon name={m.icon} size={16} />
                      {r.statusText}
                      <span className="font-normal text-muted">· {r.earliest}</span>
                    </p>
                  </div>
                  {r.status !== 'no' && (
                    <Chip tone="action" onClick={() => addToRoadmap(r.id, r.earliestTerm)}>
                      {o.compare.add}
                    </Chip>
                  )}
                </div>
                <dl className="mt-2 grid gap-x-4 gap-y-1 text-caption sm:grid-cols-2">
                  {r.facts.map((f) => (
                    <div key={f.label}>
                      <dt className="inline font-bold text-ink">{f.label} </dt>
                      <dd className="inline text-muted">{f.text}</dd>
                    </div>
                  ))}
                </dl>
                <ul className="mt-2 space-y-1">
                  {r.reasons.map((e) => {
                    const t = toneMark(e.tone);
                    return (
                      <li key={e.text} className="flex items-start gap-1 text-caption text-ink">
                        <Icon name={t.icon} size={16} className={`mt-1 ${t.cls}`} />
                        {e.text}
                      </li>
                    );
                  })}
                </ul>
                {r.unverified.length > 0 && (
                  <p className="mt-2 text-caption text-muted">
                    <SourceBadge kind="unverified" href={datasetHref('overseas')} /> {r.unverified.join(' · ')}
                  </p>
                )}
                <a href={r.source.startsWith('http') ? r.source : undefined} target="_blank" rel="noreferrer" className="mt-1 inline-block text-caption text-blue underline">
                  {r.source.startsWith('http') ? o.compare.source : r.source}
                </a>
              </Card>
            </li>
          );
        })}
      </ul>
      <SectionTitle className="mt-6">{o.compare.others}</SectionTitle>
      <ul className="space-y-1">
        {vm.others.map((x) => (
          <li key={x.name} className="text-caption">
            <b className="text-ink">{x.name}</b> <span className="text-muted">{x.group} · {x.selection}</span>
            {x.unverified.length > 0 && <span className="text-muted"> · {x.unverified.join(' · ')}</span>}
            {x.notice && (
              <a href={x.notice} target="_blank" rel="noreferrer" className="ml-2 text-blue underline">
                {o.noticeAt(null)}
              </a>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-4 flex flex-wrap items-center gap-2 text-caption text-muted">
        <SourceBadge kind="school" date={data.checkedAt} href={datasetHref('overseas')} />
        <span className="min-w-0">{o.basisLine(data.checkedAt)}</span>
      </p>
    </div>
  );
}
