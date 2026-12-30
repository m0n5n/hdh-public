'use client';

// 홈 허브·알림함·묶음 허브가 함께 쓰는 값 모으기(M-2). 계산은 각 기능(lib)과 ./viewModel.ts가 하고, 여기서는 입력을 모아 넘기기만 한다.
// 기준 날짜는 학사일정 화면의 체험 날짜(없으면 오늘)를 쓴다.
import { useEffect, useMemo } from 'react';
import { ko } from '@/content/ko';
import { vacation } from '@/content/vacation';
import { alertsFor, checklistFor, cycleNow, dayDiff, loadChecklist, nextPeriod } from '@/lib/calendar';
import { consultTodos } from '@/lib/consult';
import { loadExCatalog, openRecruiting } from '@/lib/extracurricular';
import { isRetired } from '@/features/demo/screens';
import { loadNotices, recentNotices } from '@/lib/notices';
import { criticalPath, regularTerms, withCombination } from '@/lib/roadmap';
import { basisAssessment } from '@/features/status/basis';
import { cur, nextTrackSelect, todosFor } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { buildCalendarViewModel, calendarProfile, myRecruits, recruitsToTell } from '@/features/calendar/viewModel';
import type { Student } from '@/lib/curriculum/schema';
import { useCalendarToday } from '@/features/calendar/store';
import { useCertSchedule } from '@/features/calendar/components/CertSchedule';
import { calendar } from '@/features/consult/useConsult';
import { studentOf, useConsultStore } from '@/features/consult/store';
import { consultTodoViews, LINK_SCREEN } from '@/features/consult/viewModel';
import { SUMMARY_CATEGORIES } from '@/features/notices/viewModel';
import { buildNavViewModel } from '@/features/navigate/viewModel';
import { groupFeatures } from '@/features/hub/groups';
import { expectedGraduation } from '@/features/numbers';
import { buildCycleView, buildGroupCards, calendarTodos, buildHomeHero, buildInboxView, freshmanTodos, groupNumbers, navWarnings, oneYearTodos, pickTopTodos, soonRows } from './viewModel';
import { hubActions, useHubStore } from './store';

const checklist = loadChecklist();
const exCatalog = loadExCatalog();
const notices = loadNotices();

/** 첫 학기가 아직 시작하지 않은 학생(3월 · 9월 1일 전의 예비 신입생) */
const notYetEnrolled = (s: Pick<Student, 'completedTerms' | 'admissionYear'>, today: string) => s.completedTerms === 0 && today < `${s.admissionYear}-03-01`;

