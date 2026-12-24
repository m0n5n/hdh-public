'use client';

// 이수 현황(트랙 이수 현황판 + 이번 학기 모니터링), 졸업요건, 비교과·자격증, 할 일 상세, 질문으로 찾기
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useInViewOnce } from '@/components/motion';
import { barRatio, buildStatusViewModel, statusSummary, statusTable, type StatusTableRow } from '@/features/status/viewModel';
import { checkChangeWith, plannedRequest } from '@/lib/change';
import { termLabel } from '@/lib/engine';
import { checkRoadmap } from '@/lib/roadmap';
import { categoryDifferences, courseName, cur, eun, ieyo, thisSemester, offeredText, requiredForNextTerm, requiredGaps, todosFor } from '@/features/demo/data';
import { basisAssessment, requiredChips, type BasisMode } from '@/features/status/basis';
import { kmoocItems, quickKmoocResult, withoutCustom } from '@/features/creditSources/quickKmooc';
import { isRetired } from '@/features/demo/screens';
import { pathOf, useApp } from '@/features/demo/appContext';
import { selectBundle } from '@/lib/curriculum/load';
import { retakeChip } from '@/features/retake/viewModel';
import { SeasonalCard, SeasonalPullLine } from '@/features/creditSources/components/SeasonalCard';
import { Bar, Button, SURFACE, Card, Cells, Chip, Details, EmptyState, FIELD, MobileFold, Note, PageTitle, Row, SectionTitle, Segmented, Stat, Tag, Dot } from '@/components/ui';
import { Icon } from '@/components/icons';
import { Morph } from '@/components/depth';
import { CATEGORY, TOTAL, liberalAreaClass } from '@/components/palette';
import { Basis } from '@/features/demo/Basis';
import { Certifications, OutsideActivities, PointPlan, Recommendations, Recruiting, Talent, useActivities } from '@/features/extracurricular/components/Programs';
import { ko } from '@/content/ko';
import { GapList } from './GapList';
import { BoardLegend, BoardModeSwitch, BoardSource, TrackCard, useCreditsBoard } from './Board';
import { DataTable, ListRow, PageGrid, PageHeader, SECTION_GAP, Section, Sheet, SummaryNumber, useSheetState } from '@/components/page';
import { PageInfoPortal } from '@/components/pageInfo';
import { AutoPlanLink } from '@/features/roadmap/components/AutoPlanLink';
import { usePrepare } from '@/features/consult/useConsult';
import { SoonDeadlines } from '@/features/calendar/components/Calendar';
import { QaSearch } from '@/features/questions/components/QaSearch';
import { SourceChipRow, SourceSummary } from '@/features/creditSources/components/CreditSources';
import { sourceChips } from '@/features/creditSources/viewModel';
import { CompetencyPairsCard } from '@/features/courseStyle/components/CourseStyle';
import { OptimizeCard } from '@/features/extracurricular/components/Optimize';
import { OperatedLogCard, PointSummaryCard } from '@/features/extracurricular/components/OperatedLog';
import { CertScheduleCard } from '@/features/calendar/components/CertSchedule';
import type { MyAnswer } from '@/features/questions/viewModel';
import { CycleChecklist } from '@/features/home/components/CycleChecklist';
import { Why } from '@/features/explain/components/Why';
import { useExplain } from '@/features/explain/useExplain';
import { Term, TermsLine } from '@/features/glossary/components/Term';
import { useHub } from '@/features/home/useHub';
import { useWithLinkedTodo } from '@/features/linked/useTodos';
import { StackedTermBars } from '@/components/charts';
import { buildTermCreditsChart, CREDIT_PARTS } from '../chartViewModel';
import { ILLUSTRATION_SLOT } from '@/components/illustrations/slots';
import { GuideLink } from '@/features/guide/components/GuideLink';

function useStatus() {
  const app = useApp();
  // "예상 졸업"은 홈과 같은 값(대표 로드맵대로 졸업 내비, features/numbers.ts)
  const { graduation } = useHub();
  const vm = buildStatusViewModel(app.assessment, cur, graduation);
  const todos = todosFor(app.studentId, app.student, app.assessment, undefined, app.representative);
  return { ...app, vm, todos };
}

