'use client';

// 진로 로드맵: 내 로드맵 목록(여러 개, 대표 1개)과 편집 화면(진로 목표 패키지는 features/career)
// 점검·달성률·초안은 모두 계산 모듈(src/lib/roadmap)이 한다. 이 파일은 그리기와 편집만 한다.
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { areaHues, buildRoadmapViewModel, capCreditsOf, courseOptionHints, dropHints, problemText, shortKind } from '@/features/roadmap/viewModel';
import { motionMs, useAfterFirstPaint, useEnterClass } from '@/components/motion';
import { KIND_DOT, NEUTRAL_DOT, creditDotClass, liberalAreaClass } from '@/components/palette';
import { areaName } from '@/features/names';
import { BundleError, selectBundle } from '@/lib/curriculum/load';
import type { Area } from '@/lib/curriculum/schema';
import { applyChange, imagineLimits, termLabel, type Change } from '@/lib/engine';
import { MAX_ROADMAPS, autoPlanActivities, checkRoadmap, cleanTitle, courseOptions, criticalPath, draftPlan, earliestTermFor, isExtraTerm, pickerOrder, roadmapProgress, seasonAfter, semesterOf, type PlanItem, type PlanTerm, type Roadmap } from '@/lib/roadmap';
import { courseLabel } from '@/features/names';
import { JOB_OF, comboText, courseCredits, courseName, cur, directory, thisSemester, passedCodes, todayIso, unitName } from '@/features/demo/data';
import { GraduationCheckNote, UnitPicker, UnsupportedUnits } from '@/features/units/components/UnitPicker';
import { graduationCheckNote } from '@/features/units/viewModel';
import { pathOf, useApp } from '@/features/demo/appContext';
import { useRouter } from 'next/navigation';
import { ko } from '@/content/ko';
import { RiskPanel } from '@/features/consult/components/RiskPanel';
import { useRecommended } from '@/features/consult/components/ConsultTodos';
import { usePrepare } from '@/features/consult/useConsult';
import { haptic } from '@/components/haptics';
import { Button, CHIP_FACE, Card, Chip, CreditKindTag, Em, FIELD, Gauge, KIND_TEXT, Lead, Mark, PageTitle, STATUS_TEXT, SectionTitle, Select, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { Sheet, useSheetState } from '@/components/sheet';
import { BoardMini } from '@/features/status/components/Board';
import { PageGrid, PageHeader } from '@/components/page';
import { Basis } from '@/features/demo/Basis';
import { RoadmapTools } from './RoadmapTools';
import { CheckPanelBody, CheckPanelRail, type CheckPanelActions } from './CheckPanel';
import { ColorLegendBody } from './ColorLegend';
import { MoreMenu } from './RoadmapHead';
import { GoalHead } from './GoalHead';
import { ReviewPanel } from './ReviewPanel';
import { buildReviewView, reviewOf, type ReviewCard } from '@/features/roadmap/review';
import { AfterDraft } from './AfterDraft';
import { TermCheck, TermRecord } from './TermCheck';
import { buildTermCheck, termRecord } from '@/features/roadmap/termCheck';
import { MapStrip } from './MapStrip';
import { afterRows, mapDiff, simpleMap } from '@/features/roadmap/map';
import { RoadmapExport } from './ShareBar';
import { RoadmapPicker } from './RoadmapPicker';
import { takeNewRoadmapRequest } from '@/features/roadmap/onePageRequest';
import { RoadmapMap, type MapActions } from './RoadmapMap';
import { buildGoalHead } from '@/features/roadmap/goal';
import { buildRoadmapMap, type LaneId, type MapFix, type MapNotice } from '@/features/roadmap/map';
import { takeGoalSheetRequest } from '@/features/roadmap/goalRequest';
import { GoalPackage } from '@/features/career/components/Career';
import { usePackageData } from '@/features/career/usePackageData';
import { NO_GOAL, careerPackage, goalLinks, loadJobs, roadmapGoal } from '@/lib/career';
import { INFO_KINDS, alertsFor, loadCalendar } from '@/lib/calendar';
import { alertName, calendarProfile } from '@/features/calendar/viewModel';
import { loadCertCatalog } from '@/lib/certifications';
import { AutoPlanSection } from './AutoPlan';
import { KmoocPanel } from '@/features/creditSources/components/KmoocPanel';
import { SeasonalCard } from '@/features/creditSources/components/SeasonalCard';
import { seasonalSlotItem, seasonalSlotView } from '@/features/creditSources/seasonalView';
import { kmoocItemView } from '@/features/creditSources/kmoocView';
import { ItemRow, ItemSheetBody, TermTableHead, type ItemRowView, type ItemSheetView } from './RoadmapItem';
import { roadmapMenu, type KindFilter, type RoadmapMenuItem } from '@/features/roadmap/menu';
import { buildCheckPanel, itemPlaces, type RoadmapBasis } from '@/features/roadmap/checkPanel';
import { DROP_ATTR, PICK_ATTR, usePickUp, type Dropped } from './pickUp';
import { RouteRecalc } from '@/features/navigate/components/Navigate';
import { AddOverseas, OverseasPanel } from '@/features/overseas/components/Overseas';
import { overseasItemSub } from '@/features/overseas/viewModel';
import { newPracticumItem, overseasData, practicumRules, programOf } from '@/lib/roadmap';
import { StyleChips, StyleFilterBar, courseStyles } from '@/features/courseStyle/components/CourseStyle';
import { filterByStyle, type StyleSort } from '@/features/courseStyle/viewModel';
import { useStyleStore } from '@/features/courseStyle/store';
import type { StyleFilter } from '@/lib/curriculum/style';
import { SourceChipRow, TermBar, TermSourceMenu } from '@/features/creditSources/components/CreditSources';
import { imagineOfferings, sourceOfCode } from '@/lib/curriculum/credit-sources';
import { UndoIcons } from '@/features/demo/Undo';

const PROGRAM_LINKS: Record<string, string> = {
  마이크로디그리: 'https://www.hansung.ac.kr/hansung/6215/subview.do',
  현장실습: 'https://www.hansung.ac.kr/hansung/6157/subview.do',
  졸업종합시험: 'https://www.hansung.ac.kr/hansung/6234/subview.do',
};
/** 지도의 줄마다 "+"로 넣을 수 있는 항목 종류(그 줄에 맞는 후보만) */
const LANE_KINDS: Record<LaneId, readonly AddKind[]> = { course: ['course'], activity: ['activity', 'external'], program: ['program', 'overseas'], external: ['external'] };
type AddKind = 'course' | 'activity' | 'program' | 'external' | 'overseas';
const ALL_KINDS: readonly AddKind[] = ['course', 'activity', 'program', 'external', 'overseas'];
const calendarData = loadCalendar();
let certNameCache: string[] | null = null;
const certNames = (): string[] => (certNameCache ??= loadCertCatalog().certifications.map((c) => c.name));
const PRACTICUM_CHOICE = '현장실습 학기';
const PROGRAM_CHOICES = ['마이크로디그리 이수', '내가 그린 학기', PRACTICUM_CHOICE, '교환학생', '휴학', '졸업종합시험'];

/** 학기 칸의 경고 한 줄: 새로 생긴 경고만 한 번 옅게 깜빡인다(흔들지 않는다) */
function ProblemLine({ ready, children }: { ready: boolean; children: ReactNode }) {
  const blink = useEnterClass(ready, 'hdh-blink');
  return <li className={`flex items-start gap-1 text-caption font-semibold text-ink ${blink}`}>{children}</li>;
}

function itemLink(item: PlanItem): string | null {
  if (item.kind === 'program' || item.kind === 'external') return item.link ?? Object.entries(PROGRAM_LINKS).find(([k]) => item.name.includes(k))?.[1] ?? null;
  return null;
}

// ---------- 로드맵 목록 ----------
export function Roadmaps() {
  const { roadmaps, student, go, openRoadmap, setRepresentative, createRoadmap, copyRoadmap, deleteRoadmap, updateRoadmap, undo, canUndo, showToast, log } = useApp();
  const p = ko.roadmapPicker;
  const summaries = useMemo(() => pickerOrder(roadmaps).map((r) => ({ r, check: checkRoadmap(student, r, cur) })), [roadmaps, student]);
  const rep = roadmaps.find((r) => r.representative);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [removed, setRemoved] = useState<string | null>(null);
  const full = roadmaps.length >= MAX_ROADMAPS;
  // 고르기의 "새로 만들기"로 왔으면 새 로드맵 만들기 칸부터
  useEffect(() => {
    if (takeNewRoadmapRequest()) document.getElementById('new-roadmap')?.scrollIntoView({ block: 'start' });
  }, []);
  const saveTitle = () => {
    const title = editing ? cleanTitle(editing.text) : null;
    if (!editing || !title) return;
    updateRoadmap(editing.id, (r) => ({ ...r, title }));
    setEditing(null);
    showToast(p.renamed);
  };
  return (
    <div>
      <PageTitle title="내 진로 로드맵" sub={ko.roadmapTools.listSub} right={<Tag>{p.count(roadmaps.length, MAX_ROADMAPS)}</Tag>} />
      <Lead detail={ko.roadmapTools.listDetail}>
        대표 로드맵은 <Em>{rep?.title ?? '-'}</Em>이에요
      </Lead>
      {removed && canUndo && (
        <p role="status" data-roadmap-removed className="mb-4 flex min-h-[44px] flex-wrap items-center gap-x-4 rounded-box bg-tint2 px-4 text-body text-ink">
          <span className="min-w-0 flex-1">{p.removed(removed)}</span>
          <button
            type="button"
            onClick={() => {
              undo();
              setRemoved(null);
              showToast(ko.undo.undone);
            }}
            className="hdh-press inline-flex min-h-[44px] items-center gap-1 font-bold text-blue"
          >
            <Icon name="undo" size={16} /> {p.undo}
          </button>
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {summaries.map(({ r, check }) => (
          <Card key={r.id} strong={r.representative}>
            <div data-roadmap-card={r.id}>
              {editing?.id === r.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveTitle();
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input autoFocus aria-label={p.renameLabel} value={editing.text} maxLength={60} onChange={(e) => setEditing({ id: r.id, text: e.target.value })} className={`min-w-0 flex-1 ${FIELD}`} />
                  <Button size="sm" disabled={!cleanTitle(editing.text)} onClick={saveTitle}>
                    {p.save}
                  </Button>
                  <Button size="sm" kind="ghost" onClick={() => setEditing(null)}>
                    {p.cancel}
                  </Button>
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {r.representative && <Tag tone="strong" icon="star">대표</Tag>}
                  {r.origin.importedFrom && <Tag tone="gray">가져옴</Tag>}
                  <span className="text-section text-deep">{r.title}</span>
                </div>
              )}
              <p className="mt-1 text-caption text-muted">{comboText(r)}</p>
              <p className="mt-2 text-body">
                {check.combinationError ? (
                  <Mark tone="warn" icon="alert">{check.combinationError}</Mark>
                ) : (
                  <>
                    졸업 <b className="text-deep">{check.graduationLabel}</b>
                    <span className="ml-2 inline-flex align-middle">{check.complete ? <Mark tone="success" icon="check">요건 충족</Mark> : <Mark tone="warn" icon="alert">확인할 곳 {Math.max(1, check.problems.filter((x) => x.kind !== 'missed').length)}</Mark>}</span>
                  </>
                )}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  onClick={() => {
                    openRoadmap(r.id);
                    go('roadmap');
                  }}
                >
                  열기
                </Button>
                {!r.representative && (
                  <Button
                    kind="secondary"
                    onClick={() => {
                      setRepresentative(r.id);
                      showToast(p.representativeDone(r.title));
                    }}
                  >
                    대표로 정하기
                  </Button>
                )}
                <Button kind="ghost" onClick={() => setEditing({ id: r.id, text: r.title })}>
                  {p.rename}
                </Button>
                <Button
                  kind="ghost"
                  disabled={full}
                  onClick={() => {
                    if (copyRoadmap(r.id)) showToast(p.copied);
                  }}
                >
                  {p.copyShort}
                </Button>
                {roadmaps.length > 1 && (
                  <Button
                    kind="ghost"
                    onClick={() => {
                      deleteRoadmap(r.id);
                      setRemoved(r.title);
                    }}
                  >
                    {p.remove}
                  </Button>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>
      {roadmaps.length > 1 && <MineSideBySide />}
      <div id="new-roadmap" className="scroll-mt-24">
        <NewRoadmap
          onCreate={(combo, title) => {
            const r = createRoadmap(combo, title);
            if (r) {
              log('draft_create', { primary: r.slots.primary });
              showToast('규칙에 맞춘 초안으로 새 로드맵을 만들었어요');
              go('roadmap');
            }
          }}
        />
      </div>
      <RoadmapTools here="roadmaps" />
      <Basis />
    </div>
  );
}

/** 내 로드맵 여러 개를 같은 모양의 작은 지도로 나란히(RM-3, 3개까지). 대표 로드맵과 다른 칸은 점선 */
function MineSideBySide() {
  const { roadmaps, student } = useApp();
  const shown = useMemo(() => [...roadmaps].sort((a, b) => Number(b.representative) - Number(a.representative)).slice(0, 3), [roadmaps]);
  const views = useMemo(
    () =>
      shown.flatMap((r) => {
        try {
          return [{ r, view: simpleMap(student, r, cur, certNames(), r.targetJob ?? null) }];
        } catch {
          return [];
        }
      }),
    [shown, student],
  );
  if (views.length < 2) return null;
  const sd = ko.roadmapSheet.side;
  return (
    <section aria-label={sd.mineTitle} data-mine-side className="mt-6">
      <SectionTitle>{sd.mineTitle}</SectionTitle>
      <p className="mb-2 text-caption text-muted">{sd.mineSub}</p>
      <div className="space-y-4">
        {views.map(({ r, view }, i) => {
          const diff = i === 0 ? undefined : mapDiff(views[0].view, view);
          return <MapStrip key={r.id} view={view} caption={`${r.title}${r.representative ? ` · ${ko.roadmapSimple.representativeTag}` : ''}${diff ? ` · ${sd.diff(diff.size)}` : ''}`} diff={diff} />;
        })}
      </div>
    </section>
  );
}

const PROGRAMS = [
  { id: 'convergence-1', name: '융합전공 I(전공 두 개)', roles: ['primary', 'secondary'] as const },
  { id: 'convergence-2', name: '융합전공 II(전공 + 부전공)', roles: ['primary', 'minor'] as const },
  { id: 'deep', name: '심화전공(전공 하나)', roles: ['primary'] as const },
];
const ROLE_TEXT = { primary: '제1전공(트랙)', secondary: '제2전공(트랙)', minor: '부전공' } as const;

function NewRoadmap({ onCreate }: { onCreate: (combo: Change, title: string) => void }) {
  const { student } = useApp();
  const majors = [...cur.units.values()].filter((u) => u.kind !== 'md');
  const mds = [...cur.units.values()].filter((u) => u.kind === 'md');
  const [program, setProgram] = useState(student.program);
  const [slots, setSlots] = useState<Record<string, string>>({ primary: student.slots.primary, secondary: student.slots.secondary ?? 'track-bigdata', minor: student.slots.minor ?? 'track-econ-fin' });
  const [md, setMd] = useState('');
  const p = PROGRAMS.find((x) => x.id === program)!;
  const combo: Change = {
    program,
    slots: { primary: slots.primary, secondary: p.roles.includes('secondary' as never) ? slots.secondary : undefined, minor: p.roles.includes('minor' as never) ? slots.minor : undefined },
    additions: md ? [{ type: 'md', unit: md }] : [],
  };
  const preview = useMemo(() => {
    try {
      const s = applyChange(student, combo);
      selectBundle(cur, s);
      const d = draftPlan(student, cur, { combination: combo });
      return { ok: true as const, label: termLabel(d.graduationTerm), late: d.graduationTerm - 8 };
    } catch (e) {
      return { ok: false as const, message: e instanceof BundleError ? e.message : '이 조합은 계산할 수 없어요' };
    }
  }, [student, program, slots.primary, slots.secondary, slots.minor, md]); // eslint-disable-line react-hooks/exhaustive-deps
  const checkNote = graduationCheckNote(directory, cur, [combo.slots?.primary, combo.slots?.secondary, combo.slots?.minor]);
  const title = [unitName(slots.primary), p.roles.includes('secondary' as never) ? unitName(slots.secondary) : '', p.roles.includes('minor' as never) ? `부전공 ${unitName(slots.minor)}` : '', md ? 'MD' : '']
    .filter(Boolean)
    .join(' + ')
    .replace(/트랙/g, '')
    .slice(0, 40);
  return (
    <Card className="mt-4">
      <SectionTitle>새 로드맵 만들기</SectionTitle>
      <p className="mb-2 text-caption text-muted">조합을 고르면 남은 학기를 규칙(개설 학기, 먼저 들을 과목, 학기당 18학점)에 맞춰 채운 초안을 만들어 드려요.</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-caption text-muted">
          이수 과정
          <Select label="이수 과정" value={program} onChange={setProgram} className="mt-1 w-full">
            {PROGRAMS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
        </label>
        {p.roles.map((role) => (
          <div key={role} className="text-caption text-muted">
            {ROLE_TEXT[role]}
            <UnitPicker label={ROLE_TEXT[role]} value={slots[role]} onChange={(v) => setSlots((x) => ({ ...x, [role]: v }))} choices={majors} />
          </div>
        ))}
        <div className="text-caption text-muted">
          마이크로디그리
          <UnitPicker label="마이크로디그리" value={md} onChange={setMd} choices={mds} emptyOption="더하지 않음" placeholder={ko.units.mdSearchPlaceholder} />
        </div>
      </div>
      <UnsupportedUnits />
      {checkNote && (
        <div className="mt-2">
          <GraduationCheckNote text={checkNote} />
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-body">
          {preview.ok ? (
            <>
              이 조합이면 <b className="text-deep">{preview.label}</b> 졸업{preview.late > 0 ? ` · ${preview.late}학기 늦어져요` : ''}
            </>
          ) : (
            preview.message
          )}
        </p>
        <Button disabled={!preview.ok} onClick={() => onCreate(combo, title || '새 로드맵')}>
          초안 채워서 만들기
        </Button>
      </div>
    </Card>
  );
}

// ---------- 로드맵 편집 ----------
// RM-1 "목표에서 시작하는 한 장 지도": 목표 머리(목표 + 결론 한 문장) → 자동 배치 제안 한 줄 → 한 장 지도(길 + 줄 4개) → 고른 학기의 상세 + 졸업 점검.
// 학기별 과목 표는 지도에서 학기를 눌렀을 때 아래에 열리는 상세다. 졸업 후 5년은 지도의 오른쪽 끝 구간(누르면 적는 시트).
// 도구·보기 설정은 더보기 시트(../menu.ts), 점검판·로드맵 이름·진행률은 점검판 시트, 과목 상태·옮기기·빼기는 과목 시트(D-015 그대로).
export function RoadmapEditor() {
  const app = useApp();
  const { student, studentId, roadmaps, openRoadmapId, updateRoadmap, setRepresentative, showToast, go, log, isDept, me } = app;
  const router = useRouter();
  const roadmap = roadmaps.find((r) => r.id === openRoadmapId) ?? roadmaps[0];
  const q = ko.roadmapSimple;
  const [filter, setFilter] = useState<KindFilter>('all');
  // 지난 학기는 맨 위 "지난 학기 N개" 한 줄로 접어 둔다
  const [showPast, setShowPast] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [addingTo, setAddingTo] = useState<number | null>(null);
  const check = useMemo(() => checkRoadmap(student, roadmap, cur), [student, roadmap]);
  const vm = useMemo(() => buildRoadmapViewModel(check, roadmap, cur, courseStyles), [check, roadmap]);
  const progress = useMemo(() => (check.combinationError ? null : roadmapProgress(student, roadmap, cur)), [student, roadmap, check.combinationError]);
  const passed = useMemo(() => passedCodes(student), [student]);
  const hues = useMemo(() => areaHues(student, roadmap), [student, roadmap]);
  const ready = useAfterFirstPaint();
  const [leaving, setLeaving] = useState<string | null>(null);
  // 상상더학기(여름) 묶음을 펼친 2학기
  const [imagineOpen, setImagineOpen] = useState<ReadonlySet<number>>(new Set());
  const toggleImagine = (term: number) => setImagineOpen((x) => (x.has(term) ? new Set([...x].filter((y) => y !== term)) : new Set([...x, term])));
  const recommended = useRecommended();
  const prepare = usePrepare();
  const { studyStyle } = useStyleStore();
  // 졸업 점검판(M-0)과 트랙 기준 바꿔 보기. 기준을 고르지 않았으면 viewModel의 기본(바꾸려는 계획이 있으면 바꿀 트랙 기준)
  const [basisPick, setBasisPick] = useState<RoadmapBasis | undefined>(undefined);
  const inSession = useMemo(() => thisSemester(), []);
  const panel = useMemo(() => buildCheckPanel({ student, roadmap, cur, basis: basisPick, inSession }), [student, roadmap, basisPick, inSession]);
  const places = useMemo(() => itemPlaces(student, panel.roadmap, cur, panel.moved, panel.hues), [student, panel.roadmap, panel.moved, panel.hues]);
  const legendUnits = useMemo(() => panel.units.map((u) => ({ hue: u.hue, label: `${u.label} ${u.unitName}` })), [panel.units]);

  const current = student.completedTerms + 1;
  // 지도에서 고른 학기(처음은 지금 학기). 그 학기의 상세가 지도 아래에 열린다
  const [selected, setSelected] = useState(current);
  // 학기 칸은 지금 학기와 다음 학기만 펼쳐 두고 나머지는 머리 한 줄로 접는다(휴대폰·PC 모두)
  const [openTerms, setOpenTerms] = useState<ReadonlySet<number>>(() => new Set([current, current + 1]));
  const toggleTerm = (term: number) =>
    setOpenTerms((s) => {
      const next = new Set(s);
      if (next.has(term)) next.delete(term);
      else next.add(term);
      return next;
    });
  // 학기 안 안내(수강신청 막대·시험 비중·경고 등)는 "확인 N" 배지를 누른 학기만 편다
  const [guides, setGuides] = useState<ReadonlySet<number>>(new Set());
  const toggleGuide = (term: number) => setGuides((s) => (s.has(term) ? new Set([...s].filter((x) => x !== term)) : new Set([...s, term])));
  // 학기 칸 아래 "학점 채우는 다른 방법" 접힘(P-4, 기본 접힘)
  const [moreOpen, setMoreOpen] = useState<ReadonlySet<number>>(new Set());
  const toggleMore = (term: number) => setMoreOpen((s) => (s.has(term) ? new Set([...s].filter((x) => x !== term)) : new Set([...s, term])));
  const lastTerm = Math.max(8, ...roadmap.terms.map((t) => t.term));
  const allTerms: PlanTerm[] = Array.from({ length: lastTerm }, (_, i) => roadmap.terms.find((t) => t.term === i + 1) ?? { term: i + 1, items: [] });
  // 상세에 보이는 학기: 지도에서 고른 학기 하나. 더보기의 "지난 학기 보기"를 켜면 지난 학기 기록도 함께 편다
  const visibleTerms = allTerms.filter((t) => t.term === selected || (showPast && t.term < current));
  const summaryOf = (term: number) => vm.terms.find((t) => t.term === term);
  const termOptions = Array.from({ length: Math.max(lastTerm, 10) - current + 1 }, (_, k) => current + k).map((x) => ({ value: x, label: termLabel(x) }));

  // 시트 셋(뒤로 가기로 닫힘): 과목 넣기 · 점검판 · 과목
  const addSheet = useSheetState();
  const checkSheet = useSheetState();
  const itemSheet = useSheetState();
  const goalSheet = useSheetState();
  const afterSheet = useSheetState();
  const [addTerm, setAddTerm] = useState(inSession ? current + 1 : current);
  const [addKinds, setAddKinds] = useState<readonly AddKind[]>(ALL_KINDS);
  const [sel, setSel] = useState<{ term: number; index: number } | null>(null);

  const setTerms = (fn: (terms: PlanTerm[]) => PlanTerm[]) =>
    updateRoadmap(roadmap.id, (r) => ({ ...r, terms: fn(r.terms).filter((t) => t.items.length > 0 || t.goal).sort((a, b) => a.term - b.term) }));
  const withTerm = (terms: PlanTerm[], term: number, fn: (t: PlanTerm) => PlanTerm) =>
    terms.some((t) => t.term === term) ? terms.map((t) => (t.term === term ? fn(t) : t)) : [...terms, fn({ term, items: [] })];
  const moveItem = (from: number, index: number, to: number) => {
    if (from === to) return;
    setTerms((terms) => {
      const item = terms.find((t) => t.term === from)?.items[index];
      if (!item) return terms;
      const removed = terms.map((t) => (t.term === from ? { ...t, items: t.items.filter((_, i) => i !== index) } : t));
      return withTerm(removed, to, (t) => ({ ...t, items: [...t.items, item] }));
    });
  };
  const dropItem = (term: number, index: number) => setTerms((terms) => terms.map((t) => (t.term === term ? { ...t, items: t.items.filter((_, i) => i !== index) } : t)));
  // 빼기: 칸이 줄어들며 사라진 뒤에 지운다(움직임 줄이기면 바로)
  const removeItem = (term: number, index: number) => {
    const ms = motionMs('base');
    if (ms === 0) return dropItem(term, index);
    setLeaving(`${term}:${index}`);
    window.setTimeout(() => {
      setLeaving(null);
      dropItem(term, index);
    }, ms);
  };
  const addItem = (term: number, item: PlanItem) => {
    // 로드맵에 넣는 순간 짧은 진동(D-013, 지원하는 휴대폰만)
    haptic();
    setTerms((terms) => withTerm(terms, term, (t) => ({ ...t, items: [...t.items, item] })));
  };
  /** 상태 고르기(과목 시트). 교과는 계획·수강 중·접음, 교과 밖 항목은 계획·신청함·마침·접음 */
  const setStatus = (term: number, index: number, status: string) =>
    setTerms((terms) => terms.map((t) => (t.term !== term ? t : { ...t, items: t.items.map((it, i) => (i !== index || it.kind === 'credits' ? it : ({ ...it, status } as PlanItem))) })));
  /** 2학기 과목을 상상더학기(여름)로 옮기거나 되돌린다 */
  const setImagine = (term: number, index: number, on: boolean) =>
    setTerms((terms) => withTerm(terms, term, (t) => ({ ...t, items: t.items.map((it, i) => (i === index && it.kind === 'course' ? (on ? { ...it, source: 'imagine-summer' as const } : { kind: it.kind, code: it.code, area: it.area, status: it.status }) : it)) })));
  /** 학점교류 전공 인정 요청: 학과 승인 받음을 바꾼다 */
  const setApproved = (term: number, index: number, on: boolean) =>
    setTerms((terms) => withTerm(terms, term, (t) => ({ ...t, items: t.items.map((it, i) => (i === index && it.kind === 'custom' ? { ...it, majorApproved: on } : it)) })));
  /** 칸 하나를 바꾼다(K-MOOC 시간 · 단계, AF-5) */
  const setItem = (term: number, index: number, next: PlanItem) => setTerms((terms) => withTerm(terms, term, (t) => ({ ...t, items: t.items.map((it, i) => (i === index ? next : it)) })));
  const setGoal = (term: number, goal: string) => setTerms((terms) => withTerm(terms, term, (t) => ({ ...t, goal: goal || undefined })));

  // 옮긴 칸 표시(D-013 L-2): 놓거나 고르기 칸으로 옮긴 학기 칸의 테두리가 한 번 빛나고, 끌어 놓은 과목은 놓은 자리에서 제자리로 스프링
  const [landed, setLanded] = useState<{ term: number; n: number; at: Dropped['at'] | null } | null>(null);
  const moveTo = (from: number, index: number, to: number, at: Dropped['at'] | null) => {
    if (from === to) return;
    moveItem(from, index, to);
    setOpenTerms((s) => new Set([...s, to]));
    setLanded((l) => ({ term: to, n: (l?.n ?? 0) + 1, at }));
  };
  const pickUp = usePickUp({
    hints: (from, index) => {
      const item = roadmap.terms.find((t) => t.term === from)?.items[index];
      return dropHints(vm, allTerms.map((t) => t.term), current, from, item ? capCreditsOf(item, cur) : 0);
    },
    onDrop: ({ from, index, to, at }) => {
      if (to < current) return showToast('지난 학기로는 옮길 수 없어요');
      moveTo(from, index, to, at);
    },
  });
  useLayoutEffect(() => {
    if (!landed?.at || motionMs('spring-release') === 0) return;
    // 옮긴 과목은 그 학기 칸의 마지막 칸이다(moveItem이 끝에 붙인다)
    const items = document.querySelectorAll<HTMLElement>(`[${DROP_ATTR}="${landed.term}"] [${PICK_ATTR}]`);
    const el = items[items.length - 1];
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--land-x', `${landed.at.x - r.left}px`);
    el.style.setProperty('--land-y', `${landed.at.y - r.top}px`);
    el.classList.add('hdh-settle');
    const done = () => el.classList.remove('hdh-settle');
    el.addEventListener('animationend', done, { once: true });
  }, [landed]);

  const refill = () => {
    const combo: Change = { program: roadmap.program, slots: roadmap.slots, additions: roadmap.additions };
    const keep = roadmap.terms.filter((t) => t.term < current);
    const extras = roadmap.terms.filter((t) => t.term >= current).map((t) => ({ term: t.term, goal: t.goal, items: t.items.filter((i) => i.kind === 'program' || i.kind === 'external') }));
    const draft = draftPlan(student, cur, { combination: combo, studyStyle, styles: courseStyles });
    const merged = draft.terms.map((t) => {
      const ex = extras.find((x) => x.term === t.term);
      return ex ? { ...t, goal: ex.goal, items: [...t.items, ...ex.items] } : t;
    });
    updateRoadmap(roadmap.id, (r) => ({ ...r, terms: [...keep, ...merged] }));
    log('draft_create', { primary: roadmap.slots.primary });
    showToast('남은 학기를 규칙에 맞춰 다시 채웠어요(학사제도·교외활동은 그대로)');
  };

  // 점검판의 줄을 누르면 그 학기 칸으로 스크롤하고 칸 테두리가 한 번 빛난다(옮긴 칸 표시와 같은 빛)
  const jumpTo = (term: number) => {
    setSelected(term);
    setOpenTerms((s0) => new Set([...s0, term]));
    window.requestAnimationFrame(() => {
      document.querySelector(`[${DROP_ATTR}="${term}"]`)?.scrollIntoView({ behavior: motionMs('base') === 0 ? 'auto' : 'smooth', block: 'center' });
      setLanded((l) => ({ term, n: (l?.n ?? 0) + 1, at: null }));
    });
  };
  const panelActions: CheckPanelActions = {
    onBasis: setBasisPick,
    onAdd: (term, code, area, toast) => {
      addItem(term, { kind: 'course', code, area, status: 'planned' });
      showToast(toast);
    },
    onJump: (term) => (checkSheet.open ? checkSheet.closeThen(() => jumpTo(term)) : jumpTo(term)),
    onChange: () => (checkSheet.open ? checkSheet.closeThen(() => go('change')) : go('change')),
    onCompare: () => (checkSheet.open ? checkSheet.closeThen(() => go('compare')) : go('compare')),
  };

  const menu = roadmapMenu({ isDept, representative: roadmap.representative, showPast, pastCount: student.completedTerms, legendOpen });
  const runMenu = (item: RoadmapMenuItem) => {
    const a = item.action;
    if (a.kind === 'go') go(a.screen);
    else if (a.kind === 'prepare') prepare();
    else if (a.kind === 'representative') {
      setRepresentative(roadmap.id);
      showToast(`${roadmap.title}을 대표 로드맵으로 정했어요`);
    } else if (a.kind === 'refill') refill();
    else if (a.kind === 'past') setShowPast((x) => !x);
    else if (a.kind === 'legend') setLegendOpen((x) => !x);
  };

  // ----- 목표 머리와 한 장 지도(RM-1) -----
  const goal = useMemo(() => roadmapGoal(roadmap, JOB_OF[studentId] ?? (studentId === 'me' ? me?.goals.jobId : undefined)), [roadmap, studentId, me]);
  // 목표 준비 자료는 화면을 그린 뒤에 받는다. 그동안 목표 머리는 졸업 시기를 먼저 보이고 준비 줄만 기다린다
  const { data: packData, failed: packFailed } = usePackageData();
  const pkg = useMemo(() => (goal.kind === 'job' && packData ? careerPackage(goal.job, student, roadmap, packData) : null), [goal, student, roadmap, packData]);
  const links = useMemo(() => (pkg ? goalLinks(pkg, roadmap) : null), [pkg, roadmap]);
  const head = useMemo(() => buildGoalHead({ goal, links, panel, waiting: packData ? null : packFailed ? 'failed' : 'loading' }), [goal, links, panel, packData, packFailed]);
  // 지도의 경고와 진단은 목표 머리의 결론과 같은 기준(바꾸려는 계획이 있으면 바꿀 트랙 기준, 점검판의 계산 기준)으로 센다. 학기·항목 순번은 원래 로드맵과 같다
  const path = useMemo(() => (panel.check.combinationError ? null : criticalPath(student, panel.roadmap, cur, { check: panel.check })), [student, panel]);
  const today = useMemo(() => todayIso(), []);
  const notices = useMemo<MapNotice[]>(
    () =>
      alertsFor(calendarData, calendarProfile(student, cur), today)
        .filter((a) => a.kind !== 'registration' && a.kind !== 'freshman-registration' && a.kind !== 'drop' && !INFO_KINDS.has(a.kind))
        .map((a) => ({ term: a.term, title: alertName(a, isDept), period: ko.calendar.period(a.start, a.end), soon: a.soon, deadline: true })),
    [student, today, isDept],
  );
  const map = useMemo(
    () =>
      buildRoadmapMap({
        student,
        roadmap,
        cur,
        check: panel.check,
        places,
        path,
        goal: { name: goal.kind === 'job' ? goal.job.name : goal.kind === 'text' ? goal.text : null, pkg },
        certNames: certNames(),
        notices,
        placeOf: (code) => {
          const at = earliestTermFor(student, roadmap, code, cur);
          return at.ok ? at.term : null;
        },
      }),
    [student, roadmap, panel, places, path, goal, pkg, notices],
  );
  // ----- 로드맵 진단(RM-2): 규칙으로만. 카드를 누르면 지도에서 그 학기를 강조하고, 고치기는 되돌릴 수 있는 편집 -----
  const review = useMemo(() => buildReviewView(reviewOf({ student, roadmap: panel.roadmap, cur, check: panel.check, path, links }), cur, panel.outcome?.reason ?? null), [student, path, links, panel]);
  /** 기준을 바꿔 센 자리(바꿀 트랙)가 실제 로드맵의 그 자리와 다르면 일반선택으로 넣는다(점검판의 넣기와 같다) */
  const realArea = (area: Area): Area => (area === 'primary' || area === 'secondary' || area === 'minor' ? (roadmap.slots[area] === panel.roadmap.slots[area] ? area : 'free') : area);
  const [focus, setFocus] = useState<string | null>(null);
  const focusTerms = useMemo(() => new Set(review.cards.find((c) => c.id === focus)?.terms ?? []), [review, focus]);
  // 자동 배치 제안을 펼쳐 달라는 신호(진단의 "자동으로 채운 안 보기")
  const [autoOpen, setAutoOpen] = useState(0);
  // 목표 시트를 "목표에 맞춰 놓아 본 안"부터 열지
  const [fitFirst, setFitFirst] = useState(false);
  // 학기 중 점검(RM-3): 지금 학기 상세 맨 위
  const termCheck = useMemo(() => buildTermCheck({ student, roadmap, cur, path, passed }), [student, roadmap, path, passed]);
  const selectTerm = (term: number) => {
    setSelected(term);
    setOpenTerms((s0) => new Set([...s0, term]));
    window.requestAnimationFrame(() => document.querySelector('[data-term-detail]')?.scrollIntoView({ behavior: motionMs('base') === 0 ? 'auto' : 'smooth', block: 'nearest' }));
  };
  const openAdd = (term: number, kinds: readonly AddKind[] = ALL_KINDS) => {
    setAddTerm(Math.max(current, term));
    setAddKinds(kinds);
    addSheet.show();
  };
  const runFix = (fix: MapFix) => {
    if (fix.kind === 'add') {
      addItem(fix.term, { kind: 'course', code: fix.code, area: realArea(fix.area), status: 'planned' });
      showToast(fix.toast);
      jumpTo(fix.term);
    } else if (fix.kind === 'open') {
      setGuides((g0) => new Set([...g0, fix.term]));
      jumpTo(fix.term);
    } else go(fix.to);
  };
  const openFit = () => {
    setFitFirst(true);
    goalSheet.show();
  };
  const focusCard = (c: ReviewCard) => {
    setFocus((f) => (f === c.id ? null : c.id));
    if (focus !== c.id) window.requestAnimationFrame(() => document.querySelector('[data-roadmap-map]')?.scrollIntoView({ behavior: motionMs('base') === 0 ? 'auto' : 'smooth', block: 'nearest' }));
  };
  const runReview = (c: ReviewCard) => {
    const a = c.action?.run;
    if (!a) return;
    log('roadmap_review_fix', { item: c.id });
    if (a.kind === 'auto-fill') {
      setAutoOpen((n) => n + 1);
      window.requestAnimationFrame(() => document.querySelector('[data-auto-plan="roadmap"]')?.scrollIntoView({ behavior: motionMs('base') === 0 ? 'auto' : 'smooth', block: 'start' }));
    } else if (a.kind === 'open-term') {
      setGuides((g0) => new Set([...g0, a.term]));
      jumpTo(a.term);
    } else if (a.kind === 'add-course') {
      addItem(a.term, { kind: 'course', code: a.code, area: realArea(a.area), status: 'planned' });
      if (c.action?.toast) showToast(c.action.toast);
      setSelected(a.term);
    } else if (a.kind === 'fill-points') {
      updateRoadmap(roadmap.id, (r) => autoPlanActivities(r, student, cur, 'fill'));
      if (c.action?.toast) showToast(c.action.toast);
    } else if (a.kind === 'fit-goal') openFit();
    else if (a.kind === 'check-change') go('change');
    else if (a.kind === 'edit-after') afterSheet.show();
  };
  const mapActions: MapActions = { onSelect: selectTerm, onAdd: (term, lane) => openAdd(term, LANE_KINDS[lane]), onFix: runFix, onAfter: afterSheet.show, onGoal: goalSheet.show };
  const setGoalJob = (id: string) => {
    updateRoadmap(roadmap.id, (r) => ({ ...r, goalJobId: id }));
    const name = packageJobName(id);
    showToast(id === NO_GOAL || !name ? ko.roadmapGoal.cleared : ko.roadmapGoal.saved(name));
    log('roadmap_goal', { job: id });
  };
  // 옛 진로 목표 패키지 주소(/career)에서 넘어왔으면 목표 시트를 연다(한 번만)
  const [goalAsked] = useState(() => takeGoalSheetRequest());
  useEffect(() => {
    if (goalAsked) goalSheet.show();
    // 처음 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 항목 한 칸의 카드 값과 시트 값 */
  const itemViews = (t: PlanTerm, item: PlanItem, i: number): { row: ItemRowView; sheet: ItemSheetView } => {
    const past = t.term < current;
    const name =
      item.kind === 'course' ? courseLabel(cur, item.code) : item.kind === 'credits' ? (item.practicum ? ko.practicum.itemName(item.label ?? '', item.credits) : `${item.label ?? areaName(cur, roadmap, item.area)} ${item.credits}학점(과목 미정)`) : item.name;
    const imagine = item.kind === 'course' && item.source === 'imagine-summer';
    // 재수강으로 넣은 과목(AK-3)
    const retake = item.kind === 'course' && item.retake === true;
    // 과목이 실제로 세어지는 자리(점검판의 계산 기준을 따른다, M-0)
    const place = places[`${t.term}:${i}`];
    const sub =
      item.kind === 'course'
        ? [retake ? ko.retake.roadmapTag : null, sourceOfCode(item.code) === 'cyber' ? ko.sources.cyberTag : null, imagine ? ko.sources.imagineTitle : null].filter(Boolean).join(' · ') || null
        : item.kind === 'custom' && item.graduate
          ? ko.grad.roadmapSub(item.credits)
          : item.kind === 'custom' && item.source === 'kmooc' && !item.season
            ? kmoocItemView(item).sub
          : item.kind === 'custom'
            ? `${ko.sources.customSub(ko.sources.name[item.source] ?? item.source, item.recognition === 'major-request' && !item.majorApproved ? ko.sources.recognitionOption.free : (ko.sources.recognitionOption[item.recognition] ?? item.recognition), item.credits)}${item.season ? ` · ${ko.sources.season[item.season]}` : ''}${item.partner ? ` · ${item.partner}` : ''}`
            : item.kind === 'credits'
              ? item.practicum
                ? ko.practicum.itemSub(areaName(cur, roadmap, item.area))
                : '과목을 고르면 바꿔 넣어요'
              : item.kind === 'overseas'
                ? overseasItemSub(item, t.term, programOf(overseasData(), item.programId))
                : null;
    const right = item.kind === 'course' ? `${courseCredits(item.code)}학점` : item.kind === 'custom' && item.source === 'kmooc' && !item.season ? kmoocItemView(item).right : item.kind === 'credits' || item.kind === 'custom' ? `${item.credits}학점` : item.kind === 'activity' ? `${item.points}점` : '';
    const doneCourse = item.kind === 'course' && passed.has(item.code);
    const status = item.kind === 'credits' ? null : item.status;
    const statusLine = past
      ? item.kind === 'course' && !doneCourse
        ? q.item.notDone
        : null
      : status === 'enrolled'
        ? item.kind === 'course'
          ? q.item.enrolled
          : STATUS_TEXT.enrolled
        : status === 'done' || status === 'dropped'
          ? STATUS_TEXT[status]
          : null;
    // 트랙 바꾸면 자리가 달라지는 과목은 "→ 융합보안학과 전선"처럼 짧게
    const movedLine = place?.moved ? `→ ${place.place.replace(place.chip, shortKind(place.chip))}` : null;
    const line2 = [retake ? ko.retake.roadmapTag : null, movedLine, imagine ? ko.sources.imagineTitle : null, statusLine].filter(Boolean).join(' · ') || null;
    // 전공 과목 칸의 왼쪽 띠: 그 트랙·학과의 색(이수 현황판과 같은 색)
    const hue = place ? (place.hue ?? null) : item.kind === 'course' || item.kind === 'credits' ? hues[item.area] : null;
    const kindKey = item.kind === 'credits' || item.kind === 'custom' ? 'course' : item.kind;
    const row: ItemRowView = {
      name,
      short: place ? shortKind(place.chip) : KIND_TEXT[item.kind],
      dot: place ? creditDotClass(place.key) : kindKey === 'course' ? KIND_DOT.course : NEUTRAL_DOT,
      hue,
      hueName: hue && place ? place.place : null,
      right,
      line2,
      line2Warn: past && item.kind === 'course' && !doneCourse,
    };
    const checks = item.kind === 'course' ? check.problems.filter((p) => p.term === t.term && 'code' in p && p.code === item.code).map((p) => problemText(p, cur, roadmap, check.creditRules)) : [];
    const sheet: ItemSheetView = {
      name,
      place: place?.place ?? KIND_TEXT[item.kind],
      right,
      sub,
      moved: place?.moved ?? null,
      recommended: item.kind === 'course' && recommended.has(item.code),
      link: itemLink(item),
      isCourse: item.kind === 'course',
      past,
      done: item.kind === 'course' ? doneCourse : null,
      code: item.kind === 'course' ? item.code : null,
      checks,
    };
    return { row, sheet };
  };
  const selTerm = sel ? allTerms.find((t) => t.term === sel.term) : undefined;
  const selItem = sel ? selTerm?.items[sel.index] : undefined;
  const openItem = (term: number, index: number) => {
    setSel({ term, index });
    itemSheet.show();
  };

  return (
    <div>
      {/* 머리(P-4): 공통 PageHeader. 오른쪽은 되돌리기·다시하기(할 것이 있을 때만) · ⋯ 더보기 · ⓘ(기준·출처 시트) */}
      <PageHeader
        title={q.title}
        beside={<RoadmapPicker roadmap={roadmap} />}
        sub={comboText(roadmap)}
        primary={
          <div className="flex items-center gap-1">
            <UndoIcons />
            <MoreMenu groups={menu} run={runMenu} filter={filter} onFilter={setFilter} legend={<ColorLegendBody units={legendUnits} />} />
          </div>
        }
      />
      {/* AC-1: 바꿀 트랙 기준으로 보는 중이면 화면 위에 한 번 알린다(기본은 지금 트랙 기준) */}
      {panel.basis?.notice && (
        <p role="status" data-basis-notice className="mb-2 flex min-h-[44px] flex-wrap items-center gap-x-3 rounded-box bg-warn-bg px-3 text-caption font-bold text-warn">
          <Icon name="info" size={16} className="flex-none" />
          <span className="min-w-0 flex-1">{panel.basis.notice}</span>
          <button type="button" onClick={() => setBasisPick('current')} className="hdh-press inline-flex min-h-[44px] items-center text-caption font-bold text-ink underline underline-offset-4">
            {ko.checkPanel.basisBack}
          </button>
        </p>
      )}
      {/* 목표 머리(RM-1): 목표 + 결론 한 문장 + 주요 버튼 하나. 졸업 시기를 말하는 곳은 여기 하나 */}
      <GoalHead
        view={head}
        onGoal={goalSheet.show}
        onUnsure={() => go(isDept ? 'design' : 'explore')}
        onCheck={checkSheet.show}
        onAdd={() => openAdd(inSession ? current + 1 : current)}
        onFit={links && links.missing > 0 ? openFit : undefined}
      />
      {!check.combinationError && (
        <div className="contest-roadmap-action">
          <button type="button" className="contest-action hdh-press" onClick={() => router.push(`${pathOf('timetable')}?term=${inSession ? current + 1 : current}`)}>
            <Icon name="calendar" size={20} />{ko.contestDesign.timetable}<Icon name="chevron-right" size={16} />
          </button>
        </div>
      )}
      {/* 자동 배치는 "제안" 한 줄(펼치면 학기별 과목) */}
      <AutoPlanSection key={`${studentId}:${roadmap.id}`} roadmap={roadmap} outcome={panel.outcome} openSignal={autoOpen} pageBasis={panel.basis?.selected ?? 'current'} onPageBasis={setBasisPick} />
      {/* 한 장 지도: 화면의 중심 */}
      {!check.combinationError && (
        <RoadmapMap
          view={map}
          selected={selected}
          highlight={focusTerms}
          actions={mapActions}
          exportMenu={<RoadmapExport />}
        />
      )}
      {/* 학기 상세(왼쪽) + 졸업 점검판(PC 오른쪽 sticky, 휴대폰 아래): 지도에서 고른 학기의 과목 표 */}
      <PageGrid
        asideLabel={ko.roadmapReview.label}
        aside={
          <>
            {review.cards.length > 0 && <ReviewPanel view={review} focus={focus} onFocus={focusCard} onAct={runReview} />}
            <CheckPanelRail view={panel} actions={panelActions} />
          </>
        }
        asideOnMobile
        stack={false}
      >
        {/* 학기 표(D-017 R-2): 학기마다 구역 하나(머리 한 줄 + 표). PC는 표, 휴대폰은 한 줄 목록 */}
        <div className="space-y-6 scroll-mt-24" data-term-detail data-guide="roadmap-term">
          {visibleTerms.map((t) => {
            const sum = summaryOf(t.term);
            const past = t.term < current;
            const isNow = t.term === current;
            const semester = semesterOf(student, t.term);
            const termOpen = openTerms.has(t.term);
            const guideOpen = guides.has(t.term);
            const termBodyId = `term-body-${t.term}`;
            const label = termLabel(t.term);
            const state = past ? q.term.past : isNow ? (t.items.some((i) => i.kind === 'course' && i.status === 'enrolled') ? q.term.enrolled : q.term.now) : q.term.planned;
            const credits = past ? `${t.items.filter((i) => i.kind === 'course').reduce((s, i) => s + (i.kind === 'course' ? courseCredits(i.code) : 0), 0)}학점` : (sum?.credits ?? '');
            const hasGuide = !!sum && (sum.badge.count > 0 || (!past && (sum.bar.cap > 0 || !!sum.exam || sum.sourceChips.length > 0 || !!sum.mySemester)));
            const shown = t.items.map((item, i) => ({ item, i })).filter(({ item }) => filter === 'all' || (filter === 'course' ? item.kind === 'course' || item.kind === 'credits' || item.kind === 'custom' : item.kind === filter));
            return (
              <section
                key={t.term}
                {...{ [DROP_ATTR]: t.term }}
                className={`hdh-drop relative ${isNow ? 'border-t-2 border-blue' : 'border-t border-line'}`}
                aria-label={label}
                data-contest-term={past ? "past" : isNow ? "current" : "planned"}
              >
                {landed?.term === t.term && <span key={landed.n} aria-hidden className="hdh-land pointer-events-none absolute inset-0 z-10 rounded-card" />}
                {/* 학기 머리 한 줄(학기 · 상태 · 학점, 펼치기, 확인 N) */}
                <div className="flex min-h-[48px] items-center gap-1 pr-1">
                  <button type="button" aria-expanded={termOpen} aria-controls={termBodyId} onClick={() => toggleTerm(t.term)} className="hdh-press flex min-h-[48px] min-w-0 flex-1 items-center gap-2 pl-2 text-left">
                    <span className="min-w-0 flex-1 truncate">
                      <span className="text-card text-deep">{label}</span>
                      {isExtraTerm(t.term) && <span className="ml-1 rounded-chip border border-line px-1 text-small font-semibold text-muted">{ko.autoPlan.extraTerm}</span>}
                      <span className="text-caption text-muted">
                        {' · '}
                        <span className={isNow ? 'font-bold text-blue' : ''}>{state}</span>
                        {credits && <span className="tabular-nums">{` · ${credits}`}</span>}
                      </span>
                    </span>
                    <Icon name="chevron-down" size={16} className="hdh-chevron flex-none text-blue" />
                  </button>
                  {sum && hasGuide && (
                    <button
                      type="button"
                      aria-expanded={guideOpen}
                      aria-controls={termBodyId}
                      aria-label={q.term.checkAria(sum.badge.count > 0 ? q.term.check(sum.badge.count) : q.term.guide, label)}
                      onClick={() => {
                        toggleGuide(t.term);
                        setOpenTerms((s) => new Set([...s, t.term]));
                      }}
                      className="hdh-press inline-flex min-h-[44px] flex-none items-center"
                    >
                      <span className={`${CHIP_FACE} border tabular-nums ${sum.badge.urgent ? 'border-danger-line bg-danger-bg text-danger' : sum.badge.count > 0 ? 'border-line bg-card text-ink' : 'border-line-soft bg-card text-muted'}`}>
                        {sum.badge.count > 0 ? q.term.check(sum.badge.count) : q.term.guide}
                      </span>
                    </button>
                  )}
                </div>
                <div id={termBodyId} className={termOpen ? 'pb-2' : 'hidden'}>
                  {/* 학기 중 점검(RM-3): 지금 학기는 점검이 먼저, 지난 학기는 계획과 기록 한 줄 */}
                  {isNow && <TermCheck view={termCheck} onChecklist={() => go('todo')} onStatus={() => go('status')} />}
                  {past && (() => {
                    const rec = termRecord(passed, roadmap, cur, t.term);
                    return rec ? <TermRecord view={rec} /> : null;
                  })()}
                  {guideOpen && sum && (
                    <div className="mb-2 space-y-1 rounded-box bg-tint2 p-2">
                      {sum.mySemester && <p className="text-caption font-bold text-deep">{sum.mySemester}</p>}
                      {!past && <TermBar bar={sum.bar} />}
                      {!past && <SourceChipRow chips={sum.sourceChips} />}
                      {sum.exam && !past && (
                        <p className="flex flex-wrap items-center gap-1 text-caption text-muted">
                          <span className="tabular-nums">{sum.exam.text}</span>
                          {sum.exam.crowded && (
                            <Tag tone="warn" icon="alert">
                              {sum.exam.crowded}
                            </Tag>
                          )}
                          {sum.exam.detail && <span className="sr-only">{sum.exam.detail}</span>}
                        </p>
                      )}
                      {sum.problems.length > 0 && (
                        <ul className="space-y-1">
                          {sum.problems.map((p) => (
                            <ProblemLine key={p} ready={ready}>
                              <Icon name="alert" size={16} className="mt-1 text-warn" />
                              {p}
                            </ProblemLine>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                  {shown.length > 0 && <TermTableHead />}
                  <ul>
                    {shown.map(({ item, i }) => {
                      const v = itemViews(t, item, i);
                      return (
                        <ItemRow
                          key={`${item.kind}-${i}`}
                          view={v.row}
                          ready={ready}
                          leaving={leaving === `${t.term}:${i}`}
                          pick={past ? undefined : `${t.term}:${i}`}
                          onPointerDown={past ? undefined : (e) => pickUp(e, t.term, i)}
                          onOpen={() => openItem(t.term, i)}
                        />
                      );
                    })}
                    {t.items.length === 0 && <li className="rounded-box border border-dashed border-line px-2 py-4 text-center text-caption text-muted">{past ? q.term.emptyPast : q.term.empty}</li>}
                  </ul>
                  {!past ? (
                    // 학기 목표는 줄을 바꿔 다 보인다(AF-5: 휴대폰에서 한 줄 칸이 "복학 학기: 수강 중 21학점(…" 뒤를 잘랐다). 줄 바꿈은 넣지 않는다
                    <textarea
                      data-term-goal
                      rows={1}
                      value={t.goal ?? ''}
                      maxLength={200}
                      onChange={(e) => setGoal(t.term, e.target.value.replace(/\n/g, ' '))}
                      placeholder={q.term.goalPlaceholder}
                      className="mt-2 block min-h-[44px] w-full resize-none rounded-box border border-dashed border-field bg-card px-2 py-[11px] text-caption leading-snug text-ink [field-sizing:content]"
                      aria-label={`${label} 목표`}
                    />
                  ) : (
                    t.goal && <p className="mt-1 text-caption text-muted">{t.goal}</p>
                  )}
                  {/* AF-6: 이 학기 과목으로 시간표 짜 보기 */}
                  {!past && t.items.some((x) => x.kind === 'course') && (
                    <button type="button" onClick={() => router.push(`${pathOf('timetable')}?term=${t.term}`)} className="hdh-press mt-2 flex min-h-[44px] w-full items-center gap-2 px-2 text-left text-caption font-bold text-blue" data-term-timetable={t.term}>
                      <Icon name="calendar" size={16} className="flex-none" />
                      <span className="flex-1">{ko.timetable.entry}</span>
                    </button>
                  )}
                  {/* 학점 채우는 다른 방법(P-4): 비교과 점수·이월·K-MOOC·학점교류·상상더학기·내가그린학기·대학원 과목은 한 줄로 접어 둔다 */}
                  {!past && (
                    <button type="button" aria-expanded={moreOpen.has(t.term)} aria-controls={`term-more-${t.term}`} onClick={() => toggleMore(t.term)} className="hdh-press mt-2 flex min-h-[44px] w-full items-center gap-2 px-2 text-left text-caption font-bold text-blue">
                      <span className="flex-1">{q.term.moreWays}</span>
                      <Icon name="chevron-down" size={16} className="hdh-chevron flex-none" />
                    </button>
                  )}
                  {!past && (
                    <div id={`term-more-${t.term}`} className={moreOpen.has(t.term) ? '' : 'hidden'}>
                      {sum && !past && (
                        <p className="mt-2 text-caption text-muted">
                          비교과 {sum.points} · {semester}학기
                          {sum.carry && <span className="block text-ink">{sum.carry}</span>}
                        </p>
                      )}
                      {!past && imagineOpen.has(t.term) && semester === 2 && (
                        <div className="mt-2 rounded-box border border-dashed border-blue p-2 text-caption">
                          <p className="font-bold text-deep">{ko.sources.imagineTitle}</p>
                          <p className="text-muted">{ko.sources.imagineLead}</p>
                          {sum && <p className="tabular-nums text-ink">{ko.sources.imagineLimit(sum.bar.imagine, imagineLimits().perSummer, sum.bar.inCap, sum.bar.cap)}</p>}
                          {sum && sum.bar.imagine === 0 && <p className="text-muted">{ko.sources.imagineEmpty}</p>}
                        </div>
                      )}
                      {!past && (
                        <TermSourceMenu
                          term={t.term}
                          semester={semester}
                          roadmap={roadmap}
                          check={check}
                          imagineOpen={imagineOpen.has(t.term)}
                          onToggleImagine={() => toggleImagine(t.term)}
                          onAdd={(item) => addItem(t.term, item)}
                          onRoadmap={(next) => updateRoadmap(roadmap.id, () => next)}
                        />
                      )}
                      {/* 이 학기 뒤 계절학기 칸(AF-5): 한 계절 6학점, 8학기 이내만. 넣은 칸은 점검 · 졸업 시기에 그대로 센다 */}
                      {sum &&
                        (() => {
                          const season = seasonAfter(student, t.term);
                          const slot = seasonalSlotView({ term: t.term, season, credits: sum.bar.seasonal, cap: sum.bar.seasonalCap });
                          return (
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 text-caption" data-seasonal-slot={t.term}>
                              <span className="tabular-nums text-muted">{slot.text}</span>
                              {slot.add ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    addItem(t.term, seasonalSlotItem(roadmap, t.term, season, sum.bar.seasonalCap - sum.bar.seasonal));
                                    showToast(ko.seasonal.slotAdded(ko.seasonal.season[season]));
                                  }}
                                  className="hdh-press inline-flex min-h-[44px] items-center font-bold text-blue underline underline-offset-4"
                                >
                                  {slot.add}
                                </button>
                              ) : (
                                <span className="text-warn">{slot.blocked}</span>
                              )}
                            </div>
                          );
                        })()}
                      {t.term === current && <SeasonalCard baseTerm={check.graduationTerm} className="mt-2" />}
                    </div>
                  )}
                  {!past && (
                    <div className="mt-2">
                      {addingTo === t.term ? (
                        <AddItem term={t.term} roadmap={roadmap} onAdd={(item) => addItem(t.term, item)} onClose={() => setAddingTo(null)} />
                      ) : (
                        <button type="button" onClick={() => setAddingTo(t.term)} className="hdh-press flex min-h-[44px] w-full items-center justify-center gap-1 rounded-box border border-dashed border-blue text-caption font-bold text-blue">
                          <Icon name="plus" size={16} />
                          {q.term.add}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </PageGrid>

      <OverseasPanel roadmap={roadmap} />

      <Basis>{q.basisNote}</Basis>

      {/* 과목 넣기 시트: 학기를 고르고 과목·비교과·학사제도를 넣는다 */}
      <Sheet open={addSheet.open} onClose={addSheet.close} title={q.addTitle} closeLabel={q.close}>
        <div className="space-y-2 p-4">
          <Select label={q.addTerm} value={String(addTerm)} onChange={(v) => setAddTerm(Number(v))} className="w-full">
            {termOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
          <AddItem key={`${addTerm}:${addKinds.join()}`} term={addTerm} roadmap={roadmap} kinds={addKinds} onAdd={(item) => addItem(addTerm, item)} onClose={addSheet.close} />
        </div>
      </Sheet>

      {/* 목표 시트(RM-1): 목표 직무 고르기 + 그 목표의 과목·자격증·비교과 묶음(옛 진로 목표 패키지) */}
      <Sheet
        open={goalSheet.open}
        onClose={() => {
          setFitFirst(false);
          goalSheet.close();
        }}
        title={ko.roadmapGoal.sheetTitle}
        closeLabel={q.close}
        wide
      >
        <GoalPackage
          key={fitFirst ? 'fit' : 'pick'}
          roadmap={roadmap}
          jobId={goal.kind === 'job' ? goal.job.id : null}
          onJob={setGoalJob}
          startFit={fitFirst}
          onApplied={(terms) =>
            goalSheet.closeThen(() => {
              setFitFirst(false);
              if (terms.length > 0) setSelected(terms[0]);
            })
          }
        />
      </Sheet>

      {/* 졸업 후 5년 시트: 지도의 오른쪽 끝 구간을 누르면 열린다 */}
      <Sheet open={afterSheet.open} onClose={afterSheet.close} title={ko.roadmapMap.after} closeLabel={q.close}>
        <AfterGraduation roadmap={roadmap} />
        <AfterDraft roadmap={roadmap} goal={goal} pkg={pkg} links={links} onGrad={() => afterSheet.closeThen(() => go('grad'))} />
      </Sheet>

      {/* 점검판 시트(M-0 점검판 내용 그대로 + 로드맵 이름·희망 진로·진행률) */}
      <Sheet open={checkSheet.open} onClose={checkSheet.close} title={q.checkTitle} closeLabel={q.close} wide>
        <div className="space-y-4 p-4">
          <CheckPanelBody view={panel} actions={panelActions} />
          <Lead
            className="mb-0"
            tone={vm.lead.tone === 'ok' ? 'normal' : 'warn'}
            tag={vm.lead.tag}
            detail={
              vm.lead.detail ??
              (check.complete ? '학기마다 열리는 과목, 먼저 들을 과목, 학기당 18학점, 비교과 학기당 200점을 지켰고, 계획을 다 마치면 졸업요건이 채워져요.' : '학기 카드의 "확인" 배지를 누르면 고칠 곳이 보여요.')
            }
          >
            {vm.lead.text}
          </Lead>
          {progress && (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Gauge hue="green" percent={progress.kept.percent} label="계획 달성률" sub={progress.kept.total ? `지난 계획 ${progress.kept.done}/${progress.kept.total}` : '지난 학기 계획 없음'} />
              <Gauge hue="blue" percent={progress.overall.percent} label="로드맵 진행률" sub={`${progress.overall.done}/${progress.overall.total}개 마침`} />
              <Gauge hue="violet" percent={progress.credits.percent} label="졸업 학점" sub={`${progress.credits.done}/${progress.credits.total}`} />
              <Gauge hue="orange" percent={progress.points.percent} label="비교과" sub={`${progress.points.done}/${progress.points.total}점`} />
            </div>
          )}
          <RouteRecalc roadmap={roadmap} />
          <BoardMini roadmap={roadmap} />
          {roadmap.representative && <RiskPanel prepare={false} />}
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-caption text-muted">
              희망 진로
              <input value={roadmap.targetJob ?? ''} maxLength={60} onChange={(e) => updateRoadmap(roadmap.id, (r) => ({ ...r, targetJob: e.target.value || undefined }))} placeholder="예: 금융 데이터 분석가" className={`mt-1 w-full ${FIELD}`} />
            </label>
          </div>
        </div>
      </Sheet>

      {/* 과목 시트: 상태 · 학기 옮기기 · 빼기 · 수업 스타일 · 확인할 점 */}
      <Sheet open={itemSheet.open && !!selItem} onClose={itemSheet.close} title={selItem && sel && selTerm ? itemViews(selTerm, selItem, sel.index).sheet.name : ''} closeLabel={q.close}>
        {selItem && sel && selTerm && (
          <ItemSheetBody
            view={itemViews(selTerm, selItem, sel.index).sheet}
            status={selItem.kind === 'credits' ? null : selItem.status}
            statusOptions={(selItem.kind === 'course' ? (['planned', 'enrolled', 'dropped'] as const) : (['planned', 'enrolled', 'done', 'dropped'] as const)).map((s) => ({ id: s, label: selItem.kind === 'course' && s === 'enrolled' ? ko.inProgressTag : STATUS_TEXT[s] }))}
            onStatus={(s) => {
              // 마침으로 바뀌는 순간(교과 밖 항목) 짧은 진동(D-013)
              if (selItem.kind !== 'course' && s === 'done') haptic();
              setStatus(sel.term, sel.index, s);
            }}
            term={sel.term}
            termOptions={termOptions}
            onMove={(to) => {
              const from = sel;
              itemSheet.closeThen(() => {
                moveTo(from.term, from.index, to, null);
                showToast(q.item.moved(termLabel(to)));
              });
            }}
            onRemove={() => {
              const from = sel;
              const name = itemViews(selTerm, selItem, sel.index).sheet.name;
              itemSheet.closeThen(() => {
                removeItem(from.term, from.index);
                showToast(q.item.removed(name));
              });
            }}
            onEclass={() => showToast('이클래스 강의실로 연결돼요(학교 연동 후)')}
            extra={
              <>
                {selItem.kind === 'course' && imagineOpen.has(sel.term) && semesterOf(student, sel.term) === 2 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <Tag tone={imagineOfferings().has(selItem.code) ? 'success' : 'gray'}>{imagineOfferings().has(selItem.code) ? ko.sources.imagineOffered : ko.sources.imagineCheck}</Tag>
                    <Chip on={selItem.source === 'imagine-summer'} onClick={() => setImagine(sel.term, sel.index, selItem.source !== 'imagine-summer')}>
                      {selItem.source === 'imagine-summer' ? ko.sources.imagineBack : ko.sources.imagineMove}
                    </Chip>
                  </div>
                )}
                {selItem.kind === 'custom' && selItem.source === 'kmooc' && !selItem.season && sel.term >= current && (
                  <KmoocPanel key={`${sel.term}:${selItem.id}`} item={selItem} onChange={(next) => setItem(sel.term, sel.index, next)} />
                )}
                {selItem.kind === 'custom' && selItem.recognition === 'major-request' && (
                  <label className="flex min-h-[44px] items-center gap-2 text-caption">
                    <input type="checkbox" checked={selItem.majorApproved} onChange={(e) => setApproved(sel.term, sel.index, e.target.checked)} />
                    {selItem.majorApproved ? ko.sources.majorApproved : ko.sources.majorPending}
                  </label>
                )}
              </>
            }
          />
        )}
      </Sheet>
    </div>
  );
}

function AddItem({ term, roadmap, onAdd, onClose, kinds = ALL_KINDS }: { term: number; roadmap: Roadmap; onAdd: (item: PlanItem) => void; onClose: () => void; /** 고를 수 있는 항목 종류(지도의 줄에서 "+"로 열면 그 줄에 맞는 것만) */ kinds?: readonly AddKind[] }) {
  const { student, showToast } = useApp();
  const [kind, setKind] = useState<AddKind>(kinds[0] ?? 'course');
  const [name, setName] = useState('');
  const [points, setPoints] = useState('40');
  // 학사제도 "현장실습 학기": 학업이수가이드의 현장실습 과정을 고르면 인정 학점 칸으로 넣는다(졸업장 미리보기의 산학협력)
  const [practicum, setPracticum] = useState('');
  const isPracticum = kind === 'program' && name === PRACTICUM_CHOICE;
  const { studyStyle } = useStyleStore();
  const [styleFilters, setStyleFilters] = useState<StyleFilter[]>([]);
  const [styleSort, setStyleSort] = useState<StyleSort>('default');
  const groups = useMemo(() => {
    try {
      return courseOptions(student, roadmap, term, cur, { studyStyle, styles: courseStyles });
    } catch {
      return [];
    }
  }, [student, roadmap, term, studyStyle]);
  const [group, setGroup] = useState(0);
  const g = groups[Math.min(group, groups.length - 1)];
  // 교양: "선택필수교양 · 영역별" 필터. 안 채운 영역 과목은 계산 모듈(courseOptions)이 이미 위로 올려 둔다.
  const [areaFilter, setAreaFilter] = useState('');
  const liberalAreas = g?.area === 'liberal' ? [...new Set(g.options.flatMap((o) => (o.liberalArea ? [o.liberalArea] : [])))] : [];
  const byArea = !g ? [] : areaFilter === '' ? g.options : areaFilter === '#open' ? g.options.filter((o) => o.fillsOpenArea) : g.options.filter((o) => o.liberalArea === areaFilter);
  // 수업 스타일 필터·정렬(수업계획서 기준). 요건 계산과 상관없이 보이는 목록만 줄인다
  // 외부사이버(한양사이버·KCU) 과목만 보기
  const [cyberOnly, setCyberOnly] = useState(false);
  const hasCyber = !!g && g.options.some((o) => sourceOfCode(o.code) === 'cyber');
  const styled = filterByStyle(cyberOnly ? byArea.filter((o) => sourceOfCode(o.code) === 'cyber') : byArea, courseStyles, styleFilters, styleSort);
  const shown = styled.items;
  return (
    <div className="rounded-box border border-blue bg-card p-2">
      <div className="mb-2 flex flex-wrap gap-1">
        {(
          [
            ['course', '교과'],
            ['activity', '비교과'],
            ['program', '학사제도'],
            ['external', '교외활동'],
            ['overseas', '해외'],
          ] as const
        ).filter(([k]) => kinds.includes(k)).map(([k, l]) => (
          <Chip key={k} on={kind === k} onClick={() => setKind(k)}>
            {l}
          </Chip>
        ))}
        <button onClick={onClose} className="ml-auto min-h-[44px] px-2 text-caption text-muted">
          닫기
        </button>
      </div>
      {kind === 'course' &&
        (groups.length === 0 ? (
          <p className="text-caption text-muted">이 학기에 더 넣을 수 있는 과목이 없어요.</p>
        ) : (
          <>
            <p className="mb-1 text-caption text-muted">{semesterOf(student, term)}학기에 열리고 아직 듣지 않은 과목만 보여요</p>
            <Select
              label="영역"
              value={String(group)}
              onChange={(v) => {
                setGroup(Number(v));
                setAreaFilter('');
              }}
              className="mb-2 w-full"
            >
              {groups.map((x, i) => (
                <option key={x.title} value={i}>
                  {x.title} ({x.options.length})
                </option>
              ))}
            </Select>
            {liberalAreas.length > 0 && (
              <div role="group" aria-label={ko.liberal.filterTitle} className="mb-2 flex flex-wrap gap-x-2">
                <Chip on={areaFilter === ''} onClick={() => setAreaFilter('')}>
                  {ko.liberal.filterAll}
                </Chip>
                {g.options.some((o) => o.fillsOpenArea) && (
                  <Chip on={areaFilter === '#open'} onClick={() => setAreaFilter('#open')}>
                    {ko.liberal.filterOpen}
                  </Chip>
                )}
                {liberalAreas.map((a) => (
                  <AreaChip key={a} area={a} on={areaFilter === a} onClick={() => setAreaFilter(a)} />
                ))}
              </div>
            )}
            {hasCyber && (
              <div className="mb-2">
                <Chip on={cyberOnly} onClick={() => setCyberOnly((x) => !x)}>
                  {ko.sources.cyberFilter}
                </Chip>
              </div>
            )}
            <StyleFilterBar filters={styleFilters} onFilters={setStyleFilters} sort={styleSort} onSort={setStyleSort} />
            {(styleFilters.length > 0 || styleSort !== 'default') && <p className="mb-1 text-caption tabular-nums text-muted">{styled.count}</p>}
            {shown.length === 0 && <p className="text-caption text-muted">{ko.courseStyle.filterEmpty}</p>}
            <ul className="max-h-72 space-y-1 overflow-y-auto">
              {shown.map((o) => (
                <li key={o.code}>
                  <button
                    data-testid="course-option"
                    onClick={() => {
                      onAdd({ kind: 'course', code: o.code, area: o.area as Area, status: 'planned' });
                      showToast(`${o.name}을 넣었어요`);
                    }}
                    className="hdh-press flex min-h-[44px] w-full items-center gap-2 rounded-box bg-tint2 px-2 py-1 text-left text-caption"
                  >
                    <span className="flex-1">
                      <b className="text-body">{o.name}</b>{' '}
                      <span className="inline-flex flex-wrap items-center gap-1 align-middle">
                        {o.category ? <CreditKindTag label={o.category} /> : o.liberalArea ? <AreaChip area={o.liberalArea} /> : null}
                        <span className="tabular-nums">{o.credits}학점</span>
                      </span>
                      {o.fillsOpenArea && (
                        <span className="ml-1">
                          <Tag tone="warn">{ko.liberal.openTag}</Tag>
                        </span>
                      )}
                      <span className="mt-1 block">
                        <StyleChips code={o.code} />
                      </span>
                      {o.blockedBy.length > 0 && <span className="block text-muted">먼저: {o.blockedBy.map(courseName).join(', ')}</span>}
                      {courseOptionHints(o, cur).map((h) => (
                        <span key={h} className="block text-muted">
                          {h}
                        </span>
                      ))}
                    </span>
                    <Icon name="plus" size={16} className="text-blue" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        ))}
      {kind === 'overseas' && (
        <AddOverseas
          term={term}
          roadmap={roadmap}
          onAdd={(item) => {
            onAdd(item);
            showToast(`${ko.josa.eul(item.kind === 'overseas' ? item.name : '')} 넣었어요`);
            onClose();
          }}
        />
      )}
      {kind !== 'course' && kind !== 'overseas' && (
        <div className="space-y-2">
          {kind === 'program' ? (
            <Select label="학사제도" value={name} onChange={setName} className="w-full">
              <option value="">고르기</option>
              {PROGRAM_CHOICES.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </Select>
          ) : (
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={kind === 'activity' ? '프로그램 이름(예: HSP 프로젝트)' : '활동 이름(예: 토익 응시, 인턴)'} className={`w-full ${FIELD}`} />
          )}
          {kind === 'activity' && (
            <input value={points} onChange={(e) => setPoints(e.target.value.replace(/\D/g, ''))} inputMode="numeric" aria-label="포인트" className={`w-24 ${FIELD}`} />
          )}
          {isPracticum && (
            <>
              <Select label={ko.practicum.pick} value={practicum} onChange={setPracticum} className="w-full">
                <option value="">{ko.practicum.pickNone}</option>
                {practicumRules().programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {ko.practicum.option(p.name, p.credits)}
                  </option>
                ))}
              </Select>
              <p className="text-caption text-muted">{ko.practicum.note}</p>
            </>
          )}
          <Button
            full
            disabled={!name.trim()}
            onClick={() => {
              const n = name.trim();
              if (isPracticum && practicum) {
                onAdd(newPracticumItem(practicum));
                showToast(ko.practicum.added);
              } else onAdd(kind === 'activity' ? { kind, name: n, points: Number(points || 0), status: 'planned' } : { kind, name: n, status: 'planned' });
              setName('');
              setPracticum('');
            }}
          >
            넣기
          </Button>
        </div>
      )}
    </div>
  );
}

/** 직무 이름(목표를 정했다는 토스트에 쓴다) */
const packageJobName = (id: string): string | null => loadJobs().find((j) => j.id === id)?.name ?? null;

/** 졸업 후 5년(시트 안): 1~5년 차를 한 줄씩 */
function AfterGraduation({ roadmap }: { roadmap: Roadmap }) {
  const { updateRoadmap } = useApp();
  // AK-2: 빈 칸은 하나만 보이고 "더하기"로 다음 해를 연다
  const [extra, setExtra] = useState(0);
  const { rows, canAdd } = afterRows(roadmap.afterGraduation, extra);
  const set = (year: number, text: string) =>
    updateRoadmap(roadmap.id, (r) => ({ ...r, afterGraduation: [...r.afterGraduation.filter((a) => a.year !== year), ...(text ? [{ year, text }] : [])].sort((a, b) => a.year - b.year) }));
  return (
    <div className="space-y-2 p-4" data-after-graduation>
      <p className="text-caption text-muted">{ko.roadmapMap.afterHint}</p>
      {rows.map((r) => (
        <label key={r.year} className="block text-caption text-muted">
          {ko.roadmapMap.afterYear(r.year)}
          <textarea value={r.text} maxLength={500} onChange={(e) => set(r.year, e.target.value)} rows={2} className="mt-1 w-full rounded-box border border-field p-2 text-body text-ink" placeholder={r.year === 1 ? '예: 데이터 직무 신입으로 입사' : ''} />
        </label>
      ))}
      {canAdd && (
        <button type="button" onClick={() => setExtra((n) => n + 1)} data-after-add className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
          <Icon name="plus" size={16} /> {ko.roadmapMap.afterAdd}
        </button>
      )}
    </div>
  );
}

/** 교양 영역 칩(인문학·사회과학·자연과학 및 정보기술·예술과 체육·융합교양). onClick을 주면 고르기 칩. 고르면 파란 바탕 */
function AreaChip({ area, on, onClick }: { area: string; on?: boolean; onClick?: () => void }) {
  const look = on ? 'border border-blue bg-blue text-on-blue' : (liberalAreaClass(area)?.chip ?? 'border border-line bg-card text-ink');
  const face = <span className={`inline-flex min-h-8 items-center rounded-chip px-2 text-caption font-semibold ${look}`}>{area}</span>;
  if (!onClick) return face;
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className="hdh-press inline-flex min-h-[44px] items-center">
      {face}
    </button>
  );
}
