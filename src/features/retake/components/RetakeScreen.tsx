'use client';

// 재수강 계산기(AK-3, /retake): 졸업요건 › 만약에 › 재수강.
// 과목마다 예상 성적(기본 A0)을 고르면 평점이 얼마나 오르는지, 고른 과목을 합친 평점, 12학점으로 가장 많이 올리는 조합,
// 목표 평점에 닿는 가장 적은 조합을 보여 주고, 다음 개설 학기에 로드맵으로 넣는다. 계산은 lib/retake, 값은 ../viewModel.ts.
import { useMemo, useState } from 'react';
import { ko } from '@/content/ko';
import { selectBundle } from '@/lib/curriculum/load';
import { placeRetakes, type ExpectedGrade, EXPECTED_GRADES } from '@/lib/retake';
import { isAttending, semesterOf, withCombination, withCourse } from '@/lib/roadmap';
import { timetableData } from '@/lib/timetable';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { PageHeader } from '@/components/page';
import { Button, Card, FIELD, Lead, Note, SectionTitle, Select, Tag } from '@/components/ui';
import { buildRetakeViewModel, RETAKE_SOURCE } from '../viewModel';

const t = ko.retake;
const timetables = { 1: new Set(timetableData(1).courses.map((c) => c.code)), 2: new Set(timetableData(2).courses.map((c) => c.code)) } as const;
const inTimetable = (code: string, semester: 1 | 2) => timetables[semester].has(code);

/** 재수강 화면 값(계산기 화면과 졸업요건 접힌 칸이 같은 값을 쓴다) */
function useRetakeView(expected: Record<string, ExpectedGrade>, picked: string[], target: string) {
  const { student, assessment, representative } = useApp();
  const bundle = useMemo(() => selectBundle(cur, student), [student]);
  // 이번 학기를 다니는 중이면 재수강은 그다음 학기부터(시간표 짜 보기와 같은 기준)
  const from = student.completedTerms + (isAttending(student, representative) ? 2 : 1);
  const vm = useMemo(
    () => buildRetakeViewModel({ cur, bundle, student, report: assessment.report, roadmap: representative, expected, picked, target, from, inTimetable }),
    [bundle, student, assessment.report, representative, expected, picked, target, from],
  );
  return { vm, bundle, from };
}

const NONE: Record<string, ExpectedGrade> = {};
const NO_PICK: string[] = [];

/**
 * 졸업요건 맨 아래 접힌 칸 "재수강하면 평점이 얼마나 오르나"(AO-2, C+ 이하 과목이 있을 때만 보인다):
 * 결론 한 줄과 12학점으로 가장 많이 올리는 조합 한 줄. 과목 고르기 · 로드맵에 넣기는 재수강 계산기에서
 */
export function RetakeSummary() {
  const { go } = useApp();
  const { vm } = useRetakeView(NONE, NO_PICK, '');
  if (!vm) return null;
  return (
    <div className="space-y-2" data-retake-summary>
      <p className="text-body font-bold text-deep">{vm.lead}</p>
      <p className="text-caption text-muted">{vm.limit.text}</p>
      {vm.rows.length > 0 && (
        <>
          <p className="text-body text-ink tabular-nums" data-retake-best>
            {vm.best.title} · {vm.best.line ?? t.bestNone}
          </p>
          <p className="text-caption text-muted">{vm.assume}</p>
        </>
      )}
      <Button kind="secondary" size="sm" onClick={() => go('retake')}>
        {t.quickOpen}
      </Button>
    </div>
  );
}

