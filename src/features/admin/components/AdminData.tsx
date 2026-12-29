'use client';

// 자료 관리(D-060): 바꿀 자료 고르기 → 표 붙여 넣기 → 고칠 곳과 바뀐 점 → 이 브라우저에 적용하거나 저장소에 올릴 파일 받기.
// 계산은 ../dataView.ts, 적용한 값을 쓰는 곳은 ../dataStore.ts, 학생 화면이 읽는 곳은 lib/center/override.ts.
import Link from 'next/link';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import demandJson from '@/data/dummy/demand.json';
import { Section } from '@/components/page';
import { Button, FIELD, Select, Tag } from '@/components/ui';
import { adminText } from '@/content/admin';
import { cur, todayIso } from '@/features/demo/data';
import { buildSourcesView } from '@/features/sources/viewModel';
import { parseCalendar } from '@/lib/calendar';
import { decode } from '@/lib/center/csv';
import { brokenCenterData, centerData } from '@/lib/center/override';
import type { DemandFile } from '@/lib/demand/sample';
import { freshness } from '@/lib/freshness';
import { demoStudents } from '@/lib/school/demo';
import { csvOf, saveCsv, saveText } from '../csv';
import { applyCenterData, undoCenterData } from '../dataStore';
import { calendarFile, calendarTable, curriculumTable, DATA_KINDS, previewCalendar, previewCurriculum, previewRecruiting, recruiting, recruitTable, tsvOf, UNIT_HEADERS, UNIT_OPTIONS, unitFile, type DataKind } from '../dataView';
import { DataPreview } from './DataPreview';

const t = adminText.data;
const HEADERS: Record<DataKind, readonly string[]> = {
  calendar: ['시작일', '끝일', '일정'],
  recruiting: recruitTable([])[0],
  curriculum: UNIT_HEADERS,
};
const UNIT_KINDS = ['track', 'department', 'minor', 'md'] as const;
const demand = demandJson as unknown as DemandFile;
const planned = new Map(demand.groups.find((g) => g.affiliation === null)!.result.courses.map((c) => [c.code, c.planned]));

