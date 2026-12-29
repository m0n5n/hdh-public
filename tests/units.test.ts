// 전체 트랙·학과(71개 단위)와 단위 고르기 화면 값.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildDirectory, directoryText, TIMETABLE_GRADUATION_CHECK } from '../scripts/curriculum-directory.mjs';
import { MD_IDS } from '../scripts/curriculum-md.mjs';
import { decode } from '../scripts/curriculum-csv.mjs';
import { groupUnits, loadDirectory, needsGraduationCheck, nameKey, unsupportedUnits } from '../src/lib/curriculum/directory';
import { loadCurriculum } from '../src/lib/curriculum/load';
import { unitFiles } from '../src/data/curriculum/units';
import { buildUnitPicker, graduationCheckNote, unsupportedReason } from '../src/features/units/viewModel';
import { buildCreditsBoard } from '../src/features/status/boardViewModel';
import { ko } from '../src/content/ko';
import { kim, park, roadmapFor, withStudent } from './fixtures';
import { changeTargets, checkChange } from '../src/lib/change';
import { draftPlan } from '../src/lib/roadmap/draft';
import { loadSharedRoadmaps, searchShared } from '../src/lib/roadmap/shared';
import { certificationsForUnits, loadCertCatalog } from '../src/lib/certifications';
import { loadExCatalog } from '../src/lib/extracurricular';
import { sameData } from './baseline';

const cur = loadCurriculum();
const dir = loadDirectory();
const choices = [...cur.units.values()].filter((u) => u.kind !== 'md');
/** 홈페이지 과목표와 2025~2026 시간표로 만든 단위(data-sources/school/시간표/미지원단위_변환용_넣을수있음.csv) */
const TIMETABLE_UNITS = ['track-hmnart-5615', 'track-hmnart-5622', 'track-sclscn-5297', 'track-sclscn-5305', 'track-sclscn-5315', 'track-design-5126', 'track-design-5147', 'track-design-5161', 'track-engineering-4931', 'track-engineering-4938', 'dept-crecon-2771', 'dept-crecon-2798', 'dept-global-1513', 'dept-global-1528'];

