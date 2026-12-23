'use client';

// 트랙 바꾸면 어떻게 돼? — 신청 조건, 학점 처리, 졸업 시기를 한 화면에
// 계산은 lib/change의 checkChange, 문장은 features/change/viewModel이 만든다.
import { useMemo, useState } from 'react';
import { buildChangeImpact, buildChangeViewModel, buildOutlookViewModel, buildReassignViewModel, conditionCounts, type ChangeImpactRow, type OutlookViewModel } from '@/features/change/viewModel';
import { AddToCompare } from '@/features/compare/components/AddToCompare';
import { changeTargets, checkChangeWith, graduationOutlook, type ChangeRequest } from '@/lib/change';
import { inProgressOf } from '@/lib/roadmap';
import { suggestReassignment } from '@/lib/engine';
import { cur, directory, todayIso, unitName } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { ko } from '@/content/ko';
import { Button, Card, Chip, CondIcon, Details, Dot, Lead, Note, SURFACE, Tag } from '@/components/ui';

const c3 = ko.change.screen;
import { ListRow, PageHeader } from '@/components/page';
import { PageInfoPortal } from '@/components/pageInfo';
import { TermsLine } from '@/features/glossary/components/Term';
import { CATEGORY } from '@/components/palette';
import { unitHues } from '@/lib/curriculum/hues';
import { HueDot } from '@/features/status/components/Board';
import { Basis } from '@/features/demo/Basis';
import { GraduationCheckNote, UnitPicker, UnsupportedUnits } from '@/features/units/components/UnitPicker';
import { graduationCheckNote } from '@/features/units/viewModel';
import { PrepareButton, RiskPanel } from '@/features/consult/components/RiskPanel';
import { AutoPlanLink } from '@/features/roadmap/components/AutoPlanLink';

type Mode = 'primary' | 'secondary' | 'minor' | 'md' | 'move';

function requestOf(mode: Exclude<Mode, 'move'>, unit: string): ChangeRequest {
  if (mode === 'minor') return { type: 'add', addition: 'minor', unit };
  if (mode === 'md') return { type: 'add', addition: 'md', unit };
  return { type: 'slot', role: mode, unit };
}