export function RetakeScreen() {
  const { student, representative, updateRoadmap, showToast, log } = useApp();
  const [expected, setExpected] = useState<Record<string, ExpectedGrade>>({});
  const [picked, setPicked] = useState<string[]>([]);
  const [target, setTarget] = useState('');
  const { vm, bundle, from } = useRetakeView(expected, picked, target);
  if (!vm) return <PageHeader title={t.title} />;

  const toggle = (code: string) => setPicked((p) => (p.includes(code) ? p.filter((c) => c !== code) : [...p, code]));
  const rowOf = (code: string) => vm.rows.find((r) => r.code === code);

  /** 고른 과목을 다음 개설 학기부터 학기당 한도(4학년 빼고) 안에서 로드맵에 넣는다 */
  const addToRoadmap = (codes: readonly string[]) => {
    const rows = codes.map(rowOf).filter((r): r is NonNullable<typeof r> => !!r && !r.inRoadmap);
    const rule = bundle.common.retake;
    if (!rule || rows.length === 0) return;
    const s = withCombination(student, representative);
    const last = Math.max(8, ...representative.terms.map((x) => x.term));
    const placed = placeRetakes(rule, rows.map((r) => ({ code: r.target, credits: r.credits })), from, last, (term) => semesterOf(s, term), (code) => cur.catalog.get(code)?.offered ?? []);
    const areaOf = (code: string) => student.records.find((x) => x.code === code)?.area ?? 'free';
    const ok = placed.filter((p) => p.term !== null);
    if (ok.length === 0) {
      showToast(t.addedNone);
      return;
    }
    updateRoadmap(representative.id, (r) => ok.reduce((acc, p) => withCourse(acc, p.term!, p.code, areaOf(rows.find((x) => x.target === p.code)!.code), true), r));
    log('retake_roadmap_add', { courses: ok.length });
    showToast(t.added(ok.length));
  };

  return (
    <div data-retake>
      <PageHeader title={t.title} />
      <Lead tag={vm.limit.text} detail={t.limitNote}>
        {vm.lead}
      </Lead>

      <dl className="mb-6 grid grid-cols-2 gap-3 sm:max-w-md">
        <div className="rounded-card bg-band p-4">
          <dt className="text-caption text-muted">{t.now}</dt>
          <dd className="text-heading font-bold text-deep tabular-nums" data-retake-now>
            {vm.now}
          </dd>
        </div>
        <div className="rounded-card bg-band p-4">
          <dt className="text-caption text-muted">{t.leftLabel}</dt>
          <dd className="text-heading font-bold text-deep tabular-nums" data-retake-left>
            {vm.limit.left}/{vm.limit.total}
          </dd>
        </div>
      </dl>

      {vm.rows.length > 0 && (
        <Card>
          <SectionTitle>{t.bestTitle(vm.limit.total)}</SectionTitle>
          {vm.best.line ? (
            <>
              <p className="mt-2 text-body text-ink tabular-nums" data-retake-best>
                {vm.best.line}
              </p>
              <div className="mt-3">
                <Button kind="secondary" size="sm" onClick={() => setPicked(vm.best.codes)}>
                  {t.bestPick}
                </Button>
              </div>
            </>
          ) : (
            <p className="mt-2 text-caption text-muted">{t.bestNone}</p>
          )}
        </Card>
      )}

      {vm.rows.length > 0 && (
        <Card>
          <SectionTitle>{t.listTitle}</SectionTitle>
          <p className="mt-1 text-caption text-muted">{vm.assume}</p>
          <ul className="mt-3 divide-y divide-line-soft" data-retake-list>
            {vm.rows.map((r) => (
              <li key={r.code} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3" data-retake-row={r.code}>
                <label className="flex min-w-0 flex-1 basis-60 items-start gap-3">
                  <input type="checkbox" className="mt-1 size-5 flex-none accent-blue" checked={picked.includes(r.code)} onChange={() => toggle(r.code)} aria-label={`${t.pick}: ${r.name}`} />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 text-body font-semibold text-deep">
                      {r.name}
                      <Tag tone="gray">{t.gradeTag(r.grade, r.credits)}</Tag>
                      {r.tag && <Tag tone="info">{r.tag}</Tag>}
                    </span>
                    <span className="block text-caption text-muted">
                      {r.next}
                      {r.renamed && ` · ${r.renamed}`}
                    </span>
                  </span>
                </label>
                <Select label={t.expectLabel(r.name)} value={r.expected} onChange={(v) => setExpected((e) => ({ ...e, [r.code]: v as ExpectedGrade }))} className="w-20">
                  {EXPECTED_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </Select>
                <span className="w-24 text-right text-body font-bold text-blue tabular-nums" data-retake-gain>
                  {r.gain}
                </span>
                {r.inRoadmap ? (
                  <Tag tone="gray">{t.inRoadmap}</Tag>
                ) : (
                  <Button kind="ghost" size="sm" onClick={() => addToRoadmap([r.code])} disabled={r.nextTerm === null}>
                    {t.toRoadmap}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {vm.rows.length > 0 && (
        <Card>
          <SectionTitle>{t.selectionTitle}</SectionTitle>
          {vm.selection.text ? (
            <div className="mt-2 space-y-1" data-retake-selection>
              <p className="text-heading font-bold text-deep tabular-nums">{vm.selection.text}</p>
              <p className={`text-caption ${vm.selection.over ? 'font-bold text-danger' : 'text-muted'}`}>{vm.selection.credits}</p>
              <div className="pt-2">
                <Button size="sm" onClick={() => addToRoadmap(picked)}>
                  {t.toRoadmapAll}
                </Button>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-caption text-muted">{t.selectionNone}</p>
          )}
        </Card>
      )}

      {vm.rows.length > 0 && (
        <Card>
          <SectionTitle>{t.targetTitle}</SectionTitle>
          <label className="mt-2 block text-caption text-muted">
            {t.targetLabel}
            <input value={target} inputMode="decimal" onChange={(e) => setTarget(e.target.value.replace(/[^\d.]/g, '').slice(0, 4))} className={`mt-1 block w-32 ${FIELD}`} data-retake-target />
          </label>
          {vm.target && (
            <p className="mt-2 text-body text-ink tabular-nums" data-retake-target-result>
              {vm.target}
            </p>
          )}
        </Card>
      )}

      {vm.blocked.length > 0 && (
        <Card>
          <SectionTitle as="h3">{t.blockedTitle}</SectionTitle>
          <ul className="mt-2 space-y-1 text-caption text-muted" data-retake-blocked>
            {vm.blocked.map((b) => (
              <li key={b.code}>
                {b.name} ({b.grade}) · {b.reason}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mt-6">
        <Note title={t.rulesTitle} tone="info">
          <ul className="list-disc space-y-1 pl-4">
            {RETAKE_SOURCE.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className="mt-2">
            <a href={RETAKE_SOURCE.url} target="_blank" rel="noreferrer" className="underline">
              {RETAKE_SOURCE.line}
            </a>
          </p>
          <p className="mt-1">{t.privacy}</p>
        </Note>
      </div>
    </div>
  );
}
