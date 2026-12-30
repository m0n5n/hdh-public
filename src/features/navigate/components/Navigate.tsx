'use client';

// 졸업 내비게이션(/navigate), 이수 현황 위의 "졸업 내비" 띠, 로드맵 편집의 "경로 다시 계산" 한 줄.
// 계산은 lib/roadmap/critical-path.ts, 문장은 ../viewModel.ts. 이 파일은 그리기만 한다.
import { useId, useMemo, useState } from 'react';
import { ko } from '@/content/ko';
import { cur } from '@/features/demo/data';
import { useApp, useBasisView } from '@/features/demo/state';
import { useAsk } from '@/features/consult/useConsult';
import { calendarLabel, calendarOf, criticalPath, earliestTermFor, withCombination, withCourse, type CriticalPath, type GraduationCalendar, type Roadmap } from '@/lib/roadmap';
import type { Student } from '@/lib/curriculum/schema';
import { Button, Collapse, Tag } from '@/components/ui';
import { PageGrid, PageHeader, Section } from '@/components/page';
import { PageInfoPortal } from '@/components/pageInfo';
import { Icon } from '@/components/icons';
import { Morph } from '@/components/depth';
import { buildNavViewModel, recalcText, type NavViewModel } from '../viewModel';
import { creditFillPlan, graduationOutlook } from '@/lib/change';
import { seasonalFillTweaks } from '@/lib/compare';
import { inProgressOf } from '@/lib/roadmap';
import { buildFillViewModel } from '@/features/creditSources/viewModel';
import { FillCard } from '@/features/creditSources/components/CreditSources';
import { AutoPlanLink } from '@/features/roadmap/components/AutoPlanLink';

const n = ko.nav;

function useNav(roadmap: Roadmap, student: Student) {
  return useMemo(() => {
    const nav = criticalPath(student, roadmap, cur);
    return { nav, vm: buildNavViewModel(nav, student, roadmap, cur) };
  }, [student, roadmap]);
}

/**
 * 로드맵 편집 화면의 "경로 다시 계산" 한 줄. 과목을 옮기거나 빼면 지도 앱처럼 예상 졸업이 바로 바뀐다.
 * 바뀐 값만 깜빡인다(hdh-blink, 움직임 줄이기면 멈춘다).
 */
export function RouteRecalc({ roadmap }: { roadmap: Roadmap }) {
  const { student, go } = useApp();
  const { nav } = useNav(roadmap, student);
  const key = `${nav.graduation.degree.year}-${nav.graduation.degree.month}`;
  // 이전 그리기의 값을 기억한다(React 문서의 "이전 렌더의 정보 저장" 방식)
  const [seen, setSeen] = useState<{ key: string; now: GraduationCalendar; before: GraduationCalendar | null }>({ key, now: nav.graduation, before: null });
  if (seen.key !== key) setSeen({ key, now: nav.graduation, before: seen.now });
  const r = recalcText(seen.before, nav.graduation);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-box border border-line bg-tint2 px-4 py-2" role="status" aria-live="polite">
      <Icon name="roadmap" size={16} className="text-blue" />
      <span key={key} className={`text-caption font-bold text-deep ${r.changed ? 'hdh-blink' : ''}`}>
        {r.text}
      </span>
      {nav.delayTerms > 0 && <Tag tone="danger" icon="alert">{n.bandLate(nav.delayTerms)}</Tag>}
      <span className="ml-auto" />
      <Button size="sm" kind="ghost" onClick={() => go('navigate')}>
        {n.bandOpen}
      </Button>
    </div>
  );
}

const COL_W = 168;
const ROW_H = 72;
const CELL_W = 144;
const CELL_H = 52;

