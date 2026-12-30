"use client";

// 시간표 짜 보기(/timetable, AF-6): 넣을 과목 카드를 주간 격자(월~금, 1교시 ~ 저녁)로 끌어 놓는다.
// 여기는 화면을 잇고 무엇을 저장할지만 정한다. 끌기(마우스 · 길게 누르기)는 useTimetableDrag, 키보드는 useKeyboardMove, 확대는 usePinchZoom,
// 그림은 CourseList · TimetableGrid · PlanReview · ExportSection · PlaceSheet, 계산과 문장은 lib/timetable · viewModel.ts가 맡는다(D-060에서 나눔).
// 움직임 줄이기면 놓을 때 바로 옮긴다(애니메이션 없음). 교수 이름은 자료에 없다.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { PageHeader } from "@/components/page";
import { PageInfoPortal } from "@/components/pageInfo";
import { Sheet } from "@/components/sheet";
import { useApp } from "@/features/demo/appContext";
import { cur } from "@/features/demo/data";
import { guessArea } from "@/features/entry/viewModel";
import { goalCourseCodes } from "@/lib/career/goalCourses";
import { loadCalendar } from "@/lib/calendar";
import { calendarOf, checkRoadmap, criticalPath, isAttending } from "@/lib/roadmap";
import {
  FIRST_START,
  PLAN_IDS,
  WEEKDAYS,
  alternativeSections,
  freeSlotNear,
  moveMeeting,
  nearestSection,
  place,
  removeMeeting,
  slotAt,
  timetableData,
  type Day,
  type GridBox,
  type PlanEntry,
} from "@/lib/timetable";
import { sectionOpen } from "@/lib/timetable/professors";
import { semesterRange, timetableIcs } from "@/lib/timetable/ics";
import { reflectPlan } from "@/lib/timetable/reflect";
import { download, saveTimetablePng } from "../exportFile";
import { t, type DragSource, type Notice, type Spot } from "../grid";
import { boardActions, boardKey, useBoard } from "../store";
import { useKeyboardMove } from "../useKeyboardMove";
import { usePinchZoom } from "../usePinchZoom";
import { useTimetableDrag } from "../useTimetableDrag";
import {
  basisView,
  compareView,
  conflictText,
  fillView,
  limitOf,
  previewView,
  registrationLines,
  summaryView,
  timetableCards,
  whenText,
  withOutside,
} from "../viewModel";
import { CourseList } from "./CourseList";
import { ExportSection } from "./ExportSection";
import { PlaceSheet } from "./PlaceSheet";
import { PlanPicker } from "./PlanPicker";
import { PlanReview } from "./PlanReview";
import { buildRemaining } from "@/features/roadmap/remaining";
import { areaHues } from "@/features/roadmap/viewModel";
import { TimetableGrid } from "./TimetableGrid";

const calendar = loadCalendar();

