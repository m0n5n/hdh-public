'use client';

// 내 데이터(/my-data, M-6): 내보내기(형식 버전 포함) · 가져오기(검증 → 합치기/덮어쓰기 → 미리보기) · 모두 지우기(확인 두 번).
// 저장소는 components/storage(막힌 브라우저면 이번 방문 동안 메모리). 가져오기·지우기 뒤에는 화면을 처음부터 다시 그린다.
import Link from 'next/link';
import { useRef, useState } from 'react';
import { ko } from '@/content/ko';
import { Button, Card, Note, PageTitle, SectionTitle, Segmented, buttonClass } from '@/components/ui';
import { Section } from '@/components/page';
import { Icon } from '@/components/icons';
import { store } from '@/components/storage';
import { useApp } from '@/features/demo/appContext';
import { backupFileName, buildBackup, keysToClear, parseBackup, type ImportMode, type ParseResult } from '@/lib/backup';
import { buildImportPreview, buildMyDataView } from '../viewModel';

const t = ko.myData;

function snapshot(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of store.keys()) {
    const v = store.getItem(k);
    if (v !== null) out[k] = v;
  }
  return out;
}

function saveFile(text: string, name: string) {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 저장소를 바꾼 뒤: 모든 기능이 처음 읽는 값으로 다시 시작하게 첫 화면을 새로 연다 */
function restart(to: string) {
  window.location.assign(to);
}

export function MyData() {
  const { showToast, log } = useApp();
  const [raw, setRaw] = useState(snapshot);
  const view = buildMyDataView(raw);
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [mode, setMode] = useState<ImportMode>('merge');
  const [clearStep, setClearStep] = useState<0 | 1 | 2>(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const preview = parsed ? buildImportPreview(parsed, raw, mode) : null;

  const exportNow = () => {
    const now = new Date();
    const name = backupFileName(now.toISOString().slice(0, 10));
    saveFile(JSON.stringify(buildBackup(snapshot(), now.toISOString()), null, 2), name);
    log('my_data_export');
    showToast(t.exported(name));
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    setParsed(parseBackup(text));
    setMode('merge');
    if (fileRef.current) fileRef.current.value = '';
  };
  const importNow = () => {
    if (!preview?.ok) return;
    const current = snapshot();
    for (const k of keysToClear(Object.keys(current))) if (!(k in preview.next)) store.removeItem(k);
    for (const [k, v] of Object.entries(preview.next)) store.setItem(k, v);
    // 여기서는 사용 기록(log)을 남기지 않는다: 기록이 바뀌면 체험 상태가 저장소를 다시 써서 가져온 로드맵을 덮는다
    showToast(t.imported);
    setParsed(null);
    setRaw(snapshot());
    restart('/');
  };
  const clearNow = () => {
    for (const k of keysToClear(store.keys())) store.removeItem(k);
    setClearStep(0);
    setRaw(snapshot());
    showToast(t.cleared);
    restart('/');
  };

  return (
    <div className="lg:max-w-[720px]">
      <PageTitle title={t.title} sub={t.sub} />
      <p className="mb-2 text-body font-semibold text-ink">{view.lead}</p>
      {store.isMemoryOnly() && (
        <div className="mb-4">
          <Note tone="warn">{t.memoryOnly}</Note>
        </div>
      )}
      {/* D-016 P-5: 저장된 항목 목록은 접힌 한 줄(펼치면 그대로) */}
      {!view.empty && (
        <Section collapsible title={t.storedTitle} summary={String(view.rows.length)} className="mb-4">
          <ul className="divide-y divide-line">
            {view.rows.map((r) => (
              <li key={r.kind} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className="block text-body font-semibold text-deep">{r.name}</span>
                  <span className="block text-caption text-muted">{r.desc}</span>
                </span>
                <span className="flex-none text-caption font-semibold tabular-nums text-muted">{r.count}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Card className="mb-4">
        <SectionTitle className="mb-1">{t.exportTitle}</SectionTitle>
        <p className="mb-2 text-caption text-muted">{t.exportSub}</p>
        <Button icon="download" onClick={exportNow} disabled={view.empty}>
          {t.exportButton}
        </Button>
      </Card>

      <Card className="mb-4">
        <SectionTitle className="mb-1">{t.importTitle}</SectionTitle>
        <p className="mb-2 text-caption text-muted">{t.importSub}</p>
        {/* 브라우저 기본 파일 칸(영문 "Choose File") 대신 같은 모양의 단추. 입력칸은 화면 낭독기·키보드로 그대로 쓸 수 있다 */}
        <label className={`${buttonClass('secondary')} cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-blue`}>
          <Icon name="plus" size={20} />
          {t.importPick}
          <input ref={fileRef} type="file" accept="application/json,.json" onChange={(e) => onFile(e.target.files?.[0])} data-testid="import-file" className="sr-only" />
        </label>
        {preview && !preview.ok && (
          <div className="mt-2" role="alert">
            <Note tone="warn">{preview.error}</Note>
          </div>
        )}
        {preview?.ok && (
          <div className="mt-4 rounded-box border border-line p-4" aria-live="polite">
            <p className="text-body font-semibold text-deep">{preview.header}</p>
            <ul className="mt-2 space-y-1">
              {preview.rows.map((r) => (
                <li key={r.kind} className="flex justify-between gap-2 text-caption">
                  <span className="text-ink">{r.name}</span>
                  <span className="tabular-nums text-muted">{r.count}</span>
                </li>
              ))}
            </ul>
            {preview.ignored && <p className="mt-1 text-caption text-warn">{preview.ignored}</p>}
            <div className="mt-4">
              <Segmented value={mode} onChange={setMode} label={t.importTitle} options={[{ id: 'merge', label: t.mode.merge }, { id: 'replace', label: t.mode.replace }]} />
              <p className="mt-1 text-caption text-muted">{t.modeHelp[mode]}</p>
              <p className="mt-1 text-caption font-semibold tabular-nums text-ink">{preview.plan}</p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={importNow}>{t.importButton}</Button>
              <Button kind="ghost" onClick={() => setParsed(null)}>
                {t.cancel}
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Card className="mb-4">
        <SectionTitle className="mb-1">{t.clearTitle}</SectionTitle>
        <p className="mb-2 text-caption text-muted">{t.clearSub}</p>
        {clearStep === 0 && (
          <Button kind="secondary" onClick={() => setClearStep(1)} disabled={view.empty}>
            {t.clearButton}
          </Button>
        )}
        {clearStep > 0 && (
          <div role="alertdialog" aria-label={t.clearTitle} className="rounded-box border border-warn-line bg-warn-bg p-4">
            <p className="text-body font-semibold text-warn">{clearStep === 1 ? t.clearConfirm1 : t.clearConfirm2}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button onClick={() => (clearStep === 1 ? setClearStep(2) : clearNow())}>{clearStep === 1 ? t.clearYes1 : t.clearYes2}</Button>
              <Button kind="ghost" onClick={() => setClearStep(0)}>
                {t.cancel}
              </Button>
            </div>
          </div>
        )}
      </Card>
      <Link href="/privacy" className="inline-flex min-h-[44px] items-center text-caption font-semibold text-blue underline underline-offset-2">
        {t.privacyLink}
      </Link>
    </div>
  );
}
