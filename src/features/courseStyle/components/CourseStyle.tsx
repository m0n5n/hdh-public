'use client';

// 수업 스타일 그리기: 과목 자세히 보기의 "수업 스타일" 구역, 과목 고르기의 칩·필터·내 공부 스타일, 교과 역량 지도.
// 값과 문장은 모두 features/courseStyle/viewModel.ts가 만든다. 이 파일은 그리기만 한다.
import { useId, useMemo, useState, type ReactNode } from 'react';
import { Bar, Card, Chip, Details, SectionTitle, Tag } from '@/components/ui';
import { SourceBadge } from '@/components/source';
import { datasetHref } from '@/features/sources/viewModel';
import { Icon } from '@/components/icons';
import { CATEGORY, competencyHue } from '@/components/palette';
import { ko } from '@/content/ko';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { STUDY_STYLES, STYLE_FILTERS, type GradingPart, type StudyStyle, type StyleFilter } from '@/lib/curriculum/style';
import { loadCourseStyles } from '@/lib/curriculum/style-data';
import { courseCompetency } from '@/lib/roadmap';
import { competencyMapView, competencyPairView, courseStyleView, styleChips, type CourseStyleView, type StyleSort } from '../viewModel';
import { PairBars } from '@/components/charts';
import { styleActions, useStyleStore } from '../store';
import { FreshBadge } from '@/features/sources/components/FreshBadge';

const s = ko.courseStyle;
/** 평가 항목 막대 색(D-011 범주 색 여섯) */
const PART_COLOR: Record<GradingPart, string> = {
  attendance: CATEGORY.teal.solid,
  midterm: CATEGORY.blue.solid,
  final: CATEGORY.indigo.solid,
  assignment: CATEGORY.orange.solid,
  presentation: CATEGORY.rose.solid,
  attitude: CATEGORY.amber.solid,
};

export const courseStyles = loadCourseStyles();