export function Timetable() {
  const {
    studentId,
    student,
    representative,
    updateRoadmap,
    showToast,
    undo,
    log,
    go,
  } = useApp();
  const term = useMemo(() => {
    const q =
      typeof window !== "undefined"
        ? Number(new URLSearchParams(window.location.search).get("term"))
        : NaN;
    // 기본은 이번 학기의 다음 학기(AK-2): 이번 학기를 다니는 중이면 그다음, 아니면 다음에 다닐 학기
    return Number.isInteger(q) && q > student.completedTerms
      ? q
      : student.completedTerms + (isAttending(student, representative) ? 2 : 1);
  }, [student, representative]);
  // 계획하는 학기(예: 2027-1)의 시간은 지난해 같은 학기(2026-1) 시간표로 어림한다
  const cal = calendarOf(student, term);
  // 내 학적(주간 · 야간)으로 신청할 수 있는 분반만 보인다(결정 88)
  const data = useMemo(() => {
    const all = timetableData(cal.semester);
    return student.shift ? { ...all, courses: all.courses.map((c) => ({ ...c, sections: c.sections.filter((s) => sectionOpen(s.id, student.shift)) })) } : all;
  }, [cal.semester, student.shift]);
  const check = useMemo(
    () => checkRoadmap(student, representative, cur),
    [student, representative],
  );
  const path = useMemo(
    () => criticalPath(student, representative, cur, { check }),
    [student, representative, check],
  );
  const goalCodes = useMemo(
    () => goalCourseCodes(student, representative, cur),
    [student, representative],
  );
  const key = boardKey(studentId, term);
  const board = useBoard(key);
  const entries = board.plans[board.active];
  const cards = useMemo(
    () =>
      timetableCards({
        roadmap: representative,
        term,
        cur,
        data,
        path,
        goalCodes,
        extra: board.extra,
        entries,
      }),
    [representative, term, data, path, goalCodes, board.extra, entries],
  );
  // 내 트랙의 남은 과목 가운데 이 학기 시간표에 있고 아직 목록에 없는 것
  const remaining = useMemo(() => {
    const open = new Set(data.courses.map((c) => c.code));
    const listed = new Set(cards.map((c) => c.code));
    return buildRemaining(student, representative, cur, check)
      .map((u) => ({ ...u, groups: u.groups.map((g) => ({ ...g, rows: g.rows.filter((r) => open.has(r.code) && !listed.has(r.code) && r.offered.includes(cal.semester)) })).filter((g) => g.rows.length > 0) }))
      .filter((u) => u.groups.length > 0);
  }, [student, representative, check, data, cards, cal.semester]);
  const tones = useMemo(() => areaHues(student, representative), [student, representative]);
  const cardOf = useCallback(
    (code: string) => cards.find((c) => c.code === code),
    [cards],
  );
  const nameOf = useCallback(
    (code: string) =>
      cardOf(code)?.name ??
      cur.catalog.get(code)?.name ??
      data.courses.find((c) => c.code === code)?.name ??
      code,
    [cardOf, data],
  );
  const limit = limitOf(check, term);
  const all = useMemo(() => withOutside(entries, cards), [entries, cards]);
  const summary = useMemo(() => summaryView(all, limit), [all, limit]);
  const basis = basisView(data, `${cal.year}-${cal.semester}`);
  const label = check.terms.find((x) => x.term === term)?.label ?? `${term}`;
  const range = semesterRange(calendar, cal.year, cal.semester);
  const days: readonly Day[] = entries.some((e) =>
    e.meetings.some((m) => m.day === 5),
  )
    ? [...WEEKDAYS, 5]
    : WEEKDAYS;

  const setEntries = useCallback(
    (fn: (e: PlanEntry[]) => PlanEntry[]) =>
      boardActions.set(key, (b) => ({
        ...b,
        plans: { ...b.plans, [b.active]: fn(b.plans[b.active]) },
      })),
    [key],
  );

  // ── 격자 모양 ──
  const gridRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767.98px)");
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  // ── 알림(화면 낭독기) · 겹침 안내 ──
  const [live, setLive] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const afterPlace = (
    next: PlanEntry[],
    code: string,
    index: number | null,
  ) => {
    const text = conflictText(next, code, nameOf);
    if (!text) return setNotice(null);
    const card = cardOf(code);
    const mine = next.find((e) => e.code === code);
    let alt: Notice["alt"] = null;
    if (card?.course && card.timed) {
      const s = alternativeSections(
        card.course,
        next,
        mine?.sectionId ?? null,
      )[0];
      if (s) alt = { kind: "section", section: s, label: t.altSection(s.id) };
    } else if (mine && index !== null) {
      const m = mine.meetings[index];
      const others = next.map((e) =>
        e.code === code
          ? { ...e, meetings: e.meetings.filter((_, i) => i !== index) }
          : e,
      );
      const s = m
        ? freeSlotNear(others, code, { day: m.day, minute: m.start }, days)
        : null;
      if (s)
        alt = { kind: "slot", slot: s, index, label: t.altSlot(whenText(s)) };
    }
    setNotice({ code, text: `${text}. ${t.halfOverlap}`, alt });
  };

  const drop = (
    src: DragSource,
    at: Spot | null,
    toList: boolean,
  ) => {
    const card = cardOf(src.code);
    if (!card || card.outsideCap) return;
    if (toList || !at) {
      if (src.kind === "block") {
        const next = removeMeeting(entries, src.code, src.index);
        setEntries(() => next);
        setNotice(null);
        setLive(t.live.removed(card.name));
        log("timetable_remove");
      } else setLive(t.live.cancelled);
      return;
    }
    let next: PlanEntry[];
    let index: number | null = null;
    if (card.timed && card.course) {
      const s = nearestSection(card.course, at) ?? card.course.sections[0];
      next = place(entries, card, { section: s });
    } else {
      const slot = slotAt(at.day, at.minute);
      if (!slot) return;
      if (src.kind === "block") {
        next = moveMeeting(entries, src.code, src.index, slot);
        index = src.index;
      } else {
        next = place(entries, card, { slot });
        index =
          (next.find((e) => e.code === card.code)?.meetings.length ?? 1) - 1;
      }
    }
    setEntries(() => next);
    const m = next.find((e) => e.code === card.code)?.meetings[index ?? 0];
    setLive(t.live.dropped(card.name, m ? whenText(m) : ""));
    afterPlace(next, card.code, index);
    log("timetable_place", { timed: card.timed });
  };

  /** 확대는 끌기보다 뒤에 정해져, 끄는 동안의 높이는 ref로 읽는다 */
  const ppmRef = useRef(1);
  const box = (): GridBox | null => {
    const el = gridRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const labelW = Number(el.dataset.labelWidth ?? 40);
    return {
      left: r.left + labelW,
      top: r.top,
      dayWidth: (r.width - labelW) / days.length,
      pxPerMin: ppmRef.current,
      startMin: FIRST_START,
      days,
    };
  };

  // ── 끌기 · 확대 · 키보드 ──
  const [drawer, setDrawer] = useState(false);
  const { drag, onPointerDown, clickAfterDrag, cancelPress } = useTimetableDrag({
    box,
    list: listRef,
    canDrag: (code) => !cardOf(code)?.outsideCap,
    nameOf,
    say: setLive,
    // 휴대폰 서랍(넣을 과목)에서 집으면 서랍을 닫아 격자가 보이게 한다
    onStart: () => setDrawer(false),
    onDrop: drop,
  });
  const { zoom, step, gridPointers } = usePinchZoom(cancelPress);
  const { kb, onKey } = useKeyboardMove({ entries, days, cardOf, nameOf, say: setLive, onDrop: drop });
  const ppm = (narrow ? 0.8 : 1) * zoom;
  useEffect(() => {
    ppmRef.current = ppm;
  }, [ppm]);

  // ── 시트(짧게 누르기 · 클릭) ──
  const [sheet, setSheet] = useState<string | null>(null);
  const openSheet = (code: string) => {
    if (clickAfterDrag() || kb) return;
    setSheet(code);
  };

  // ── 판 · 반영 · 내보내기 ──
  const [reflected, setReflected] = useState(false);
  const reflect = () => {
    const r = reflectPlan(representative, term, entries, (code) =>
      guessArea(cur, student, code),
    );
    if (r.added.length + r.moved.length === 0)
      return showToast(t.reflectedNone);
    updateRoadmap(representative.id, () => r.roadmap);
    setReflected(true);
    log("timetable_reflect", { added: r.added.length, moved: r.moved.length });
    showToast(t.reflected(r.added.length, r.moved.length));
  };
  const plans = PLAN_IDS.map((id) => ({ id, entries: board.plans[id] }));
  const comparison = compareView(plans, limit, nameOf);
  // AN-4: 판 B · C는 두 번째 판을 만들었을 때만 보인다(과목이 있거나 지금 보고 있는 판)
  const shownPlans = comparison.filter((r) => r.id === PLAN_IDS[0] || !r.empty || r.id === board.active);
  // 놓은 과목이 있는 판이 하나라도 있거나 방금 반영했을 때만 비교·반영·내보내기를 보인다(D-044)
  const hasReview = reflected || comparison.some((r) => !r.empty);
  /** 추천으로 채우기 바로 전의 판(되돌리기)과 결과 한 줄. 그 뒤 손으로 고치면 사라진다 */
  const [beforeFill, setBeforeFill] = useState<{ entries: PlanEntry[]; after: PlanEntry[]; text: string } | null>(null);
  const justFilled = beforeFill?.after === entries ? beforeFill : null;
  // AL-5: 처음 열면 추천 시간표를 연한 미리보기로. "이대로 쓰기"를 눌러야 판에 저장된다
  const [ownPlan, setOwnPlan] = useState(false);
  const preview = ownPlan || drag || kb ? null : previewView(plans, cards, limit);
  const canFill = cards.some((c) => c.timed && !c.outsideCap && c.placed === 0);
  const fill = () => {
    const r = fillView(entries, cards, limit);
    setNotice(null);
    if (r.added === 0) return showToast(r.text);
    setBeforeFill({ entries, after: r.entries, text: r.text });
    setEntries(() => r.entries);
    log("timetable_fill", { added: r.added });
  };
  const lines = registrationLines(entries, nameOf);
  const saveIcs = () => {
    if (!range) return;
    download(
      `시간표-${label}-${board.active}.ics`,
      new Blob(
        [
          timetableIcs(entries, nameOf, range, {
            name: t.termLabel(label),
            stamp: range.start,
          }),
        ],
        { type: "text/calendar" },
      ),
    );
    log("timetable_ics");
  };
  const copyList = async () => {
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      showToast(t.listCopied);
    } catch {
      showToast(lines.join(" / "));
    }
  };

  // ── 그리기 ──
  const list = (
    <CourseList
      ref={listRef}
      cards={cards}
      data={data}
      picked={kb?.src.code}
      onPointerDown={onPointerDown}
      onKey={onKey}
      onOpen={openSheet}
      remaining={remaining}
      tones={Object.fromEntries(Object.entries(tones).map(([k, v]) => [k, v ?? "free"]))}
      onAdd={(code) =>
        boardActions.set(key, (b) => ({
          ...b,
          extra: [...b.extra.filter((x) => x !== code), code].slice(-30),
        }))
      }
    />
  );
  const sheetCard = sheet ? cardOf(sheet) : null;

  return (
    <div data-timetable>
      <PageHeader title={t.title} crumb={t.crumb} sub={t.termLabel(label)} />
      {/* AL-5: 안내는 한 줄. 예상 시간의 풀이와 놓는 법은 ⓘ 안 */}
      <p className="mb-3 flex flex-wrap items-center gap-x-1.5 text-caption text-muted">
        <span className="font-bold text-ink" data-tt-basis>
          {basis.line}
        </span>
        <span>{t.basisShort}</span>
        <a
          href={basis.link.href}
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold text-blue underline underline-offset-2"
          data-tt-source
        >
          {basis.link.label}
        </a>
      </p>
      <PageInfoPortal>
        <p>{basis.detail}</p>
        <p>{t.fillHint}</p>
        <p>{t.keyboardHelp}</p>
      </PageInfoPortal>

      <div
        className="sticky top-0 z-20 -mx-4 mb-4 border-b border-line bg-canvas/95 px-4 py-2 backdrop-blur md:mx-0 md:rounded-box md:border"
        data-tt-summary
        data-guide="timetable-summary"
        aria-label={t.summary.label}
        role="group"
      >
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-caption">
          {summary.items.map((i) => (
            <li
              key={i.id}
              data-tt-sum={i.id}
              className={i.warn ? "font-bold text-danger" : "text-ink"}
            >
              {i.text}
            </li>
          ))}
        </ul>
      </div>

      {notice && (
        <div
          role="status"
          className="mb-4 rounded-box border border-danger-line bg-danger-bg p-3 text-caption"
          data-tt-conflict
        >
          <p className="font-bold text-danger">{notice.text}</p>
          {notice.alt && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span>{notice.alt.label}</span>
              <Button
                kind="secondary"
                size="sm"
                onClick={() => {
                  const a = notice.alt!;
                  const card = cardOf(notice.code);
                  if (!card) return;
                  const next =
                    a.kind === "section"
                      ? place(entries, card, { section: a.section })
                      : moveMeeting(entries, notice.code, a.index, a.slot);
                  setEntries(() => next);
                  afterPlace(
                    next,
                    notice.code,
                    a.kind === "slot" ? a.index : null,
                  );
                }}
              >
                {t.useAlt}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* 판 고르기는 여기 한 곳(판마다 학점 · 공강). 비교 표와 로드맵 반영은 오른쪽(휴대폰은 격자 아래) */}
      <PlanPicker
        rows={shownPlans}
        active={board.active}
        hasCourses={entries.length > 0}
        canFill={canFill}
        preview={preview?.text}
        filled={justFilled?.text}
        onPick={(id) => {
          boardActions.set(key, (b) => ({ ...b, active: id }));
          setNotice(null);
          setBeforeFill(null);
        }}
        onFill={fill}
        onSkipPreview={() => setOwnPlan(true)}
        onUndoFill={() => {
          if (justFilled) setEntries(() => justFilled.entries);
          setBeforeFill(null);
          setNotice(null);
        }}
        onSecond={() => {
          const next = PLAN_IDS[1];
          boardActions.set(key, (b) => ({ ...b, active: next, plans: { ...b.plans, [next]: b.plans[b.active] } }));
          showToast(t.secondMade);
        }}
        onCopyTo={(id) => {
          boardActions.set(key, (b) => ({ ...b, plans: { ...b.plans, [id]: b.plans[b.active] } }));
          showToast(t.copied(id));
        }}
      />

      <div className="contest-timetable-layout" data-review={hasReview ? "" : undefined}>
        <aside className="hidden lg:block" aria-label={t.listTitle}>
          <h2 className="mb-2 text-section font-bold text-ink">
            {t.listTitle}
          </h2>
          {!narrow && list}
        </aside>

        <div>
          <div className="mb-3 lg:hidden" data-tt-drawer-open>
            <Button
              kind="secondary"
              icon="list"
              full
              onClick={() => setDrawer(true)}
            >
              {t.listOpen(cards.length)}
            </Button>
          </div>
          <TimetableGrid
            ref={gridRef}
            entries={entries}
            days={days}
            ppm={ppm}
            zoom={zoom}
            onZoom={step}
            gridPointers={gridPointers}
            drag={drag}
            kb={kb}
            preview={preview?.entries}
            cardOf={cardOf}
            nameOf={nameOf}
            onPointerDown={onPointerDown}
            onKey={onKey}
            onOpen={openSheet}
          />
        </div>
        {/* D-044: 아무것도 놓지 않았으면 비교하거나 반영할 것이 없어 이 칸을 그리지 않는다 */}
        {hasReview && (
          <PlanReview
            rows={shownPlans}
            active={comparison.find((r) => r.id === board.active)!}
            empty={entries.length === 0}
            reflected={reflected}
            onReflect={reflect}
            onRoadmap={() => go("roadmap")}
          />
        )}
      </div>

      {narrow && (
        <Sheet
          open={drawer}
          onClose={() => setDrawer(false)}
          title={t.listTitle}
          closeLabel={t.close}
        >
          {list}
        </Sheet>
      )}

      <p id="tt-kb-help" className="sr-only">
        {t.keyboardHelp}
      </p>
      <div aria-live="polite" className="sr-only" data-tt-live>
        {live}
      </div>

      {hasReview && (
        <ExportSection
          entries={entries}
          lines={lines}
          label={label}
          hasDates={!!range}
          reflected={reflected}
          onUndo={() => {
            if (undo()) {
              setReflected(false);
              showToast(t.undone);
            }
          }}
          onPng={() => {
            saveTimetablePng(`시간표-${label}-${board.active}.png`, entries, days, nameOf);
            log("timetable_png");
          }}
          onIcs={saveIcs}
          onClear={() => {
            setEntries(() => []);
            setNotice(null);
            showToast(t.cleared);
          }}
          onCopy={copyList}
          onRoadmap={() => go("roadmap")}
        />
      )}

      <Sheet
        open={!!sheetCard}
        onClose={() => setSheet(null)}
        title={sheetCard?.name ?? ""}
        closeLabel={t.close}
      >
        {sheetCard && (
          <PlaceSheet
            card={sheetCard}
            entries={entries}
            days={days}
            onPlace={(next, code, index) => (
              setEntries(() => next),
              afterPlace(next, code, index),
              setSheet(null)
            )}
          />
        )}
      </Sheet>
    </div>
  );
}
