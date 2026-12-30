'use client';

// 학기에 넣기: 교과 · 비교과 · 학사제도 · 교외활동 · 해외(학기 ⋯ 시트와 ⋯ 메뉴의 "과목 넣기"가 함께 쓴다, AM-2에서 Roadmap.tsx에서 옮김)
import { useMemo, useState } from 'react';
import { courseRows } from '@/content/courseRows';
import { ko } from '@/content/ko';
import { records } from '@/content/records';
import { classHoursOf } from '@/lib/curriculum/class-hours';
import type { Area } from '@/lib/curriculum/schema';
import type { StyleFilter } from '@/lib/curriculum/style';
import { sourceOfCode } from '@/lib/curriculum/credit-sources';
import { SEASONAL_MAX_CREDITS, courseOptions, newPracticumItem, practicumRules, seasonAfter, seasonalEligible, semesterOf, type PlanItem, type Roadmap } from '@/lib/roadmap';
import { shiftOpen } from '@/lib/timetable/professors';
import { useProfessors } from '../useProfessors';
import { Icon } from '@/components/icons';
import { liberalAreaClass } from '@/components/palette';
import { Button, Chip, CreditKindTag, FIELD, Select, Tag } from '@/components/ui';
import { courseName, cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { AddOverseas } from '@/features/overseas/components/Overseas';
import { CourseFilter, StyleChips, courseStyles } from '@/features/courseStyle/components/CourseStyle';
import { filterByStyle, type StyleSort } from '@/features/courseStyle/viewModel';
import { useStyleStore } from '@/features/courseStyle/store';
import { matchName } from '../board';
import { courseOptionHints } from '../viewModel';

type AddKind = 'course' | 'season' | 'activity' | 'program' | 'external' | 'overseas';
const PRACTICUM_CHOICE = '현장실습 학기';
const PROGRAM_CHOICES = ['마이크로디그리 이수', '내가 그린 학기', PRACTICUM_CHOICE, '교환학생', '휴학', '졸업종합시험'];

export function AddItem({ term, roadmap, onAdd, onClose, closed = false, late = false, seasonOnly = false }: { /** 계절학기 과목만 */ seasonOnly?: boolean; /** 수강신청이 끝난 학기: 정규 과목은 넣지 않는다 */ closed?: boolean; /** 수강 중인데 빠진 과목을 넣는 중 */ late?: boolean; term: number; roadmap: Roadmap; onAdd: (item: PlanItem) => void; onClose: () => void }) {
  const { student, showToast } = useApp();
  const [kind, setKind] = useState<AddKind>(closed ? 'season' : 'course');
  const inSeason = kind === 'season';
  const season = seasonAfter(student, term);
  const seasonName = ko.seasonal.season[season];
  const [name, setName] = useState('');
  const [points, setPoints] = useState('40');
  // 학사제도 "현장실습 학기": 학업이수가이드의 현장실습 과정을 고르면 인정 학점 칸으로 넣는다(졸업장 미리보기의 산학협력)
  const [practicum, setPracticum] = useState('');
  const isPracticum = kind === 'program' && name === PRACTICUM_CHOICE;
  const { studyStyle } = useStyleStore();
  const [styleFilters, setStyleFilters] = useState<StyleFilter[]>([]);
  const [styleSort, setStyleSort] = useState<StyleSort>('default');
  const { file: teachers } = useProfessors();
  const groups = useMemo(() => {
    try {
      return courseOptions(student, roadmap, term, cur, { studyStyle, styles: courseStyles, season: inSeason, open: (code, sem) => shiftOpen(code, sem, student.shift, teachers) });
    } catch {
      return [];
    }
  }, [student, roadmap, term, studyStyle, inSeason, teachers]);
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
  const [word, setWord] = useState('');
  const shown = matchName(styled.items, word);
  return (
    <div className="rounded-box border border-blue bg-card p-2">
      <div className="mb-2 flex flex-wrap gap-1">
        {(
          [
            ...(closed ? [] : [['course', '교과'] as const]),
            ...(late || !seasonalEligible(term) ? [] : [['season', records.season.kind] as const]),
            ...(late || seasonOnly ? [] : ([['activity', '비교과'], ['program', '학사제도'], ['external', '교외활동'], ['overseas', '해외']] as const)),
          ] as const
        ).map(([k, l]) => (
          <Chip key={k} on={kind === k} onClick={() => setKind(k)}>
            {l}
          </Chip>
        ))}
        <button onClick={onClose} className="ml-auto min-h-[44px] px-2 text-caption text-muted">
          닫기
        </button>
      </div>
      {(kind === 'course' || inSeason) &&
        (groups.length === 0 ? (
          <p className="text-caption text-muted">이 학기에 더 넣을 수 있는 과목이 없어요.</p>
        ) : (
          <>
            <p className="mb-1 text-caption text-muted" data-season-lead={inSeason ? season : undefined}>{inSeason ? `${records.season.lead(seasonName, SEASONAL_MAX_CREDITS)}. ${records.season.basis}` : `${semesterOf(student, term)}학기에 열리고 아직 듣지 않은 과목만 보여요`}</p>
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
            <input value={word} onChange={(e) => setWord(e.target.value)} placeholder={ko.roadmapBoard.pick.search} aria-label={ko.roadmapBoard.pick.search} className={`w-full ${FIELD}`} />
            <CourseFilter
              filters={styleFilters}
              onFilters={setStyleFilters}
              sort={styleSort}
              onSort={setStyleSort}
              chosen={[
                ...(areaFilter ? [{ label: areaFilter === '#open' ? ko.liberal.filterOpen : areaFilter, clear: () => setAreaFilter('') }] : []),
                ...(cyberOnly ? [{ label: ko.sources.cyberFilter, clear: () => setCyberOnly(false) }] : []),
              ]}
            >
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
            </CourseFilter>
            {(styleFilters.length > 0 || styleSort !== 'default') && <p className="mb-1 text-caption tabular-nums text-muted">{styled.count}</p>}
            {shown.length === 0 && <p className="text-caption text-muted">{ko.courseStyle.filterEmpty}</p>}
            <ul className="max-h-72 space-y-1 overflow-y-auto">
              {shown.map((o) => (
                <li key={o.code}>
                  <button
                    data-testid="course-option"
                    onClick={() => {
                      onAdd({ kind: 'course', code: o.code, area: o.area as Area, status: late || seasonOnly ? 'enrolled' : 'planned', ...(inSeason ? { season } : {}) });
                      showToast(inSeason ? records.season.added(o.name, seasonName) : `${ko.josa.eul(o.name)} 넣었어요`);
                    }}
                    className="hdh-press flex min-h-[44px] w-full items-center gap-2 rounded-box bg-tint2 px-2 py-1 text-left text-caption"
                  >
                    <span className="flex-1">
                      <b className="text-body">{o.name}</b>{' '}
                      <span className="inline-flex flex-wrap items-center gap-1 align-middle">
                        {o.category ? <CreditKindTag label={o.category} /> : o.liberalArea ? <AreaChip area={o.liberalArea} /> : null}
                        <span className="tabular-nums">{[`${o.credits}학점`, courseRows.hours(classHoursOf(o.code))].filter(Boolean).join(' · ')}</span>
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
      {kind !== 'course' && kind !== 'season' && kind !== 'overseas' && (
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