export function AdminData({ onFail }: { onFail: (text: string) => void }) {
  const today = todayIso();
  const [applied] = useState(centerData);
  const [kind, setKind] = useState<DataKind>('calendar');
  const [text, setText] = useState('');
  const [unit, setUnit] = useState(UNIT_OPTIONS[0].id);
  const versions = unitFile(applied, unit).versions;
  const last = versions[versions.length - 1].years.from;
  const [from, setFrom] = useState(last);
  const [asOf, setAsOf] = useState(today);
  const fileRef = useRef<HTMLInputElement>(null);
  const input = useDeferredValue(text);

  const students = useMemo(() => Object.values(demoStudents()).map((student) => ({ name: student.name, student })), []);
  const preview = useMemo(() => {
    if (input.trim() === '') return null;
    if (kind === 'calendar') return previewCalendar(input, applied, today);
    if (kind === 'recruiting') return previewRecruiting(input, applied, today, asOf, cur);
    return previewCurriculum(input, applied, unit, from, { students, planned });
  }, [input, kind, applied, today, asOf, unit, from, students]);

  const table = () => (kind === 'calendar' ? calendarTable(calendarFile(applied)) : kind === 'recruiting' ? recruitTable(recruiting(applied).items) : curriculumTable(applied, unit, from));
  const cal = calendarFile(applied);
  const list = recruiting(applied);
  const sources = buildSourcesView(today).rows;
  const others = sources.filter((r) => !['calendar', 'units', 'catalog', 'operated'].includes(r.id));
  const status: Record<DataKind, { basis: string; stale: boolean }> = {
    calendar: { basis: t.basis.calendar(cal.years.from, cal.years.to, cal.events.length), stale: freshness('calendar', null, today, parseCalendar([cal]).events).stale },
    recruiting: { basis: t.basis.recruiting(list.asOf, list.items.length), stale: freshness('recruit', list.asOf, today).stale },
    curriculum: { basis: t.basis.curriculum(UNIT_OPTIONS.length), stale: !!sources.find((r) => r.id === 'units')?.late },
  };
  const broken = brokenCenterData();

  // 적용하거나 되돌리면 모든 화면이 새 자료를 읽도록 이 화면을 새로 연다
  const reopen = () => window.location.reload();
  const apply = () => {
    if (!preview?.data) return;
    if (applyCenterData(kind, preview.data, today)) reopen();
    else onFail(t.applyFail);
  };
  const undo = (k: DataKind) => {
    undoCenterData(k);
    reopen();
  };
  const readFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      setText(decode(new Uint8Array(await f.arrayBuffer())));
    } catch {
      onFail(t.fileFail);
    }
    if (fileRef.current) fileRef.current.value = '';
  };
  const choose = (k: DataKind) => {
    setKind(k);
    setText('');
  };

  return (
    <div className="mt-4 space-y-4" data-admin-data>
      <Section card title={t.title}>
        <p className="text-caption text-muted">{t.sub}</p>
        <div role="group" aria-label={t.pick} className="mt-4 grid gap-2 md:grid-cols-3">
          {DATA_KINDS.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => choose(k)} data-data-kind={k} className={`hdh-press flex min-h-[44px] flex-col items-start gap-1 rounded-card border p-4 text-left ${kind === k ? 'border-blue bg-card' : 'border-line bg-band'}`}>
              <span className="text-body font-bold text-ink">{t.kinds[k]}</span>
              <span className="text-caption text-muted">{status[k].basis}</span>
              <span className="mt-1 flex flex-wrap gap-1">
                <Tag tone={status[k].stale ? 'warn' : 'success'}>{status[k].stale ? t.stale : t.fresh}</Tag>
                {applied[k] && <Tag>{t.applied}</Tag>}
              </span>
            </button>
          ))}
        </div>
        {broken.size > 0 && <p className="mt-2 text-caption font-semibold text-danger">{t.broken}</p>}
        <p className="mt-2 text-caption text-muted">
          {t.others(others.length, others.filter((r) => r.late).length)}{' '}
          <Link href="/sources" className="font-semibold text-blue underline underline-offset-4">
            {t.othersLink}
          </Link>
        </p>
        {applied[kind] && (
          <div className="mt-4">
            <Button size="sm" kind="secondary" icon="undo" onClick={() => undo(kind)}>
              {t.undo}
            </Button>
          </div>
        )}
      </Section>

      <Section card title={t.step1[kind]}>
        {kind === 'curriculum' && (
          <div className="mb-4 grid gap-2 md:grid-cols-2">
            <Select
              label={t.unit}
              value={unit}
              className="w-full"
              onChange={(id) => {
                setUnit(id);
                setText('');
                const v = unitFile(applied, id).versions;
                setFrom(v[v.length - 1].years.from);
              }}
            >
              {UNIT_KINDS.map((k) => (
                <optgroup key={k} label={t.unitKinds[k]}>
                  {UNIT_OPTIONS.filter((u) => u.kind === k).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
            <Select label={t.from} value={String(from)} className="w-full" onChange={(v) => setFrom(Number(v))}>
              {versions.map((v) => (
                <option key={v.years.from} value={v.years.from}>
                  {t.fromNow(v.years.from, v.years.to)}
                </option>
              ))}
              <option value={Math.max(last + 1, Number(today.slice(0, 4)))}>{t.fromNew(Math.max(last + 1, Number(today.slice(0, 4))))}</option>
            </Select>
          </div>
        )}
        {kind === 'recruiting' && (
          <label className="mb-4 flex flex-wrap items-center gap-2 text-caption font-semibold text-ink">
            {t.asOf}
            <input type="date" value={asOf} max={today} onChange={(e) => e.target.value && setAsOf(e.target.value)} className={FIELD} />
          </label>
        )}
        <p className="mb-2 text-caption text-muted">{t.columns(HEADERS[kind].join(' · '))}</p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          spellCheck={false}
          wrap="off"
          aria-label={t.paste}
          placeholder={t.placeholder}
          className="w-full overflow-auto rounded-box border border-field bg-card p-4 text-caption text-ink"
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" kind="secondary" onClick={() => setText(tsvOf(table()))}>
            {t.load}
          </Button>
          <Button size="sm" kind="secondary" onClick={() => fileRef.current?.click()}>
            {t.file}
          </Button>
          <Button size="sm" kind="secondary" icon="download" onClick={() => saveCsv(t.csvName(kind === 'curriculum' ? unit : kind), csvOf(table())) || onFail(adminText.saveFail)}>
            {t.save}
          </Button>
          {text !== '' && (
            <Button size="sm" kind="ghost" onClick={() => setText('')}>
              {t.clear}
            </Button>
          )}
          <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,text/csv" aria-label={t.file} tabIndex={-1} onChange={(e) => void readFile(e.target.files?.[0])} className="sr-only" />
        </div>
      </Section>

      {preview && (
        <DataPreview
          preview={preview}
          onApply={apply}
          onFile={(f) => saveText(f.path.split('/').at(-1)!, f.text) || onFail(adminText.saveFail)}
        />
      )}
    </div>
  );
}