/** embedded: 졸업요건 아래 펼침 안(AK-1). 화면 제목·기준 시트 줄을 그리지 않는다 */
export function Status({ embedded = false }: { embedded?: boolean } = {}) {
  const { go, student, representative, studentId } = useStatus();
  // 가장 급한 것 한 줄 = 홈 "지금 할 일" 맨 앞과 같은 값(할 일 전체는 홈 한 곳)
  const { graduation, todos } = useHub();
  const urgent = todos[0] ?? null;
  const prepare = usePrepare();
  const { board, pick, add } = useCreditsBoard();
  const top = statusSummary(board.total, graduation);
  const table = statusTable(board);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const check = useMemo(() => checkRoadmap(student, representative, cur), [student, representative]);
  const s = ko.statusScreen;
  const t = s.table;
  const now = student.completedTerms + 1;
  const toggle = (id: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const detailCell = (r: StatusTableRow) => {
    const d = r.detail;
    if (!d) return null;
    if (d.kind === 'go')
      return (
        <button type="button" onClick={() => go(d.to)} aria-label={t.detailOf(r.name)} className="hdh-press inline-flex min-h-[44px] items-center gap-1 px-1 text-caption font-bold text-blue">
          <span className="max-md:sr-only">{t.detail}</span>
          <Icon name="chevron-right" size={16} />
        </button>
      );
    const on = open.has(r.id);
    return (
      <button type="button" aria-expanded={on} aria-controls={`status-detail-${r.id}`} onClick={() => toggle(r.id)} aria-label={t.detailOf(r.name)} className="hdh-press inline-flex min-h-[44px] items-center gap-1 px-1 text-caption font-bold text-blue">
        <span className="max-md:sr-only">{t.detail}</span>
        <Icon name="chevron-down" size={16} className={on ? 'rotate-180' : ''} />
      </button>
    );
  };
  return (
    <div>
      {!embedded && <PageHeader title={s.title(studentId === 'lee')} />}
      <PageGrid
        asideOnMobile
        asideLabel={s.links.label}
        aside={
          <Section title={s.links.label}>
            <ul aria-label={s.links.label}>
              {/* 자동 배치 한 줄(P-1): 이 화면에 그대로 한 줄 */}
              <li className="border-b border-line-soft">
                <AutoPlanLink />
              </li>
              <ListRow as="li" icon="check" title={s.links.todos} onClick={() => go('home')} />
              <ListRow as="li" icon="roadmap" title={s.links.thisTerm} value={termLabel(now)} onClick={() => go('roadmap')} />
              <ListRow as="li" icon="list" title={s.links.prepare} onClick={() => prepare(null)} />
            </ul>
          </Section>
        }
      >
        <div className={SECTION_GAP}>
          {/* 요약 한 줄(D-017 R-2): 숫자 하나 + 예상 졸업 → 가장 급한 것 한 줄 → 보기 전환. 카드 없이 */}
          <section aria-label={s.summary.label} data-main-content data-tour="status-board" data-guide="status-board">
            <p className="sr-only">{top.aria}</p>
            <div aria-hidden>
              <SummaryNumber value={top.value} unit={top.unit} />
              {top.note && <p className="text-caption font-semibold text-warn">{top.note}</p>}
            </div>
            {urgent && (
              <ul className="mt-2 border-y border-line-soft">
                <ListRow as="li" icon="alert" tone="warn" title={urgent.title} onClick={() => go(urgent.to)} />
              </ul>
            )}
            <div className="mt-4 lg:max-w-md" data-guide="status-basis">
              <BoardModeSwitch board={board} onPick={pick} />
            </div>
            {board.planNote && <p className="mt-2 text-caption text-muted">{board.planNote}</p>}
          </section>
          {/* 트랙·교양·평점·비교과 표 하나: 요건 · 이수 / 기준 · 남음 · 자세히(트랙은 아래에 펼침, 교양·비교과는 그 화면). 휴대폰은 한 줄 목록 */}
          <Section title={s.byRequirement} guide="status-items">
            <DataTable
              caption={t.caption}
              rowKey={(r) => r.id}
              rows={table}
              columns={[
                { key: 'name', label: t.cols.name, cell: (r) => r.name },
                { key: 'value', label: t.cols.value, align: 'right', className: 'w-32 tabular-nums font-bold text-deep', cell: (r) => <span className="font-bold tabular-nums text-deep">{r.value}</span> },
                { key: 'left', label: t.cols.left, align: 'right', className: 'w-24', hideOnMobile: true, cell: (r) => <span className={`tabular-nums ${r.done ? 'text-success' : 'text-ink'}`}>{r.left}</span> },
                { key: 'detail', label: t.cols.detail, align: 'right', className: 'w-24', cell: detailCell },
              ]}
            />
            {board.cards
              .filter((c) => open.has(c.id))
              .map((card) => (
                <section key={card.id} id={`status-detail-${card.id}`} aria-label={t.detailOf(`${card.label} ${card.unitName}`)} className="mt-4 border-t border-line pt-4">
                  <h3 className="text-card text-deep">
                    {card.label} {card.unitName}
                  </h3>
                  <div className="pt-2">
                    <BoardLegend />
                    <TrackCard bare card={card} onAdd={add} onChange={() => go('change')} />
                  </div>
                </section>
              ))}
          </Section>
          <Section collapsible title={s.termsFold}>
            <TermCredits check={check} />
          </Section>
        </div>
      </PageGrid>
      <BoardSource board={board} />
      {!embedded && <Basis>{s.basisNote}</Basis>}
    </div>
  );
}

/** 학기별 학점(D-014): 학기마다 쌓은 막대(이수 진하게 / 계획 옅게 + 빗금), 막대 끝 숫자, 학기 한도 점선. "학기별 보기" 펼침 안 */
function TermCredits({ check }: { check: ReturnType<typeof checkRoadmap> }) {
  const { student, representative, assessment } = useApp();
  const chart = useMemo(() => buildTermCreditsChart(student, representative, assessment.report, check, cur), [student, representative, assessment, check]);
  const c = ko.charts;
  return chart.bars.length === 0 ? (
    <p className="text-caption text-muted">{c.termEmpty}</p>
  ) : (
    <>
      <p className="mb-2 text-caption tabular-nums text-muted">{c.termSummary(chart.earned, chart.planned)}</p>
      <StackedTermBars
        bars={chart.bars.map((b) => ({ key: String(b.term), label: b.label, past: b.past, parts: CREDIT_PARTS.map((k) => ({ key: k, value: b.parts[k] })), total: b.total, cap: b.cap, aria: b.aria }))}
        max={chart.max}
        partNames={c.parts}
        pastLabel={c.past}
        plannedLabel={c.planned}
        capLabel={c.cap}
      />
    </>
  );
}

/** 막대(Y-1): 성적 나온 학점은 진한 색, 이번 학기 수강 중(또는 계획) 학점은 옅은 줄무늬 */
function BasisBar({ graded, counted, max, label, hue }: { graded: number; counted: number; max: number; label: string; hue?: keyof typeof CATEGORY }) {
  const c = hue ? CATEGORY[hue] : TOTAL;
  const pct = (n: number) => (max > 0 ? Math.min(100, Math.max(0, (n / max) * 100)) : 0);
  const e = pct(Math.min(graded, counted));
  const m = Math.max(0, pct(counted) - e);
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInViewOnce(ref);
  return (
    <div ref={ref} className={`relative h-2 overflow-hidden rounded-full ${c.bg}`} role="img" aria-label={label} data-basis-bar data-seen={seen ? '' : undefined}>
      {/* AE-3: 처음 열릴 때 0에서 한 번 차오른다(transform만, 화면에 들어올 때) */}
      <div className={`hdh-ae-fill absolute inset-y-0 left-0 ${c.solid}`} style={{ width: `${e}%` }} />
      {m > 0 && <div className={`hdh-ae-fill hdh-hatch absolute inset-y-0 ${c.soft}`} style={{ left: `${e}%`, width: `${m}%` }} data-enrolled-part />}
    </div>
  );
}

/** K-MOOC·외부 강좌 빠른 입력 시트(Y-1): 과목 이름, 이수 시간(또는 인정 학점), 학기만. 넣기 전에 결과 한 줄과 한도 초과를 그 자리에서 보여 준다 */
function KmoocSheet({ sheet, onAdded }: { sheet: ReturnType<typeof useSheetState>; onAdded: (line: string) => void }) {
  const { student, representative, updateRoadmap, showToast, log } = useApp();
  const k = ko.quickKmooc;
  const now = student.completedTerms + 1;
  const [name, setName] = useState('');
  const [hours, setHours] = useState('');
  const [credits, setCredits] = useState('');
  const [term, setTerm] = useState(now);
  const inSession = useMemo(() => thisSemester(), []);
  const terms = Array.from({ length: Math.max(1, 8 - now + 1) }, (_, i) => now + i);
  const hoursNumber = hours.trim() === '' ? undefined : Math.max(0, Number(hours));
  const ready = name.trim().length > 0 && (credits !== '' || (hoursNumber !== undefined && Number.isFinite(hoursNumber)));
  const result = useMemo(
    () => (ready ? quickKmoocResult(student, representative, cur, { name, hours: hoursNumber, credits: credits === '' ? undefined : Number(credits), term }, { inSession, labels: ko.autoPlan.customName }) : null),
    [ready, student, representative, name, hoursNumber, credits, term, inSession],
  );
  const add = () => {
    if (!result) return;
    updateRoadmap(representative.id, () => result.roadmap);
    log('quick_kmooc_add', { credits: result.credits, term });
    showToast(k.added);
    onAdded(result.line);
    setName('');
    setHours('');
    setCredits('');
    sheet.close();
  };
  return (
    <Sheet open={sheet.open} onClose={sheet.close} title={k.title} closeLabel={ko.ui.close}>
      <div className="space-y-4 p-4" data-kmooc-sheet>
        <label className="block text-caption font-bold text-ink">
          {k.name}
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={k.namePlaceholder} maxLength={80} className={`mt-1 block w-full ${FIELD}`} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-caption font-bold text-ink">
            {k.hours}
            <input value={hours} onChange={(e) => setHours(e.target.value.replace(/[^0-9.]/g, ''))} inputMode="decimal" className={`mt-1 block w-full ${FIELD}`} />
          </label>
          <label className="block text-caption font-bold text-ink">
            {k.credits}
            <select value={credits} onChange={(e) => setCredits(e.target.value)} className={`mt-1 block w-full ${FIELD}`}>
              <option value="">{k.creditsNone}</option>
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {ko.summary.credits(n)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block text-caption font-bold text-ink">
          {k.term}
          <select value={term} onChange={(e) => setTerm(Number(e.target.value))} className={`mt-1 block w-full ${FIELD}`}>
            {terms.map((t) => (
              <option key={t} value={t}>
                {t === now ? k.termNow(termLabel(t)) : termLabel(t)}
              </option>
            ))}
          </select>
        </label>
        <p className="text-caption text-muted">{k.hint}</p>
        {result && (
          <div className="space-y-2 rounded-card bg-band p-4" aria-live="polite" data-kmooc-result>
            <p className="text-body font-bold text-deep">{result.line}</p>
            {result.problems.map((p) => (
              <p key={p} className="flex items-start gap-1 text-caption font-semibold text-warn" data-kmooc-over>
                <Icon name="alert" size={16} className="mt-0.5 flex-none" />
                {p}
              </p>
            ))}
            <p className="text-caption text-muted">{result.note}</p>
          </div>
        )}
        <Button onClick={add} disabled={!result} full>
          {k.add}
        </Button>
      </div>
    </Sheet>
  );
}

/** 휴대폰 졸업요건 줄의 막대(장식, 숫자는 위 글자). 768px 이상에서는 그리지 않는다 */
function MobileBar({ ratio }: { ratio: number }) {
  return (
    <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-card md:hidden" data-mobile-bar>
      <span className={`block h-full rounded-full ${ratio >= 1 ? 'bg-success' : 'bg-blue'}`} style={{ width: `${Math.round(ratio * 100)}%` }} />
    </span>
  );
}

/**
 * 졸업요건(AN-4): 세 덩어리만 — ① 졸업까지 할 일 ② 영역별 남은 학점 ③ "자세한 표" 펼침 하나.
 * children: 자세한 표 맨 아래에 이어 붙이는 이수 현황. detailOpen: 옛 이수 현황 주소로 들어왔을 때 펼친 채로
 */
export function Requirements({ children, detailOpen = false }: { children?: ReactNode; detailOpen?: boolean } = {}) {
  const { student, representative, go, updateRoadmap, showToast } = useApp();
  const { graduation, nav, recruitsOpen } = useHub();
  const q = ko.requirementsScreen;
  const rb = ko.requirementsBasis;
  const k = ko.quickKmooc;
  // 기준(Y-1): 기본은 "이번 학기 포함". 계산은 기준 학기(K-5)와 로드맵 점검 그대로(../basis.ts)
  const [picked, setPicked] = useState<BasisMode | null>(null);
  const inSession = useMemo(() => thisSemester(), []);
  const basis = useMemo(() => basisAssessment(student, representative, cur, picked, inSession), [student, representative, picked, inSession]);
  const vm = buildStatusViewModel(basis.assessment, cur, graduation);
  const r = basis.assessment.report;
  const g = basis.graded.report;
  const diffs = categoryDifferences(student);
  const why = useExplain(basis.assessment);
  const sheet = useSheetState();
  const [added, setAdded] = useState<string | null>(null);
  const kmooc = kmoocItems(representative);
  // 재수강 가능 칩(AK-3): C+ 이하 과목이 있으면 재수강 계산기로
  const retake = useMemo(() => retakeChip(cur, selectBundle(cur, student), student), [student]);
  const kmoocList = kmooc.length > 0 && (
    <section aria-label={k.listTitle} className="mt-4" data-kmooc-list>
      <h2 className="text-caption font-bold text-muted">{k.listTitle}</h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {kmooc.map((x) => (
          <li key={x.id} className="inline-flex items-center gap-1 rounded-chip bg-band pl-3 text-caption font-semibold text-ink">
            {x.text}
            <button
              type="button"
              aria-label={k.remove(x.text)}
              onClick={() => {
                updateRoadmap(representative.id, (rm) => withoutCustom(rm, x.id));
                setAdded(null);
                showToast(k.removed);
              }}
              className="hdh-press inline-flex h-11 w-11 items-center justify-center text-muted"
            >
              <Icon name="x" size={16} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <div>
      <PageTitle title={q.title} right={<Tag>{r.programName}</Tag>} />
      {/* 기준 고르기와 K-MOOC 빠른 입력(Y-1) */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3" data-requirements-basis={basis.mode} data-guide="req-basis">
        <div>
          <Segmented label={rb.label} value={basis.mode} options={basis.modes.map((m) => ({ id: m, label: ko.termBasis.mode[m] }))} onChange={(m) => setPicked(m)} />
          {/* AC-3: 기준 풀이는 고른 단추가 말한다. 문장은 화면 낭독기에만(바뀌면 읽어 준다) */}
          <p className="sr-only" aria-live="polite">
            {rb.caption[basis.mode]}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {retake && (
            <a
              href={pathOf('retake')}
              onClick={(e) => {
                e.preventDefault();
                go('retake');
              }}
              className="hdh-press inline-flex min-h-11 items-center gap-1 rounded-chip bg-tint px-3 text-caption font-bold text-deep"
              data-retake-chip
            >
              {retake}
            </a>
          )}
          <Button kind="secondary" onClick={sheet.show}>
            <Icon name="plus" size={20} />
            {k.open}
          </Button>
        </div>
      </div>
      <GapList report={r} attending={!!basis.basis.current} nav={nav.path} recruits={recruitsOpen} />
      {added && (
        <p className="mb-4 flex items-start gap-2 rounded-card bg-tint px-4 py-3 text-body font-semibold text-deep" role="status" data-kmooc-added>
          <Icon name="check" size={20} className="mt-0.5 flex-none text-success" />
          {added}
        </p>
      )}
      {/* 방금 넣은 강좌는 바로 지울 수 있게 접힘 밖에 둔다 */}
      {added !== null && kmoocList}
      <KmoocSheet sheet={sheet} onAdded={setAdded} />
      <PageInfoPortal>
        <TermsLine ids={['major-basic', 'major-required', 'major-elective', 'free-elective', 'selective-liberal']} />
      </PageInfoPortal>
      {vm.bothRequired && (
        <p className="mb-2 text-caption font-bold text-ink" data-both-required>
          {vm.bothRequired}
        </p>
      )}
      <h2 className="mb-2 mt-8 text-section text-deep">{q.areasTitle}</h2>
      {/* AL-5: 총학점 줄은 위에 넓게, 두 트랙은 같은 높이로 나란히(휴대폰은 한 줄로 차례대로) */}
      <div className="grid gap-4 lg:grid-cols-2" data-req-grid>
        <Card className="lg:col-span-2">
          <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 text-body font-bold lg:grid-cols-[auto_1fr_auto]">
            <span>{q.total}</span>
            <span className="tabular-nums text-deep lg:order-last" data-total>
              {r.total.earned} / {r.total.required}
            </span>
            <div className="col-span-2 font-normal lg:col-span-1">
              <BasisBar graded={g.total.earned} counted={r.total.earned} max={r.total.required} label={q.total} />
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1">
            <p className="flex flex-wrap items-center gap-2 text-caption tabular-nums text-muted" data-tour="req-remaining" data-guide="req-remaining">
              {q.remaining(r.remaining.credits, r.remaining.majorCredits)}
              <Why view={why.remaining} />
            </p>
            <p className="flex flex-wrap items-center gap-2 text-caption text-muted">
              {vm.when}
              <Why view={why.graduation} />
            </p>
          </div>
          {/* 졸업 카드의 다른 방법(AF-5): 학기 한도 · 계절학기 n학점이면 졸업이 몇 학기 당겨지는지 · 트랙마다 다른 이수구분. 접어 둔다(AL-3: 첫 화면 글을 줄임) */}
          <Details className="mt-1" data-grad-more-ways>
            <p className="flex flex-wrap items-center gap-2">
              {why.termCap.result}
              <Why view={why.termCap} />
            </p>
            <SeasonalPullLine baseTerm={nav.path.graduation.term} />
            {diffs.slice(0, 2).map((d) => (
              <p key={d.code}>
                {eun(courseName(d.code))} {d.bName}에서는 {d.inB}, {d.aName}에서는 {ieyo(d.inA)}.
              </p>
            ))}
          </Details>
        </Card>
        {vm.slots.map((slot, i) => (
          <Card key={slot.label} hue={slot.hue} className={vm.slots.length === 1 ? 'lg:col-span-2' : 'h-full'}>
            <p className="flex justify-between gap-2 text-body font-bold">
              {/* 이수 현황판의 같은 트랙 카드 제목에서 이어져 들어온다(D-013 L-2) */}
              <Morph name={`unit-${r.slots[i].role}:${r.slots[i].unitId}`}>
                <span>
                  <span className={CATEGORY[slot.hue].text}>{slot.label}</span> {slot.unitName}
                </span>
              </Morph>
              <span className="flex flex-none items-center gap-1 tabular-nums text-deep">
                {slot.earned} / {slot.required}
                <Why view={why.slots[i] ?? null} />
              </span>
            </p>
            <div className="mt-2">
              <BasisBar graded={g.slots[i]?.earned ?? slot.earned} counted={slot.earned} max={slot.required} label={`${slot.label} ${slot.unitName}`} hue={slot.hue} />
            </div>
            <Cells cells={slot.cells} />
            {(() => {
              // 이번 학기에 듣는 필수 과목(Y-1). 남은 필수는 맨 위 "졸업까지 할 일"이 말한다(AL-3)
              const chips = requiredChips(g.slots[i]?.missingRequired ?? [], r.slots[i].missingRequired, basis.enrolledCodes);
              return (
                chips.enrolled.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-2" data-required-chips>
                    {chips.enrolled.map((code) => (
                      <span key={code} className="inline-flex min-h-[32px] items-center gap-1 rounded-chip bg-info-bg px-2 text-chip font-semibold text-info" data-enrolled-chip>
                        <Icon name="calendar" size={16} />
                        {courseName(code)}
                        <span className="font-normal">{rb.enrolledChip}</span>
                      </span>
                    ))}
                  </div>
                )
              );
            })()}
          </Card>
        ))}
      </div>
      {/* AF-2(휴대폰): 요건마다 한 줄 + 막대(채운 정도). PC는 세 칸(졸업시험은 AL-3부터 "졸업까지 할 일") */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2" data-small-reqs>
        <div className="relative">
          <Stat label={q.small.extracurricular} value={ko.progress(vm.extracurricular.earned, vm.extracurricular.target)} onClick={() => go('activities')}>
            <MobileBar ratio={barRatio(vm.extracurricular.earned, vm.extracurricular.target)} />
          </Stat>
          <span className="absolute right-10 top-2">
            <Why view={why.extracurricular} />
          </span>
        </div>
        <Stat label={q.small.gpa} value={vm.gpa.text} done={vm.gpa.ok === true} />
        {/* 다 채운 교양은 위 "교양 세부 요건"이 이미 말한다(AL-3) */}
        {!vm.liberalCredits.done && (
          <Stat label={q.small.liberal} value={vm.liberalCredits.text}>
            <MobileBar ratio={vm.liberalBar} />
          </Stat>
        )}
      </div>
      <div id="status-detail" className="mt-8 scroll-mt-24" data-status-fold>
      <Section collapsible defaultOpen={detailOpen} title={q.detailTitle} summary={q.detailHint}>
      {added === null && kmoocList}
      {/* D-044: 교양과 다른 곳 학점은 나란히(휴대폰은 한 줄) */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2" data-req-more>
      {vm.liberal && (
        <Card>
          <SectionTitle
            right={
              <span className="flex flex-wrap items-center gap-1">
                <Tag tone={vm.liberal.done ? 'success' : 'warn'}>{vm.liberal.done ? q.liberalAllDone : vm.liberal.summary}</Tag>
                {!isRetired('liberal-bingo') && (
                  <Chip tone="action" onClick={() => go('liberal-bingo')}>
                    {ko.bingo.open}
                    <Icon name="chevron-right" size={16} />
                  </Chip>
                )}
              </span>
            }
          >
            {ko.liberal.title}
          </SectionTitle>
          {/* AC-3: 결론은 제목 옆 칩("선택필수교양 2 / 3개 영역") 하나. 묶음·영역별 과목은 "자세히" 안 */}
          <Details className="mt-1" data-liberal-detail>
          <p className="mt-1 text-caption text-muted">
            {vm.liberal.basis} · {vm.liberal.credits}
          </p>
          <SourceChipRow chips={sourceChips(r).filter((c) => c.where === 'liberal').map((c) => c.text)} />
          {vm.liberal.notes.map((n) => (
            <p key={n} className="text-caption text-muted">
              {n}
            </p>
          ))}
          <p className="mt-3 text-caption font-bold text-muted">{ko.liberal.groupsTitle}</p>
          <ul className="mt-1 grid gap-1">
            {vm.liberal.groups.map((g) => (
              <li key={g.label} className="flex flex-wrap items-center gap-2 text-body">
                <Tag tone={g.done ? 'success' : 'warn'} icon={g.done ? 'check' : undefined}>
                  {g.status}
                </Tag>
                <span className="font-bold">{g.label}</span>
                {g.taken && <span className="text-caption text-muted">{g.taken}</span>}
                {!g.done && <span className="text-caption text-muted">{g.options.length > 0 ? ko.liberal.canTake(g.options) : ko.liberal.noOption}</span>}
              </li>
            ))}
          </ul>
          {vm.liberal.areas.length > 0 && (
            <>
              <p className="mt-4 flex flex-wrap items-center gap-2 text-caption font-bold text-muted">
                <Term id="selective-liberal">{vm.liberal.areasTitle}</Term>
                <Why view={why.liberalAreas} />
              </p>
              {vm.liberal.areaCredits && (
                <div className="mt-1">
                  <Bar value={vm.liberal.areaCredits.earned} max={vm.liberal.areaCredits.required} label={vm.liberal.areasTitle} />
                </div>
              )}
              <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {vm.liberal.areas.map((a) => (
                  <li key={a.name} className="rounded-card border border-line p-2">
                    <p className="flex items-center justify-between gap-2 text-body font-bold">
                      {/* U-2: 영역 색은 왼쪽 띠 대신 이름 앞 작은 점 */}
                      <span className="flex items-center gap-2">
                        {liberalAreaClass(a.name) && <Dot className={liberalAreaClass(a.name)!.dot} />}
                        {a.label}
                      </span>
                      <Tag tone={a.done ? 'success' : 'gray'} icon={a.done ? 'check' : undefined}>
                        {ko.liberal.areaEarned(a.earned)}
                      </Tag>
                    </p>
                    {a.courses.length > 0 && <p className="mt-1 text-caption text-muted">{ko.liberal.areaCourses(a.courses)}</p>}
                    {a.suggestion && <p className="mt-1 text-caption text-muted">{a.suggestion}</p>}
                  </li>
                ))}
              </ul>
            </>
          )}
          {vm.liberal.free && <p className="mt-3 text-caption text-muted">{vm.liberal.free}</p>}
          {vm.liberal.todo && (
            <div className="mt-1">
              <p>{vm.liberal.todo}</p>
              {vm.liberalCredits.enoughButDetailLeft && <p>{ko.liberal.creditsOk}</p>}
            </div>
          )}
          </Details>
        </Card>
      )}
      <SourceSummary chips={sourceChips(r)} />
      </div>
      {/* 졸업시험·논문은 "졸업까지 할 일"에 있다(AL-3). 트랙 진입 조건만 남긴다 */}
      {r.slots.some((s) => s.entryConditions.length > 0) && (
        <Details className="mt-2">
          <p>{q.manualChecks([...new Set(r.slots.flatMap((s) => s.entryConditions))])}</p>
        </Details>
      )}
      {/* 다른 방법: 계절학기 한눈에(AF-5) */}
      <SeasonalCard baseTerm={nav.path.graduation.term} className="mt-4" />
      {children && <div className="mt-8">{children}</div>}
      </Section>
      </div>
      <Basis>{ko.statusScreen.basisNote}</Basis>
    </div>
  );
}

export function Activities() {
  const vm = useActivities();
  const x = ko.extracurricular;
  // D-016 P-5: 결론(남은 점수 하나) → 포인트 6칸(접힘) → 지금 모집 중(3개) → 맞춤 추천 → 나머지 접힌 묶음.
  // 용어 줄·모집 기준일 배지·목록 기준은 화면 머리 ⓘ → 기준·출처 시트. 알림·확인할 점 줄은 알림함(상단 종)에만
  return (
    <div>
      <PageHeader title={x.screenTitle} />
      <PageInfoPortal>
        <TermsLine ids={['points', 'points-carry', 'points-expire', 'talent']} />
      </PageInfoPortal>
      <PageGrid>
        {/* AF-2(휴대폰): 남은 점수 하나를 크게(면을 넓게, 가운데) */}
        <section aria-label={x.leadTag} className={`rounded-card p-4 ${vm.doneLine ? 'lg:px-6' : 'max-md:py-12 max-md:text-center lg:p-6'} ${SURFACE[1]}`} data-main-content data-guide="act-points">
          {vm.doneLine ? (
            // AL-5: 다 채운 학생에게는 "0점 남음" 대신 한 줄
            <p className="flex items-center gap-2 text-section font-bold tabular-nums text-deep" data-points-done>
              <Icon name="check" size={20} className="flex-none text-success" />
              {vm.doneLine}
            </p>
          ) : (
            <SummaryNumber label={x.remainingLabel} value={vm.remaining} unit={x.pointUnit} />
          )}
          {vm.pendingCarry && <p className="mt-1 text-caption text-muted">{vm.pendingCarry}</p>}
        </section>
        <PointSummaryCard planLost={vm.plan.lost} said={!!vm.doneLine} />
        {/* AN-4: 공지 탭을 내리고 학교 게시판으로 바로 보낸다 */}
        <p className="flex flex-wrap items-center gap-x-4 text-caption text-muted" data-school-boards>
          {ko.boards.label}
          {ko.boards.links.map((b) => (
            <a key={b.url} href={b.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-1 font-bold text-ink underline-offset-4 hover:underline">
              {b.name}
              <Icon name="external" size={16} />
            </a>
          ))}
        </p>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Recruiting />
          <Recommendations vm={vm} />
          <MobileFold contents always data-act-fold="pointPlan" title={ko.fold.pointPlan}>
          <OperatedLogCard />
          <PointPlan vm={vm} />
          <OptimizeCard />
          </MobileFold>
          <MobileFold contents always data-act-fold="certs" title={ko.fold.certs}>
          <Certifications />
          <CertScheduleCard />
          </MobileFold>
          <MobileFold contents always data-act-fold="competency" title={ko.fold.competency} summary={vm.weakNote ?? undefined}>
          <CompetencyPairsCard ex={vm.competencies} weakNote={vm.weakNote} exDetails={[x.competencySub, x.competencyIndex]} />
          <Talent />
          </MobileFold>
          <MobileFold contents always data-act-fold="outside" title={ko.fold.outside}>
          <OutsideActivities />
          </MobileFold>
        </div>
      </PageGrid>
      <Basis>{[vm.notes[1], ko.statusScreen.basisNote].filter(Boolean).join(' · ')}</Basis>
    </div>
  );
}

export function TodoDetail() {
  const { student, assessment, go } = useStatus();
  const req = requiredForNextTerm(student, assessment);
  const gaps = requiredGaps(assessment);
  const t = ko.todoScreen;
  const { cycle, today, allTodos: hubTodos } = useHub();
  const allTodos = useWithLinkedTodo(hubTodos, today);
  return (
    <div className="lg:max-w-[640px]">
      <PageTitle title={t.title(req.length)} />
      <SoonDeadlines className="mb-4" />
      {/* AM-3: 홈은 앞 세 줄만 보인다. 나머지 할 일까지 모두 여기에 */}
      <Card className="mb-4">
        <SectionTitle className="mb-2">{ko.hub.todoList}</SectionTitle>
        <ul data-todo-list>
          {allTodos.map((x) => (
            <ListRow as="li" key={x.id} title={x.title} sub={x.reason} value={x.when ?? undefined} onClick={() => go(x.to)} />
          ))}
        </ul>
      </Card>
      {/* 학기 사이클 체크리스트(M-2): 홈 "이번 학기" 칸과 같은 체크 */}
      <Card className="mb-4" guide="todo-check">
        <SectionTitle className="mb-2">{ko.hub.termTitle}</SectionTitle>
        <CycleChecklist cycle={cycle} />
      </Card>
      {/* 휴대폰 캘린더에 넣기(V-3): 미리 알림이 든 캘린더 파일은 할 일 › 학사일정 탭에서 만든다 */}
      <Card className="mb-4">
        <ListRow icon="calendar" title={ko.calendar.phoneTitle} sub={ko.calendar.phoneSub} onClick={() => go('calendar')} />
      </Card>
      <Note title={t.whyTitle} tone="info">
        {t.why}
        {gaps.length > 0 && <span className="mt-1 block font-semibold">{t.gaps(gaps)}</span>}
      </Note>
      {req.length === 0 && (
        <div className="mt-4">
          <EmptyState art={ILLUSTRATION_SLOT.todoEmpty} guide={<GuideLink chapter="activities" />} title={t.emptyTitle} text={t.emptyText} />
        </div>
      )}
      <div className="mt-4 space-y-2">
        {req.map((c) => (
          <Card key={c.code}>
            <p className="text-section text-ink">{courseName(c.code)}</p>
            <p className="text-caption text-muted">
              {c.slotLabel} {c.category} · 3학점 · {offeredText(c.code)}
            </p>
            {c.followers > 0 && (
              <p className="mt-2">
                <Tag>{t.followers(c.followers)}</Tag>
              </p>
            )}
          </Card>
        ))}
      </div>
      <div className="mt-4">
        <Button
          full
          onClick={() => go('roadmap')}
        >
          {t.add}
        </Button>
      </div>
      <p className="mt-2 text-center text-caption text-muted">{t.cap}</p>
      <Basis />
    </div>
  );
}

/** embedded: 상담 › 물어볼 곳 안 검색(AK-1). 화면 제목·기준 시트 줄을 그리지 않는다 */
const sumOf = (min: Partial<Record<string, number>> | undefined) => Object.values(min ?? {}).reduce<number>((n, x) => n + (x ?? 0), 0);

export function Questions({ embedded = false }: { embedded?: boolean } = {}) {
  const { student, representative, assessment, go, isDept, todos, studentId } = useStatus();
  // 남은 학점은 홈·졸업요건과 같은 기준(이번 학기 포함, 결정 42)
  const r = useMemo(() => basisAssessment(student, representative, cur).assessment.report, [student, representative]);
  const trackChange = !isDept && r.slots[1] ? checkChangeWith(student, representative, plannedRequest(student) ?? { type: 'slot', role: 'secondary', unit: [student.slots.primary, student.slots.secondary].includes('track-bigdata') ? 'track-econ-fin' : 'track-bigdata' }, cur) : null;
  const req = studentId === 'lee' ? [] : requiredForNextTerm(student, assessment);
  const qs: MyAnswer[] = [
    { id: 'remaining', q: '졸업하려면 뭐가 남았나요?', a: `${r.remaining.credits}학점, 비교과 ${r.extracurricular.remaining}점`, to: 'requirements' },
    {
      id: 'track-change-later',
      q: isDept ? '전공을 바꾸면 어떻게 되나요?' : '트랙 바꾸면 졸업이 늦어지나요?',
      a: trackChange?.graduation ? `${trackChange.toUnit.name}이면 ${trackChange.graduation.label} 졸업` : '바꿀 전공을 고르면 조건과 졸업 시기를 알려 드려요',
      to: 'change',
    },
    { id: 'track-change-how', q: '트랙 바꾸려면 어떤 조건이 필요해요?', a: '재학 학기, 신청 시기, 인정 학점을 한 화면에', to: 'change' },
    req.length > 0
      ? { id: 'next-term', q: '다음 학기엔 뭘 들어야 하나요?', a: `${req.slice(0, 3).map((c) => courseName(c.code)).join(', ')}${req.length > 3 ? ' 등' : ''} 가운데에서`, to: 'todo' }
      : { id: 'next-term', q: '1학년인데 뭘 먼저 해야 하나요?', a: todos[0].title, to: todos[0].to },
    { id: 'alumni', q: '나랑 같은 조합 선배는 어떻게 했어요?', a: '졸업 동문·학과 추천 로드맵을 가져올 수 있어요', to: 'shared' },
    { id: 'minor-md', q: '부전공이나 MD도 할 수 있나요?', a: ko.qa.minorMd(sumOf(cur.additions.minor?.min), cur.additions.md?.credits ?? 0), to: isDept ? 'design' : 'change' },
    { id: 'rules-changed', q: '내 학번 졸업요건이 바뀌었나요?', a: `${r.admissionYear}학번 기준 그대로예요`, to: 'requirements' },
    { id: 'extracurricular', q: '비교과는 얼마나 남았죠?', a: `${r.extracurricular.remaining}점, 한 학기에 ${r.extracurricular.perTermCap}점까지 인정(넘는 포인트는 ${r.extracurricular.carryOverCap}점까지 다음 학기로)`, to: 'activities' },
  ];
  return (
    <div className="lg:max-w-[720px]">
      {!embedded && <PageTitle title={ko.qa.title} sub={ko.qa.sub} />}
      <QaSearch answers={qs} />
      <SectionTitle className="mb-2">{ko.qa.listTitle}</SectionTitle>
      <div className="space-y-2">
        {qs.map((x) => (
          <Row key={x.q} title={x.q} sub={<span className="font-bold tabular-nums text-blue">{x.a}</span>} onClick={() => go(x.to)} />
        ))}
      </div>
      {!embedded && <Basis />}
    </div>
  );
}
