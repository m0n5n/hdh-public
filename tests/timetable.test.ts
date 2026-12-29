// 개설 학기를 학교 시간표(2025~2026)와 대조한 결과: scripts/curriculum-timetable.mts, catalog.json의 recentOffering,
// 로드맵 점검(막지 않고 주의), 과목 고르기, 초안, 화면 문장.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import catalogJson from '../src/data/curriculum/catalog.json';
import { unitFiles } from '../src/data/curriculum/units';
import { applyTimetable, catalogText, readTimetable, recentOfferingOf, timetableScope, type Course } from '../scripts/curriculum-timetable.mjs';
import { ADVISORY_PROBLEMS, checkRoadmap, courseOptions, draftPlan } from '../src/lib/roadmap';
import { offeringNote, courseNotes } from '../src/features/courseNotes';
import { buildRoadmapViewModel, courseOptionHints } from '../src/features/roadmap/viewModel';
import { ko } from '../src/content/ko';
import { cur, econ, kim, roadmapFor, withStudent } from './fixtures';
import { sameData } from './baseline';

const CSV = readFileSync(join(__dirname, '../data-sources/school/시간표/과목별_개설학기_2025-2026.csv'), 'utf8');
const tt = readTimetable(CSV);
/** 시간표로 만든 14개 단위(2026-11-27)를 빼면 대조 제안 CSV를 만든 57개 단위다 */
const NEW_UNITS = new Set(['track-hmnart-5615', 'track-hmnart-5622', 'track-sclscn-5297', 'track-sclscn-5305', 'track-sclscn-5315', 'track-design-5126', 'track-design-5147', 'track-design-5161', 'track-engineering-4931', 'track-engineering-4938', 'dept-crecon-2771', 'dept-crecon-2798', 'dept-global-1513', 'dept-global-1528']);