describe('전체 트랙·학과 목록(directory.json)', () => {
  it('저장소의 학교 목록 CSV를 다시 바꾸면 directory.json과 같다', () => {
    const csv = decode(readFileSync(join(__dirname, '../data-sources/school/교육과정표/전체_단위목록.csv')));
    expect(directoryText(buildDirectory(csv))).toBe(readFileSync(join(__dirname, '../src/data/curriculum/directory.json'), 'utf8'));
  });

  it('학교 홈페이지 85개 단위 가운데 71개를 고를 수 있고 14개는 아직 지원하지 않는다', () => {
    expect(dir.entries).toHaveLength(85);
    expect(dir.byUnit.size).toBe(71);
    expect(unsupportedUnits(dir).reduce((n, g) => n + g.units.length, 0)).toBe(14);
  });

  it('목록의 단위 ID는 모두 units 폴더에 있고, 마이크로디그리가 아닌 단위는 모두 목록에 있다', () => {
    for (const id of dir.byUnit.keys()) expect(cur.units.has(id), id).toBe(true);
    for (const u of choices) expect(dir.byUnit.has(u.id), u.id).toBe(true);
  });

  it.runIf(sameData)('새 단위의 적용 학번은 기존 4개 단위와 같은 2023이고, 확인 필요를 남겼다', () => {
    for (const u of choices) {
      expect(u.versions.map((v) => v.years.from), u.id).toEqual([2023]);
      const unverified = (unitFiles[`${u.id}.json`] as { _unverified?: string[] })._unverified ?? [];
      if (TIMETABLE_UNITS.includes(u.id)) {
        // 홈페이지 과목표와 2025~2026 시간표로 만든 14개 단위(2026-11-27)
        expect(unverified, u.id).toContain('홈페이지 과목표와 2025~2026 시간표로 만든 과목표. 학부(과) 교육과정표와 대조 필요');
        expect(unverified.some((t) => t.startsWith('적용 학번 없음, 학부 확인 필요')), u.id).toBe(true);
      } else expect(unverified, u.id).toContain('학교 홈페이지 교육과정소개(2026-11-26 확인)에는 적용 학번이 없음. 학부 확인 필요');
    }
  });

  it('시간표로 만든 14개 단위는 출처에 홈페이지(있으면)와 시간표 조회 주소를 둔다', () => {
    for (const id of TIMETABLE_UNITS) {
      const u = cur.units.get(id)!;
      expect(u._source, id).toContain('https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp');
      expect(u._source.every((s) => !s.includes(' ')), id).toBe(true);
    }
    // 홈페이지에 과목표가 없는 부동산트랙·인테리어디자인트랙은 시간표 주소만
    expect(cur.units.get('track-sclscn-5315')!._source).toEqual(['https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp']);
    expect(cur.units.get('track-design-5161')!._source).toEqual(['https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp']);
  });

  it('시간표에 전공으로 나오지 않는 트랙 3개에는 안내가 붙는다', () => {
    const noticed = [...dir.byUnit.values()].filter((e) => e.notice).map((e) => [e.unitId, e.notice]);
    expect(noticed).toEqual(['track-hmnart-5593', 'track-hmnart-5601', 'track-hmnart-5608'].map((id) => [id, '시간표에 전공으로 나오지 않음(개편된 트랙으로 보임)']));
    expect(buildUnitPicker(dir, choices, '', ['track-hmnart-5601']).selectedNotice).toBe('시간표에 전공으로 나오지 않음(개편된 트랙으로 보임)');
    expect(buildUnitPicker(dir, choices, '', ['track-econ-fin']).selectedNotice).toBeNull();
    expect(buildUnitPicker(dir, choices, '글로컬역사').groups[0].options[0].label).toBe(`글로컬역사트랙${ko.units.noticeMark}`);
  });

  it('졸업 규칙이 다를 수 있는 단위: 미래플러스대학 9개, 예술학부 5개, 창의융합대학 학과 4개, 글로벌인재학부 신설 학과 2개', () => {
    const flagged = [...dir.byUnit.values()].filter((e) => e.graduationCheck);
    expect(flagged.filter((e) => e.college === '미래플러스대학')).toHaveLength(9);
    expect(flagged.filter((e) => e.affiliation === '예술학부')).toHaveLength(5);
    expect(flagged.filter((e) => e.college === '창의융합대학').map((e) => e.unitId)).toEqual(['dept-crecon-2771', 'dept-crecon-2779', 'dept-convergence-security', 'dept-crecon-2798']);
    expect(flagged.filter((e) => e.college === '글로벌인재대학').map((e) => e.unitId)).toEqual(['dept-global-1513', 'dept-global-1528']);
    expect(flagged).toHaveLength(20);
    // 시간표로 만든 단위 가운데 학점이 모자라 보이는 3개(미래 모빌리티학과, 한국언어문화교육, 패션뷰티크리에이션)
    expect(TIMETABLE_GRADUATION_CHECK.every((id) => needsGraduationCheck(dir, id))).toBe(true);
    expect(needsGraduationCheck(dir, 'track-sclscn-5315')).toBe(false);
    expect(needsGraduationCheck(dir, 'track-econ-fin')).toBe(false);
    expect(needsGraduationCheck(dir, 'dept-futureplus-733')).toBe(true);
  });
});