/** "수업계획서 기준(2026)" 출처 칩 + "분반마다 다를 수 있어요" 한 줄(D-012) */
export function StyleCaution({ long = false, className = '' }: { long?: boolean; className?: string }) {
  return (
    <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-muted ${className}`}>
      <SourceBadge kind="syllabus" year={courseStyles.year} href={datasetHref('course-style')} />
      {long && <FreshBadge kind="syllabus" />}
      {long && <FreshBadge kind="timetable" />}
      <span className="min-w-0">
        {long ? s.cautionLongTail : s.cautionTail}{' '}
        {long && (
          <a href={courseStyles.source} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-1 font-semibold text-blue underline underline-offset-2">
            {s.timetableLink}
            <Icon name="external" size={16} />
            <span className="sr-only">{ko.ui.newWindow}</span>
          </a>
        )}
      </span>
    </p>
  );
}

/** 과목 자세히 보기의 "수업 스타일" 구역 */
export function CourseStyleSection({ code, view: given }: { code: string; view?: CourseStyleView }) {
  const view = useMemo(() => given ?? courseStyleView(code, courseStyles), [code, given]);
  return (
    <div className="mt-2 border-t border-line pt-2">
      <p className="text-caption font-bold text-muted">{s.title}</p>
      {view.missing ? (
        <p className="mt-1 text-caption text-muted">{view.missingText}</p>
      ) : (
        <>
          {view.exam && (
            <p className="mt-1 flex flex-wrap gap-1">
              <Tag tone={view.exam.level === 'high' ? 'warn' : 'blue'}>{view.exam.text}</Tag>
              {view.varies && <Tag tone="gray">{view.varies}</Tag>}
            </p>
          )}
          <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-tint2" role="img" aria-label={view.gradingAria}>
            {view.parts.map((p) => (
              <span key={p.id} className={`h-full ${PART_COLOR[p.id]}`} style={{ width: `${p.percent}%` }} />
            ))}
          </div>
          <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-caption text-ink" aria-hidden>
            {view.parts.map((p) => (
              <li key={p.id} className="flex items-center gap-1 tabular-nums">
                <span className={`h-2 w-2 rounded-full ${PART_COLOR[p.id]}`} />
                {p.text}
              </li>
            ))}
          </ul>
          {(view.methods.length > 0 || view.pedagogy.length > 0 || view.flags.length > 0) && (
            <ul className="mt-2 flex flex-wrap gap-1">
              {[...view.methods, ...view.pedagogy].map((m) => (
                <li key={m}>
                  <Tag tone="gray">{m}</Tag>
                </li>
              ))}
              {view.flags.map((f) => (
                <li key={f}>
                  <Tag>{f}</Tag>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-caption font-bold text-muted">{s.competencyTitle}</p>
          {view.competencyMissing ? (
            <p className="text-caption text-muted">{view.competencyMissing}</p>
          ) : (
            <ul className="mt-1 space-y-1">
              {view.competencies.map((c) => (
                <li key={c.id} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-2 text-caption">
                  <span className="text-ink">{c.name}</span>
                  <Bar value={c.value} max={100} label={c.name} hue={competencyHue(c.id)} />
                  <b className="text-right tabular-nums text-ink">{c.text}</b>
                </li>
              ))}
            </ul>
          )}
          <Details className="mt-1">
            <p>{view.sections}</p>
            <p>{s.pedagogyNote}</p>
          </Details>
        </>
      )}
      <StyleCaution long className="mt-1" />
    </div>
  );
}

/** 과목 고르기 한 줄의 작은 칩 */
export function StyleChips({ code, limit = 3 }: { code: string; limit?: number }) {
  const chips = styleChips(code, courseStyles, limit);
  return (
    <span className="inline-flex flex-wrap items-center gap-1 align-middle">
      {chips.map((c) => (
        <Tag key={c.text} tone={c.tone}>
          {c.text}
        </Tag>
      ))}
    </span>
  );
}

/**
 * 과목 고르기의 "거르기" 단추 하나(AM-3). 공부 스타일 · 수업 스타일 · 시험 비중 · 정렬은 눌러야 나오고, 고른 것만 칩으로 보인다(누르면 뺀다).
 * children: 그 화면에만 있는 거르기(교양 영역 등), chosen: 그 거르기에서 고른 것
 */
export function CourseFilter({ filters, onFilters, sort, onSort, children, chosen = [] }: { filters: StyleFilter[]; onFilters: (f: StyleFilter[]) => void; sort: StyleSort; onSort: (s: StyleSort) => void; children?: ReactNode; chosen?: { label: string; clear: () => void }[] }) {
  const { studyStyle } = useStyleStore();
  const [open, setOpen] = useState(false);
  const id = useId();
  const on = [
    ...chosen,
    ...(studyStyle && studyStyle !== 'any' ? [{ label: s.study[studyStyle], clear: () => styleActions.setStudyStyle(null) }] : []),
    ...filters.map((f) => ({ label: s.filter[f], clear: () => onFilters(filters.filter((x) => x !== f)) })),
    ...(sort !== 'default' ? [{ label: s.sort[sort], clear: () => onSort('default') }] : []),
  ];
  return (
    <div className="mb-2">
      <div className="flex flex-wrap items-center gap-x-1">
        <button type="button" data-filter-open aria-expanded={open} aria-controls={id} onClick={() => setOpen((x) => !x)} className="hdh-press inline-flex min-h-[44px] items-center gap-1 px-1 text-caption font-bold text-ink">
          {s.filterOpen}
          <Icon name="chevron-down" size={16} className={open ? 'rotate-180' : ''} />
        </button>
        {on.map((x) => (
          <button key={x.label} type="button" data-filter-chip onClick={x.clear} className="hdh-press inline-flex min-h-[44px] items-center">
            <span className="inline-flex min-h-8 items-center gap-1 rounded-chip bg-tint px-2 text-caption font-semibold text-blue">
              {x.label}
              <Icon name="x" size={16} />
              <span className="sr-only">{s.filterRemove(x.label)}</span>
            </span>
          </button>
        ))}
      </div>
      <div id={id} hidden={!open}>
        {children}
        <StyleFilterBar filters={filters} onFilters={onFilters} sort={sort} onSort={onSort} />
      </div>
    </div>
  );
}

/** 수업 스타일 필터·정렬·내 공부 스타일("거르기"를 눌렀을 때) */
function StyleFilterBar({ filters, onFilters, sort, onSort }: { filters: StyleFilter[]; onFilters: (f: StyleFilter[]) => void; sort: StyleSort; onSort: (s: StyleSort) => void }) {
  const { studyStyle } = useStyleStore();
  const toggle = (f: StyleFilter) => onFilters(filters.includes(f) ? filters.filter((x) => x !== f) : [...filters, f]);
  return (
    <div className="mb-2 rounded-box bg-tint2 p-2">
      <p className="text-caption font-bold text-muted">{s.studyTitle}</p>
      <div role="group" aria-label={s.studyTitle} className="flex flex-wrap gap-x-1">
        {STUDY_STYLES.map((st: StudyStyle) => (
          <Chip key={st} on={studyStyle === st} onClick={() => styleActions.setStudyStyle(studyStyle === st ? null : st)}>
            {s.study[st]}
          </Chip>
        ))}
      </div>
      {studyStyle && studyStyle !== 'any' && <p className="text-caption text-muted">{s.studyNote}</p>}
      <p className="mt-1 text-caption font-bold text-muted">{s.filterTitle}</p>
      <div role="group" aria-label={s.filterTitle} className="flex flex-wrap gap-x-1">
        {STYLE_FILTERS.map((f) => (
          <Chip key={f} on={filters.includes(f)} onClick={() => toggle(f)}>
            {s.filter[f]}
          </Chip>
        ))}
        {filters.length > 0 && <Chip onClick={() => onFilters([])}>{s.filterClear}</Chip>}
      </div>
      <div role="group" aria-label={s.sortLabel} className="flex flex-wrap items-center gap-x-1">
        <span className="text-caption text-muted">{s.sortLabel}</span>
        {(['default', 'exam-low'] as const).map((k) => (
          <Chip key={k} on={sort === k} onClick={() => onSort(k)}>
            {s.sort[k]}
          </Chip>
        ))}
      </div>
      {filters.length > 0 && <p className="text-caption text-muted">{s.filterNoData}</p>}
      <StyleCaution />
    </div>
  );
}

/**
 * 역량 6개(D-014): 방사형 대신 역량마다 가로 막대 두 줄(교과·비교과)을 나란히. 재는 방법이 달라 각자 가장 큰 값을 끝으로 그린다.
 * ex: 비교과 역량 행(포인트), weakNote: 가장 적게 쌓은 비교과 역량 안내
 */
export function CompetencyPairsCard({ ex, weakNote, exDetails }: { ex: { id: string; points: number }[]; weakNote: string | null; exDetails: string[] }) {
  const { student, representative } = useApp();
  const map = useMemo(() => competencyMapView(courseCompetency(student, representative, cur, { styles: courseStyles }), courseStyles), [student, representative]);
  const rows = useMemo(() => competencyPairView(map.rows, ex), [map, ex]);
  const c = ko.charts;
  return (
    <Card>
      <SectionTitle className="mb-1">{c.competencyTitle}</SectionTitle>
      <p className="mb-2 text-caption text-muted">{c.competencySub}</p>
      <PairBars rows={rows.map((r) => ({ id: r.id, name: r.name, solid: competencyHue(r.id).solid, a: { ratio: r.course.ratio, text: r.course.text }, b: { ratio: r.ex.ratio, text: r.ex.text } }))} aLabel={c.competencyCourse} bLabel={c.competencyEx} />
      {weakNote && (
        <p className="mt-2">
          <Tag tone="warn" icon="alert">
            {weakNote}
          </Tag>
        </p>
      )}
      <p className="mt-2 text-caption text-muted">{map.empty ?? map.covered}</p>
      <Details className="mt-1">
        <p>{s.mapApart}</p>
        {exDetails.map((t) => (
          <p key={t}>{t}</p>
        ))}
      </Details>
      <StyleCaution className="mt-1" />
    </Card>
  );
}
