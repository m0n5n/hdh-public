'use client';

// 로드맵 옆 시간표(D-087): 보고 있는 학기의 과목을 한 주에 놓아 본 그림. 보기만 하고, 분반을 바꾸는 일은 시간표 짜 보기에서 한다. 값은 ../weekView.ts.
import { useMemo } from 'react';
import { simple } from '@/content/simple';
import { Icon } from '@/components/icons';
import type { HueClasses } from '@/components/palette';
import { cur } from '@/features/demo/data';
import type { Student } from '@/lib/curriculum/schema';
import { calendarOf, type CriticalPath, type Roadmap, type RoadmapCheck } from '@/lib/roadmap';
import { timetableData } from '@/lib/timetable';
import { sectionOpen } from '@/lib/timetable/professors';
import { hhmm, t as tt } from '../grid';
import { boardKey, useBoard } from '../store';
import { limitOf } from '../viewModel';
import { buildWeek } from '../weekView';

const t = simple.road.week;
/** 1분의 높이(px): 50분 수업에 이름 두 줄이 들어간다 */
const PPM = 0.72;

export function TermWeek({ student, studentId, roadmap, term, label, check, path, goalCodes, toneOf, onOpen }: {
  student: Student;
  studentId: string;
  roadmap: Roadmap;
  term: number;
  /** "4학년 1학기" */
  label: string;
  check: RoadmapCheck;
  path: CriticalPath | null;
  goalCodes: readonly string[];
  /** 학기 칸과 같은 색 */
  toneOf: (code: string) => HueClasses;
  onOpen: () => void;
}) {
  const { semester } = calendarOf(student, term);
  const data = useMemo(() => {
    const all = timetableData(semester);
    return student.shift ? { ...all, courses: all.courses.map((c) => ({ ...c, sections: c.sections.filter((s) => sectionOpen(s.id, student.shift)) })) } : all;
  }, [semester, student.shift]);
  const board = useBoard(boardKey(studentId, term));
  const saved = board.plans[board.active];
  const week = useMemo(() => buildWeek({ roadmap, term, cur, data, path, goalCodes, saved, limit: limitOf(check, term) }), [roadmap, term, data, path, goalCodes, saved, check]);
  const hours = Array.from({ length: Math.floor((week.to - week.from) / 60) + 1 }, (_, i) => week.from + i * 60);
  return (
    <section aria-labelledby="term-week" data-term-week={term} className="self-start rounded-card bg-card p-3 max-lg:mt-3">
      <h2 id="term-week" className="text-body font-bold text-deep">
        {tt.termLabel(label)}
      </h2>
      <p className="mb-2 text-caption text-muted">{week.blocks.length === 0 && week.left.length === 0 ? t.empty : t.basis(data.term)}</p>
      {/* 휴대폰에서는 놓은 수업이 있을 때만 그린다 */}
      <div aria-hidden className={week.blocks.length === 0 ? 'max-lg:hidden' : ''}>
        <div className="flex pl-10 text-center text-caption font-bold text-muted">
          {week.days.map((d) => (
            <span key={d} className="flex-1">
              {tt.days[d]}
            </span>
          ))}
        </div>
        <div className="relative mt-2" style={{ height: (week.to - week.from) * PPM }}>
          {hours.map((m) => (
            <div key={m} className="absolute inset-x-0 border-t border-line-soft" style={{ top: (m - week.from) * PPM }}>
              <span className="absolute -top-2 left-0 w-9 bg-card pr-1 text-right text-[11px] tabular-nums text-muted">{hhmm(m)}</span>
            </div>
          ))}
          <div className="absolute inset-y-0 left-10 right-0 flex">
            {week.days.map((d) => (
              <div key={d} className="relative flex-1 border-l border-line-soft">
                {week.blocks
                  .filter((b) => b.day === d)
                  .map((b) => (
                    <div
                      key={b.key}
                      data-week-block={b.code}
                      title={b.name}
                      className={`absolute overflow-hidden rounded-box border px-1 py-0.5 text-[11px] font-semibold leading-tight text-ink ${toneOf(b.code).bg} ${toneOf(b.code).border}`}
                      style={{ top: (b.start - week.from) * PPM, height: (b.end - b.start) * PPM, left: `calc(${(100 / b.cols) * b.col}% + 1px)`, width: `calc(${100 / b.cols}% - 2px)` }}
                    >
                      {b.name}
                    </div>
                  ))}
              </div>
            ))}
          </div>
        </div>
      </div>
      <ul className="sr-only">
        {week.lines.map((x) => (
          <li key={x.code}>{x.text}</li>
        ))}
      </ul>
      {week.left.length > 0 && (
        <ul data-week-left className="mt-2 border-t border-line-soft pt-2 text-caption text-muted">
          {week.left.map((x) => (
            <li key={x.code}>
              <span className="font-semibold text-ink">{x.name}</span> · {x.why}
            </li>
          ))}
        </ul>
      )}
      {(week.blocks.length > 0 || week.left.length > 0) && <button type="button" data-week-open onClick={onOpen} className="hdh-press mt-1 inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
        {t.open}
        <Icon name="chevron-right" size={16} />
      </button>}
    </section>
  );
}