describe('단위 고르기', () => {
  it('단과대학 → 학부 순서로 묶고, 목록에 없는 마이크로디그리는 맨 뒤에 둔다', () => {
    const groups = groupUnits(dir, [...cur.units.values()]);
    expect(groups[0]).toMatchObject({ college: '크리에이티브인문예술대학', affiliation: '크리에이티브인문학부' });
    expect(groups.at(-1)).toMatchObject({ college: null, affiliation: null });
    expect(groups.at(-1)!.units.map((u) => u.id).sort()).toEqual(Object.values(MD_IDS).sort());
    expect(groups.flatMap((g) => g.units)).toHaveLength(cur.units.size);
  });

  it('이름 찾기는 띄어쓰기·가운뎃점을 무시하고 학부 이름으로도 찾는다', () => {
    expect(nameKey('제품 · 서비스디자인 트랙')).toBe(nameKey('제품서비스디자인트랙'));
    const ids = (q: string) => groupUnits(dir, choices, q).flatMap((g) => g.units.map((u) => u.id));
    expect(ids('사이버 보안')).toEqual(['track-engineering-4980']);
    expect(ids('UX/UI')).toEqual(['track-design-5175']);
    expect(ids('글로벌패션산업학부')).toEqual(['track-design-5105', 'track-design-5112', 'track-design-5119']);
    // 지금 고른 단위는 검색에 걸리지 않아도 남긴다
    expect(groupUnits(dir, choices, '사이버보안', ['track-econ-fin']).flatMap((g) => g.units.map((u) => u.id))).toEqual(['track-econ-fin', 'track-engineering-4980']);
  });

  it('화면 값: 묶음 이름, 학과 표시, 졸업요건 확인 표시, 맞는 것이 없을 때 안내', () => {
    const vm = buildUnitPicker(dir, choices, '융합보안');
    expect(vm.groups).toEqual([{ label: '창의융합대학 · 융합보안학과 → AI융합대학 · AI학부 (2027학년도부터)', options: [{ id: 'dept-convergence-security', label: '융합보안학과 · 졸업요건 확인 필요' }] }]);
    const art = buildUnitPicker(dir, choices, '발레');
    expect(art.groups[0].options[0].label).toBe('발레전공 (학과) · 졸업요건 확인 필요');
    expect(buildUnitPicker(dir, choices, '없는트랙').noMatch).toBe(ko.units.noMatch);
    expect(buildUnitPicker(dir, choices, '').noMatch).toBeNull();
  });

  it('아직 지원하지 않는 단위는 단과대학별로 학교 링크와 짧은 이유를 보인다', () => {
    const vm = buildUnitPicker(dir, choices, '');
    // 학교 목록의 미지원 14개 + 2027학년도 신설 2개(학사개편.csv)
    expect(vm.unsupportedCount).toBe(16);
    expect(vm.unsupported.map((g) => g.college)).toEqual(['크리에이티브인문예술대학', 'IT공과대학', '창의융합대학 → AI융합대학 (2027학년도부터)', '미래플러스대학', '글로벌인재대학']);
    const sw = buildUnitPicker(dir, choices, 'SW융합').unsupported;
    expect(sw).toEqual([{ college: '글로벌인재대학', items: [{ name: 'SW융합', affiliation: '글로벌인재학부', reason: ko.units.reason.newDept, url: 'https://hansung.ac.kr/global/1533/subview.do' }] }]);
    const reasons = Object.fromEntries(vm.unsupported.flatMap((g) => g.items.map((i) => [i.name, i.reason])));
    expect(reasons['기계설계트랙']).toBe(ko.units.reason.notOffered);
    expect(reasons['시스템경영공학트랙']).toBe(ko.units.reason.oldTrack);
    expect(reasons['글로벌K비즈니스']).toBe(ko.units.reason.newDept);
    expect(reasons['창업트랙']).toBe(ko.units.reason.partlyCoded);
    expect(reasons['글로벌벤처창업']).toBe(ko.units.reason.notOffered);
    expect(unsupportedReason('모듈형 소개 27과목 (과목코드·학점 없음)')).toBe('과목명만 소개');
    expect(unsupportedReason('게시물 없음(학교 페이지에 표만 있고 내용 없음)')).toBe('학교 페이지에 내용 없음');
    expect(unsupportedReason('이미지 과목표 15과목 (과목코드 없음, 이미지에서 옮김)')).toBe('과목표가 이미지로만 있음');
  });

  it('졸업요건 계산 확인 필요 안내: 고른 단위 가운데 해당하는 것만 이름을 넣는다', () => {
    expect(graduationCheckNote(dir, cur, ['track-econ-fin', 'track-bigdata'])).toBeNull();
    expect(graduationCheckNote(dir, cur, ['track-econ-fin', 'dept-futureplus-748', undefined])).toBe(ko.units.graduationCheck(['AI·소프트웨어학과']));
  });

  it('이수 현황 카드: 학과 소속 학생(융합보안학과)의 카드에 "졸업요건 계산 확인 필요"가 붙고, 트랙 학생에게는 없다', () => {
    const deptBoard = buildCreditsBoard(park, roadmapFor(park), cur, 'now');
    expect(deptBoard.cards[0].notices.filter((n) => n.kind === 'check').map((n) => n.text)).toEqual([ko.units.graduationCheckTitle]);
    const trackBoard = buildCreditsBoard(kim, roadmapFor(kim), cur, 'now');
    expect(trackBoard.cards.flatMap((c) => c.notices).filter((n) => n.kind === 'check')).toEqual([]);
  });
});

