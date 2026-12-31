'use client';

// 짜는 보드(AM-2, D-045): 머리(목표 · 졸업 시기 · 로드맵 고르기) → 남은 학점 막대 → 고칠 점 한 줄 → 학년 × 학기 보드.
// 옛 한 장 지도 · 학기 상세 · 진단 카드를 보드 하나로 합쳤다. 그때의 기능이 간 자리는 docs/measure/roadmap-board.md.
// 계산은 lib, 화면 값은 ../board.ts · ../checkPanel.ts · ../review.ts가 한다. 이 파일은 상태와 편집만 맡는다.
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { afterRoad } from '@/content/afterRoad';
import { build } from '@/content/build';
import { careerGoal } from '@/content/careerGoal';
import { courseRows } from '@/content/courseRows';
import { ko } from '@/content/ko';
import { records } from '@/content/records';
import { simple as simpleText } from '@/content/simple';
import type { Area } from '@/lib/curriculum/schema';
import { selectBundle } from '@/lib/curriculum/load';
import { assess, termLabel } from '@/lib/engine';
import { imagineOfferings, sourceOfCode } from '@/lib/curriculum/credit-sources';
import { NO_GOAL, afterFromOther, careerPackage, goalItemOf, goalLinks, jobById, roadmapGoal, withGoalJob, wordHits } from '@/lib/career';
import { CAREER_STEP_IDS } from '@/lib/career/careerSteps';
import { careerStartPlan } from '@/lib/career/startPlan';
import { addRest } from '@/lib/change';
import { goalCourseCodes } from '@/lib/career/goalCourses';
import { INFO_KINDS, alertsFor, loadCalendar } from '@/lib/calendar';
import { autoPlanActivities, calendarOf, checkRoadmap, criticalPath, fillSlot, moveItem as movedRoadmap, overseasData, placeRemaining, programOf, remainingTerms, semesterOf, type PlanItem, type PlanTerm, type Roadmap } from '@/lib/roadmap';
import { JOB_OF, cur, passedCodes, termEnded, thisSemester, todayIso } from '@/features/demo/data';
import { pathOf, useApp } from '@/features/demo/appContext';
import { Basis } from '@/features/demo/Basis';
import { UndoIcons } from '@/features/demo/Undo';
import { alertName, calendarProfile } from '@/features/calendar/viewModel';
import { useRecommended } from '@/features/consult/components/ConsultTodos';
import { usePackageData } from '@/features/career/usePackageData';
import { useStyleStore } from '@/features/courseStyle/store';
import { courseStyles } from '@/features/courseStyle/components/CourseStyle';
import { kmoocItemView } from '@/features/creditSources/kmoocView';
import { KmoocPanel } from '@/features/creditSources/components/KmoocPanel';
import { OverseasPanel } from '@/features/overseas/components/Overseas';
import { overseasItemSub } from '@/features/overseas/viewModel';
import { haptic } from '@/components/haptics';
import { Icon } from '@/components/icons';
import { motionMs } from '@/components/motion';
import { useOpenPageInfo } from '@/components/pageInfo';
import { Sheet, useSheetState } from '@/components/sheet';
import { store } from '@/components/storage';
import { Button, Chip, STATUS_TEXT, Tag } from '@/components/ui';
import { takeAutoPlanRequest } from '../autoPlanRequest';
import { buildBoard, buildLiberalLine, buildMove, buildNext, buildPick, courseFacts, itemName, needBars, partnerName, recordDoubts, type MoveChoice, type NeedBar, type NextIssue, type PickChoice } from '../board';
import { courseName } from '@/features/names';
import { buildCheckPanel, itemPlaces, type RoadmapBasis } from '../checkPanel';
import { buildGoalHead } from '../goal';
import { takeGoalSheetRequest } from '../goalRequest';
import { roadmapMenu, simpleMenu, type RoadmapMenuItem, type RoadmapMenuOpen } from '../menu';
import { requestNewRoadmap } from '../onePageRequest';
import { certLane as certText } from '@/content/certLane';
import { claimMajors } from '../recordFix';
import { claimable } from '@/features/entry/viewModel';
import { useProfessors } from '../useProfessors';
import { buildRemaining, type RemainingRow } from '../remaining';
import { buildReviewView, reviewOf } from '../review';
import type { RoadId } from '../roads';
import { buildTray, hasMissing, isBuilding, placeRest, trayChoices, trayTarget, withTerms, type TrayItem } from '../tray';
import { buildFinish, buildGuide, buildNeedLeft, buildPuzzle, nextPiece, pickSlots, termRoom, type PickOptions } from '../puzzle';
import { problemText } from '../viewModel';
import { BoardHead } from './BoardHead';
import { BoardItemSheet } from './BoardSheet';
import { LiberalLine } from './LiberalLine';
import type { CheckPanelActions } from './CheckPanel';
import { BuildSteps, CourseTray } from './CourseTray';
import { ShiftOnce, ShiftPick } from './CourseReviews';
import { VacationHelp } from './VacationHelp';
import { Board, NeedBars, NextLine, Term, toneOf, type BoardActions } from './RoadmapBoard';
import { DonePanel, Overview, FillPanel, FinishCard, GuideRoadmap, PanelTabs, PuzzleBoard } from './SimpleRoadmap';
import { markRoadDone, setSimpleView, useSimpleView } from '@/features/app/simpleView';
import { GoalLane } from './GoalLane';
import { ItemSheetBody } from './RoadmapItem';
import { MoreMenu } from './RoadmapHead';
import { RemainingList } from './RemainingList';
import { RoadmapPicker } from './RoadmapPicker';
import { RoadmapExport } from './ShareBar';
import { PICK_ATTR, usePickUp, type DropHint, type Dropped } from './pickUp';

// 눌러야 열리는 시트의 내용은 열 때 받는다
const TermSheetBody = dynamic(() => import('./TermSheet').then((m) => m.TermSheetBody));
const CheckSheetBody = dynamic(() => import('./CheckSheet').then((m) => m.CheckSheetBody));
const AfterRoadBody = dynamic(() => import('./AfterRoad').then((m) => m.AfterRoadBody));
const AutoPlanSection = dynamic(() => import('./AutoPlan').then((m) => m.AutoPlanSection));
const GoalPackage = dynamic(() => import('@/features/career/components/Career').then((m) => m.GoalPackage));

// 보드 아래라 보드를 그린 뒤에 받는다(처음 받는 JS 예산)
const CertLane = dynamic(() => import('./CertLane').then((m) => m.CertLane), { ssr: false });
// 간단히 보기의 골라 쓰기(D-078). 화면 아래라 로드맵을 그린 뒤에 받는다
const ToolCards = dynamic(() => import('@/features/hub/components/ToolCards').then((m) => m.ToolCards), { ssr: false });
// 학기 옆 시간표(D-087). 학교 시간표 자료가 커서 로드맵을 그린 뒤에 받는다
const TermWeek = dynamic(() => import('@/features/timetable/components/TermWeek').then((m) => m.TermWeek), { ssr: false });
/** 주간 · 야간을 한 번 물었는지(D-078) */
const SHIFT_ASKED = 'hdh-once:shift-asked';

const PROGRAM_LINKS: Record<string, string> = {
  마이크로디그리: 'https://www.hansung.ac.kr/hansung/6215/subview.do',
  현장실습: 'https://www.hansung.ac.kr/hansung/6157/subview.do',
  졸업종합시험: 'https://www.hansung.ac.kr/hansung/6234/subview.do',
};
const calendarData = loadCalendar();
/** 넣을 과목 목록에서 끌기 시작한 것(보드의 학기는 1부터다) */
const FROM_TRAY = 0;
/** 트랙별 남은 과목에서 끌기 시작한 것 */
const FROM_LEFT = -1;
const b = ko.roadmapBoard;

