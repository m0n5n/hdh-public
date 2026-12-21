'use client';

// 홈 "오늘 할 일"(/, M-2 → D-016 P-3 → D-017 R-2 홈페이지형 → T-1 답이 하나로 → V-3 다시 찾아오게 하기).
// 위에서 아래로: 지난 방문 뒤 바뀐 것(한 줄, 있을 때만) · 시기별 할 일 카드(한 번에 하나, 시기가 아니면 없음) → 내 졸업 계획 3문장(큰 글자, 기준 계획 하나로 센 값)
// → 이번 주 할 일(마감이 가까운 3줄) → 다음 학기에 들을 과목("전체 보기"로 남은 학기 전체) · 자주 묻는 것
// → 지금 할 일(3줄)과 이번 학기 체크(PC 2단, 휴대폰 1단) → 바로 가기(자주 쓰는 화면 6개). 카드를 쌓지 않고 구역(제목 + 얇은 선)으로 나눈다.
// 묶음은 머리 메뉴가 같은 일을 해서 4묶음 카드는 두지 않는다.
// 값은 ../useHub.ts(→ ../viewModel.ts)가 만들고, 이 파일은 그리기만 한다. 체험 학생과 내 정보가 같은 홈을 쓴다.
import { RoadmapBrief } from '@/features/roadmap/components/RoadmapBrief';
import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { ko } from '@/content/ko';
import { pathOf, useApp } from '@/features/demo/appContext';
import { useRouter } from 'next/navigation';
import { FirstGuide } from './FirstGuide';
import { InstallLine } from '@/features/app/install';
import { WelcomeNotice } from '@/features/entry/components/WelcomeNotice';
import { Basis } from '@/features/demo/Basis';
import { Chip } from '@/components/ui';
import { plannedRequest } from '@/lib/change';
import { useAsk, usePrepare } from '@/features/consult/useConsult';
import { InfoButton, SECTION_GAP, Section, Sheet, useSheetState } from '@/components/page';
import { Stars, useFirstTime } from '@/components/celebrate';
import { Icon, type IconName } from '@/components/icons';
import { Reveal } from '@/components/site';
import { Drum, motionMs, useEnterClass, useAfterFirstPaint } from '@/components/motion';
import { tokenNumber } from '@/components/depth';
import { haptic } from '@/components/haptics';
import { HOME_SHORTCUTS, RECRUIT_ROW, compactCycleRows, freshmanTop, gradPath, nowRows, swipeable, planShift, planShiftText, splitCycleRows, type GradPath, type NowRecruit, type NowRow, type PlanShift } from '../viewModel';
import { hubActions } from '../store';
import { useHub } from '../useHub';
import { nextTrackSelect, todayIso } from '@/features/demo/data';
import type { Destination } from '@/features/demo/screens';
import type { CycleView, HomeHero, HomeTodo, SoonRow } from '../viewModel';
import { Why } from '@/features/explain/components/Why';
import { useExplain } from '@/features/explain/useExplain';
import { usePlanSummary } from '@/features/summary/usePlanSummary';
import { COME_BACK_EVENTS } from '../comeBack';
import { useComeBack } from '../useComeBack';
import { MomentCard, SinceLine } from './Moment';
import { MiniBar, SwipeRow } from './MobileHome';
import { nextHeadline, type CourseKind, type PlanSummary } from '@/features/summary/viewModel';

const h = ko.hub;
const m = ko.summary;

/** 구역 제목 줄 오른쪽 "할 일 전체 ›"·"알림함 ›" */
function More({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="hdh-press inline-flex min-h-[44px] flex-none items-center gap-1 text-caption font-bold text-ink">
      {label}
      <Icon name="chevron-right" size={16} />
    </button>
  );
}

/** 구역 이름표(색 점·아이콘·바탕): 카드마다 다른 옅은 색 면으로 칸을 구별한다(W-3, 문선 2026-12-01) */
const CARD_FACE = { next: 'bg-tint', now: 'bg-band' } as const;

/**
 * 홈 카드(W-3): 옅은 색 면의 큰 둥근 카드. 맨 위에 작은 구역 이름, 그 아래 그 구역의 답(큰 숫자나 한 문장)을 먼저 보여 주고 내용이 뒤따른다.
 * right는 구역 이름 줄 오른쪽 단추("전체 보기" 등)
 */