export function Change() {
  const { student, isDept, createRoadmap, go, showToast, log, representative } = useApp();
  // 바꾸려는 계획(plannedChange)이 있으면 그 자리와 대상을 먼저 골라 둔다
  const plan = student.plannedChange;
  // 이번 학기 수강 중인 과목(대표 로드맵의 지금 학기)을 마쳤다고 보고 학점과 졸업 시기를 센다(홈과 같은 기준, docs/decisions.md 42)
  const inProgress = useMemo(() => inProgressOf(student, representative), [student, representative]);
  const reassign = useMemo(() => suggestReassignment(cur, student), [student]);
  const modes: { id: Mode; label: string }[] = isDept
    ? [
        { id: 'primary', label: '학과 전공 바꾸기' },
        { id: 'minor', label: '부전공 더하기' },
        { id: 'md', label: 'MD 더하기' },
      ]
    : [
        { id: 'secondary', label: '제2트랙 바꾸기' },
        { id: 'primary', label: '제1트랙 바꾸기' },
        { id: 'minor', label: '부전공 더하기' },
        { id: 'md', label: 'MD 더하기' },
        { id: 'move', label: '과목만 옮기기' },
      ];
  // 트랙 사이에서 과목만 옮겨도 나아지는 학생은 그 화면부터 보여 준다.
  const [mode, setMode] = useState<Mode>(plan && modes.some((m) => m.id === plan.slot) ? plan.slot : !isDept && reassign.improved ? 'move' : modes[0].id);
  const targets = mode === 'move' ? [] : changeTargets(student, cur, mode === 'md' ? 'md' : 'slot');
  const [target, setTarget] = useState<string>(targets.find((u) => u.id === plan?.to)?.id ?? targets.find((u) => u.id === 'track-bigdata')?.id ?? targets[0]?.id ?? '');
  const unit = targets.some((u) => u.id === target) ? target : (targets[0]?.id ?? '');

  const check = useMemo(() => (unit && mode !== 'move' ? checkChangeWith(student, representative, requestOf(mode, unit), cur) : null), [student, representative, mode, unit]);
  const vm = check ? buildChangeViewModel(check, cur, todayIso()) : null;
  const impact = check ? buildChangeImpact(check, student) : null;
  // 졸업 가능 여부(남은 학기·학기당 한도·계절학기): 지금과 바꾸면(자리 바꾸기일 때만)
  const outlook = useMemo((): OutlookViewModel | null => {
    if (!check || check.error || check.request.type !== 'slot') return null;
    const now = graduationOutlook(student, cur, { inProgress });
    const after = graduationOutlook(student, cur, { inProgress, request: check.request });
    return buildOutlookViewModel({ student, cur, now, after, check, inProgress: inProgress.length });
  }, [student, check, inProgress]);
  const checkNote = graduationCheckNote(directory, cur, [unit]);
  // 대상마다 초안을 다시 만들어 보는 계산이라, 학생과 바꾸는 방식이 같으면 다시 하지 않는다.
  const overview = useMemo(() => {
    if (mode === 'move') return [];
    return changeTargets(student, cur, mode === 'md' ? 'md' : 'slot').map((u) => {
      const c = checkChangeWith(student, representative, requestOf(mode, u.id), cur);
      return { id: u.id, name: u.name, verdict: c.verdict, label: c.graduation?.label ?? '-', extra: c.extraCredits };
    });
  }, [student, representative, mode]);

  // 트랙 색: 이수 현황판과 같게 학생의 조합 순서대로, 바꿔 볼 대상은 그다음 색(lib/curriculum/hues)
  const hues = useMemo(() => unitHues(student, overview.map((o) => o.id)), [student, overview]);
  const fromId = mode === 'primary' || mode === 'secondary' ? student.slots[mode] : undefined;
  const fromHue = fromId ? hues.get(fromId) : undefined;
  const from = mode === 'primary' || mode === 'secondary' ? unitName(student.slots[mode]) : '';
  const verdictTone = vm?.verdict.tone === 'ok' ? 'normal' : 'warn';

  return (
    <div>
      {/* D-016 P-5: 머리 오른쪽은 "비교함에 담기" 하나(상담 준비는 결과 아래로). 용어 줄·안내 문단은 ⓘ → 기준·출처 시트 */}
      <PageHeader crumb={ko.roadmapTools.changeCrumb(isDept)} title={c3.title} primary={<AddToCompare name={vm?.title ?? ''} tweaks={check && !check.error ? [{ kind: 'change', request: check.request }] : []} />} />
      <PageInfoPortal>
        <div className="space-y-2">
          {!isDept && <TermsLine ids={['track', 'track-1-2', 'free-elective', 'track-3']} />}
          <p>{c3.sub}</p>
          <p>
            한성대는 트랙을 횟수 제한 없이 바꿀 수 있어요(3~7학기 재학생). 대신 바꾸면 들은 전공 학점이 일반선택으로 바뀌고, 제1트랙을 다른 학부로 옮기면 전부(과) 선발을 거칠 수 있어요. 졸업 시기는 과목이 열리는 학기와 먼저 들을 과목까지 넣어 계산했어요.
          </p>
        </div>
      </PageInfoPortal>
      <div className="mb-4 flex flex-wrap gap-2" data-guide="change-kind">
        {modes.map((m) => (
          <Chip key={m.id} on={mode === m.id} onClick={() => setMode(m.id)}>
            {m.label}
          </Chip>
        ))}
      </div>
      {mode === 'move' && <MovePanel />}
      {mode !== 'move' && (
      <Card className="mb-4" guide="change-target">
        <div className="flex flex-wrap items-end gap-4">
          {from && (
            <div className="text-caption text-muted">
              지금
              {/* U-2(design.md "트랙 색은 작은 점에만"): 왼쪽 굵은 색 띠 대신 이름 앞 작은 점 */}
              <p className="flex min-h-[44px] items-center gap-2 rounded-box bg-tint2 px-4 py-2 text-body font-bold text-ink">
                {fromHue && <Dot className={CATEGORY[fromHue].solid} />}
                {from}
              </p>
            </div>
          )}
          {from && <span className="pb-4 text-section text-muted">→</span>}
          <div className="min-w-56 flex-1 text-caption text-muted">
            {mode === 'md' ? '더할 마이크로디그리' : mode === 'minor' ? '부전공으로 더할 전공' : '바꿀 전공'}
            <UnitPicker
              label="대상"
              value={unit}
              onChange={(v) => {
                setTarget(v);
                log('change_check', { mode, target: v });
              }}
              choices={targets}
              placeholder={mode === 'md' ? ko.units.mdSearchPlaceholder : undefined}
            />
          </div>
        </div>
      </Card>
      )}

      {check && vm && (
        <>
          <div data-tour="change-verdict" data-guide="change-verdict">
            {impact && <Impact rows={impact} />}
            {/* AL-1: 결과(졸업 시기 · 남은 학점)를 먼저 보이고, 확인하지 못한 것과 물어볼 곳은 바로 아래 한 줄로 */}
            <GraduationCheckNote text={checkNote} />
            <Lead tone={verdictTone} tag={`${vm.route} · ${vm.title}`} detail={vm.error ?? undefined}>
              {vm.verdict.text}
            </Lead>
          </div>
          <RiskPanel className="mb-4" change={check} request={check.request} prepare={false} />
          {outlook && <OutlookCard vm={outlook} />}
          {vm.numbers?.ifDenied && (
            <div className="mb-4">
              <Note title="이수구분 변경이 안 되면">{vm.numbers.ifDenied}</Note>
            </div>
          )}
          {vm.numbers && (
            <ul className={`mb-4 rounded-card p-2 ${SURFACE[1]}`} data-change-credits={`${check.credits?.pendingCredits ?? 0}/${check.credits?.convertedCredits ?? 0}`}>
              {[
                ['인정되는 학점', `${check.credits?.recognizedCredits ?? 0}학점${check.credits?.pendingCredits ? ` + 변경 시 ${check.credits.pendingCredits}` : ''}`, false],
                ['일반선택으로 바뀌는 학점', `${check.credits?.convertedCredits ?? 0}학점`, (check.credits?.convertedCredits ?? 0) > 0],
              ].map(([k, v, warn]) => (
                <ListRow key={k as string} as="li" icon={warn ? 'alert' : undefined} tone={warn ? 'warn' : undefined} title={k as string} value={v as string} />
              ))}
            </ul>
          )}
          <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
            <Card>
              <p className="mb-2 text-section text-deep">신청 조건</p>
              {vm.nextWindow && (
                <p className="mb-2">
                  <Tag tone="blue">{vm.nextWindow}</Tag>
                </p>
              )}
              {/* AC-3: 낱말 + 숫자 한 줄("충족 3 · 본인 확인 1"), 조건 문장은 "자세히" 안 */}
              <p className="flex flex-wrap gap-x-3 gap-y-1 text-body font-bold text-ink" data-condition-counts>
                {conditionCounts(vm.conditions).map((x) => (
                  <span key={x.status} className="inline-flex items-center gap-1 tabular-nums">
                    <CondIcon status={x.status} /> {c3.status[x.status]} {x.count}
                  </span>
                ))}
              </p>
              <Details className="mt-1" data-conditions>
              <ul className="space-y-2">
                {vm.conditions.map((c, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CondIcon status={c.status} />
                    <span className="min-w-0 flex-1 pt-1 text-body">
                      {c.text}
                      {c.source && (
                        <a href={c.source} target="_blank" rel="noopener noreferrer" className="-my-2 ml-2 inline-flex min-h-[44px] items-center text-caption font-semibold text-blue underline underline-offset-2">
                          학교 안내
                        </a>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              </Details>
            </Card>
            <Card>
              <p className="mb-2 text-section text-deep">{c3.creditsTitle}</p>
              {vm.credits ? (
                <>
                  <ul className="space-y-2 text-body">
                    {vm.credits.lines.map((l) => (
                      <li key={l}>· {l}</li>
                    ))}
                  </ul>
                  <Details className="mt-1" data-credit-courses>
                  {vm.credits.convertedCourses.length > 0 && (
                    <div className="mt-4">
                      <p className="text-caption font-bold text-muted">일반선택으로 바뀌는 과목</p>
                      <div className="mt-1 flex flex-wrap gap-2">
                        {vm.credits.convertedCourses.map((c) => (
                          <Tag key={c} tone="warn">
                            {c}
                          </Tag>
                        ))}
                      </div>
                    </div>
                  )}
                  {vm.credits.pendingCourses.length > 0 && (
                    <div className="mt-4">
                      <p className="text-caption font-bold text-blue">이수구분 변경이 받아들여지면 인정되는 과목</p>
                      <div className="mt-1 flex flex-wrap gap-2">
                        {vm.credits.pendingCourses.map((c) => (
                          <Tag key={c}>{c}</Tag>
                        ))}
                      </div>
                    </div>
                  )}
                  {vm.credits.newRequiredCourses.length > 0 && (
                    <div className="mt-4">
                      <p className="text-caption font-bold text-deep">새로 들어야 할 전공기초·전공필수</p>
                      <div className="mt-1 flex flex-wrap gap-2">
                        {vm.credits.newRequiredCourses.map((c) => (
                          <Tag key={c}>{c}</Tag>
                        ))}
                      </div>
                    </div>
                  )}
                  </Details>
                </>
              ) : (
                <p className="text-caption text-muted">{vm.error}</p>
              )}
              <div className="mt-4 space-y-2">
                <Button guide="change-roadmap"
                  full
                  disabled={!!vm.error}
                  onClick={() => {
                    const change = mode === 'minor' || mode === 'md' ? { additions: [...student.additions, { type: mode as 'minor' | 'md', unit }] } : { slots: { [mode]: unit } };
                    const r = createRoadmap(change, (mode === 'minor' ? `부전공 ${check.toUnit.name} 더하기` : mode === 'md' ? `${check.toUnit.name} 더하기` : `${check.toUnit.name}으로 바꾸기`).replace(/트랙/g, '').slice(0, 50));
                    if (r) {
                      showToast('이 조합으로 남은 학기를 채운 로드맵을 만들었어요');
                      go('roadmap');
                    }
                  }}
                >
                  {c3.makeRoadmap}
                </Button>
                <Button full kind="secondary" onClick={() => go('community')}>
                  {c3.askPeers}
                </Button>
              </div>
            </Card>
          </div>
        </>
      )}

      {mode !== 'move' && (
      <Card className="mt-4">
        {/* AC-3: 모든 대상의 표는 접어 둔다(고른 대상의 답은 위에 있다) */}
        <p className="text-section text-deep">{c3.overview(overview.length)}</p>
        <Details data-change-overview>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-caption">
            <thead>
              <tr className="bg-tint text-left text-deep">
                <th className="p-2">대상</th>
                <th className="p-2">판정</th>
                <th className="p-2">졸업 시기</th>
                <th className="p-2 text-right">남은 학점 변화</th>
              </tr>
            </thead>
            <tbody>
              {overview.map((o) => (
                <tr key={o.id} className={`h-12 border-b border-line-soft ${o.id === unit ? 'bg-tint2' : ''}`}>
                  <td className="p-2">
                    <button onClick={() => setTarget(o.id)} className="min-h-[44px] text-left font-semibold text-blue underline-offset-2 hover:underline">
                      {hues.get(o.id) && <HueDot hue={hues.get(o.id)!} />}
                      {o.name}
                    </button>
                  </td>
                  <td className="p-2">
                    <Tag tone={o.verdict === 'possible' ? 'blue' : o.verdict === 'not-now' ? 'gray' : 'warn'}>{{ possible: '가능', 'possible-later': '늦어짐', 'needs-check': '확인 필요', 'not-now': '지금은 안 됨' }[o.verdict]}</Tag>
                  </td>
                  <td className="p-2">{o.label}</td>
                  <td className="p-2 text-right tabular-nums">{o.extra === null ? '-' : o.extra > 0 ? `+${o.extra}학점` : o.extra < 0 ? `${o.extra}학점` : '같음'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </Details>
      </Card>
      )}
      {check && !check.error && check.request.type === 'slot' && check.request.role !== 'minor' && <AutoPlanLink basis="change" request={check.request} className="mt-4" />}
      <div className="mt-4">
        <PrepareButton change={check?.request ?? null} />
      </div>
      {mode !== 'move' && mode !== 'md' && <UnsupportedUnits />}
      <Basis>조건은 학교 학사 안내 페이지 기준이에요 · 신청 전에 학사공지를 꼭 확인하세요</Basis>
    </div>
  );
}

/** 맨 위 결론: 졸업 시기와 남은 학점을 지금 → 바꾸면으로 크게 */
function Impact({ rows }: { rows: ChangeImpactRow[] }) {
  const m = ko.change.impact;
  return (
    <dl aria-label={m.label} className="mb-4 grid gap-3 sm:grid-cols-2" data-change-impact>
      {rows.map((r) => (
        <div key={r.id} className="rounded-panel bg-tint p-5" data-impact={r.id}>
          <dt className="text-caption font-bold text-muted">{r.label}</dt>
          <dd className="mt-1">
            <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums">
              <span className="text-body text-muted"><span className="sr-only">{m.now} </span>{r.before}</span>
              <span aria-hidden className="text-muted">→</span>
              <span className="font-display text-heading text-deep"><span className="sr-only">{m.after} </span>{r.after}</span>
            </span>
            <span className={`mt-1 block text-body font-bold ${r.tone === 'warn' ? 'text-warn' : r.tone === 'ok' ? 'text-blue' : 'text-ink'}`}>{r.delta}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** 트랙 사이 과목 옮기기(상호 전공과목 이수구분 변경). 트랙을 바꾸지 않고, 두 트랙이 함께 인정하는 과목의 자리만 바꿔 본다. */
function MovePanel() {
  const { student, representative, updateRoadmap, showToast, log } = useApp();
  const r = useMemo(() => suggestReassignment(cur, student), [student]);
  const vm = buildReassignViewModel(r, cur);
  const term = student.completedTerms + 1;
  const itemName = `상호 전공과목 이수구분 변경 신청(${r.moves.map((m) => cur.catalog.get(m.code)?.name ?? m.code).join(', ')})`;
  const planned = representative.terms.some((t) => t.items.some((i) => i.kind === 'program' && i.name === itemName));
  return (
    <>
      <Lead tone={vm.tone === 'ok' ? 'normal' : 'warn'} tag="트랙 사이 과목 옮기기" detail={vm.detail ?? undefined}>
        {vm.headline}
      </Lead>
      {vm.rows.length > 0 && (
        <Card className="mb-4">
          <p className="mb-2 text-section text-deep">두 트랙이 함께 인정하는 과목</p>
          <ul className="divide-y divide-line-soft">
            {vm.rows.map((row) => (
              <li key={row.course} className="py-2">
                <p className="flex flex-wrap items-center gap-2 text-section text-deep">
                  {row.course}
                  {row.recommended && <Tag tone="warn">옮기기 권함</Tag>}
                </p>
                <p className="mt-1 text-caption text-ink">
                  지금 <b>{row.now}</b> <span className="text-muted">→</span> 옮기면 <b>{row.ifMoved}</b>
                </p>
              </li>
            ))}
          </ul>
          <ul className="mt-4 space-y-1 text-caption text-muted">
            {vm.notes.map((n) => (
              <li key={n}>· {n}</li>
            ))}
          </ul>
          {r.improved && (
            <div className="mt-4">
              <Button
                full
                disabled={planned}
                onClick={() => {
                  updateRoadmap(representative.id, (rm) => {
                    const terms = rm.terms.some((t) => t.term === term) ? rm.terms : [...rm.terms, { term, items: [] }];
                    return { ...rm, terms: terms.map((t) => (t.term === term ? { ...t, items: [...t.items, { kind: 'program' as const, name: itemName, status: 'planned' as const }] } : t)) };
                  });
                  log('reassign_plan', { moves: r.moves.length });
                  showToast('대표 로드맵 이번 학기에 신청 일정을 넣었어요');
                }}
              >
                {planned ? '대표 로드맵에 넣었어요' : '대표 로드맵 이번 학기에 신청 일정 넣기'}
              </Button>
            </div>
          )}
        </Card>
      )}
    </>
  );
}

/** 이번 학기를 다 마친다고 볼 때 지금과 바꾸면: 전공 학점, 남은 학점, 졸업 가능 여부, 졸업 내비 예상 졸업, 남은 전공필수 후보 */
function OutlookCard({ vm }: { vm: OutlookViewModel }) {
  const o = ko.change.outlook;
  const toneClass = (tone: 'ok' | 'warn' | 'stop') => (tone === 'ok' ? 'text-deep' : tone === 'warn' ? 'text-warn' : 'text-danger');
  return (
    <Card className="mb-4">
      <p className="mb-2 text-section text-deep">{vm.title}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[30rem] text-caption">
          <thead>
            <tr className="bg-tint text-left text-deep">
              <th className="p-2" />
              <th className="p-2">{o.now}</th>
              <th className="p-2">{o.after}</th>
            </tr>
          </thead>
          <tbody>
            {vm.rows.map((r) => (
              <tr key={r.label} className="border-b border-line-soft">
                <th className="p-2 text-left font-semibold text-muted">{r.label}</th>
                <td className="p-2 tabular-nums">{r.now}</td>
                <td className="p-2 tabular-nums">{r.after}</td>
              </tr>
            ))}
            <tr className="border-b border-line-soft">
              <th className="p-2 text-left font-semibold text-muted">{o.feasibility}</th>
              <td className={`p-2 font-semibold ${toneClass(vm.feasibility.now.tone)}`}>{vm.feasibility.now.text}</td>
              <td className={`p-2 font-semibold ${toneClass(vm.feasibility.after.tone)}`}>{vm.feasibility.after.text}</td>
            </tr>
            <tr className="border-b border-line-soft">
              <th className="p-2 text-left font-semibold text-muted">{ko.sources.fill.title}</th>
              <td className="p-2">{vm.fill.now}</td>
              <td className="p-2">{vm.fill.after}</td>
            </tr>
            {vm.nav && (
              <tr>
                <th className="p-2 text-left font-semibold text-muted">{o.nav}</th>
                <td className="p-2">{vm.nav.now}</td>
                <td className="p-2">{vm.nav.after}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {vm.pendingNote && <p className="mt-2 text-caption text-warn">{vm.pendingNote}</p>}
      {vm.required.length > 0 && (
        <div className="mt-2">
          <p className="text-caption font-bold text-deep">{o.requiredTitle}</p>
          <Details data-outlook-required>
          <ul className="mt-1 space-y-1 text-caption">
            {vm.required.map((u) => (
              <li key={u.unitName}>
                <b>{u.unitName}</b>{' '}
                {u.groups.map((g) => (
                  <span key={g.label} className="mr-2">
                    <Tag tone="gray">{g.label}</Tag> {g.courses.join(', ')}
                  </span>
                ))}
              </li>
            ))}
          </ul>
          </Details>
        </div>
      )}
      <PageInfoPortal><p>{vm.basis}</p></PageInfoPortal>
    </Card>
  );
}
