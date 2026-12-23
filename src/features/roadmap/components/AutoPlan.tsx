'use client';

// RM-1: 자동 배치는 결론이 아니라 "제안"이다. 목표 머리 아래에 한 줄("자동으로 다시 짜면 … · 차이 n곳 보기 · 이대로 바꾸기")로 접어 두고,
// 펼치면 아래의 예전 영역이 그대로 나온다. 다른 화면에서 "이 기준으로 자동 배치 보기"로 왔으면 펼친 채로 연다.
// 학년·학기별 자동 배치 영역(P-1, D-016): 기준 전환 · 결론 한 줄 · 학기별 과목 한 줄 · 버튼 둘
// ("이 계획을 내 로드맵으로" · "조건 바꾸기") · 다른 기준 한 줄 · 내 로드맵과 다른 점. 과목을 누르면 바꿀 과목 시트.
// 값은 ../autoPlan.ts(viewModel)가 만들고, 이 파일은 그리기와 누르기만 한다.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { creditDotClass } from '@/components/palette';
import { Button, CHIP_FACE, Dot } from '@/components/ui';
import { Sheet, useSheetState } from '@/components/sheet';
import { adoptAutoPlan, type AutoBasisId } from '@/lib/change';
import { ALL_EXTRAS, type AutoExtras, type Roadmap } from '@/lib/roadmap';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { BACKUP_VARIANT_ID, compareActions } from '@/features/compare/store';
import { useCompareEntry } from '@/features/compare/useCompare';
import { buildAutoPlan, swapChoices, type AutoConditions, type AutoRow, type AutoSwap } from '../autoPlan';
import type { CheckPanelView, RoadmapBasis } from '../checkPanel';
import { autoProposal } from '../goal';
import { takeAutoPlanRequest } from '../autoPlanRequest';

const a = ko.autoPlan;
const CREDIT_CHOICES = [15, 18, 21] as const;

function Row({ row, onPick }: { row: AutoRow; onPick: (row: AutoRow) => void }) {
  const body = (
    <>
      <span className="inline-flex w-12 flex-none items-center gap-1 text-small font-bold text-muted">
        <Dot className={creditDotClass(row.dot)} />
        {row.short}
      </span>
      <span data-course-name className="min-w-0 flex-1 truncate text-body font-semibold text-ink">{row.name}</span>
      {row.check && <span className="flex-none text-small font-semibold text-warn">{row.check}</span>}
      <span className="flex-none rounded-chip bg-tint2 px-2 text-small text-muted">{row.reason}</span>
      <span className="w-10 flex-none text-right text-small tabular-nums text-muted">{row.credits}</span>
    </>
  );
  return (
    <li data-course-row>
      {row.swappable ? (
        <button type="button" aria-haspopup="dialog" onClick={() => onPick(row)} className="hdh-press flex min-h-[44px] w-full items-center gap-2 rounded-box px-2 text-left hover:bg-tint2">
          {body}
          <span className="sr-only"> · {a.swapTitle(row.name)}</span>
        </button>
      ) : (
        <div className="flex min-h-[44px] items-center gap-2 px-2">{body}</div>
      )}
    </li>
  );
}

