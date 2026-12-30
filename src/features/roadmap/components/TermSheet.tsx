'use client';

// 학기 ⋯ 시트(AM-2): 옛 학기 상세에 있던 것을 한곳에 모은다. 학기 중 점검 · 확인할 것 · 넣기 · 학기 목표 · 시간표 · 학점 채우는 다른 방법.
// 과목 옮기기 · 바꾸기 · 빼기는 보드의 과목을 눌러서 한다(여기는 지난 학기의 과목만 목록으로 보인다).
import { useMemo, useState } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { FIELD, Tag } from '@/components/ui';
import { vacation } from '@/content/vacation';
import { seasonWindows } from '@/lib/calendar/seasonal';
import { loadCalendar } from '@/lib/calendar';
import type { Student } from '@/lib/curriculum/schema';
import { kmoocGuide } from '@/content/kmoocGuide';
import { kmoocClosed, withKmoocStep } from '@/features/creditSources/kmoocView';
import { imagineLimits } from '@/lib/engine';
import { calendarOf, inSession, newKmoocItem, seasonAfter, semesterOf, type PlanItem, type Roadmap, type RoadmapCheck } from '@/lib/roadmap';
import { records } from '@/content/records';
import { termLabel } from '@/lib/engine/graduation';
import { cur, passedCodes, termEnded, todayIso } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { courseStyles } from '@/features/courseStyle/components/CourseStyle';
import { KmoocForm, SourceChipRow, TermBar, TermSourceMenu } from '@/features/creditSources/components/CreditSources';
import { SeasonalCard } from '@/features/creditSources/components/SeasonalCard';
import { seasonalSlotItem, seasonalSlotView } from '@/features/creditSources/seasonalView';
import { itemName } from '../board';
import { buildTermCheck, termRecord } from '../termCheck';
import { buildRoadmapViewModel } from '../viewModel';
import type { CriticalPath } from '@/lib/roadmap';
import { AddItem } from './AddItem';
import { FinishTerm, RecordFix } from './RecordFix';
import { TermCheck, TermRecord } from './TermCheck';

const calendar = loadCalendar();
const FILED = ['certified', 'reviewing', 'recognized', 'missed'] as const;
type Filed = (typeof FILED)[number];
/** 이 학기 뒤 방학의 계절학기가 오늘 아직 끝나지 않았으면 그 기간 */
const seasonHere = (student: Student, term: number, season: 'summer' | 'winter') => {
  const cal = calendarOf(student, term);
  const today = todayIso();
  return seasonWindows(calendar).find((w) => w.season === season && Number(w.start.slice(0, 4)) === cal.year && w.end >= today);
};
const q = ko.roadmapSimple;
const b = ko.roadmapBoard;