describe('시간표 읽기와 대조 도구', () => {
  it('2025-1 ~ 2026-겨울 여섯 학기, 과목 1,678개를 읽는다', () => {
    expect(tt.terms).toEqual(['2025-1', '2025-2', '2026-1', '2026-2', '2026-여름', '2026-겨울']);
    expect(tt.years).toEqual({ from: 2025, to: 2026 });
    expect(tt.opened.size).toBe(1678);
  });

  it('마지막 해에 열렸으면 null, 아니면 그 전 정규학기·계절학기·없음을 구분한다', () => {
    const t = readTimetable('과목코드,과목명,2025-1,2025-2,2026-1,2026-2,2026-여름\nA1,가,O,,,O,\nA2,나,O,O,,,\nA3,다,,,,,O\nA4,라,,,,,\n');
    expect(recentOfferingOf(t, 'A1')).toEqual({ recent: null, latestSemesters: [2] });
    expect(recentOfferingOf(t, 'A2').recent).toEqual({ status: 'not-latest-year', years: { from: 2025, to: 2026 }, lastTerm: '2025-2' });
    expect(recentOfferingOf(t, 'A3').recent).toEqual({ status: 'seasonal-only', years: { from: 2025, to: 2026 }, lastTerm: '2026-여름' });
    expect(recentOfferingOf(t, 'A4').recent).toEqual({ status: 'not-in-timetable', years: { from: 2025, to: 2026 } });
    expect(recentOfferingOf(t, '없는과목').recent?.status).toBe('not-in-timetable');
  });

  it('마지막 해에 더 열린 학기는 개설 학기에 더하고(빼지는 않는다), 옛 과목(retired)과 과목표 밖 과목은 건드리지 않는다', () => {
    const t = readTimetable('과목코드,2025-1,2025-2,2026-1,2026-2\nB1,O,O,O,O\nB2,O,,O,\nB3,,,,\n');
    const courses: Course[] = [
      { code: 'B1', name: '가', credits: 3, offered: [1] },
      { code: 'B2', name: '나', credits: 3, offered: [1, 2] },
      { code: 'B3', name: '다', credits: 3, offered: [2], retired: true },
      { code: 'B4', name: '라', credits: 3, offered: [2] },
    ];
    const r = applyTimetable(courses, t, new Set(['B1', 'B2', 'B3']));
    expect(r.courses.map((c) => [c.code, c.offered, c.recentOffering ?? null])).toEqual([
      ['B1', [1, 2], null],
      ['B2', [1, 2], null],
      ['B3', [2], null],
      ['B4', [2], null],
    ]);
    expect(r.summary.semestersAdded).toEqual(['B1']);
  });

  it.runIf(sameData)('catalog.json은 도구를 다시 돌린 결과와 같다(손으로 고치지 않았다)', () => {
    const again = applyTimetable(catalogJson.courses as Course[], tt, timetableScope(join(__dirname, '..')));
    expect(again.warnings).toEqual([]);
    expect(catalogText(catalogJson._note, again.courses)).toBe(readFileSync(join(__dirname, '../src/data/curriculum/catalog.json'), 'utf8'));
  });

  it.runIf(sameData)('57개 단위 과목 919개: 2026 시간표와 같음 866 + 거시경제학, 2026 미개설 26, 2025~2026 시간표에 없음 25, 계절학기만 1(개설학기_보정_제안.csv와 같다)', () => {
    const scope = new Set(
      Object.entries(unitFiles)
        .map(([, u]) => u as { id: string; kind: string; versions: { courses: { code: string }[] }[] })
        .filter((u) => u.kind !== 'md' && !NEW_UNITS.has(u.id))
        .flatMap((u) => u.versions.flatMap((v) => v.courses.map((c) => c.code))),
    );
    const r = applyTimetable(catalogJson.courses as Course[], tt, scope);
    expect(r.summary).toMatchObject({ checked: 919, same: 867, 'not-latest-year': 26, 'not-in-timetable': 25, 'seasonal-only': 1 });
    // 제안 CSV의 판단과 과목마다 같다
    const [, ...rows] = readFileSync(join(__dirname, '../data-sources/school/시간표/개설학기_보정_제안.csv'), 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/).map((l) => l.split(','));
    const STATUS: Record<string, string | null> = { '2025~2026 시간표에 없음': 'not-in-timetable', '2026 미개설(2025에만 개설)': 'not-latest-year', '정규학기 미개설(계절학기만)': 'seasonal-only', '2026 시간표와 다름': null };
    const byCode = new Map(r.courses.map((c) => [c.code, c]));
    for (const row of rows) expect(byCode.get(row[0])?.recentOffering?.status ?? null, row[0]).toBe(STATUS[row[6]]);
  });

  it('거시경제학(R01F001)은 2025·2026 모두 두 학기에 열려 1·2학기로 고쳤다', () => {
    expect(cur.catalog.get('R01F001')!.offered).toEqual([1, 2]);
    expect(cur.catalog.get('R01F001')!.recentOffering).toBeUndefined();
  });
});