export function AutoPlanSection({ roadmap, outcome, openSignal = 0, pageBasis, onPageBasis, headSlot = null }: { /** 지도 머리의 작은 글자 자리(AL-5): 자동 배치가 내 로드맵과 같으면 한 줄을 여기에 그린다 */ headSlot?: HTMLElement | null; /** 화면의 기준(AC-1): 제안도 화면의 결론과 같은 기준에서 시작하고, 여기서 바꾸면 화면도 함께 바뀐다 */ pageBasis: RoadmapBasis; onPageBasis: (b: RoadmapBasis) => void; roadmap: Roadmap; /** 내 로드맵의 판정(목표 머리의 결론과 같은 값). 제안 문장이 이것과 견준다 */ outcome: CheckPanelView['outcome']; /** 값이 늘면 펼친다(진단의 "자동으로 채운 안 보기") */ openSignal?: number }) {
  const { student, studentId, isDept, updateRoadmap, showToast, log, go } = useApp();
  const entry = useCompareEntry();
  // 다른 화면에서 "이 기준으로 자동 배치 보기"로 왔으면 그 기준(한 번만 읽는다)
  const [start] = useState(() => takeAutoPlanRequest());
  const [basis, setBasis] = useState<AutoBasisId>(start?.basis ?? (pageBasis === 'planned' ? 'change' : 'now'));
  // 다른 화면에서 바꿀 트랙 기준으로 왔으면 화면의 기준도 그쪽으로(한 번)
  useEffect(() => {
    if (start?.basis === 'change') onPageBasis('planned');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [open, setOpen] = useState(!!start);
  // AF-2(휴대폰): 제안 줄이 화면 밖이면 아래에 "배치 보기" 단추를 띄운다(누르면 펼쳐 그 자리로)
  const rowRef = useRef<HTMLDivElement>(null);
  const [rowGone, setRowGone] = useState(false);
  useEffect(() => {
    const el = rowRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setRowGone(!e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [headSlot]);
  // 바깥(진단 구역)에서 펼쳐 달라고 하면 편다. 그리는 중에 앞 값과 견줘 맞춘다(효과로 상태를 바꾸지 않는다)
  const [seen, setSeen] = useState(openSignal);
  if (seen !== openSignal) {
    setSeen(openSignal);
    setOpen(true);
  }
  const bodyId = useId();
  const [conditions, setConditions] = useState<Partial<AutoConditions>>({});
  const [swaps, setSwaps] = useState<AutoSwap[]>([]);
  // 화면의 기준이 바뀌면(점검판 · 위쪽 알림 줄) 제안의 기준도 따라간다. 그리는 중에 앞 값과 견줘 맞춘다
  const [seenBasis, setSeenBasis] = useState(pageBasis);
  if (seenBasis !== pageBasis) {
    setSeenBasis(pageBasis);
    setBasis(pageBasis === 'planned' ? 'change' : 'now');
    setSwaps([]);
  }
  const screen = useMemo(
    () => buildAutoPlan({ student, roadmap, cur, isDept, basis, conditions, swaps, ...(start?.request !== undefined ? { request: start.request } : {}) }),
    [student, roadmap, isDept, basis, conditions, swaps, start],
  );
  const condSheet = useSheetState();
  const swapSheet = useSheetState();
  const [picked, setPicked] = useState<AutoRow | null>(null);
  const choices = useMemo(() => (picked?.code ? swapChoices(screen, cur, picked.term, picked.code) : []), [picked, screen]);
  const groupId = useId();
  const proposal = useMemo(() => autoProposal(screen, outcome), [screen, outcome]);
  const p = ko.roadmapGoal.proposal;
  const nowBasis = screen.bases.find((b) => b.id === 'now');
  const changeBasis = screen.bases.find((b) => b.id !== 'now');

  const pickBasis = (id: AutoBasisId) => {
    setBasis(id);
    setSwaps([]);
    onPageBasis(id === 'now' ? 'current' : 'planned');
  };
  const adopt = () => {
    const next = adoptAutoPlan(student, roadmap, screen.basis, screen.plan, cur);
    compareActions.keepBackup(studentId, entry, { id: BACKUP_VARIANT_ID, name: a.backupName, tweaks: [], base: roadmap });
    updateRoadmap(roadmap.id, () => ({ ...next, id: roadmap.id, title: roadmap.title, representative: roadmap.representative }));
    log('auto_plan_adopt', { basis: screen.basis.id, shown: screen.shown });
    showToast(a.adopted);
  };
  const swapTo = (to: string, name: string) => {
    if (!picked?.code) return;
    const from = picked.code;
    const fromName = picked.name;
    // 이미 바꾼 과목을 다시 바꾸면 처음 과목 대신으로 본다
    const prev = swaps.find((s) => s.to === from && s.term === picked.term);
    const next = prev ? swaps.map((s) => (s === prev ? { ...s, to } : s)) : [...swaps, { term: picked.term, from, to }];
    swapSheet.closeThen(() => {
      setSwaps(next);
      showToast(a.swapped(fromName, name));
    });
  };
  const setExtra = (key: keyof AutoExtras, on: boolean) => setConditions((c) => ({ ...c, extras: { ...screen.conditions.extras, ...c.extras, [key]: on } }));

  // AL-5: 내 로드맵과 같으면 한 줄을 지도 머리의 작은 글자로(값은 autoProposal). 다르면 지도 위 한 줄 그대로
  const inHead = headSlot !== null && proposal.diff === 0 && !proposal.canAdopt;
  const row = (
      <div ref={rowRef} data-auto-proposal className={inHead ? 'flex items-center gap-x-2' : 'flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1'}>
        <p className={inHead ? 'text-small text-muted' : 'flex min-w-0 flex-1 basis-64 items-start gap-2 text-caption font-semibold text-ink'}>
          {!inHead && <Icon name="redo" size={16} className="mt-0.5 flex-none text-blue" />}
          <span>{proposal.text}</span>
        </p>
        <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((x) => !x)} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
          {open ? p.close : proposal.open}
          <Icon name="chevron-down" size={16} className="hdh-chevron" />
        </button>
        {proposal.canAdopt && !open && (
          <Button kind="secondary" size="sm" onClick={adopt}>
            {p.adopt}
          </Button>
        )}
      </div>
  );

  return (
    <section aria-labelledby={`${groupId}-h`} data-auto-plan="roadmap" data-guide="roadmap-auto" className={inHead && !open ? '' : 'mb-3 rounded-card bg-band'}>
      <h2 id={`${groupId}-h`} className="sr-only">
        {a.label}
      </h2>
      {/* 제안 한 줄(RM-1): 내 로드맵의 결론(목표 머리)과 다른 말을 하는 것처럼 보이지 않게 "자동으로 …하면" */}
      {inHead ? createPortal(row, headSlot) : row}
      {/* 몸(body)에 바로 붙인다: 위쪽 구역의 움직임(transform) 안에서는 fixed가 화면이 아니라 그 구역에 붙는다. 받을 제안이 없으면(지도 머리의 작은 글자) 띄우지 않는다(AL-5) */}
      {rowGone && !open && !inHead && createPortal(
        <button
          type="button"
          data-layout-fab
          onClick={() => {
            setOpen(true);
            rowRef.current?.scrollIntoView({ block: 'start' });
          }}
          className="hdh-press hdh-pill hdh-btn-primary no-print fixed bottom-[calc(env(safe-area-inset-bottom)+72px)] left-4 z-20 inline-flex min-h-[48px] items-center gap-1 px-5 text-body font-bold text-on-blue shadow-e2 md:hidden"
        >
          <Icon name="redo" size={16} />
          {ko.roadmapMap.phone.layout}
        </button>,
        document.body,
      )}
      <div id={bodyId} className={open ? 'px-4 pb-4 lg:px-6 lg:pb-6' : 'hidden'}>
      {/* 기준 전환(P-4): 기준은 둘뿐(지금 / 바꾸면)이라 켜고 끄는 스위치 하나. 켜면 "바꾸면" 기준, 끄면 지금 트랙 기준 */}
      {changeBasis && nowBasis && (
        <button
          type="button"
          role="switch"
          aria-checked={changeBasis.selected}
          aria-label={changeBasis.label}
          onClick={() => pickBasis(changeBasis.selected ? nowBasis.id : changeBasis.id)}
          className="hdh-press mb-2 flex min-h-[44px] w-full items-center gap-2 rounded-box px-2 text-left"
        >
          <span aria-hidden className={`relative h-6 w-10 flex-none rounded-full border-2 ${changeBasis.selected ? 'border-blue bg-blue' : 'border-field bg-page'}`}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full ${changeBasis.selected ? 'left-[18px] bg-page' : 'left-0.5 bg-muted'}`} />
          </span>
          <span className={`min-w-0 flex-1 truncate text-chip font-bold ${changeBasis.selected ? 'text-blue' : 'text-muted'}`}>{changeBasis.label}</span>
        </button>
      )}
      <p className={`flex items-start gap-2 text-section font-bold ${screen.tone === 'ok' ? 'text-deep' : 'text-ink'}`} aria-live="polite">
        <Icon name={screen.tone === 'ok' ? 'check' : 'alert'} size={20} className={`mt-0.5 flex-none ${screen.tone === 'ok' ? 'text-success' : 'text-warn'}`} />
        <span>{screen.headline}</span>
      </p>
      {/* 보조 한 줄(P-4): "계절학기·K-MOOC를 넣은 안이에요" 같은 안 설명은 화면 낭독기에만(보이는 목록에 계절학기 칸이 있고, 조건 바꾸기 시트의 대안에서 고른 안이 표시된다). 21학점 조건 안내만 보인다 */}
      {screen.note && <p className={screen.shown === 'main' ? 'mt-1 pl-7 text-small text-muted' : 'sr-only'}>{screen.note}</p>}
      {/* 늦춘 안을 보이면 목표 학기에 마치는 방법 한 줄(T-1: 결론은 한 가지만, 다른 길은 따로) */}
      {screen.toTarget && <p className="mt-1 pl-7 text-caption font-semibold text-ink">{screen.toTarget}</p>}
      {screen.pointsGo && (
        <button type="button" data-points-go onClick={() => go(screen.pointsGo!.to)} className="hdh-press ml-7 mt-1 inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
          {screen.pointsGo.text}
          <Icon name="chevron-right" size={16} />
        </button>
      )}

      <div className="mt-2 grid grid-cols-1 gap-x-4 md:grid-cols-2">
        {screen.terms.map((t) => (
          <section key={t.key} aria-label={t.title} className="mt-2">
            <h3 className="flex items-center gap-2 px-2 text-caption font-bold text-deep">
              <span className="min-w-0 flex-1 truncate">{t.title}</span>
              {t.extra && <span className={`${CHIP_FACE} min-h-0 border border-line py-0 text-small text-muted`}>{a.extraTerm}</span>}
              <span className="flex-none tabular-nums text-muted">{t.credits}</span>
            </h3>
            <ul className="mt-1 divide-y divide-line-soft">
              {t.rows.map((r) => (
                <Row
                  key={r.key}
                  row={r}
                  onPick={(row) => {
                    setPicked(row);
                    swapSheet.show();
                  }}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
      {screen.unmet.length > 0 && (
        <ul className="mt-2 space-y-1 px-2">
          {screen.unmet.map((u) => (
            <li key={u} className="flex items-center gap-1 text-small font-semibold text-warn">
              <Icon name="alert" size={16} />
              {u}
            </li>
          ))}
        </ul>
      )}

      {/* U-2: 휴대폰(640px 미만)은 두 버튼을 위아래로(버튼 이름이 두 줄로 꺾이지 않게) */}
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Button onClick={adopt} full>
          {a.adopt}
        </Button>
        <Button kind="secondary" onClick={condSheet.show} full>
          {a.conditions}
        </Button>
      </div>
      {screen.other && (
        <button type="button" onClick={() => go('compare')} className="hdh-press mt-2 flex min-h-[44px] w-full items-center gap-2 rounded-box px-2 text-left text-caption font-semibold text-blue">
          <span className="min-w-0 flex-1 truncate">{screen.other.text}</span>
          <Icon name="chevron-right" size={16} className="flex-none" />
        </button>
      )}
      <p className="px-2 text-small text-muted">{screen.diff.text}</p>
      {/* T-1: 조건을 질문 3개로 고르는 빠른 계획 */}
      <button type="button" onClick={() => go('plan-quick')} className="hdh-press mt-1 flex min-h-[44px] w-full items-center gap-2 rounded-box px-2 text-left text-caption font-semibold text-blue">
        <span className="min-w-0 flex-1 truncate">{ko.quickPlan.entry}</span>
        <Icon name="chevron-right" size={16} className="flex-none" />
      </button>

      </div>

      <Sheet open={swapSheet.open} onClose={swapSheet.close} title={picked ? a.swapTitle(picked.name) : ''} closeLabel={a.close}>
        <div className="p-4">
          {choices.length === 0 ? (
            <p className="text-body text-muted">{a.swapNone}</p>
          ) : (
            <ul className="divide-y divide-line-soft">
              {choices.map((c) => (
                <li key={c.code}>
                  <button type="button" onClick={() => swapTo(c.code, c.name)} className="hdh-press flex min-h-[48px] w-full items-center gap-2 px-2 text-left">
                    <span className="min-w-0 flex-1 truncate text-body font-semibold text-ink">{c.name}</span>
                    <span className="flex-none text-small tabular-nums text-muted">{c.credits}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {swaps.length > 0 && (
            <div className="mt-4">
              <Button kind="ghost" onClick={() => swapSheet.closeThen(() => setSwaps([]))}>
                {a.swapReset}
              </Button>
            </div>
          )}
        </div>
      </Sheet>

      <Sheet open={condSheet.open} onClose={condSheet.close} title={a.conditionsTitle} closeLabel={a.close}>
        <div className="space-y-4 p-4">
          <fieldset>
            <legend className="text-caption font-bold text-ink">{a.perTerm}</legend>
            <div role="radiogroup" aria-label={a.perTerm} className="mt-1 flex gap-2">
              {CREDIT_CHOICES.map((n) => (
                <button key={n} type="button" role="radio" aria-checked={screen.conditions.termCredits === n} onClick={() => setConditions((c) => ({ ...c, termCredits: n }))} className="hdh-press inline-flex min-h-[44px] items-center">
                  <span className={`${CHIP_FACE} border tabular-nums ${screen.conditions.termCredits === n ? 'border-blue bg-blue text-on-blue' : 'border-field text-ink'}`}>{a.termCredits(n)}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-caption font-bold text-ink">{a.extras}</legend>
            <div className="mt-1 space-y-1">
              {(Object.keys(ALL_EXTRAS) as (keyof AutoExtras)[]).map((k) => (
                <label key={k} className="flex min-h-[44px] items-center gap-2 text-body text-ink">
                  <input type="checkbox" className="h-5 w-5 accent-blue" checked={screen.conditions.extras[k]} onChange={(e) => setExtra(k, e.target.checked)} />
                  {a.extra[k]}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-caption font-bold text-ink">{a.target}</legend>
            <div role="radiogroup" aria-label={a.target} className="mt-1 flex flex-wrap gap-2">
              {screen.targetOptions.map((o) => {
                const on = (screen.conditions.targetTerm ?? screen.targetOptions[0].term) === o.term;
                return (
                  <button key={o.term} type="button" role="radio" aria-checked={on} onClick={() => setConditions((c) => ({ ...c, targetTerm: o.term === screen.targetOptions[0].term ? null : o.term }))} className="hdh-press inline-flex min-h-[44px] items-center">
                    <span className={`${CHIP_FACE} border ${on ? 'border-blue bg-blue text-on-blue' : 'border-field text-ink'}`}>{o.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          {screen.alternatives.length > 0 && (
            <section aria-label={a.alternatives}>
              <h3 className="text-caption font-bold text-ink">{a.alternatives}</h3>
              <ul className="mt-1 space-y-1">
                {screen.alternatives.map((alt) => (
                  <li key={alt.id} className={`flex min-h-[44px] items-center gap-2 rounded-box px-2 text-body ${alt.shown ? 'bg-tint2 font-bold text-ink' : 'text-ink'}`}>
                    <Icon name={alt.ok ? 'check' : 'alert'} size={16} className={alt.ok ? 'text-success' : 'text-warn'} />
                    <span className="min-w-0 flex-1">{alt.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Button kind="ghost" onClick={() => setConditions({})}>
            {a.reset}
          </Button>
        </div>
      </Sheet>
    </section>
  );
}