function HomeCard({ id, title, icon, answer, right, children, tour }: { id: keyof typeof CARD_FACE; title: string; icon: IconName; answer: string; right?: ReactNode; children?: ReactNode; tour?: string }) {
  const headId = useId();
  return (
    <Reveal as="section" aria-labelledby={headId} className={`rounded-panel p-5 sm:p-6 lg:p-8 ${CARD_FACE[id]}`} data-home-card={id} data-tour={tour}>
      <div className="flex min-h-[44px] items-center justify-between gap-2">
        <h2 id={headId} className="flex items-center gap-2 text-caption font-bold text-muted">
          <Icon name={icon} size={20} className="flex-none text-deep" />
          {title}
        </h2>
        {right}
      </div>
      <p className="mt-1 font-display text-title text-deep" data-card-answer>
        {answer}
      </p>
      {children && <div className="mt-5">{children}</div>}
    </Reveal>
  );
}

const NOW_CHIP: Record<NowRow['tone'], string> = {
  activity: 'bg-kind-activity-bg text-kind-activity',
  academic: 'bg-info-bg text-info',
  cert: 'bg-kind-external-bg text-kind-external',
  todo: 'bg-kind-program-bg text-kind-program',
  check: 'bg-success-bg text-success',
};

/**
 * 지금 할 일(AC-2): 이번 주 할 일(마감) · 지금 할 일 · 이번 학기 체크를 한 구역으로. 마감 순 최대 3줄 + "전체 보기"(할 일 화면).
 * 종류는 작은 색 칩(비교과 · 학사 · 자격증 · 할 일 · 체크). 마감 줄은 누르면 읽음으로 하고 그 화면으로, 할 일 줄은 설명 시트, 체크 줄은 그 화면으로.
 * 가장 급한 할 일 하나는 맨 위 결론 카드(③)에 있어 여기서는 그다음부터(같은 할 일은 홈에 한 번만)
 * AE-2: 맨 위에 따로 있던 "지난 방문 뒤 바뀐 것" 한 줄과 "내게 맞는 비교과 모집" 카드를 이 구역 맨 위로 합쳤다(졸업 카드가 홈 맨 위)
 */
function NowSection({ soon, todos, cycle, onOpen, since, recruit }: { soon: SoonRow[]; todos: HomeTodo[]; cycle: CycleView; onOpen: (t: HomeTodo) => void; since: string | null; recruit: NowRecruit | null }) {
  const { go, studentId, log, showToast } = useApp();
  const view = nowRows(soon, todos, cycle, 3, recruit);
  const press = (r: NowRow) => {
    if (r.id === RECRUIT_ROW) {
      log(COME_BACK_EVENTS.moment, { moment: 'recruit', action: 'go' });
      go('activities');
    } else if (r.kind === 'due') {
      const row = soon.find((x) => `due:${x.id}` === r.id);
      if (!row) return;
      row.ids.forEach((id) => hubActions.markRead(studentId, id));
      log(COME_BACK_EVENTS.weekly, { kind: row.kind });
      go(row.go);
    } else if (r.kind === 'todo') {
      const t = todos.find((x) => `todo:${x.id}` === r.id);
      if (t) onOpen(t);
    } else {
      const c = cycle.rows.find((x) => `check:${x.id}` === r.id);
      if (c) go(c.to);
    }
  };
  // AF-2(휴대폰): 이번 학기 체크 줄을 왼쪽으로 밀면 완료(할 일 전체의 체크 목록과 같은 저장)
  const done = (r: NowRow) => {
    const c = cycle.rows.find((x) => `check:${x.id}` === r.id);
    if (!c || !cycle.termKey) return;
    hubActions.toggleCheck(studentId, cycle.termKey, c.id);
    haptic();
    showToast(h.mobile.swiped(c.label));
  };
  return (
    <HomeCard
      id="now"
      title={h.todoTitle}
      icon="list"
      answer={view.total > 0 ? h.nowHead(view.total) : h.nowNone}
      tour="home-soon"
      right={
        <More
          label={h.nowAll}
          onClick={() => {
            log(COME_BACK_EVENTS.weekly, { kind: 'all' });
            go('todo');
          }}
        />
      }
    >
      {since && <SinceLine text={since} />}
      {view.rows.length > 0 && (
        <ul className={since ? 'mt-2 space-y-2' : 'space-y-2'}>
          {view.rows.map((r) => (
            <li key={r.id}>
              <SwipeRow enabled={swipeable(r) && cycle.termKey !== null} onDone={() => done(r)}>
              <button type="button" aria-haspopup={r.kind === 'todo' ? 'dialog' : undefined} onClick={() => press(r)} className="hdh-press flex min-h-[56px] w-full items-center gap-3 rounded-card bg-card px-4 py-2 text-left" data-now-row={r.kind} data-todo-row={r.kind === 'todo' ? '' : undefined} data-soon-row={r.kind === 'due' ? r.tone : undefined}>
                <span className={`flex-none whitespace-nowrap rounded-chip px-2 py-0.5 text-small font-bold ${NOW_CHIP[r.tone]}`}>{r.chip}</span>
                <span className="min-w-0 flex-1 text-body font-semibold text-ink" data-now-title>{r.title}</span>
                {r.when && (
                  <span className={`flex-none whitespace-nowrap text-caption font-bold tabular-nums ${r.urgent ? 'text-warn' : 'text-muted'}`} data-dday>
                    {r.when}
                  </span>
                )}
                <Icon name="chevron-right" size={20} className="flex-none text-muted" />
              </button>
              </SwipeRow>
            </li>
          ))}
          {view.more > 0 && <li className="px-4 text-caption font-bold text-muted" data-now-more>{h.nowMore(view.more)}</li>}
        </ul>
      )}
    </HomeCard>
  );
}