export function TermSheetBody({
  term,
  roadmap,
  check,
  path,
  imagineOpen,
  onToggleImagine,
  onAdd,
  onAddItem,
  onGoal,
  onRoadmap,
  onOpenItem,
  onTimetable,
  onLeave,
  onFixed,
}: {
  term: number;
  roadmap: Roadmap;
  check: RoadmapCheck;
  path: CriticalPath | null;
  imagineOpen: boolean;
  onToggleImagine: () => void;
  onAdd: (item: PlanItem) => void;
  /** 과목 넣기에서 고른 것: 넣고 시트를 닫아 보드에서 보여 준다 */
  onAddItem: (item: PlanItem) => void;
  onGoal: (goal: string) => void;
  onRoadmap: (next: Roadmap) => void;
  onOpenItem: (index: number) => void;
  onTimetable: () => void;
  onLeave: (to: 'todo' | 'status') => void;
  /** 들은 과목을 고친 뒤 시트를 닫는다 */
  onFixed: () => void;
}) {
  const { student, studentId, showToast } = useApp();
  const [adding, setAdding] = useState(true);
  const [late, setLate] = useState(false);
  const [kmooc, setKmooc] = useState(false);
  const [vac, setVac] = useState(false);
  // 그 학기 서류 마감이 지났으면 "마감을 놓쳤어요"부터 보여 학점이 잘못 세어지지 않게 한다
  const [filed, setFiled] = useState<Filed>(() => {
    const cal = calendarOf(student, term);
    return kmoocClosed(cal.year, cal.semester, todayIso()) ? 'missed' : 'certified';
  });
  const [more, setMore] = useState(false);
  const passed = useMemo(() => passedCodes(student), [student]);
  const vm = useMemo(() => buildRoadmapViewModel(check, roadmap, cur, courseStyles), [check, roadmap]);
  const current = student.completedTerms + 1;
  const past = term < current;
  // 수강 중인 학기에는 새 과목을 넣지 않는다. 종강한 뒤면 끝난 학기라고 말한다(결정 78)
  const closed = term === current && inSession(student, roadmap);
  const ended = closed && termEnded(calendarOf(student, term));
  const semester = semesterOf(student, term);
  const t = roadmap.terms.find((x) => x.term === term) ?? { term, items: [] };
  const sum = vm.terms.find((x) => x.term === term);
  const termCheck = useMemo(() => (term === current ? buildTermCheck({ student, roadmap, cur, path, passed }) : null), [term, current, student, roadmap, path, passed]);
  const record = past ? termRecord(passed, roadmap, cur, term) : null;
  const season = seasonAfter(student, term);
  // 막 마친 학기 뒤의 계절학기가 아직 안 끝났을 때만(학사일정의 종강일)
  const running = studentId === 'me' && term === student.completedTerms && !!seasonHere(student, term, season);
  const slot = sum ? seasonalSlotView({ term, season, credits: sum.bar.seasonal, cap: sum.bar.seasonalCap }) : null;
  return (
    <div className="space-y-3 p-4" data-term-detail={term}>
      {termCheck && <TermCheck view={termCheck} onChecklist={() => onLeave('todo')} onStatus={() => onLeave('status')} />}
      {record && studentId !== 'me' && <TermRecord view={record} />}
      {sum && !past && (
        <div className="space-y-1" data-term-guide>
          {sum.mySemester && <p className="text-caption font-bold text-deep">{sum.mySemester}</p>}
          <TermBar bar={sum.bar} />
          <SourceChipRow chips={sum.sourceChips} />
          {sum.exam && (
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
            <ul className="space-y-1" data-term-problems>
              {sum.problems.map((p) => (
                <li key={p} className="flex items-start gap-1 text-caption font-semibold text-ink">
                  <Icon name="alert" size={16} className="mt-1 flex-none text-warn" />
                  {p}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {past && studentId === 'me' && <RecordFix term={term} roadmap={roadmap} onDone={onFixed} />}
      {running && (
        <section aria-label={vacation.running(ko.seasonal.season[season])} data-running-season className="border-t border-line-soft pt-2">
          <button type="button" aria-expanded={vac} onClick={() => setVac((x) => !x)} className="hdh-press flex min-h-[44px] w-full items-center gap-2 text-left text-caption font-bold text-blue">
            <Icon name="plus" size={16} className="flex-none" />
            {vacation.running(ko.seasonal.season[season])}
          </button>
          {vac && (
            <>
              <p className="mb-1 text-caption text-muted">{vacation.runningLead}</p>
              <AddItem closed seasonOnly term={term} roadmap={roadmap} onAdd={onAddItem} onClose={() => setVac(false)} />
            </>
          )}
        </section>
      )}
      {past && studentId === 'me' && (
        <section aria-label={records.kmooc.add} data-past-kmooc className="border-t border-line-soft pt-2">
          <button type="button" aria-expanded={kmooc} onClick={() => setKmooc((x) => !x)} className="hdh-press flex min-h-[44px] w-full items-center gap-2 text-left text-caption font-bold text-blue">
            <Icon name="plus" size={16} className="flex-none" />
            {records.kmooc.add}
          </button>
          {kmooc && (
            <>
              <p className="text-caption text-muted">{records.kmooc.lead}</p>
              <label className="mt-1 block text-caption font-bold text-ink">
                {kmoocGuide.filed}
                <select data-kmooc-filed value={filed} onChange={(e) => setFiled(e.target.value as Filed)} className={`mt-1 block w-full ${FIELD}`}>
                  {FILED.map((x) => (
                    <option key={x} value={x}>
                      {kmoocGuide.filedOption[x]}
                    </option>
                  ))}
                </select>
              </label>
              <KmoocForm term={term} onAdd={(input) => onAddItem(withKmoocStep({ ...newKmoocItem(roadmap, term, input), status: 'done' }, filed))} />
            </>
          )}
        </section>
      )}
      {past && studentId !== 'me' && (
        <section aria-label={b.term.courses}>
          <h3 className="text-caption font-bold text-muted">{b.term.courses}</h3>
          <ul className="divide-y divide-line-soft">
            {t.items.map((item, i) => (
              <li key={`${item.kind}-${i}`}>
                <button type="button" aria-haspopup="dialog" onClick={() => onOpenItem(i)} className="hdh-press flex min-h-[44px] w-full items-center gap-2 text-left text-body text-ink">
                  <span className="min-w-0 flex-1">{itemName(item, roadmap, cur, true)}</span>
                  <Icon name="chevron-right" size={16} className="flex-none text-muted" />
                </button>
              </li>
            ))}
          </ul>
          {t.items.length === 0 && <p className="text-caption text-muted">{q.term.emptyPast}</p>}
          {t.goal && <p className="mt-1 text-caption text-muted">{t.goal}</p>}
        </section>
      )}
      {!past && (
        <>
          {closed && (
            <div className="rounded-box bg-band px-3 py-1" data-term-closed={ended ? 'ended' : 'taking'}>
              <p className="py-2 text-caption font-semibold text-ink">{ended ? records.closed.ended(termLabel(term)) : records.closed.taking(termLabel(term))}</p>
              {studentId === 'me' && <FinishTerm roadmap={roadmap} onDone={onFixed} />}
              <button type="button" aria-pressed={late} onClick={() => { setLate((x) => !x); setAdding(true); }} className="hdh-press flex min-h-[44px] w-full items-center gap-2 text-left text-caption font-bold text-blue" data-late-add>
                <Icon name="plus" size={16} className="flex-none" />
                {records.closed.late}
              </button>
            </div>
          )}
          {adding ? (
            <AddItem key={String(late)} closed={closed && !late} late={late} term={term} roadmap={roadmap} onAdd={onAddItem} onClose={() => setAdding(false)} />
          ) : (
            <button type="button" data-term-add onClick={() => setAdding(true)} className="hdh-press flex min-h-[44px] w-full items-center justify-center gap-1 rounded-box border border-dashed border-blue text-caption font-bold text-blue">
              <Icon name="plus" size={16} />
              {b.add}
            </button>
          )}
          <label className="block">
            <span className="text-caption font-bold text-muted">{b.term.goal}</span>
            <textarea
              data-term-goal
              rows={1}
              value={t.goal ?? ''}
              maxLength={200}
              onChange={(e) => onGoal(e.target.value.replace(/\n/g, ' '))}
              placeholder={q.term.goalPlaceholder}
              className="mt-1 block min-h-[44px] w-full resize-none rounded-box border border-field bg-card px-2 py-[11px] text-caption leading-snug text-ink [field-sizing:content]"
            />
          </label>
          {t.items.some((x) => x.kind === 'course') && (
            <button type="button" onClick={onTimetable} className="hdh-press flex min-h-[44px] w-full items-center gap-2 text-left text-caption font-bold text-blue" data-term-timetable={term}>
              <Icon name="calendar" size={16} className="flex-none" />
              {ko.timetable.entry}
            </button>
          )}
          <button type="button" aria-expanded={more} aria-controls={`term-more-${term}`} onClick={() => setMore((x) => !x)} className="hdh-press flex min-h-[44px] w-full items-center gap-2 text-left text-caption font-bold text-blue">
            <span className="flex-1">{q.term.moreWays}</span>
            <Icon name="chevron-down" size={16} className="hdh-chevron flex-none" />
          </button>
          <div id={`term-more-${term}`} className={more ? '' : 'hidden'}>
            {sum && (
              <p className="text-caption text-muted">
                비교과 {sum.points} · {semester}학기
                {sum.carry && <span className="block text-ink">{sum.carry}</span>}
              </p>
            )}
            {imagineOpen && semester === 2 && (
              <div className="mt-2 rounded-box border border-dashed border-blue p-2 text-caption">
                <p className="font-bold text-deep">{ko.sources.imagineTitle}</p>
                <p className="text-muted">{ko.sources.imagineLead}</p>
                {sum && <p className="tabular-nums text-ink">{ko.sources.imagineLimit(sum.bar.imagine, imagineLimits().perSummer, sum.bar.inCap, sum.bar.cap)}</p>}
                {sum && sum.bar.imagine === 0 && <p className="text-muted">{ko.sources.imagineEmpty}</p>}
              </div>
            )}
            <TermSourceMenu term={term} semester={semester} roadmap={roadmap} check={check} imagineOpen={imagineOpen} onToggleImagine={onToggleImagine} onAdd={onAdd} onRoadmap={onRoadmap} />
            {/* 이 학기 뒤 계절학기 칸(AF-5): 한 계절 6학점, 8학기 이내만. 넣은 칸은 점검 · 졸업 시기에 그대로 센다 */}
            {slot && sum && (
              <div className="mt-2 flex flex-wrap items-center gap-x-3 text-caption" data-seasonal-slot={term}>
                <span className="tabular-nums text-muted">{slot.text}</span>
                {slot.add ? (
                  <button
                    type="button"
                    onClick={() => {
                      onAdd(seasonalSlotItem(roadmap, term, season, sum.bar.seasonalCap - sum.bar.seasonal));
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
            )}
            {term === current && <SeasonalCard baseTerm={check.graduationTerm} className="mt-2" />}
          </div>
        </>
      )}
    </div>
  );
}