describe('71개 단위 모두에서 화면 계산이 돈다', () => {
  const certs = loadCertCatalog();
  const shared = loadSharedRoadmaps();

  it('트랙 변경 대상, 새 로드맵 초안, 선배 로드맵 찾기, 자격증, 비교과 단위 연결이 오류 없이 돈다', () => {
    expect(choices).toHaveLength(71);
    const targets = new Set(changeTargets(kim, cur, 'slot').map((u) => u.id));
    for (const u of choices) {
      if (!Object.values(kim.slots).includes(u.id)) expect(targets.has(u.id), u.id).toBe(true);
      // 트랙 바꾸면?(제2전공 자리)
      const check = checkChange(kim, { type: 'slot', role: 'secondary', unit: u.id }, cur);
      expect(check.toUnit.id, u.id).toBe(u.id);
      // 새 로드맵: 그 단위를 제1전공으로 둔 1학년
      const fresh = withStudent(kim, { affiliation: u.affiliation, college: u.college, slots: { primary: u.id, secondary: u.id === 'track-bigdata' ? 'track-econ-fin' : 'track-bigdata' }, completedTerms: 0, records: [] });
      const draft = draftPlan(fresh, cur);
      const codes = draft.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' ? [i.code] : [])));
      for (const c of codes) expect(cur.catalog.has(c), `${u.id} ${c}`).toBe(true);
      // 선배 로드맵 찾기와 자격증
      expect(() => searchShared(shared, { unit: u.id }, cur)).not.toThrow();
      expect(() => certificationsForUnits(certs, [u.id])).not.toThrow();
    }
  });

  it('비교과 프로그램과 자격증이 가리키는 단위는 모두 있다', () => {
    for (const p of loadExCatalog().programs) for (const id of p.units) expect(cur.units.has(id), `${p.name} → ${id}`).toBe(true);
    for (const u of certs.units) if (u.unit) expect(cur.units.has(u.unit), u.name).toBe(true);
    // 새 단위에 이어진 비교과(학과·트랙 이름으로 이음)
    const linked = new Set(loadExCatalog().programs.flatMap((p) => p.units));
    for (const id of ['track-engineering-4931', 'track-engineering-4938', 'dept-global-1513', 'dept-global-1528']) expect(linked.has(id), id).toBe(true);
  });
});

describe('마이크로디그리 고르기(29개 과정)', () => {
  const mds = [...cur.units.values()].filter((u) => u.kind === 'md');
  it('유형별로 묶는다: 유형1 융합형 → 현장연계형 → 대학공동형 → 유형2 현장심화형', () => {
    const vm = buildUnitPicker(dir, mds, '');
    expect(vm.groups.map((g) => [g.label, g.options.length])).toEqual([
      [ko.units.mdGroup('유형1', '융합형'), 8],
      [ko.units.mdGroup('유형1', '현장연계형'), 9],
      [ko.units.mdGroup('유형1', '대학공동형'), 4],
      [ko.units.mdGroup('유형2', '현장심화형'), 8],
    ]);
    expect(vm.groups.flatMap((g) => g.options)).toHaveLength(29);
  });
  it('이름으로 찾는다(띄어쓰기 무시)', () => {
    const ids = (q: string) => buildUnitPicker(dir, mds, q).groups.flatMap((g) => g.options.map((o) => o.id));
    expect(ids('웹툰')).toEqual(['md-webtoon']);
    expect(ids('창업').sort()).toEqual(['md-franchise', 'md-startup-applied', 'md-startup-pre']);
    expect(ids('없는과정')).toEqual([]);
    expect(buildUnitPicker(dir, mds, '없는과정').noMatch).toBe(ko.units.noMatch);
  });
});