/** 할 일 설명 시트(이유 · 상담 · 바로 가기). 맨 위 ③과 "지금 할 일" 목록이 함께 쓴다 */
function TodoSheet({ todo, sheet }: { todo: HomeTodo | null; sheet: ReturnType<typeof useSheetState> }) {
  const { go } = useApp();
  return (
    <Sheet open={sheet.open && todo !== null} onClose={sheet.close} title={todo?.title ?? h.todoTitle} closeLabel={ko.ui.close}>
      {todo && (
        <div className="space-y-4 p-4">
          <p className="measure text-body text-ink">{todo.reason}</p>
          {todo.consult && <TodoConsult topic={todo.consult.topic} questions={todo.consult.questions} before={sheet.closeThen} />}
          <button type="button" onClick={() => sheet.closeThen(() => go(todo.to))} className="hdh-lift hdh-btn-primary inline-flex min-h-[44px] items-center gap-1 rounded-box px-4 text-body font-bold text-on-blue">
            {h.todoGo}
            <Icon name="chevron-right" size={16} />
          </button>
        </div>
      )}
    </Sheet>
  );
}

/** 할 일 시트 안의 "누구에게 물어보지?"(상담 길찾기 주제)·"상담 준비 카드 만들기"와 물어볼 것. 시트를 닫은 뒤 그 화면으로 */
function TodoConsult({ topic, questions, before }: { topic: Parameters<ReturnType<typeof useAsk>>[0]; questions: string[]; before: (then: () => void) => void }) {
  const { student } = useApp();
  const ask = useAsk();
  const prepare = usePrepare();
  const p = ko.calendar.planned;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Chip tone="action" onClick={() => before(() => ask(topic))}>
          {p.ask}
        </Chip>
        <Chip tone="action" onClick={() => before(() => prepare(plannedRequest(student)))}>
          {p.prepare}
        </Chip>
      </div>
      {questions.length > 0 && (
        <ul className="space-y-1 text-caption text-muted">
          <li className="font-bold">{p.questionsTitle}</li>
          {questions.map((q) => (
            <li key={q}>· {q}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * 이번 학기 학기 사이클: 시기·남은 날·체크 진행 + 체크리스트(compact면 아직 안 한 것 3개, viewModel compactCycleRows).
 * 홈(compact)에서 체크하면 줄이 그어지고(base) 아래로 접힌 뒤(base) 체크가 반영되어 다음 항목이 올라온다(D-014). 움직임 줄이기면 바로 반영
 */
export function CycleChecklist({ cycle, compact = false, bare = false }: { cycle: CycleView; compact?: boolean; /** 제목 줄을 그리지 않는다(홈 카드가 맨 위 답으로 이미 보인다, D-016) */ bare?: boolean }) {
  const { go, studentId } = useApp();
  const [leaving, setLeaving] = useState<string | null>(null);
  const painted = useAfterFirstPaint();
  if (!cycle.known) return <p className="text-caption text-muted">{cycle.title}</p>;
  const split = splitCycleRows(cycle);
  // AC-1: 기간이 지난 항목(예: 12월의 "수강 포기 기한 확인 9.9~9.10")은 할 일로 보이지 않는다. 홈은 빼고, 체크리스트 전체에서는 "지남 n"으로 접는다
  const rows = compact ? compactCycleRows(cycle, 3) : split.live;
  const toggle = (id: string, done: boolean) => {
    if (!cycle.termKey) return;
    const termKey = cycle.termKey;
    if (!compact || done || leaving) return hubActions.toggleCheck(studentId, termKey, id);
    haptic();
    const wait = motionMs('base') * 2;
    if (wait === 0) return hubActions.toggleCheck(studentId, termKey, id);
    setLeaving(id);
    window.setTimeout(() => {
      hubActions.toggleCheck(studentId, termKey, id);
      setLeaving(null);
    }, wait);
  };
  return (
    <div>
      {!bare && <p className="text-body font-bold text-deep">{cycle.title}</p>}
      <p className="text-caption text-muted">{cycle.until}</p>
      <div className="mt-2 flex items-center gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuenow={cycle.progress.done} aria-valuemin={0} aria-valuemax={cycle.progress.total} aria-label={cycle.progress.text}>
          <div className="h-full rounded-full bg-blue" style={{ width: `${cycle.progress.percent}%` }} />
        </div>
        <span className="text-caption font-bold tabular-nums text-ink">{cycle.progress.text}</span>
      </div>
      {compact && rows.length === 0 ? (
        <p className="mt-2 text-caption text-muted">{ko.cycle.allChecked}</p>
      ) : (
        <ul aria-label={ko.cycle.listLabel} className="mt-2 space-y-1">
          {rows.map((r) => (
            <CycleRow key={r.id} row={r} leaving={leaving === r.id} enter={painted && compact} onToggle={() => toggle(r.id, r.done)} onGo={() => go(r.to)} />
          ))}
        </ul>
      )}
      {!compact && split.past.length > 0 && (
        <details className="mt-1" data-cycle-past>
          <summary className="hdh-press inline-flex min-h-[44px] cursor-pointer items-center text-caption font-bold text-muted">{ko.cycle.past(split.past.length)}</summary>
          <ul className="space-y-1">
            {split.past.map((r) => (
              <li key={r.id} className="flex min-h-[44px] flex-col justify-center px-2 text-caption text-muted">
                <span>{r.label}</span>
                {r.date && <span className="text-small">{r.date}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function CycleRow({ row: r, leaving, enter, onToggle, onGo }: { row: CycleView['rows'][number]; leaving: boolean; enter: boolean; onToggle: () => void; onGo: () => void }) {
  // 체크로 빠진 항목 대신 새로 올라온 항목만 아래에서 올라온다(처음부터 있던 항목은 그대로)
  const enterClass = useEnterClass(enter, 'hdh-rise-in');
  const checked = r.done || leaving;
  return (
    <li className={`flex min-h-[48px] items-center gap-1 ${leaving ? 'hdh-fold-out' : enterClass}`}>
      <button type="button" role="checkbox" aria-checked={checked} aria-label={ko.cycle.check(r.label)} onClick={onToggle} className="hdh-press flex min-h-[44px] min-w-[44px] flex-none items-center justify-center">
        <span className={`flex h-6 w-6 items-center justify-center rounded-chip border ${checked ? 'border-blue bg-blue text-on-blue' : 'border-field bg-card'}`}>{checked && <Icon name="check" size={16} />}</span>
      </button>
      <button type="button" onClick={onGo} className="hdh-press flex min-h-[44px] min-w-0 flex-1 flex-col justify-center rounded-box px-1 text-left hover:bg-tint2">
        <span className={`self-start text-caption font-semibold ${r.done ? 'text-muted line-through' : leaving ? 'hdh-strike-line text-muted' : 'text-ink'}`}>{r.label}</span>
        {r.date && <span className="text-small text-muted">{r.date}</span>}
      </button>
    </li>
  );
}

/**
 * 내 졸업 계획 3문장(T-1, 홈 맨 위 큰 글자): ① 언제 졸업하나 ② 무엇이 남았나 ③ 지금 할 일 하나 + 버튼 하나.
 * 늦으면 이유 한 줄과 "○○에 졸업하려면 …" 한 줄. 숫자 옆 "왜?"(M-4)는 "왜 이렇게 나왔나요?"를 눌러야 보인다(기본 숨김).
 * 값은 summary/viewModel(기준 계획 하나로 센 값)이 만들고, 여기서는 그리기만 한다. 같은 숫자는 한 번만(D-016)
 */
/** 학생마다 지난번 홈에서 본 늦는 학기 수(이번 방문 동안 메모리에만). 로드맵에서 계획을 바꾸고 돌아오면 차이를 알린다 */
const seenLate = new Map<string, number>();

/** AE-3: 졸업 시기가 바뀌면 숫자를 한 번 넘기고(play) "n학기 당겼어요/늦어졌어요"를 2초(--duration-notice) 보인다 */
function useGradShift(key: string, late: number): { shift: PlanShift | null; play: number | undefined } {
  const [state, setState] = useState(() => {
    const s = planShift(seenLate.get(key), late);
    return { key, late, shift: s, play: s ? 1 : undefined };
  });
  if (state.key !== key || state.late !== late) {
    const s = state.key === key ? planShift(state.late, late) : planShift(seenLate.get(key), late);
    setState({ key, late, shift: s, play: s ? (state.play ?? 0) + 1 : state.play });
  }
  useEffect(() => {
    seenLate.set(key, late);
  }, [key, late]);
  useEffect(() => {
    if (!state.shift) return;
    const t = window.setTimeout(() => setState((x) => ({ ...x, shift: null })), tokenNumber('--duration-notice', 2000));
    return () => window.clearTimeout(t);
  }, [state.shift, state.play]);
  return state;
}

/** 졸업 카드의 작은 길(AE-3, 장식): 1-1부터 지금 학기까지 채운 선, 그 뒤는 졸업 문까지 점선. 지금 학기 점은 한 번 뛴다. 값은 gradPath */
function GradPathArt({ path }: { path: GradPath }) {
  const w = 320;
  const gap = (w - 24) / path.total;
  const x = (t: number) => 8 + (t - 1) * gap;
  const door = x(path.total) + gap;
  const nowX = x(path.now);
  return (
    <svg aria-hidden focusable="false" viewBox={`0 0 ${w} 20`} className="hdh-ae-path mt-4 block h-5 w-full max-w-[320px] xl:hidden" data-grad-path>
      <line x1={x(1)} y1="10" x2={door} y2="10" className="stroke-line" strokeWidth="2" strokeDasharray="4 4" />
      <path d={`M${x(1)} 10H${nowX}`} pathLength={1} className="hdh-ae-path-fill stroke-blue" strokeWidth="3" strokeLinecap="round" fill="none" />
      {Array.from({ length: path.total }, (_, i) => i + 1).map((t) => (
        <circle key={t} cx={x(t)} cy="10" r={t === path.now ? 5 : 3.5} className={t <= path.done ? 'fill-blue' : t === path.now ? 'hdh-ae-path-now fill-blue' : 'fill-card stroke-line'} style={{ '--i': t } as CSSProperties} />
      ))}
      <rect x={door - 5} y="3" width="10" height="14" rx="2" className="fill-deep" />
    </svg>
  );
}

function PlanBand({ plan, hero, top, onOpen }: { plan: PlanSummary; hero: HomeHero; /** ③의 할 일(누르면 설명 시트) */ top: HomeTodo | undefined; onOpen: (t: HomeTodo) => void }) {
  const { go, studentId, student } = useApp();
  const why = useExplain();
  const [open, setOpen] = useState(false);
  const whyId = useId();
  const stars = useFirstTime(`grad-ready:${studentId}:${student.completedTerms}`, hero.allDone);
  const warn = plan.when.tone === 'warn';
  const drum = useGradShift(studentId, plan.when.lateTerms);
  return (
    <section aria-label={m.label} data-tour="home-hero" data-guide="home-plan" data-plan-summary data-contest-home className="hdh-wash relative -mx-4 px-4 py-8 sm:mx-0 sm:rounded-panel sm:px-8 lg:px-12 lg:py-14">
      {/* U-2(design.md: 제목 위 작은 라벨 없음): "내 졸업 계획 · 기준" 라벨은 아래 줄 오른쪽 끝의 기준 한 줄로 옮겼다. 구역 이름은 aria-label */}
      <div className="absolute right-2 top-2 flex items-start lg:right-4 lg:top-4">
        <InfoButton />
        <Stars play={stars} label={h.celebrate} />
      </div>
      <button type="button" className="contest-progress hdh-press" onClick={() => go('grad')}>
        <span className="contest-ring" style={{ '--contest-progress': `${hero.total.percent}%` } as CSSProperties}>
          <strong>{hero.total.earned} / {hero.total.required}</strong>
          <span>{hero.total.label}</span>
        </span>
        <span className="sr-only">{ko.way.top.grad}</span>
      </button>
      {/* AE-3: 계획을 바꿔 졸업 시기가 움직이면 2초 동안 한 줄(자리를 차지하지 않게 띄운다). 화면 낭독기는 이 줄을 읽는다 */}
      <p role="status" className="pointer-events-none absolute left-4 top-1 sm:left-8 lg:left-12 lg:top-4" data-grad-shift>
        {drum.shift && (
          <span key={drum.play} className="hdh-ae-notice inline-flex rounded-pill bg-deep px-3 py-1 text-small font-bold text-on-blue" data-grad-shift-kind={drum.shift.kind}>
            {planShiftText(drum.shift)}
          </span>
        )}
      </p>
      <ol className="contest-home-answers relative space-y-4">
        <li data-answer="when">
          {/* 첫 문장은 화면 제목 크기로 크게(W-3) */}
          <h1 className="pr-10 font-display text-screen text-deep">
            <Drum text={plan.when.text} play={drum.play} />
          </h1>
          <GradPathArt path={gradPath(student.completedTerms, plan.when.lateTerms)} />
          {plan.when.late && <p className="mt-3 text-caption font-bold text-warn">{plan.when.late}</p>}
          {plan.when.points > 0 && (
            <button type="button" data-points-go onClick={() => go('activities')} className="hdh-press mt-1 inline-flex min-h-[44px] items-center gap-1 text-body font-bold text-blue">
              {ko.autoPlan.pointsGo}
              <Icon name="chevron-right" size={16} />
            </button>
          )}
        </li>
        <li data-answer="left">
          <p className="text-lead font-bold text-ink lg:text-title">{plan.left.text}</p>
          <p className="sr-only">{plan.creditLine ?? hero.ringLabel}</p>
        </li>
        <li data-answer="now" className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {top ? (
            <button type="button" aria-haspopup="dialog" onClick={() => onOpen(top)} className="hdh-press min-h-[44px] min-w-0 flex-1 text-left text-section font-bold text-ink underline decoration-field underline-offset-4 lg:text-title">
              {/* 문장 길이의 "지금 할 일"(버튼 이름이 아니라 답 문장): 좁은 폭에서 두 줄이 되는 게 맞다(docs/hallmark/decisions.md) */}
              <span className="block">{plan.now.text}</span>
            </button>
          ) : (
            <p className="min-w-0 flex-1 text-section font-bold text-ink lg:text-title">{plan.now.text}</p>
          )}
          <button type="button" onClick={() => go(plan.now.to)} className="hdh-press hdh-pill hdh-btn-primary inline-flex min-h-[52px] flex-none items-center gap-1 px-7 text-body font-bold text-on-blue">
            {plan.now.button}
            <Icon name="chevron-right" size={16} />
          </button>
        </li>
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-2">
        <button type="button" onClick={() => go('plan-quick')} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-ink">
          {m.quick}
          <Icon name="chevron-right" size={16} />
        </button>
        {/* AC-2: "왜?"는 ⓘ 단추 하나(이름은 화면 낭독기에 풀어서) */}
        <button type="button" aria-expanded={open} aria-controls={whyId} aria-label={m.whyToggle} title={m.whyToggle} onClick={() => setOpen((o) => !o)} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-muted" data-why-button>
          <Icon name="info" size={16} />
          <span aria-hidden>{m.whyShort}</span>
        </button>
        <p className="ml-auto text-small text-muted" data-basis>{plan.basisText}</p>
      </div>
      {/* 글 줄이기(D-023): 늦는 이유와 총학점 줄은 "왜 이렇게 나왔나요?"를 눌러야 보인다 */}
      <div id={whyId} hidden={!open} className="flex flex-wrap items-center gap-2 pt-1">
        {/* AC-3: 결론은 한 줄. "제때 졸업하려면"과 늦는 이유는 ⓘ 안 */}
        {plan.when.way && <p className="w-full text-body font-semibold text-blue" data-way>{plan.when.way}</p>}
        {plan.when.why && <p className="w-full text-body text-ink" data-why-line>{plan.when.why}</p>}
        {/* AC-1: 위 "남았어요" 문장과 같은 판정으로 센 학점 한 줄(전공 a / b의 b − a = 남은 전공 학점) */}
        <p className="w-full text-caption tabular-nums text-muted" data-total-line>{plan.creditLine ?? plan.totalLine ?? ko.site.totalLine(hero.total.sub)}</p>
        {plan.totalLine && plan.totalLine.includes('·') && <p className="w-full text-small text-muted">{plan.totalLine.slice(plan.totalLine.indexOf('·') + 2)}</p>}
        <Why view={why.remaining} />
        <Why view={why.extracurricular} />
        {warn && <span className="text-small text-muted">{hero.line.text}</span>}
      </div>
      {/* AC-2: 로드맵 요약(목표 · 목표 준비)은 따로 띠를 두지 않고 결론 카드의 한 줄로 */}
      <RoadmapBrief />
      <button type="button" onClick={() => go('roadmap')} className="contest-roadmap-link hdh-press">
        <Icon name="roadmap" size={20} />{ko.contestDesign.roadmap}<Icon name="chevron-right" size={16} />
      </button>
    </section>
  );
}

const KIND_CHIP: Record<CourseKind, string> = {
  basic: 'bg-ck-major-basic-bg text-ck-major-basic',
  required: 'bg-ck-major-required-bg text-ck-major-required',
  elective: 'bg-ck-major-elective-bg text-ck-major-elective',
  liberal: 'bg-ck-liberal-required-bg text-ck-liberal-required',
  free: 'bg-ck-free-bg text-ck-free',
};

/**
 * 다음 학기에 들을 과목(W-3): 맨 위 답 "다음 학기 6과목 · 18학점", 과목마다 이수구분 색 칩(전필·전선·교양)과 학점.
 * "전체 보기" 한 번이면 남은 학기 전체를 이 자리에서 펼친다
 */
function NextTerm({ plan }: { plan: PlanSummary }) {
  const { go } = useApp();
  const router = useRouter();
  const [all, setAll] = useState(false);
  const listId = useId();
  const [first, ...rest] = plan.terms;
  const toggle =
    rest.length > 0 ? (
      <button type="button" aria-expanded={all} aria-controls={listId} onClick={() => setAll((o) => !o)} className="hdh-press inline-flex min-h-[44px] flex-none items-center gap-1 text-caption font-bold text-ink">
        {all ? m.allHide : m.allShow}
        <Icon name="chevron-down" size={16} className={all ? 'rotate-180' : ''} />
      </button>
    ) : (
      <More label={ko.menu.roadmap} onClick={() => go('roadmap')} />
    );
  return (
    <HomeCard id="next" title={m.nextTitle} icon="roadmap" answer={nextHeadline(first)} right={toggle}>
      <div data-answer="next">
        {first && (
          <div id={listId} className="space-y-5">
            {(all ? plan.terms : [first]).map((t) => (
              <section key={t.key} aria-label={t.title}>
                <h3 className="text-caption font-bold text-muted">{t.title}</h3>
                <ul className="mt-2 space-y-2">
                  {(all ? t.courses : t.courses.slice(0, 3)).map((c, i) => (
                    <li key={`${c.name}-${i}`} className="flex min-h-[48px] items-center gap-3 rounded-card bg-card px-4 py-2">
                      <span className={`w-[44px] flex-none rounded-chip py-0.5 text-center text-small font-bold ${KIND_CHIP[c.kind]}`} title={m.kindName[c.kind]}>
                        <span aria-hidden>{c.kindLabel}</span>
                        <span className="sr-only">{m.kindName[c.kind]}</span>
                      </span>
                      <span className="min-w-0 flex-1 text-body font-semibold text-ink" data-course-name>
                        {c.name}
                      </span>
                      {c.credits > 0 && <span className="flex-none text-caption font-bold tabular-nums text-muted">{m.credits(c.credits)}</span>}
                    </li>
                  ))}
                  {!all && t.courses.length > 3 && <li className="px-4 text-caption font-bold text-muted" data-next-more>{m.nextMore(t.courses.length - 3)}</li>}
                </ul>
              </section>
            ))}
            {/* AF-6: 다음 학기 과목으로 시간표 짜 보기 */}
            <button type="button" onClick={() => router.push(`${pathOf('timetable')}?term=${first.key.slice(1)}`)} className="contest-action hdh-press" data-next-timetable>
              <Icon name="calendar" size={16} />
              {ko.timetable.entry}
            </button>
          </div>
        )}
      </div>
    </HomeCard>
  );
}

/**
 * 바로 가기(AC-2): 위 메뉴와 같은 네 곳(로드맵 · 졸업요건 · 비교과 · 상담). 카드의 한 줄은 그 화면의 답("전공필수 9과목 남음" · "비교과 250점 남음" · "○○로 바꾸면 …")이고,
 * 답이 없으면 기능 설명. 예전 "자주 묻는 것"의 답이 여기로 왔다(같은 답은 한 번, D-016). 휴대폰 2칸, PC 4칸
 */
function Shortcuts({ plan }: { plan: PlanSummary }) {
  const { go } = useApp();
  return (
    <Section title={ko.site.shortcuts}>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" data-shortcuts data-guide="home-shortcuts">
        {HOME_SHORTCUTS.map((x, i) => {
          const a = x.answer ? plan.answers.find((q) => q.id === x.answer) : undefined;
          // 바꿀 계획이 없는 학생의 "바꿀 곳을 고르면 알려 드려요"는 답이 아니라 안내라 기능 설명을 보인다
          const line = a && !(x.answer === 'change' && a.detail.length === 0 && a.short === m.short.changeNone) ? a.short : h.features[x.feature].desc;
          return (
            <Reveal as="li" key={x.key} delay={i * 50}>
              <button type="button" onClick={() => go(x.screen)} className="hdh-press flex h-full min-h-[96px] w-full flex-col items-start gap-2 rounded-card bg-band p-4 text-left hover:bg-tint lg:p-6" data-shortcut={x.key}>
                <span className="flex items-center gap-2 text-section text-deep">
                  <Icon name={x.icon} size={24} className="flex-none text-blue" />
                  {ko.way.top[x.key]}
                </span>
                <span className="text-caption text-muted" data-answer={x.answer ?? undefined} title={a && a.detail.length === 1 ? a.detail[0] : undefined}>
                  {line}
                </span>
              </button>
            </Reveal>
          );
        })}
      </ul>
    </Section>
  );
}

/** 신입생 홈 위쪽(AK-2): 이번 학기 할 일 3개와 트랙 고르기까지 D-○. 1학년이 아니면 그리지 않는다 */
function FreshmanCard({ todos }: { todos: readonly HomeTodo[] }) {
  const { student, go } = useApp();
  const link = (to: Destination) => ({
    href: pathOf(to),
    onClick: (e: React.MouseEvent) => {
      e.preventDefault();
      go(to);
    },
  });
  const today = todayIso();
  const v = freshmanTop({ completedTerms: student.completedTerms, todos, trackSelect: nextTrackSelect(today), today });
  if (!v) return null;
  const f = ko.home.freshman;
  return (
    <section aria-label={f.label} data-freshman-top className="grid gap-4 rounded-card border border-line bg-card p-4 sm:grid-cols-[1fr_auto] sm:p-6">
      <div>
        <h2 className="text-section font-bold text-deep">{f.title}</h2>
        {v.todos.length === 0 ? (
          <p className="mt-2 text-body text-ink">{f.none}</p>
        ) : (
          <ol className="mt-2 space-y-1">
            {v.todos.map((x, i) => (
              <li key={x.id}>
                <a {...link(x.to)} className="hdh-press flex min-h-[44px] items-center gap-2 text-body text-ink hover:text-blue">
                  <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-tint text-caption font-bold text-deep">{i + 1}</span>
                  <span className="min-w-0 flex-1">{x.title}</span>
                  <Icon name="chevron-right" size={16} />
                </a>
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="rounded-box bg-band p-4 sm:w-64" data-freshman-dday>
        <p className="text-caption font-bold text-muted">{f.trackTitle}</p>
        {v.dday !== null && <p className="text-display font-bold text-deep">{f.dday(v.dday)}</p>}
        <p className="mt-1 text-caption text-ink">{v.line}</p>
        <a {...link('explore')} className="mt-2 inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
          {f.trackGo} <Icon name="chevron-right" size={16} />
        </a>
      </div>
    </section>
  );
}

export function HomeHub() {
  const hub = useHub();
  const plan = usePlanSummary(hub.allTodos);
  const sheet = useSheetState();
  const [openTodo, setOpenTodo] = useState<HomeTodo | null>(null);
  const onOpen = (t: HomeTodo) => {
    setOpenTodo(t);
    sheet.show();
  };
  const [top, ...rest] = hub.allTodos;
  const back = useComeBack(hub.periods);
  // 수강신청 카드가 다음 학기 과목(과목명·코드·학점)을 보이면 아래 "다음 학기에 들을 과목"은 그리지 않는다(같은 사실은 한 번, D-016)
  const nextInCard = back.moment?.view.kind === 'registration' && back.moment.view.courses.length > 0;
  // AE-2: 내게 맞는 비교과 모집은 따로 카드로 두지 않고 "지금 할 일"의 마감 한 줄로
  const m = back.moment?.moment;
  const recruit: NowRecruit | null = m?.kind === 'recruit' ? { name: m.basis.name, daysLeft: m.daysToEnd } : null;
  return (
    <div className={SECTION_GAP}>
      <div className="-mt-6 space-y-4 lg:mt-0">
        {/* AE-2: 졸업 카드가 홈 맨 위(노트북·휴대폰 첫 화면 안). 처음 안내·시기별 카드는 그 아래 */}
        <FreshmanCard todos={hub.allTodos} />
        <PlanBand plan={plan} hero={hub.hero} top={top} onOpen={onOpen} />
        <MiniBar when={plan.when} />
        {/* 처음이에요 안내(T-2): 첫 방문 한 번만 */}
        <FirstGuide />
        <WelcomeNotice />
        {back.moment && !recruit && <MomentCard view={back.moment.view} />}
      </div>
      {/* AC-2: 홈은 네 구역 — ① 결론 카드(위) ② 지금 할 일 ③ 다음 학기 과목 ④ 바로 가기 4개. 휴대폰 1단, PC 2단 */}
      <div className="contest-home-cards grid gap-4 lg:items-start lg:gap-6" data-home-cards data-guide="home-cards">
        <NowSection soon={hub.soon} todos={rest} cycle={hub.cycle} onOpen={onOpen} since={back.since} recruit={recruit} />
        {!nextInCard && <NextTerm plan={plan} />}
      </div>
      <Shortcuts plan={plan} />
      <Basis>{ko.cycle.basis}</Basis>
      {/* AC-1: 홈 화면에 추가 안내는 떠 있는 상자 대신 홈 맨 아래 한 줄(두 번째 방문부터 한 번) */}
      <InstallLine />
      <TodoSheet todo={openTodo} sheet={sheet} />
    </div>
  );
}