describe('최근 열리지 않은 과목: 화면 안내와 로드맵', () => {
  // 디지털 경제와 기업전략(R010004): 2025-2에만 열림. 비즈니스 데이터 사이언스(M020037): 2025~2026 시간표에 없음
  it('문장: 2026년에 열리지 않았어요 / 최근 2년 동안 열리지 않았어요', () => {
    expect(cur.catalog.get('R010004')!.recentOffering).toEqual({ status: 'not-latest-year', years: { from: 2025, to: 2026 }, lastTerm: '2025-2' });
    expect(offeringNote(cur.catalog.get('R010004')!.recentOffering)).toBe('2026년에 열리지 않았어요(마지막 개설 2025년 2학기)');
    expect(offeringNote(cur.catalog.get('M020037')!.recentOffering)).toBe('최근 2년 동안 열리지 않았어요. 학부에 확인해요');
    expect(offeringNote(null)).toBeNull();
    expect(courseNotes(cur, [], 'R01F001').offering).toBeNull();
  });

  it('로드맵 점검은 막지 않고 주의로만 알린다', () => {
    const r = roadmapFor(econ, [{ term: 6, items: [{ kind: 'course', code: 'R010004', area: 'primary', status: 'planned' }] }]);
    const check = checkRoadmap(econ, r, cur);
    const p = check.problems.find((x) => x.kind === 'not-recently-offered');
    expect(p).toMatchObject({ kind: 'not-recently-offered', term: 6, code: 'R010004' });
    expect(ADVISORY_PROBLEMS.has('not-recently-offered')).toBe(true);
    const vm = buildRoadmapViewModel(check, r, cur);
    expect(vm.terms.find((t) => t.term === 6)!.problems).toContain('디지털 경제와 기업전략: 2026년에 열리지 않았어요(마지막 개설 2025년 2학기)');
    // 고칠 곳 개수에는 넣지 않는다
    const fixable = check.problems.filter((x) => !ADVISORY_PROBLEMS.has(x.kind)).length;
    expect(vm.lead.tag).toBe(fixable > 0 ? ko.plan.result.problems(fixable) : '한 줄 결론');
  });

  it('로드맵 과목 고르기: 정보와 안내를 붙이고 그 전공 목록의 아래로 내린다', () => {
    const groups = courseOptions(econ, roadmapFor(econ), 6, cur);
    const primary = groups.find((g) => g.area === 'primary')!;
    const o = primary.options.find((x) => x.code === 'R010004')!;
    expect(o.recentOffering?.status).toBe('not-latest-year');
    expect(courseOptionHints(o, cur)).toEqual(['2026년에 열리지 않았어요(마지막 개설 2025년 2학기)']);
    const firstStale = primary.options.findIndex((x) => x.recentOffering);
    expect(primary.options.slice(firstStale).every((x) => x.recentOffering)).toBe(true);
  });

  it('초안: 고를 여지가 있는 전공선택은 최근에 열린 과목을 먼저 고른다(졸업이 늦어지지 않을 때)', () => {
    // 1학년(기록 없음)이 제1트랙으로 UX/UI 디자인트랙을 고르면 전공선택 과목이 많아 고를 여지가 있다
    const fresh = withStudent(kim, { affiliation: 'ICT디자인학부', slots: { primary: 'track-design-5175', secondary: 'track-bigdata' }, completedTerms: 0, records: [] });
    const draft = draftPlan(fresh, cur);
    const planned = new Set(draft.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' ? [i.code] : []))));
    const electives = cur.units.get('track-design-5175')!.versions[0].courses.filter((c) => c.category === '전공선택');
    const stale = electives.filter((c) => cur.catalog.get(c.code)!.recentOffering);
    expect(stale.length).toBeGreaterThan(0);
    expect(stale.filter((c) => planned.has(c.code))).toEqual([]);
    expect(draft.graduationTerm).toBe(8);
  });
});

describe('이수구분 대조 결과 기록(값은 바꾸지 않음)', () => {
  const unverified = (id: string) => ((unitFiles[`${id}.json`] as { _unverified?: string[] })._unverified ?? []).join(' ');
  it('UX/UI 디자인트랙 3과목은 홈페이지 과목표 이수구분 그대로 두고 확인 필요로 남긴다', () => {
    const v = cur.units.get('track-design-5175')!.versions[0];
    const cat = (code: string) => v.courses.find((c) => c.code === code)?.category;
    expect([cat('T02A004'), cat('T023001'), cat('T023009')]).toEqual(['전공선택', '전공필수', '전공필수']);
    for (const code of ['T02A004', 'T023001', 'T023009']) expect(unverified('track-design-5175')).toContain(code);
  });
  it('시간표에만 있는 2026 과목 13개는 넣지 않고 확인 필요로 남긴다', () => {
    const only: Record<string, string[]> = {
      'track-econ-fin': ['R010005', 'R010108'],
      'track-design-5175': ['T020018', 'T020023', 'T020057', 'T020078', 'T026012'],
      'dept-crecon-2779': ['M020041', 'M020042', 'M020043', 'M020044', 'M020046', 'Y030034'],
    };
    for (const [id, codes] of Object.entries(only)) {
      const inUnit = new Set(cur.units.get(id)!.versions[0].courses.map((c) => c.code));
      for (const c of codes) {
        expect(inUnit.has(c), `${id} ${c}`).toBe(false);
        expect(unverified(id), id).toContain(c);
      }
    }
  });
});