export function useHub() {
  const { studentId, student, assessment, representative, isDept, roadmaps } = useApp();
  const today = useCalendarToday();
  const hub = useHubStore(studentId);
  const consultSaved = useConsultStore();
  const notes = studentOf(consultSaved, studentId).notes;
  const certView = useCertSchedule();

  const nav = useMemo(() => {
    const path = criticalPath(student, representative, cur);
    return { path, vm: buildNavViewModel(path, student, representative, cur) };
  }, [student, representative]);
  const nameOf = useMemo(() => {
    const rows = new Map(nav.vm.rows.map((r) => [r.id, r.name]));
    return (id: string) => rows.get(id) ?? cur.catalog.get(id)?.name ?? id;
  }, [nav]);
  const warnings = useMemo(() => navWarnings(nav.path, nameOf), [nav, nameOf]);
  const warningKey = warnings.map((w) => w.id).join(',');
  useEffect(() => {
    hubActions.seeWarnings(studentId, warningKey ? warningKey.split(',') : [], today);
  }, [studentId, warningKey, today]);

  const cTodos = useMemo(() => consultTodos(notes, today), [notes, today]);
  const calVm = useMemo(() => buildCalendarViewModel({ student, cur, cal: calendar, today, roadmap: representative, consultTodos: cTodos }), [student, representative, cTodos, today]);

  // 이수구분 변경은 졸업예정자 신청이지만, 일반선택으로 적힌 전공 과목이 있는 학생에게는 미리 알린다(결정 84)
  const claimed = useMemo(() => student.records.some((r) => r.claimed), [student]);
  const alerts = useMemo(() => {
    const all = alertsFor(calendar, calendarProfile(student, cur), today);
    if (!claimed || all.some((a) => a.kind === 'category-change')) return all;
    const e = nextPeriod(calendar, 'category-change', today);
    return e ? [...all, { id: `${e.start}|${e.name}`, kind: 'category-change' as const, name: e.name, start: e.start, end: e.end, ongoing: e.ongoing, daysToStart: dayDiff(today, e.start), daysToEnd: dayDiff(today, e.end), soon: false, term: student.completedTerms + 1, grade: null, planned: false, lastChance: false }] : all;
  }, [student, today, claimed]);
  const extra = useMemo(() => alerts.filter((a) => a.kind === 'category-change' && !calVm.items.some((i) => i.id === a.id)), [alerts, calVm]);

  // 학생에게 해당하는 학사일정 신청 기간(안내 일정 제외): 알림함과 "지난 방문 뒤 바뀐 것"(V-3)이 함께 쓴다
  const periods = useMemo(() => calVm.items.filter((i) => !i.info).map((i) => ({ id: i.id, start: i.start, end: i.end })), [calVm]);

  const cycle = useMemo(() => {
    const now = cycleNow(calendar, today);
    const entries = now.known ? checklistFor(checklist, calendar, now, hub.checks[now.termKey] ?? [], today) : [];
    return buildCycleView(now, entries);
  }, [today, hub.checks]);

  const inbox = useMemo(() => {
    // D-058: 모집 전체가 아니라 내 전공이나 부족한 역량과 이어진 것만 알린다(역량만 맞으면 마감 두 주 전부터). 아직 입학하지 않은 학생에게는 이번 학기 모집을 알리지 않는다
    const recruits = (notYetEnrolled(student, today) ? [] : recruitsToTell(myRecruits(student, cur, exCatalog, today))).map(({ item }) => ({ id: item.no, title: item.name, start: item.applyPeriod.from, end: item.applyPeriod.to }));
    return buildInboxView(
      {
        today,
        calendar: [...calVm.items.filter((i) => !i.info).map((i) => ({ id: i.id, title: i.title, start: i.start, end: i.end, to: i.mine.to })), ...extra.map((a) => ({ id: a.id, title: vacation.todo.category(vacation.period(a.start, a.end)), start: a.start, end: a.end, to: 'consult' as const }))],
        certs: certView.ics.filter((i) => i.id.endsWith('|apply')).map((i) => ({ id: i.id, title: i.title, start: i.start, end: i.end })),
        recruits,
        consult: cTodos.flatMap((t) => (t.due ? [{ id: `${t.noteId}|${t.decisionId}`, title: t.text, due: t.due, to: LINK_SCREEN[t.link.kind] }] : [])),
        // AN-4: 공지 화면을 내려 새 공지 알림도 넣지 않는다(학교 게시판은 비교과 화면의 링크)
        notices: isRetired('notices') ? [] : recentNotices(notices.notices, { today, days: 7, categories: SUMMARY_CATEGORIES }).map((n) => ({ id: n.id, title: n.title, postedAt: n.postedAt })),
        navWarnings: warnings.map((w) => ({ ...w, firstSeen: hub.seen[w.id] ?? today })),
        phase: cycle.phaseId && cycle.start ? { id: cycle.phaseId, title: ko.inbox.phase(cycle.title), start: cycle.start } : null,
      },
      hub.read,
    );
  }, [today, student, calVm, extra, certView, cTodos, warnings, hub.seen, hub.read, cycle]);

  const regular = useMemo(() => regularTerms(student, representative), [student, representative]);
  // AC-1: 홈의 학점 숫자는 "내 졸업 계획"과 같은 판정(이번 학기 수강 중 포함, features/status/basis.ts)으로 센다. 직전 학기 기준과 섞지 않는다
  const report = useMemo(() => basisAssessment(withCombination(student, representative), representative, cur).assessment.report, [student, representative]);
  const hero = useMemo(() => buildHomeHero({ report, nav: nav.path, navLead: nav.vm.band.lead, regular }), [report, nav, regular]);
  // "예상 졸업"(D-016 P-2): 홈·이수 현황이 같은 값을 쓴다
  const graduation = useMemo(() => expectedGraduation(nav.path, regular), [nav, regular]);

  // 할 일 전체(급한 순). 홈은 앞 3개를 보이고 "할 일 전체"로 나머지를 펼친다. 이수 현황은 맨 앞 하나(D-016 P-5)
  const allTodos = useMemo(
    () =>
      freshmanTodos({ completedTerms: student.completedTerms, isDept: cur.units.get(student.slots.primary)?.kind === 'department', trackSelect: nextTrackSelect(today), today, todos: pickTopTodos({
        consult: consultTodoViews(cTodos),
        oneYear: oneYearTodos(nav.path, nameOf),
        todos: [...calendarTodos(alerts, { claimed, plannedChange: !!student.plannedChange }), ...todosFor(studentId, student, assessment, today, representative)],
        today,
        limit: Number.POSITIVE_INFINITY,
      }) }),
    [alerts, claimed, cTodos, nav, nameOf, studentId, student, assessment, today, representative],
  );
  const todos = useMemo(() => allTodos.slice(0, 3), [allTodos]);

  const features = useMemo(() => groupFeatures(isDept), [isDept]);
  const numbers = groupNumbers({ regular, report, consultTodos: cTodos.length });
  const groups = buildGroupCards(numbers);

  return {
    studentId,
    today,
    hero,
    graduation,
    todos,
    allTodos,
    // 같은 할 일은 홈에 한 번만(D-016 P-3): "지금 할 일"에 있는 마감은 "곧 마감"에서 뺀다
    soon: soonRows(inbox, 3, todos),
    inbox,
    periods,
    cycle,
    groups,
    features,
    numbers,
    nav,
    roadmaps,
    representative,
    report,
    recruitsOpen: openRecruiting(exCatalog, today).length,
    noticesNew: isRetired('notices') ? 0 : recentNotices(notices.notices, { today, days: 7, categories: SUMMARY_CATEGORIES }).length,
  };
}


/** 상단 종·홈 탭 배지용 안 읽은 알림 수 */
export function useUnreadCount(): number {
  return useHub().inbox.unread;
}