function itemLink(item: PlanItem): string | null {
  if (item.kind === 'program' || item.kind === 'external') return item.link ?? Object.entries(PROGRAM_LINKS).find(([k]) => item.name.includes(k))?.[1] ?? null;
  return null;
}

/** 막대의 아래 글을 바꾼다. 화면 낭독기 이름에도 같은 글이 들어간다 */
const withNote = (x: NeedBar, note: string, split: boolean): NeedBar => ({ ...x, note, split, aria: b.need.aria(x.name, x.text, note, x.done) });

export function RoadmapEditor() {
  const app = useApp();
  const { student, studentId, roadmaps, openRoadmapId, updateRoadmap, setRepresentative, showToast, go, log, isDept, me, fixMe } = app;
  const router = useRouter();
  const openInfo = useOpenPageInfo();
  const roadmap = roadmaps.find((r) => r.id === openRoadmapId) ?? roadmaps[0];
  const q = ko.roadmapSimple;
  const current = student.completedTerms + 1;
  const { studyStyle } = useStyleStore();
  const recommended = useRecommended();

  // ----- 계산: 로드맵 하나에서 모두 나온다 -----
  const [basisPick, setBasisPick] = useState<RoadmapBasis | undefined>(undefined);
  const inSession = useMemo(() => thisSemester(), []);
  const check = useMemo(() => checkRoadmap(student, roadmap, cur), [student, roadmap]);
  const panel = useMemo(() => buildCheckPanel({ student, roadmap, cur, basis: basisPick, inSession }), [student, roadmap, basisPick, inSession]);
  const places = useMemo(() => itemPlaces(student, panel.roadmap, cur, panel.moved, panel.hues), [student, panel.roadmap, panel.moved, panel.hues]);
  const path = useMemo(() => (panel.check.combinationError ? null : criticalPath(student, panel.roadmap, cur, { check: panel.check })), [student, panel]);
  const goal = useMemo(() => roadmapGoal(roadmap, JOB_OF[studentId] ?? (studentId === 'me' ? me?.goals.jobId : undefined)), [roadmap, studentId, me]);
  const { data: packData, failed: packFailed } = usePackageData();
  const { file: teachers } = useProfessors();
  const pkg = useMemo(() => (goal.kind === 'job' && packData ? careerPackage(goal.job, student, roadmap, packData) : null), [goal, student, roadmap, packData]);
  const certInput = useMemo(() => (packData ? { student, roadmap, cur, certs: packData.certs, cal: calendarData, today: todayIso(), goal: pkg && goal.kind === 'job' ? { job: goal.job.name, ids: pkg.certs.map((c) => c.id) } : null } : null), [packData, student, roadmap, pkg, goal]);
  const links = useMemo(() => (pkg ? goalLinks(pkg, roadmap) : null), [pkg, roadmap]);
  const head = useMemo(() => buildGoalHead({ goal, links, panel, waiting: packData ? null : packFailed ? 'failed' : 'loading' }), [goal, links, panel, packData, packFailed]);
  const notices = useMemo(
    () =>
      alertsFor(calendarData, calendarProfile(student, cur), todayIso())
        .filter((a) => a.kind !== 'registration' && a.kind !== 'freshman-registration' && a.kind !== 'drop' && !INFO_KINDS.has(a.kind))
        .map((a) => ({ title: alertName(a, isDept), period: ko.calendar.period(a.start, a.end), soon: a.soon })),
    [student, isDept],
  );
  const bars = useMemo(() => needBars(student, panel.roadmap, cur, panel.check, panel.hues), [student, panel]);
  // 목표와 이어진 자리: 이름이 맞는 과목 · 자격증 · 비교과, 그리고 학교 진로 비교과 · 학사제도 · 직접 할 일
  const goalMarks = useMemo(() => {
    const at = panel.roadmap.terms.flatMap((t) => t.items.map((item, i) => ({ item, key: `${t.term}:${i}` })));
    const mine = (item: PlanItem) =>
      item.kind === 'program' || item.kind === 'external' || (item.kind === 'activity' && !!item.programId && CAREER_STEP_IDS.has(item.programId)) || (!!pkg && !(item.kind === 'course' && pkg.fromTracks.length > 0) && goalItemOf(item, pkg) !== null);
    return new Set(goal.kind === 'none' ? [] : at.filter((x) => mine(x.item)).map((x) => x.key));
  }, [panel, pkg, goal]);
  const review = useMemo(() => reviewOf({ student, roadmap: panel.roadmap, cur, check: panel.check, path, links }), [student, panel, path, links]);
  const next = useMemo(() => buildNext({ roadmap: panel.roadmap, cur, check: panel.check, review, view: buildReviewView(review, cur, panel.outcome?.reason ?? null), notices, current }), [panel, review, notices, current]);

  // 짜는 중(AO-1): 아직 졸업 학점이 모자란 로드맵이면 고칠 점 대신 짜는 순서와 넣을 과목을 보인다
  const goalCodes = useMemo(() => new Set(goal.kind === 'job' ? goalCourseCodes(student, roadmap, cur, goal.job.id) : []), [goal, student, roadmap]);
  const missing = hasMissing(roadmap, check);
  const building = isBuilding(student, roadmap, check);
  const tray = useMemo(() => (missing ? buildTray({ student, roadmap, cur, goalCodes, teachers }) : null), [missing, student, roadmap, goalCodes, teachers]);
  const [trayPick, setTrayPick] = useState<number | null>(null);
  // 과목 고르기 창과 "한 번에 넣기"가 같은 순서로 고르게
  const pickOptions = useMemo<PickOptions>(() => ({ teachers, goalCodes, goalWord: goal.kind === 'job' ? (name) => wordHits(goal.job.id, name, goal.job.keywords).length > 0 : undefined, style: { studyStyle, styles: courseStyles } }), [teachers, goalCodes, goal, studyStyle]);

  // 간단히 보기(AO-5 → D-078 퍼즐): 학기 하나가 조각 하나. 누른 학기, 없으면 다음에 맞출 학기, 다 맞췄으면 다음에 다닐 학기를 본다
  const simple = useSimpleView();
  const puzzle = useMemo(() => (simple && !check.combinationError ? buildPuzzle({ student, roadmap, cur, check, tray, pick: pickOptions }) : null), [simple, student, roadmap, check, tray, pickOptions]);
  const finish = useMemo(() => (puzzle ? buildFinish({ puzzle, check: panel.check, review, next }) : null), [puzzle, panel, review, next]);
  const [termPick, setTermPick] = useState<number | null>(null);
  const taking = roadmap.terms.some((t) => t.term === current && t.items.some((i) => i.kind === 'course' && i.status === 'enrolled'));
  const focus = termPick ?? puzzle?.next ?? (taking ? current + 1 : current);
  const trayNow = puzzle ? (tray?.terms.find((t) => t.term === focus) ?? null) : (tray?.terms.find((t) => t.term === trayPick) ?? tray?.terms[0] ?? null);
  // 트랙별 남은 과목(AO-4): 짜는 중이면 추천 과목 옆 탭, 아니면 단추로 연다
  const remaining = useMemo(() => buildRemaining(student, roadmap, cur, check, teachers), [student, roadmap, check, teachers]);
  const leftRows = useMemo(() => remaining.flatMap((u) => u.groups.flatMap((g) => g.rows.filter((r) => !r.planned))), [remaining]);
  const [leftOpen, setLeftOpen] = useState(false);
  const years = useMemo(() => buildBoard({ student, roadmap: tray ? withTerms(panel.roadmap, tray.terms.map((t) => t.term)) : panel.roadmap, cur, check: panel.check, places, goalMarks, canFix: studentId === 'me', ended: studentId === 'me' && termEnded(calendarOf(student, current)) }), [student, panel, places, goalMarks, tray, studentId, current]);
  // 성적표를 잘못 읽은 학기(내 정보): 보드 위에서 바로 고치러 간다(결정 78)
  const doubt = useMemo(() => (studentId === 'me' ? (recordDoubts(student, panel.roadmap, cur)[0] ?? null) : null), [studentId, student, panel]);
  // 성적표에 일반선택으로 적힌 내 전공 과목(결정 79): 물어보고 전공으로 센다
  const toClaim = useMemo(() => (studentId === 'me' ? claimable(cur, student).length : 0), [studentId, student]);
  const claimed = studentId === 'me' ? student.records.filter((r) => r.claimed).length : 0;
  const claim = (on: boolean) => {
    if (!me) return;
    const next = claimMajors(me, student, roadmap, cur, on);
    fixMe(next.info, next.roadmap);
    showToast(on ? records.claim.done(toClaim) : records.claim.undone);
  };
  const liberal = useMemo(() => {
    const bundle = panel.check.combinationError ? null : selectBundle(cur, student);
    const legacy = new Set(bundle?.common.liberalRules?.legacyAreaCredit.flatMap((l) => l.codes) ?? []);
    return buildLiberalLine(assess(student, cur).report, panel.check, cur, legacy);
  }, [student, panel]);

  const terms = years.flatMap((y) => y.terms);
  const box = puzzle ? (terms.find((t) => t.term === focus) ?? terms.find((t) => !t.past)) : undefined;
  const piece = puzzle?.pieces.find((p) => p.term === box?.term);
  const slots = box && piece ? box.cells.filter((c) => piece.slots.includes(c.index)) : [];
  // 완성을 한 번 기억한다: 메뉴가 이 값만 보고 원래대로 돌아온다
  const complete = !!finish?.complete;
  useEffect(() => {
    if (complete && studentId === 'me') markRoadDone();
  }, [complete, studentId]);
  // 화면의 단계가 학생이 누른 일로 바뀌면 초점을 새 제목으로 옮기고, 퍼즐이 화면 밖이면 보이게 한다
  const stage = !puzzle ? '' : complete ? 'complete' : finish?.issue ? `issue:${finish.issue.id}` : `${piece?.open ? 'fill' : 'done'}:${box?.term}`;
  const heading = useRef<HTMLHeadingElement>(null);
  const boxAt = useRef<HTMLDivElement>(null);
  const stay = useRef(false);
  const was = useRef({ stage, roadmap, termPick, simple });
  useEffect(() => {
    const w = was.current;
    was.current = { stage, roadmap, termPick, simple };
    if (!simple || !w.simple || roadmap.id !== w.roadmap.id) return;
    const picked = termPick !== w.termPick;
    // 아래 4년 추천에서 넣었으면 보던 자리에 그대로 둔다(D-088)
    if (stay.current) {
      stay.current = false;
      return;
    }
    if (stage !== w.stage && (picked || roadmap !== w.roadmap)) {
      heading.current?.focus({ preventScroll: true });
      const top = document.querySelector('[data-puzzle]');
      if (top && top.getBoundingClientRect().top < 72) top.scrollIntoView({ block: 'start' });
    } else if (picked && termPick !== null && !stage.startsWith('fill') && !stage.startsWith('done')) {
      // 다 맞춘 뒤 조각을 누르면 그 학기 상자로
      boxAt.current?.focus({ preventScroll: true });
      boxAt.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [stage, roadmap, termPick, simple]);
  const [shiftAsked, setShiftAsked] = useState(() => store.getItem(SHIFT_ASKED) === '1');
  const markShift = () => {
    if (!simple || shiftAsked || studentId !== 'me') return;
    store.setItem(SHIFT_ASKED, '1');
    setShiftAsked(true);
  };
  const askShift = !shiftAsked && !student.shift;

  // ----- 시트 -----
  const itemSheet = useSheetState();
  const termSheet = useSheetState();
  const autoSheet = useSheetState();
  const goalSheet = useSheetState();
  const checkSheet = useSheetState();
  const afterSheet = useSheetState();
  const exportSheet = useSheetState();
  const [road, setRoad] = useState<RoadId>('job');
  const openRoad = (id: RoadId) => {
    setRoad(id);
    afterSheet.show();
  };
  const degree = panel.outcome ? (panel.outcome.later ?? panel.outcome.date) : null;
  const [sel, setSel] = useState<{ term: number; index: number } | null>(null);
  const [termSel, setTermSel] = useState(current);
  const [need, setNeed] = useState<string | null>(null);
  const [fitFirst, setFitFirst] = useState(false);
  const [imagineOpen, setImagineOpen] = useState<ReadonlySet<number>>(new Set());
  // 다른 화면에서 "이 기준으로 자동 배치 보기" · "목표 보기"로 왔으면 그 시트를 연다(한 번)
  const [autoAsked] = useState(() => takeAutoPlanRequest());
  const [goalAsked] = useState(() => takeGoalSheetRequest());
  useEffect(() => {
    if (autoAsked) autoSheet.show();
    else if (goalAsked) goalSheet.show();
    // 처음 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ----- 편집 -----
  const setTerms = (fn: (terms: PlanTerm[]) => PlanTerm[]) => updateRoadmap(roadmap.id, (r) => ({ ...r, terms: fn(r.terms).filter((t) => t.items.length > 0 || t.goal).sort((x, y) => x.term - y.term) }));
  const withTerm = (terms: PlanTerm[], term: number, fn: (t: PlanTerm) => PlanTerm) => (terms.some((t) => t.term === term) ? terms.map((t) => (t.term === term ? fn(t) : t)) : [...terms, fn({ term, items: [] })]);
  const editItem = (term: number, index: number, fn: (i: PlanItem) => PlanItem) => setTerms((terms) => withTerm(terms, term, (t) => ({ ...t, items: t.items.map((it, i) => (i === index ? fn(it) : it)) })));
  const addItem = (term: number, item: PlanItem) => {
    haptic();
    setTerms((terms) => withTerm(terms, term, (t) => ({ ...t, items: [...t.items, item] })));
  };
  const nameAt = (term: number, index: number) => {
    const item = roadmap.terms.find((t) => t.term === term)?.items[index];
    return item ? partnerName(item, roadmap, cur) : '';
  };

  // 옮긴 칸: 학기 테두리가 한 번 빛나고, 끌어 놓은 과목은 놓은 자리에서 제자리로 스프링. 초점은 옮긴 과목으로 가되 화면은 스크롤하지 않는다
  const [landed, setLanded] = useState<{ term: number; index: number; n: number; at: Dropped['at'] | null } | null>(null);
  const seen = useRef(0);
  useLayoutEffect(() => {
    if (!landed || seen.current === landed.n) return;
    seen.current = landed.n;
    const el = [...document.querySelectorAll<HTMLElement>(`[${PICK_ATTR}="${landed.term}:${landed.index}"]`)].find((x) => x.offsetParent !== null);
    if (!el) return;
    el.focus({ preventScroll: true });
    if (!landed.at || motionMs('spring-release') === 0) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--land-x', `${landed.at.x - r.left}px`);
    el.style.setProperty('--land-y', `${landed.at.y - r.top}px`);
    el.classList.add('hdh-settle');
    el.addEventListener('animationend', () => el.classList.remove('hdh-settle'), { once: true });
  }, [landed]);
  const moveTo = (from: number, index: number, to: number, swapIndex: number | null, at: Dropped['at'] | null) => {
    const name = nameAt(from, index);
    const partner = swapIndex === null ? null : nameAt(to, swapIndex);
    const landing = swapIndex ?? roadmap.terms.find((t) => t.term === to)?.items.length ?? 0;
    haptic();
    updateRoadmap(roadmap.id, (r) => movedRoadmap(r, from, index, to, swapIndex));
    setLanded((l) => ({ term: to, index: landing, n: (l?.n ?? 0) + 1, at }));
    showToast(partner ? b.sheet.swapped(name, partner) : b.sheet.movedTo(name, termLabel(to)));
  };
  const context = { student, roadmap, cur, check };
  // 넣을 과목에서: 0번째 학기에서 옮기는 것과 같다
  const trayMoves = (index: number): MoveChoice[] => (trayNow?.items[index] ? trayChoices(context, trayNow.items[index].rest) : []);
  const land = (item: TrayItem, to: number, at: Dropped['at'] | null) => {
    haptic();
    const next = placeRest(roadmap, item.rest, to);
    const same = (i: PlanItem) => (i.kind === 'course' && item.rest.item.kind === 'course' ? i.code === item.rest.item.code : i === item.rest.item);
    const index = next.terms.find((t) => t.term === to)?.items.findIndex(same) ?? 0;
    updateRoadmap(roadmap.id, (r) => placeRest(r, item.rest, to));
    setLanded((l) => ({ term: to, index, n: (l?.n ?? 0) + 1, at }));
    // 다음에 놓을 것도 같은 학기에서 이어 고른다
    setTrayPick(trayNow?.term ?? null);
    if (simple) setTermPick(focus);
    markShift();
    showToast(build.tray.added(item.name, termLabel(to)));
    log('roadmap_tray', { how: at ? 'drag' : 'tap' });
    // 과목을 나중에 고르는 칸이면 넣자마자 고르는 창을 연다
    if (simple && item.slot) openItem(to, index);
  };
  /** 아래 4년 추천에서: 추천 학기에 넣고 화면은 그대로 둔다. 초점은 그 학기 이름으로 */
  const addGuide = (item: TrayItem) => {
    const to = trayTarget(trayChoices(context, item.rest), item.rest.term);
    if (to === null) return showToast(build.tray.noRoom(item.name));
    haptic();
    const next = placeRest(roadmap, item.rest, to);
    const index = next.terms.find((t) => t.term === to)?.items.findIndex((i) => i === item.rest.item || (i.kind === 'course' && item.rest.item.kind === 'course' && i.code === item.rest.item.code)) ?? 0;
    stay.current = true;
    document.querySelector<HTMLElement>(`[data-guide-term="${to}"] h3`)?.focus({ preventScroll: true });
    updateRoadmap(roadmap.id, (r) => placeRest(r, item.rest, to));
    // 보고 있던 학기를 그대로 둔다
    setTermPick(focus);
    showToast(build.tray.added(item.name, termLabel(to)));
    log('roadmap_tray', { how: 'guide' });
    if (item.slot) openItem(to, index);
  };
  const dropTray = (index: number, to: number, at: Dropped['at']) => {
    const item = trayNow?.items[index];
    const c = trayMoves(index).find((x) => x.term === to);
    if (!item) return;
    if (!c) return showToast(b.sheet.block.past);
    if (c.state !== 'ok') return showToast(c.note);
    land(item, to, at);
  };
  const tapTray = (item: TrayItem) => {
    const to = trayTarget(trayChoices(context, item.rest), item.rest.term);
    if (to === null) return showToast(build.tray.noRoom(item.name));
    land(item, to, null);
  };
  const landRemaining = (row: RemainingRow, to: number, at: Dropped['at'] | null) => {
    haptic();
    const next = placeRemaining(roadmap, row, to, cur);
    const index = next.terms.find((t) => t.term === to)?.items.findIndex((i) => i.kind === 'course' && i.code === row.code) ?? 0;
    updateRoadmap(roadmap.id, (r) => placeRemaining(r, row, to, cur));
    setLanded((l) => ({ term: to, index, n: (l?.n ?? 0) + 1, at }));
    setTermPick(to);
    showToast(simple && box && to !== box.term && !at ? simpleText.road.elsewhere(row.name, box.label, termLabel(to)) : courseRows.remaining.added(row.name, termLabel(to)));
    log('roadmap_tray', { how: at ? 'left-drag' : 'left-tap' });
  };
  /** 남은 과목을 끌 때 학기마다의 답: 옮기기와 같은 규칙에, 못 고른 같은 자리 칸이 있으면 그 칸에 놓을 수 있다 */
  const leftMoves = (index: number): MoveChoice[] => {
    const row = leftRows[index];
    if (!row) return [];
    const ok = new Set(remainingTerms(context, row).map((t) => t.term));
    const choices = buildMove({ ...context, roadmap: { ...roadmap, terms: [{ term: 0, items: [{ kind: 'course', code: row.code, area: row.area, status: 'planned' }] }, ...roadmap.terms] } }, 0, 0).choices;
    return choices.map((c) => (ok.has(c.term) ? { ...c, state: 'ok', swapIndex: null } : c.state === 'swap' ? { ...c, state: 'no', note: courseRows.remaining.full } : c));
  };
  const tapLeft = (row: RemainingRow) => {
    const open = remainingTerms(context, row);
    // 간단히 보기는 보고 있는 학기에 먼저 넣는다(D-087)
    const to = (simple ? open.find((t) => t.term === box?.term) : undefined)?.term ?? open[0]?.term;
    if (to === undefined) return showToast(courseRows.remaining.noRoom(row.name));
    landRemaining(row, to, null);
  };
  /** 간단히 보기: 추천 과목을 넣고, 고르지 않은 칸은 과목 고르기 창의 맨 위 과목으로 채운다 */
  const addTermSimple = () => {
    haptic();
    const rows = trayNow?.items.map((x) => x.rest) ?? [];
    updateRoadmap(roadmap.id, (r) => pickSlots({ student, roadmap: rows.length > 0 ? addRest(r, rows) : r, cur }, focus, pickOptions));
    setTermPick(focus);
    markShift();
    showToast(build.tray.addedAll(rows.length + slots.length, termLabel(focus)));
    log('roadmap_tray', { how: 'term' });
  };
  const addTerm = () => {
    if (!trayNow) return;
    haptic();
    const rows = trayNow.items.map((x) => x.rest);
    updateRoadmap(roadmap.id, (r) => addRest(r, rows));
    setLanded((l) => ({ term: trayNow.term, index: 0, n: (l?.n ?? 0) + 1, at: null }));
    showToast(build.tray.addedAll(rows.length, trayNow.label));
    log('roadmap_tray', { how: 'term' });
  };
  /** 남은 학기 자동으로 채우기: 놓아 둔 과목은 그대로, 나머지 과목과 비교과를 채운다. 새내기의 첫 계획이면 목표와 맞는 활동도 함께 */
  const fillRest = () => {
    if (!tray && !puzzle) return;
    haptic();
    const rows = tray?.terms.flatMap((t) => t.items.map((x) => x.rest)) ?? [];
    const openSlots = puzzle?.pieces.reduce((n, p) => n + p.slots.length, 0) ?? 0;
    const first = student.completedTerms === 0 && !roadmap.terms.some((t) => t.items.some((i) => i.kind !== 'course' && i.kind !== 'credits'));
    updateRoadmap(roadmap.id, (r) => {
      let filled = autoPlanActivities(rows.length > 0 ? addRest(r, rows) : r, student, cur, 'fill');
      for (const p of puzzle?.pieces ?? []) if (p.state === 'todo') filled = pickSlots({ student, roadmap: filled, cur }, p.term, pickOptions);
      return first && packData ? careerStartPlan(student, filled, goal.kind === 'job' ? goal.job : null, packData, careerGoal) : filled;
    });
    setTermPick(null);
    markShift();
    showToast(build.tray.filled(rows.length + openSlots));
    log('roadmap_tray', { how: 'fill' });
  };
  const hintsOf = (from: number, index: number): Record<number, DropHint> => {
    const out: Record<number, DropHint> = {};
    for (let t = 1; t < current; t++) out[t] = { state: 'no', note: b.sheet.block.past };
    for (const c of from === FROM_LEFT ? leftMoves(index) : from === FROM_TRAY ? trayMoves(index) : buildMove(context, from, index).choices) out[c.term] = { state: c.state === 'swap' ? 'ok' : c.state, note: c.state === 'swap' || c.state === 'no' ? c.note : '' };
    return out;
  };
  const pickUp = usePickUp({
    hints: hintsOf,
    onDrop: ({ from, index, to, at }) => {
      if (from === FROM_TRAY) return dropTray(index, to, at);
      if (from === FROM_LEFT) {
        const choice = leftMoves(index).find((x) => x.term === to);
        if (choice?.state !== 'ok') return showToast(choice?.note ?? b.sheet.block.past);
        return landRemaining(leftRows[index], to, at);
      }
      const c = buildMove(context, from, index).choices.find((x) => x.term === to);
      if (!c) return showToast(b.sheet.block.past);
      if (c.state === 'no') return showToast(c.note);
      if (c.state !== 'same') moveTo(from, index, to, c.swapIndex, at);
    },
  });

  // ----- 누르기 -----
  const openItem = (term: number, index: number) => {
    setSel({ term, index });
    itemSheet.show();
  };
  const openTerm = (term: number) => {
    setTermSel(Math.max(1, term));
    termSheet.show();
  };
  const planTerm = inSession ? current + 1 : current;
  const toTimetable = (term: number) => router.push(`${pathOf('timetable')}?term=${term}`);
  /** 기준을 바꿔 센 자리(바꿀 트랙)가 실제 로드맵의 그 자리와 다르면 일반선택으로 넣는다(점검판의 넣기와 같다) */
  const realArea = (area: Area): Area => (area === 'primary' || area === 'secondary' || area === 'minor' ? (roadmap.slots[area] === panel.roadmap.slots[area] ? area : 'free') : area);
  const runNext = (i: NextIssue) => {
    const a = i.action?.run;
    if (!a) return;
    log('roadmap_review_fix', { item: i.id });
    if (a.kind === 'open-item') openItem(a.term, a.index);
    else if (a.kind === 'open-term') openTerm(a.term);
    else if (a.kind === 'auto-fill') autoSheet.show();
    else if (a.kind === 'add-course') {
      addItem(a.term, { kind: 'course', code: a.code, area: realArea(a.area), status: 'planned' });
      if (i.action?.toast) showToast(i.action.toast);
    } else if (a.kind === 'fill-points') {
      updateRoadmap(roadmap.id, (r) => autoPlanActivities(r, student, cur, 'fill'));
      if (i.action?.toast) showToast(i.action.toast);
    } else if (a.kind === 'fit-goal') {
      setFitFirst(true);
      goalSheet.show();
    } else if (a.kind === 'check-change') go('change');
    else if (a.kind === 'calendar') go('calendar');
    else if (a.kind === 'edit-after') openRoad(roadmap.afterRoad ?? 'job');
  };
  const opens: Record<RoadmapMenuOpen, () => void> = {
    timetable: () => toTimetable(planTerm),
    check: checkSheet.show,
    export: exportSheet.show,
    create: () => {
      requestNewRoadmap();
      go('roadmaps');
    },
    basis: openInfo,
    all: () => setSimpleView(false),
    simple: () => setSimpleView(true),
    remaining: () => setLeftOpen(true),
    after: () => openRoad(roadmap.afterRoad ?? 'job'),
    auto: autoSheet.show,
  };
  const runMenu = (item: RoadmapMenuItem) => {
    const a = item.action;
    if (a.kind === 'open') opens[a.what]();
    else if (a.kind === 'go') go(a.to);
    else {
      setRepresentative(roadmap.id);
      showToast(ko.roadmapPicker.representativeDone(roadmap.title));
    }
  };
  const panelActions: CheckPanelActions = {
    onBasis: setBasisPick,
    onAdd: (term, code, area, toast) => {
      addItem(term, { kind: 'course', code, area, status: 'planned' });
      showToast(toast);
    },
    onJump: (term) => checkSheet.closeThen(() => openTerm(term)),
    onChange: () => checkSheet.closeThen(() => go('change')),
  };
  const setGoalJob = (id: string) => {
    const name = jobById(id)?.name ?? null;
    updateRoadmap(roadmap.id, (r) => withGoalJob(r, id, goal.kind === 'job' ? goal.job.name : goal.kind === 'text' ? goal.text : null));
    showToast(id === NO_GOAL || !name ? ko.roadmapGoal.cleared : ko.roadmapGoal.saved(name));
    log('roadmap_goal', { job: id });
  };

  // ----- 과목 시트 값 -----
  const item = sel ? roadmap.terms.find((t) => t.term === sel.term)?.items[sel.index] : undefined;
  const passed = useMemo(() => passedCodes(student), [student]);
  const itemBody = () => {
    if (!item || !sel) return null;
    const { term, index } = sel;
    const past = term < current;
    const place = places[`${term}:${index}`];
    const slot = item.kind === 'credits' && !item.practicum;
    const retake = item.kind === 'course' && item.retake === true;
    const sub =
      item.kind === 'course'
        ? [retake ? ko.retake.roadmapTag : null, sourceOfCode(item.code) === 'cyber' ? ko.sources.cyberTag : null, item.source === 'imagine-summer' ? ko.sources.imagineTitle : null].filter(Boolean).join(' · ') || null
        : item.kind === 'custom'
          ? item.graduate
            ? ko.grad.roadmapSub(item.credits)
            : item.source === 'kmooc' && !item.season
              ? kmoocItemView(item).sub
              : `${ko.sources.customSub(ko.sources.name[item.source] ?? item.source, item.recognition === 'major-request' && !item.majorApproved ? ko.sources.recognitionOption.free : (ko.sources.recognitionOption[item.recognition] ?? item.recognition), item.credits)}${item.season ? ` · ${ko.sources.season[item.season]}` : ''}`
          : item.kind === 'credits' && item.practicum
            ? ko.practicum.itemSub(place?.place ?? '')
            : item.kind === 'overseas'
              ? overseasItemSub(item, term, programOf(overseasData(), item.programId))
              : null;
    const checks = item.kind === 'course' ? check.problems.filter((p) => p.term === term && 'code' in p && p.code === item.code).map((p) => problemText(p, cur, roadmap, check.creditRules)) : [];
    const pick = past ? null : buildPick({ ...context, ...pickOptions }, term, index);
    return (
      <BoardItemSheet
        key={`${term}:${index}`}
        slot={slot}
        facts={courseFacts(item, place, cur)}
        move={past ? null : buildMove(context, term, index)}
        pick={pick}
        startArea={simple && item.kind === 'credits' ? (item.liberalArea ?? null) : null}
        onMove={(c: MoveChoice) => itemSheet.closeThen(() => moveTo(term, index, c.term, c.swapIndex, null))}
        onExtra={(to) => itemSheet.closeThen(() => moveTo(term, index, to, null, null))}
        onPick={(c: PickChoice) => {
          const from = nameAt(term, index);
          itemSheet.closeThen(() => {
            haptic();
            if (slot) updateRoadmap(roadmap.id, (r) => fillSlot(r, term, index, c.code, cur));
            else editItem(term, index, () => ({ kind: 'course', code: c.code, area: c.area, status: 'planned' }));
            setLanded((l) => ({ term, index, n: (l?.n ?? 0) + 1, at: null }));
            showToast(slot ? b.pick.picked(c.name) : b.pick.replaced(from, c.name));
          });
        }}
        onRemove={() => {
          const name = nameAt(term, index);
          itemSheet.closeThen(() => {
            setTerms((terms) => terms.map((t) => (t.term === term ? { ...t, items: t.items.filter((_, i) => i !== index) } : t)));
            showToast(q.item.removed(name));
          });
        }}
      >
        {(!slot || past) && (
          <ItemSheetBody
            view={{
              name: itemName(item, roadmap, cur, past),
              sub,
              moved: place?.moved ?? null,
              recommended: item.kind === 'course' && recommended.has(item.code),
              link: itemLink(item),
              isCourse: item.kind === 'course',
              past,
              done: item.kind === 'course' ? passed.has(item.code) : null,
              code: item.kind === 'course' ? item.code : null,
              semester: semesterOf(student, term),
              checks,
              lookup: item.kind === 'course' && checks.length > 0 && !past ? ko.ask.lookup.course(courseName(cur, item.code)) : null,
            }}
            status={item.kind === 'credits' ? null : item.status}
            statusOptions={(item.kind === 'course' ? (['planned', 'enrolled', 'dropped'] as const) : (['planned', 'enrolled', 'done', 'dropped'] as const)).map((s) => ({ id: s, label: item.kind === 'course' && s === 'enrolled' ? ko.inProgressTag : STATUS_TEXT[s] }))}
            onStatus={(s) => {
              if (item.kind !== 'course' && s === 'done') haptic();
              editItem(term, index, (it) => (it.kind === 'credits' ? it : ({ ...it, status: s } as PlanItem)));
            }}
            extra={
              <>
                {!past && item.kind === 'course' && imagineOpen.has(term) && semesterOf(student, term) === 2 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <Tag tone={imagineOfferings().has(item.code) ? 'success' : 'gray'}>{imagineOfferings().has(item.code) ? ko.sources.imagineOffered : ko.sources.imagineCheck}</Tag>
                    <Chip
                      on={item.source === 'imagine-summer'}
                      onClick={() => editItem(term, index, (it) => (it.kind !== 'course' ? it : it.source !== 'imagine-summer' ? { ...it, source: 'imagine-summer' as const } : { kind: it.kind, code: it.code, area: it.area, status: it.status }))}
                    >
                      {item.source === 'imagine-summer' ? ko.sources.imagineBack : ko.sources.imagineMove}
                    </Chip>
                  </div>
                )}
                {item.kind === 'custom' && item.source === 'kmooc' && !item.season && (!past || studentId === 'me') && <KmoocPanel key={`${term}:${item.id}`} item={item} onChange={(x) => editItem(term, index, () => x)} />}
                {!past && item.kind === 'custom' && item.recognition === 'major-request' && (
                  <label className="flex min-h-[44px] items-center gap-2 text-caption">
                    <input type="checkbox" checked={item.majorApproved} onChange={(e) => editItem(term, index, (it) => (it.kind === 'custom' ? { ...it, majorApproved: e.target.checked } : it))} />
                    {item.majorApproved ? ko.sources.majorApproved : ko.sources.majorPending}
                  </label>
                )}
              </>
            }
          />
        )}
      </BoardItemSheet>
    );
  };

  const filling = !!puzzle && !complete && !finish?.issue;
  const guide = filling ? buildGuide(student, terms, tray) : null;
  const needsLeft = useMemo(() => buildNeedLeft(bars), [bars]);
  const weekGoals = useMemo(() => [...goalCodes], [goalCodes]);
  const tones = Object.fromEntries(bars.map((x) => [x.id, x.tone]));
  const showTray = puzzle ? filling && (trayNow?.items.length ?? 0) > 0 : !!tray && !!trayNow;
  const planTotal = check.projected?.report.total;
  // 총학점을 다 넣어도 전공 · 교양이 모자라면 추천이 센 학점을 보인다
  const leftToPut = Math.max(0, (planTotal?.required ?? 0) - (planTotal?.earned ?? 0)) || (building ? (tray?.credits ?? 0) : 0);
  const boardActions: BoardActions = {
    onOpen: openItem,
    onMenu: (term) => openTerm(term),
    onGrab: pickUp,
    ...(simple
      ? { emptyHint: showTray ? <><span className="max-lg:hidden">{simpleText.road.drop}</span><span className="lg:hidden">{simpleText.road.dropPhone}</span></> : b.empty }
      : { onFillTerm: tray ? { terms: new Set(tray.terms.map((t) => t.term)), run: (term: number) => { setLeftOpen(false); setTrayPick(term); } } : undefined }),
  };
  const trayTabs = remaining.length > 0 && (
    <div role="group" aria-label={courseRows.remaining.tabs} className="mb-2 grid grid-cols-2 gap-1 rounded-box bg-band p-1">
      {([false, true] as const).map((on) => (
        <button key={String(on)} type="button" aria-pressed={leftOpen === on} data-tray-tab={on ? 'remaining' : 'recommend'} onClick={() => setLeftOpen(on)} className={`hdh-press min-h-[44px] rounded-box text-caption font-bold ${leftOpen === on ? 'bg-card text-deep' : 'text-muted'}`}>
          {on ? courseRows.remaining.title : courseRows.remaining.recommend}
        </button>
      ))}
    </div>
  );
  const leftToggle = (look: string) =>
    !showTray && remaining.length > 0 && (
      <div className={look}>
        <button type="button" aria-expanded={leftOpen} data-remaining-open onClick={() => setLeftOpen((x) => !x)} className="hdh-press inline-flex min-h-[44px] w-full items-center justify-center gap-1 rounded-box border border-line bg-card px-3 text-caption font-bold text-ink">
          {leftOpen ? courseRows.remaining.close : courseRows.remaining.title}
          <Icon name={leftOpen ? 'chevron-up' : 'chevron-down'} size={16} className="text-blue" />
        </button>
      </div>
    );

  const shift = (
    <ShiftOnce
      ask={askShift}
      onPicked={() => {
        markShift();
        heading.current?.focus({ preventScroll: true });
      }}
    />
  );
  const panelTabs = <PanelTabs own={leftOpen} onPick={setLeftOpen} />;
  const weekTone = (code: string) => {
    const index = roadmap.terms.find((t) => t.term === box?.term)?.items.findIndex((i) => i.kind === 'course' && i.code === code);
    return toneOf(box?.cells.find((c) => c.index === index)?.tone ?? 'free');
  };
  const claimNote = toClaim === 0 && claimed > 0 && (
        <p data-claim-note className="mb-2 flex flex-wrap items-center gap-x-3 rounded-card bg-card px-4 text-caption text-ink">
          <Icon name="info" size={16} className="flex-none text-blue" />
          <span className="min-w-0 flex-1 py-2">{records.claim.note(claimed)}</span>
          <button type="button" onClick={() => go('calendar')} className="hdh-press inline-flex min-h-[44px] items-center font-bold text-blue">
            {records.claim.calendar}
          </button>
          <button type="button" onClick={() => claim(false)} className="hdh-press inline-flex min-h-[44px] items-center font-bold text-muted">
            {records.claim.undo}
          </button>
        </p>
      );

  return (
    <div>
      <BoardHead
        simple={simple}
        quiet={simple}
        view={building ? { ...head, conclusion: build.headline } : head}
        name={goal.kind === 'job' ? goal.job.name : goal.kind === 'text' ? goal.text : null}
        onGoal={goalSheet.show}
        picker={<RoadmapPicker roadmap={roadmap} />}
        right={
          <>
            {!simple && leftToggle('max-lg:hidden')}
            <UndoIcons />
            {!simple && !check.combinationError && !building && (
              <Button size="sm" kind="secondary" icon="redo" onClick={autoSheet.show} guide="roadmap-auto-open">
                {b.again}
              </Button>
            )}
            <MoreMenu items={simple ? simpleMenu({ representative: roadmap.representative, building, isDept }) : [...roadmapMenu({ representative: roadmap.representative }), { id: 'simple', label: simpleText.road.back, icon: 'roadmap', action: { kind: 'open', what: 'simple' } }]} run={runMenu} />
          </>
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
      {puzzle ? (
        <PuzzleBoard key={`${studentId}:${roadmap.id}`} view={puzzle} focus={complete ? null : (box?.term ?? focus)} left={leftToPut} needs={needsLeft} onPick={setTermPick} />
      ) : (
        <NeedBars bars={liberal ? bars.map((x) => (x.id === 'liberal' ? withNote(x, liberal.areasLeft ? liberal.brief : `${x.note} · ${liberal.brief}`, liberal.areasLeft) : x)) : bars} picked={need} onPick={setNeed} />
      )}
      {simple ? null : building && tray ? (
        <BuildSteps goal={goal.kind === 'none' ? null : goal.kind === 'job' ? goal.job.name : goal.text} credits={tray.credits} onGoal={goalSheet.show} onCheck={checkSheet.show} />
      ) : (
        <NextLine key={roadmap.id} view={next} onRun={runNext} />
      )}
      {studentId === 'me' && !puzzle && <VacationHelp roadmap={roadmap} onTerm={openTerm} />}
      {doubt && (
        <p role="status" data-record-doubt className="mb-2 flex flex-wrap items-center gap-x-3 rounded-card bg-warn-bg px-4 py-1 text-body font-semibold text-warn">
          <Icon name="alert" size={20} className="flex-none" />
          <span className="min-w-0 flex-1">{doubt.text}</span>
          <button type="button" onClick={() => openTerm(doubt.term)} className="hdh-press inline-flex min-h-[44px] items-center rounded-box border border-line bg-card px-4 text-caption font-bold text-ink">
            {records.fix.open}
          </button>
        </p>
      )}
      {!doubt && toClaim > 0 && (
        <p role="status" data-claim-ask className="mb-2 flex flex-wrap items-center gap-x-3 rounded-card bg-warn-bg px-4 py-1 text-body font-semibold text-warn">
          <Icon name="alert" size={20} className="flex-none" />
          <span className="min-w-0 flex-1">{records.claim.ask(toClaim)}</span>
          <button type="button" onClick={() => claim(true)} className="hdh-press inline-flex min-h-[44px] items-center rounded-box border border-line bg-card px-4 text-caption font-bold text-ink">
            {records.claim.yes}
          </button>
        </p>
      )}
      {!puzzle && claimNote}
      {/* 선택필수교양(D-068): 계획대로 해도 모자라면 보드 위, 아니면 보드 아래(여덟 학기가 한 화면에 들어가게). 간단히 보기는 덜 채웠을 때만 */}
      {liberal?.short && !building && !puzzle && <LiberalLine view={liberal} onPick={() => go('requirements')} />}
      {!simple && leftToggle('mb-2 lg:hidden')}
      {puzzle && finish && !filling && <FinishCard finish={finish} date={degree} heading={heading} onRun={runNext} onConfirm={() => go('consult-card')} />}
      {complete && <ToolCards ready lead />}
      {complete && !leftOpen && <Overview years={years} focus={box?.term ?? focus} onPick={setTermPick} />}
      <div className={filling || (puzzle && leftOpen) ? 'lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-3' : showTray || leftOpen ? 'lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-3' : complete ? 'mt-4' : undefined}>
        {filling && !leftOpen && piece?.open && (
          <FillPanel
            tabs={panelTabs}
            term={piece.label}
            termNo={piece.term}
            heading={heading}
            items={trayNow?.items ?? []}
            slots={slots}
            tones={tones}
            goal={goal.kind === 'job' ? goal.job.name : null}
            onAdd={tapTray}
            onGrab={(e, index) => pickUp(e, FROM_TRAY, index)}
            onSlot={(c) => openItem(c.term, c.index)}
            onAll={addTermSimple}
            onFill={fillRest}
            ask={askShift ? shift : null}
            fold={askShift ? null : shift}
          />
        )}
        {filling && !leftOpen && piece && !piece.open && <DonePanel tabs={panelTabs} room={termRoom(check, piece.term)} piece={piece} heading={heading} onNext={() => setTermPick(nextPiece(puzzle, piece.term))} onFill={fillRest} />}
        {!puzzle && tray && trayNow && !leftOpen && (
          <CourseTray
            view={tray}
            tones={tones}
            term={trayNow.term}
            onTerm={setTrayPick}
            onAdd={tapTray}
            onAddAll={addTerm}
            onFill={fillRest}
            onOther={() => openTerm(trayNow.term)}
            onGrab={(e, index) => pickUp(e, FROM_TRAY, index)}
            tabs={trayTabs}
          />
        )}
        {leftOpen && (
          <section aria-label={courseRows.remaining.open} className="mb-3 self-start rounded-card bg-card p-3 lg:sticky lg:top-20 lg:mb-0">
            {showTray && !simple ? (
              trayTabs
            ) : filling && box ? (
              <>
                {panelTabs}
                <h2 className="px-1 text-body font-bold text-deep">{simpleText.road.ownTitle(box.label)}</h2>
              </>
            ) : (
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="text-body font-bold text-deep">{courseRows.remaining.open}</h2>
                {simple && (
                  <button type="button" onClick={() => setLeftOpen(false)} aria-label={courseRows.remaining.close} className="hdh-press inline-flex h-11 w-11 flex-none items-center justify-center text-muted">
                    <Icon name="x" size={20} />
                  </button>
                )}
              </div>
            )}
            <p className="mb-2 text-caption text-muted">
              {simple ? (
                <span className="block px-1">{simpleText.road.ownHint}</span>
              ) : (
                <>
                  <span className="max-lg:hidden">{courseRows.remaining.hintDrag}</span>
                  <span className="lg:hidden">{courseRows.remaining.hint}</span>
                </>
              )}
            </p>
            <ShiftPick />
            {simple && box && (
              <div className="mb-2">
                <Button full size="sm" kind="secondary" icon="search" onClick={() => openTerm(box.term)}>
                  <span data-own-other>{simpleText.road.ownOther}</span>
                </Button>
              </div>
            )}
            <RemainingList key={simple && box ? semesterOf(student, box.term) : 'all'} startSemester={simple && box ? semesterOf(student, box.term) : 0} units={remaining} tones={tones} onAdd={tapLeft} onGrab={(e, row) => pickUp(e, FROM_LEFT, leftRows.indexOf(row))} />
          </section>
        )}
        {puzzle && box ? (
          <div ref={boxAt} tabIndex={-1} role="group" aria-label={box.label} data-simple-board data-roadmap-board className={`min-w-0 scroll-mt-20 scroll-mb-24 outline-none ${box.past ? '' : filling || leftOpen ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-3' : 'lg:grid lg:grid-cols-2 lg:gap-3'}`}>
            <div className="min-w-0">
            <Term key={box.term} term={box} need={null} landed={landed} guide={false} alone wide={box.past && !filling && !leftOpen} actions={boardActions} />
            {!filling && !box.past && (
              <div className="mt-2">
                <Button size="sm" kind="secondary" icon="plus" onClick={() => openTerm(box.term)}>
                  {simpleText.road.add}
                </Button>
              </div>
            )}
            </div>
            {!box.past && <TermWeek student={student} studentId={studentId} roadmap={roadmap} term={box.term} label={box.label} check={check} path={path} goalCodes={weekGoals} toneOf={weekTone} onOpen={() => toTimetable(box.term)} />}
          </div>
        ) : (
          <Board key={`${studentId}:${roadmap.id}`} years={years} need={need} landed={landed} actions={boardActions} />
        )}
      </div>

      {guide && <GuideRoadmap terms={guide} focus={box?.term ?? focus} tones={tones} onAdd={addGuide} />}

      {puzzle && (
        <>
          <div className="mt-3">
            {claimNote}
            {studentId === 'me' && <VacationHelp roadmap={roadmap} onTerm={openTerm} />}
            {liberal?.short && !building && <LiberalLine view={liberal} onPick={() => go('requirements')} />}
          </div>
          {!complete && <ToolCards ready={false} />}
          <p className="mt-2 text-center">
            <button type="button" data-view-full onClick={() => setSimpleView(false)} className="hdh-press inline-flex min-h-[44px] items-center px-4 text-caption font-bold text-muted underline underline-offset-4">
              {simpleText.road.all}
            </button>
          </p>
        </>
      )}
      {liberal && !simple && (!liberal.short || building) && <LiberalLine view={liberal} onPick={() => go('requirements')} />}
      {/* 체험 학생은 보드 아래: 시연 화면에서 학기들이 한 화면에 들어가게 */}
      {studentId !== 'me' && !building && !simple && <VacationHelp roadmap={roadmap} onTerm={openTerm} />}
      {!building && !simple && (
        <GoalLane goal={goal} links={links} graduation={degree} roadmap={roadmap} stale={afterFromOther(roadmap)} onKeep={() => updateRoadmap(roadmap.id, (r) => ({ ...r, afterFor: undefined }))} fromTracks={pkg?.fromTracks ?? []} marked={years.some((y) => y.terms.some((t) => t.cells.some((c) => c.goal)))} onGoal={goalSheet.show} onRoad={openRoad} />
      )}

      {/* 간단히 보기(처음 온 1학년)에서는 목표 줄처럼 숨긴다. 전체 학기 보기에서 나온다 */}
      {certInput && !simple && !check.combinationError && (
        <CertLane
          input={certInput}
          onAdd={(r) => {
            addItem(r.term, { kind: 'external', name: r.name, status: 'planned' });
            showToast(certText.added(r.name, r.termText));
            log('roadmap_cert', { id: r.id });
          }}
          onRemove={(r) => {
            if (!r.at) return;
            const { term, index } = r.at;
            setTerms((terms) => terms.map((t) => (t.term === term ? { ...t, items: t.items.filter((_, i) => i !== index) } : t)));
            showToast(certText.removed(r.name));
          }}
        />
      )}
      <OverseasPanel roadmap={roadmap} />
      <Basis>{q.basisNote}</Basis>

      <Sheet open={itemSheet.open && !!item} onClose={itemSheet.close} title={item && sel ? itemName(item, roadmap, cur, sel.term < current) : ''} closeLabel={q.close} wide>
        {itemBody()}
      </Sheet>
      <Sheet open={termSheet.open} onClose={termSheet.close} title={b.term.title(termLabel(termSel))} closeLabel={q.close}>
        <TermSheetBody
          key={termSel}
          term={termSel}
          roadmap={roadmap}
          check={check}
          path={path}
          imagineOpen={imagineOpen.has(termSel)}
          onToggleImagine={() => setImagineOpen((x) => (x.has(termSel) ? new Set([...x].filter((y) => y !== termSel)) : new Set([...x, termSel])))}
          onAdd={(x) => addItem(termSel, x)}
          onAddItem={(x) =>
            termSheet.closeThen(() => {
              const index = roadmap.terms.find((t) => t.term === termSel)?.items.length ?? 0;
              addItem(termSel, x);
              setLanded((l) => ({ term: termSel, index, n: (l?.n ?? 0) + 1, at: null }));
              showToast(b.added(partnerName(x, roadmap, cur), termLabel(termSel)));
            })
          }
          onGoal={(g) => setTerms((terms) => withTerm(terms, termSel, (t) => ({ ...t, goal: g || undefined })))}
          onRoadmap={(x: Roadmap) => updateRoadmap(roadmap.id, () => x)}
          onOpenItem={(index) => termSheet.closeThen(() => openItem(termSel, index))}
          onTimetable={() => termSheet.closeThen(() => toTimetable(termSel))}
          onLeave={(to) => termSheet.closeThen(() => go(to))}
          onFixed={termSheet.close}
        />
      </Sheet>
      <Sheet open={autoSheet.open} onClose={autoSheet.close} title={b.again} closeLabel={q.close} wide>
        <AutoPlanSection key={`${studentId}:${roadmap.id}`} roadmap={roadmap} outcome={panel.outcome} pageBasis={panel.basis?.selected ?? 'current'} onPageBasis={setBasisPick} start={autoAsked} onAdopted={() => {
            // 받은 계획이 곧 지금 로드맵이다: "바꾸면" 기준으로 한 번 더 바꿔 세지 않는다
            setBasisPick('current');
            autoSheet.close();
          }}
        />
      </Sheet>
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
        {head.note && (
          <p className="px-4 pt-4 text-caption text-muted" data-goal-prep>
            {head.note}
          </p>
        )}
        <GoalPackage key={fitFirst ? 'fit' : 'pick'} roadmap={roadmap} jobId={goal.kind === 'job' ? goal.job.id : null} onJob={setGoalJob} startFit={fitFirst} onApplied={() => goalSheet.closeThen(() => setFitFirst(false))} />
        {goal.kind === 'none' && (
          <div className="p-4 pt-0">
            <Button kind="ghost" onClick={() => goalSheet.closeThen(() => go(isDept ? 'design' : 'explore'))}>
              {ko.roadmapGoal.unsure}
            </Button>
          </div>
        )}
      </Sheet>
      <Sheet open={checkSheet.open} onClose={checkSheet.close} title={q.checkTitle} closeLabel={q.close} wide>
        <CheckSheetBody roadmap={roadmap} check={check} panel={panel} actions={panelActions} />
      </Sheet>
      <Sheet open={afterSheet.open} onClose={afterSheet.close} title={afterRoad.title} closeLabel={q.close} wide>
        <AfterRoadBody
          roadmap={roadmap}
          road={road}
          onRoad={setRoad}
          goal={goal.kind === 'job' ? goal.job.name : goal.kind === 'text' ? goal.text : null}
          pkg={pkg}
          data={packData}
          degree={degree}
          onGoal={() => afterSheet.closeThen(goalSheet.show)}
          onGrad={() => afterSheet.closeThen(() => go('grad'))}
          onTaken={afterSheet.close}
        />
      </Sheet>
      <RoadmapExport sheet={exportSheet} />
    </div>
  );
}