/** 학기 타임라인: 칸마다 학기, 과목 상자를 들을 학기에 놓고 선수과목을 화살표로 잇는다 */
function Timeline({ vm }: { vm: NavViewModel }) {
  const t = vm.timeline;
  const width = t.columns.length * COL_W;
  const height = 40 + t.rows * ROW_H;
  const pos = (id: string) => t.cells.find((c) => c.id === id);
  return (
    <div className="overflow-x-auto rounded-box bg-band" tabIndex={0} aria-label={n.timelineTitle}>
      <div className="relative" style={{ width, height }}>
        {t.columns.map((c, i) => (
          <div key={c.term} className={`absolute top-0 h-full border-r border-line-soft ${c.semester === 1 ? 'bg-page' : ''}`} style={{ left: i * COL_W, width: COL_W }}>
            <p className="px-2 pt-2 text-caption font-bold text-muted">{c.label}</p>
          </div>
        ))}
        <svg className="pointer-events-none absolute inset-0 text-blue" width={width} height={height} aria-hidden>
          <defs>
            <marker id="nav-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill="currentColor" />
            </marker>
          </defs>
          {t.edges.map((e) => {
            const a = pos(e.from);
            const b = pos(e.to);
            if (!a || !b) return null;
            const x1 = a.col * COL_W + 12 + CELL_W;
            const y1 = 40 + a.row * ROW_H + CELL_H / 2;
            const x2 = b.col * COL_W + 12;
            const y2 = 40 + b.row * ROW_H + CELL_H / 2;
            return <path key={`${e.from}-${e.to}`} d={`M${x1} ${y1} C${x1 + 24} ${y1}, ${x2 - 24} ${y2}, ${x2} ${y2}`} fill="none" stroke="currentColor" strokeWidth={2} strokeDasharray={e.kind === 'recommended' ? '4 4' : undefined} markerEnd="url(#nav-arrow)" />;
          })}
        </svg>
        {t.cells.map((c) => (
          <div
            key={c.id}
            className={`absolute flex items-center gap-1 rounded-box border px-2 text-caption font-semibold ${c.emphasize ? 'border-danger-line bg-danger-bg text-danger' : 'border-line bg-card text-ink'} ${c.planned ? '' : 'border-dashed'}`}
            style={{ left: c.col * COL_W + 12, top: 40 + c.row * ROW_H, width: CELL_W, height: CELL_H }}
          >
            {c.emphasize && <Icon name="alert" size={16} className="flex-none" />}
            <span className="line-clamp-2">{c.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * 꼭 제때 들어야 하는 과목 목록(놓치면 늦어지는 순서). 졸업 내비 화면과 졸업요건 맨 아래 접힌 칸(AO-2)이 함께 쓴다.
 * 줄을 누르면 그 과목의 개설·여유·선수과목과 "로드맵에 넣기"를 펼친다(D-016 P-5). 처음 3개 + "더 보기"(K-5)
 */
export function NavCourseList({ nav, vm }: { /** 부르는 화면이 이미 계산한 값(두 번 세지 않게) */ nav: CriticalPath; vm: NavViewModel }) {
  const { student, representative, updateRoadmap, showToast, log } = useApp();
  const ask = useAsk();
  const s = withCombination(student, representative);
  const termName = (t: number) => n.termText(calendarLabel(calendarOf(s, t)));
  const add = (id: string) => {
    const node = nav.nodes.find((x) => x.id === id);
    if (!node) return;
    // 계획한 학기가 늦으면 그 계획을 빼고 가장 이른 학기에 다시 넣는다
    const base: Roadmap = node.late && node.planned !== null ? { ...representative, terms: representative.terms.map((t) => (t.term === node.planned ? { ...t, items: t.items.filter((i) => !(i.kind === 'course' && i.code === node.code)) } : t)) } : representative;
    const place = earliestTermFor(student, base, node.code, cur);
    if (!place.ok) {
      showToast(place.reason === 'planned' ? n.alreadyPlanned(termName(place.term)) : n.cannotAdd);
      return;
    }
    updateRoadmap(representative.id, () => withCourse(base, place.term, node.code, node.area));
    log('nav_add', { code: node.code });
    showToast(n.added(cur.catalog.get(node.code)?.name ?? node.code, termName(place.term)));
  };
  // 휴대폰(K-5): 과목 목록은 처음 3개 + "더 보기". 줄을 누르면 그 과목의 개설·여유·선수과목과 "로드맵에 넣기"를 펼친다(D-016 P-5)
  const [allRows, setAllRows] = useState(false);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const rows = allRows ? vm.rows : vm.rows.slice(0, 3);
  // 과목 id에 빈칸이 들 수 있어(교양 영역 이름) 펼침 칸 id는 순번으로 만든다(aria-controls가 한 id만 가리키게)
  const panelBase = useId();
  return (
    <>
      {vm.rows.length === 0 && <p className="text-caption text-muted">{n.empty}</p>}
      <ul>
        {rows.map((row, i) => {
          const open = openRow === row.id;
          const panel = `${panelBase}-row-${i}`;
          return (
            <li key={row.id} data-list-row className="border-b border-line-soft last:border-b-0">
              <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => setOpenRow(open ? null : row.id)} className="hdh-press flex min-h-[44px] w-full items-center gap-2 rounded-box px-2 py-2 text-left">
                <Icon name={row.emphasize ? 'alert' : 'calendar'} size={20} className={`flex-none ${row.emphasize ? 'text-danger' : 'text-deep'}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold text-ink" data-course-name>
                    {row.name}
                  </span>
                  <span className={`block truncate text-caption ${row.emphasize ? 'font-semibold text-danger' : 'text-muted'}`}>{row.chips[0]?.text ?? row.slackText}</span>
                </span>
                <Icon name="chevron-down" size={20} className={`flex-none text-blue ${open ? 'rotate-180' : ''}`} />
              </button>
              <Collapse open={open} id={panel}>
                <div className="space-y-1 px-2 pb-4 pl-10 text-caption text-muted">
                  <p className="text-ink">
                    {row.sourceText} · {row.credits}학점
                  </p>
                  {row.chips.slice(1).map((c) => (
                    <p key={c.kind}>{c.text}</p>
                  ))}
                  <p className="text-ink">
                    {row.offeredText} · {row.windowText}
                  </p>
                  <p>
                    {row.plannedText} · {row.slackText}
                  </p>
                  {row.requiresText && <p>{row.requiresText}</p>}
                  {row.recommendedText && <p>{row.recommendedText}</p>}
                  {(row.emphasize || row.canAdd) && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {row.canAdd && (
                        <Button size="sm" icon="plus" onClick={() => add(row.id)}>
                          {n.add}
                        </Button>
                      )}
                      <Button size="sm" kind="secondary" icon="question" onClick={() => ask('course-plan')}>
                        {n.ask}
                      </Button>
                    </div>
                  )}
                </div>
              </Collapse>
            </li>
          );
        })}
        {vm.rows.length > 3 && !allRows && (
          <li data-list-row>
            <button type="button" onClick={() => setAllRows(true)} className="hdh-press flex min-h-[44px] w-full items-center gap-2 rounded-box px-2 text-left text-caption font-bold text-blue">
              {ko.board.showMore(vm.rows.length - 3)}
              <Icon name="chevron-down" size={16} />
            </button>
          </li>
        )}
      </ul>
    </>
  );
}

export function Navigate() {
  const { student, representative } = useApp();
  const { nav, vm } = useNav(representative, student);
  const basisView = useBasisView();
  const ask = useAsk();
  // 학점 채우는 방법: 이번 학기 수강 중인 과목을 마쳤다고 보고 정규 학기 기본 한도로 모자라는지 센다(lib/change/fill.ts)
  const fillPlan = useMemo(() => {
    try {
      const outlook = graduationOutlook(student, cur, { inProgress: inProgressOf(student, representative) });
      const plan = creditFillPlan(outlook, student);
      return { vm: buildFillViewModel(plan), tweaks: plan.needed ? seasonalFillTweaks(outlook, plan.gap) : [] };
    } catch {
      return null;
    }
  }, [student, representative]);
  const fill = fillPlan?.vm ?? null;
  return (
    <div>
      <PageHeader title={n.title} crumb={n.crumb} />
      {/* 근거·각주(D-016 P-5): 기준 학기·가장 늦은 학기 설명·학위 수여 안내·계산 기준은 화면 머리 ⓘ → 기준·출처 시트 */}
      <PageInfoPortal>
        <div className="space-y-2" data-nav-basis>
          <p>{basisView.navText}</p>
          {vm.lead.detail && <p>{vm.lead.detail}</p>}
          <p>
            <a href={vm.degreeNote.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-1 font-semibold text-blue underline underline-offset-2">
              {vm.degreeNote.text}
              <Icon name="external" size={16} />
              <span className="sr-only">{ko.ui.newWindow}</span>
            </a>
          </p>
          <p>{vm.basis}</p>
        </div>
      </PageInfoPortal>
      <PageGrid>
        {/* 결론 카드(D-013 L-2): 이수 현황·홈의 졸업 내비에서 이어져 들어온다 */}
        <Morph name="nav-hero">
          {/* U-2: 결론은 다른 화면의 결론 줄(Lead)과 같은 옅은 회색 면. 목표 학기는 제목 위 라벨 대신 결론 아래 한 줄(주의면 칩) */}
          <section className="rounded-card bg-band p-4 lg:p-6" data-main-content>
            <p className="measure text-section text-deep">{vm.lead.text}</p>
            <div className="mt-2">
              {vm.lead.tone === 'warn' ? (
                <Tag tone="warn" icon="alert">
                  {vm.targetText}
                </Tag>
              ) : (
                <p className="text-caption font-semibold text-muted">{vm.targetText}</p>
              )}
            </div>
            <AutoPlanLink className="mt-2" />
          </section>
        </Morph>

        <Section title={n.listTitle}>
          <NavCourseList nav={nav} vm={vm} />
        </Section>

        {/* 자세히(접힘) 하나: 학기 부담·학점 채우는 방법(학기초과 등록금 경고 포함) → 학기 타임라인 */}
        <Section collapsible title={n.moreTitle}>
            <div className="space-y-4">
              <p className="text-body font-bold text-ink">{ko.fold.navLoad}</p>
              {vm.overtime && (
                <p className="flex items-start gap-2 text-caption text-warn">
                  <Icon name="alert" size={16} className="mt-1 flex-none" />
                  <a href={vm.overtime.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                    {vm.overtime.text}
                  </a>
                </p>
              )}
              {vm.load && (
                <div>
                  <p className="text-body font-bold text-ink">{n.loadTitle}</p>
                  <p className="mt-1 text-body text-ink">{vm.load.text}</p>
                  <p className={`mt-1 flex items-center gap-1 text-caption font-semibold ${vm.load.tone === 'ok' ? 'text-success' : 'text-warn'}`}>
                    <Icon name={vm.load.tone === 'ok' ? 'check' : 'alert'} size={16} />
                    {vm.load.status}
                  </p>
                </div>
              )}
              {fill && (
                <div>
                  <FillCard vm={fill} />
                  {fillPlan && fillPlan.tweaks.length > 0 && (
                    <div className="mt-2">
                    </div>
                  )}
                </div>
              )}
              <Button kind="secondary" size="sm" icon="question" onClick={() => ask('graduation')}>
                {n.ask}
              </Button>
              <div className="border-t border-line-soft pt-4">
                <p className="text-body font-bold text-ink">{ko.fold.navTimeline}</p>
                <p className="mb-2 text-caption text-muted">{n.timelineSub}</p>
                {vm.timeline.cells.length > 0 ? <Timeline vm={vm} /> : <p className="text-caption text-muted">{n.empty}</p>}
              </div>
            </div>
          </Section>
      </PageGrid>
    </div>
  );
}
