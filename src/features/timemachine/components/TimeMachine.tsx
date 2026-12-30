'use client';

// 휴학·군휴학 타임머신(/timemachine): 휴학 종류·시작 학기·학기 수(군휴학은 입영·전역 월)를 고르면
// 지금 로드맵을 복사한 "휴학 판"을 만들고 지금 판과 나란히 비교한다. 지금 판은 바꾸지 않는다.
// 계산은 lib/roadmap/leave.ts, 문장은 ../viewModel.ts.
import { PageInfoPortal } from '@/components/pageInfo';
import { useId, useMemo, useState } from 'react';
import { ko } from '@/content/ko';
import { loadCalendar } from '@/lib/calendar';
import { calendarLabel, calendarOf, compareLeave, currentTerm, LEAVE_KINDS, usedLeaveTerms, withCombination, type LeaveKind, type LeaveRequest } from '@/lib/roadmap';
import { cur, newId, todayIso } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { useAsk, usePrepare } from '@/features/consult/useConsult';
import { Button, Card, Collapse, FIELD, Lead, MoreChip, Note, PageTitle, SectionTitle, Segmented, Select, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { buildLeaveViewModel, defaultLeaveStart, LEAVE_KIND_LABEL, startOptions } from '../viewModel';

const t = ko.timemachine;
const events = loadCalendar().events;
const num = (v: string, max: number) => Math.max(0, Math.min(max, Number(v.replace(/\D/g, '') || 0)));

export function TimeMachine() {
  const { student, representative, addRoadmap, showToast, log, isDept, go } = useApp();
  const ask = useAsk();
  const prepare = usePrepare();
  const upcoming = calendarLabel(calendarOf(withCombination(student, representative), student.completedTerms + 1));
  const first = defaultLeaveStart(todayIso(), upcoming);
  const [kind, setKind] = useState<LeaveKind>('general');
  const [start, setStart] = useState(first);
  const [terms, setTerms] = useState(1);
  const [enlist, setEnlist] = useState('');
  const [discharge, setDischarge] = useState('');
  // 지난 휴학(pastLeaves)이 있으면 이미 쉰 학기 수를 미리 채운다
  const [used, setUsed] = useState(String(usedLeaveTerms(student, 'general')));
  const [usedStartup, setUsedStartup] = useState(String(usedLeaveTerms(student, 'startup')));
  const [points, setPoints] = useState('0');
  const military = kind === 'military';
  const ready = !military || (/^\d{4}-\d{2}$/.test(enlist) && /^\d{4}-\d{2}$/.test(discharge));
  const request: LeaveRequest = useMemo(
    () => ({ kind, start, terms, enlist: enlist || undefined, discharge: discharge || undefined, usedGeneral: num(used, 12), usedStartup: num(usedStartup, 12), leavePoints: num(points, 2000) }),
    [kind, start, terms, enlist, discharge, used, usedStartup, points],
  );
  const cmp = useMemo(() => (ready ? compareLeave(student, representative, cur, request, events) : null), [ready, student, representative, request]);
  const vm = useMemo(() => (cmp ? buildLeaveViewModel(cmp, cur, isDept) : null), [cmp, isDept]);

  const save = () => {
    if (!cmp || !cmp.calculated) return;
    const ok = addRoadmap({ ...cmp.after.roadmap, id: newId(), title: t.savedTitle(LEAVE_KIND_LABEL[kind], t.termText(cmp.leaveTerms[0] ?? start)), representative: false, origin: { type: 'self' } });
    if (ok) {
      log('leave_roadmap_save', { kind });
      showToast(t.saved);
      go('roadmap');
    }
  };

  return (
    <div>
      <PageTitle title={t.title} sub={t.sub} crumb={t.crumb} />
      <Card className="mb-6">
        <div className="space-y-4">
          <div>
            <p className="mb-1 text-caption font-bold text-muted">{t.kindLabel}</p>
            <Segmented label={t.kindLabel} value={kind} options={LEAVE_KINDS.map((k) => ({ id: k, label: LEAVE_KIND_LABEL[k] }))} onChange={setKind} />
          </div>
          {military ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-caption text-muted">
                {t.enlistLabel}
                <input type="month" value={enlist} min={`${upcoming.slice(0, 4)}-01`} onChange={(e) => setEnlist(e.target.value)} className={`mt-1 w-full ${FIELD}`} />
              </label>
              <label className="text-caption text-muted">
                {t.dischargeLabel}
                <input type="month" value={discharge} min={enlist || undefined} onChange={(e) => setDischarge(e.target.value)} className={`mt-1 w-full ${FIELD}`} />
              </label>
              <p className="text-caption text-muted sm:col-span-2">{t.serviceNote}</p>
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-caption text-muted">
                {t.startLabel}
                <Select label={t.startLabel} value={start} onChange={setStart} className="mt-1 w-full">
                  {startOptions(first, 6).map((x) => (
                    <option key={x} value={x}>
                      {t.termText(x)}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="text-caption text-muted">
                {t.termsLabel}
                <Select label={t.termsLabel} value={String(terms)} onChange={(v) => setTerms(Number(v))} className="mt-1 w-full">
                  {[1, 2, 3, 4].map((x) => (
                    <option key={x} value={x}>
                      {t.termsOption(x)}
                    </option>
                  ))}
                </Select>
              </label>
            </div>
          )}
          <div className="grid gap-2 sm:grid-cols-3">
            {kind === 'general' && (
              <label className="text-caption text-muted">
                {t.usedLabel}
                <input value={used} inputMode="numeric" onChange={(e) => setUsed(e.target.value.replace(/\D/g, ''))} className={`mt-1 w-full ${FIELD}`} />
              </label>
            )}
            {kind === 'startup' && (
              <label className="text-caption text-muted">
                {t.usedStartupLabel}
                <input value={usedStartup} inputMode="numeric" onChange={(e) => setUsedStartup(e.target.value.replace(/\D/g, ''))} className={`mt-1 w-full ${FIELD}`} />
              </label>
            )}
            <label className="text-caption text-muted">
              {t.pointsLabel}
              <input value={points} inputMode="numeric" onChange={(e) => setPoints(e.target.value.replace(/\D/g, ''))} className={`mt-1 w-full ${FIELD}`} />
            </label>
          </div>
        </div>
      </Card>

      {!vm || !cmp ? (
        <p className="text-caption text-muted">{t.serviceNote}</p>
      ) : (
        <>
          <Lead tone={vm.changed || vm.issues.length > 0 ? 'warn' : 'normal'} tag={t.graduation} detail={vm.leaveText ?? undefined}>
            {vm.lead}
          </Lead>
          {vm.issues.length > 0 && (
            <div className="mb-4">
              <Note title={t.issuesTitle}>
                <ul className="space-y-1">
                  {vm.issues.map((x) => (
                    <li key={x} className="flex items-start gap-2">
                      <Icon name="alert" size={16} className="mt-1 flex-none text-warn" />
                      {x}
                    </li>
                  ))}
                </ul>
              </Note>
            </div>
          )}

          <div className="mb-6 grid gap-4 md:grid-cols-2">
            <Card>
              <p className="text-caption font-bold text-muted">{t.colBefore}</p>
              <p className="text-section text-deep">{vm.graduation.before}</p>
            </Card>
            <Card strong>
              <p className="text-caption font-bold text-blue">{t.colAfter}</p>
              <p key={vm.graduation.after} className={`text-section text-deep ${vm.changed ? 'hdh-blink' : ''}`}>
                {vm.graduation.after}
              </p>
            </Card>
          </div>

          <Card className="mb-6">
            <SectionTitle>{t.applyTitle}</SectionTitle>
            <ul className="mt-2 space-y-1 text-caption text-ink">
              {vm.military && <li>{vm.military.apply}</li>}
              {vm.military && <li>{vm.military.returnText}</li>}
              {vm.military?.maybe && (
                <li className="flex flex-wrap items-center gap-1">
                  <Tag tone="info">{t.approx}</Tag>
                  {vm.military.maybe}
                </li>
              )}
              {vm.military?.midterm && <li>{vm.military.midterm}</li>}
              {vm.apply.leave && <li>{vm.apply.leave}</li>}
              {vm.apply.ret && <li>{vm.apply.ret}</li>}
              {vm.notes.map((x) => (
                <li key={x} className="flex items-start gap-2">
                  <Icon name="info" size={16} className="mt-1 flex-none text-info" />
                  {x}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="mb-6">
            <SectionTitle>{t.criticalTitle}</SectionTitle>
            {vm.critical.length === 0 ? (
              <p className="mt-1 text-caption text-muted">{t.criticalEmpty}</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {vm.critical.map((c) => (
                  <li key={c.id} className="rounded-box bg-tint2 px-2 py-2 text-caption">
                    <b className="text-body text-ink">{c.name}</b>
                    <p>
                      {t.colBefore} {c.before} → {t.colAfter} {c.after}
                    </p>
                    {c.returnMatch && <Tag tone={c.tone === 'warn' ? 'warn' : 'success'} icon={c.tone === 'warn' ? 'alert' : 'check'}>{c.returnMatch}</Tag>}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-caption font-bold text-muted">{t.movedTitle}</p>
            {vm.moved.length === 0 ? (
              <p className="text-caption text-muted">{t.movedEmpty}</p>
            ) : (
              <ul className="mt-1 space-y-1 text-caption text-ink">
                {vm.moved.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="mb-6">
            <SectionTitle>{t.loadTitle}</SectionTitle>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[320px] text-left text-caption">
                <thead>
                  <tr className="text-muted">
                    <th className="py-1 pr-2 font-semibold">{t.termCol}</th>
                    <th className="py-1 pr-2 font-semibold">{t.colBefore}</th>
                    <th className="py-1 font-semibold">{t.colAfter}</th>
                  </tr>
                </thead>
                <tbody>
                  {vm.loads.map((l) => (
                    <tr key={l.term} className="border-t border-line-soft">
                      <td className="py-1 pr-2 tabular-nums">{l.term}</td>
                      <td className="py-1 pr-2">{l.before}</td>
                      <td className={`py-1 ${l.changed ? 'font-bold text-deep' : ''}`}>{l.after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="mb-6 grid gap-4 md:grid-cols-2">
            <Card>
              <SectionTitle>{t.pointsTitle}</SectionTitle>
              <p className="mt-1 text-caption">
                {t.colBefore}: {vm.points.before}
              </p>
              <p className="text-caption">
                {t.colAfter}: {vm.points.after}
              </p>
              {vm.points.leave && <p className="mt-1 text-caption text-muted">{vm.points.leave}</p>}
            </Card>
            <Card>
              <SectionTitle>{t.windowsTitle}</SectionTitle>
              <ul className="mt-1 space-y-2 text-caption">
                {vm.windows.map((w) => (
                  <li key={w.label}>
                    <b>{w.label}</b>
                    <p>
                      {t.colBefore} {w.before}
                    </p>
                    <p>
                      {t.colAfter} {w.after}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          {vm.eLearning && (
            <p className="mb-4 flex items-start gap-2 rounded-box border border-info-line bg-info-bg px-4 py-2 text-caption text-info">
              <Icon name="info" size={16} className="mt-1 flex-none" />
              {vm.eLearning}
            </p>
          )}
          <p className="mb-4 flex items-start gap-2 rounded-box border border-warn-line bg-warn-bg px-4 py-2 text-caption text-warn">
            <Icon name="alert" size={16} className="mt-1 flex-none" />
            {vm.curriculumNote}
          </p>

          <div className="mb-6 flex flex-wrap gap-2">
            <Button onClick={save} disabled={!cmp.calculated} icon="plus">
              {t.save}
            </Button>
            <Button kind="secondary" icon="question" onClick={() => ask('leave')}>
              {t.askLeave}
            </Button>
            {kind === 'general' && (
              <Button kind="secondary" icon="list" onClick={() => prepare()}>
                {t.prepare}
              </Button>
            )}
          </div>

          <details className="mb-4 text-caption text-muted">
            <summary className="min-h-[44px] cursor-pointer py-2 font-semibold">{t.sources}</summary>
            <ul className="space-y-1">
              {vm.sources.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </details>
          <PageInfoPortal><p>{vm.basis}</p></PageInfoPortal>
        </>
      )}
    </div>
  );
}

/**
 * 졸업요건 맨 아래 접힌 칸 "휴학하면 졸업이 언제로 밀리나"(AO-2): 일반휴학의 시작 학기 · 쉬는 학기 수 두 개만 고르고 결론 한 문장.
 * 옮겨지는 과목 목록은 안에서 한 번 더 접는다. 계산은 휴학 타임머신과 같다(compareLeave · buildLeaveViewModel). 다른 휴학 종류 · 저장은 휴학 타임머신 화면에서
 */
export function LeaveQuick() {
  const { student, representative, isDept, go } = useApp();
  const upcoming = calendarLabel(calendarOf(withCombination(student, representative), currentTerm(student)));
  const first = defaultLeaveStart(todayIso(), upcoming);
  const [start, setStart] = useState(first);
  const [terms, setTerms] = useState(1);
  const [movedOpen, setMovedOpen] = useState(false);
  const movedId = useId();
  const vm = useMemo(() => {
    const request: LeaveRequest = { kind: 'general', start, terms, usedGeneral: usedLeaveTerms(student, 'general'), usedStartup: usedLeaveTerms(student, 'startup'), leavePoints: 0 };
    return buildLeaveViewModel(compareLeave(student, representative, cur, request, events), cur, isDept);
  }, [student, representative, start, terms, isDept]);
  return (
    <div className="space-y-4" data-leave-quick>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-caption text-muted">
          {t.startLabel}
          <Select label={t.startLabel} value={start} onChange={setStart} className="mt-1 w-full">
            {startOptions(first, 6).map((x) => (
              <option key={x} value={x}>
                {t.termText(x)}
              </option>
            ))}
          </Select>
        </label>
        <label className="text-caption text-muted">
          {t.termsLabel}
          <Select label={t.termsLabel} value={String(terms)} onChange={(v) => setTerms(Number(v))} className="mt-1 w-full">
            {[1, 2, 3, 4].map((x) => (
              <option key={x} value={x}>
                {t.termsOption(x)}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <p className="text-body font-bold text-deep" role="status" aria-live="polite" data-leave-lead>
        {vm.lead}
      </p>
      {/* 쉴 수 없는 경우(통산 학기를 다 씀 등)는 결론과 함께 보여야 한다 */}
      {vm.issues.map((x) => (
        <p key={x} className="flex items-start gap-2 text-caption text-warn">
          <Icon name="alert" size={16} className="mt-0.5 flex-none" />
          {x}
        </p>
      ))}
      {vm.moved.length > 0 && (
        <div>
          <MoreChip open={movedOpen} onToggle={() => setMovedOpen((o) => !o)} controls={movedId} label={t.quickMoved(vm.moved.length)} />
          <Collapse open={movedOpen} id={movedId} className="mt-1 space-y-1 text-caption text-ink">
            <ul className="space-y-1" data-leave-moved>
              {vm.moved.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </Collapse>
        </div>
      )}
      <Button kind="secondary" size="sm" onClick={() => go('timemachine')}>
        {t.quickOpen}
      </Button>
    </div>
  );
}
