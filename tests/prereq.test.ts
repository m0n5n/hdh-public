// 수업계획서 선수과목(권장): scripts/curriculum-prereq.mts, 단위의 prerequisites(source: syllabus-2026), 점검(막지 않음), 초안·로드맵에 넣기의 순서, 화면 문장.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import catalogJson from '../src/data/curriculum/catalog.json';
import { unitFiles } from '../src/data/curriculum/units';
import { applyRaw, buildPrereqs, catalogText, cyclic, readSyllabus, sourceOf, usable, type Course, type SyllabusRow, type UnitFile } from '../scripts/curriculum-prereq.mjs';
import { ADVISORY_PROBLEMS, checkRoadmap, draftPlan, earliestTermFor, unmetPrerequisites } from '../src/lib/roadmap';
import { courseNotes } from '../src/features/courseNotes';
import { courseOptionHints } from '../src/features/roadmap/viewModel';
import { ko } from '../src/content/ko';
import { cur, kim, roadmapFor, withStudent } from './fixtures';
import { sameData } from './baseline';

const rows = readSyllabus(readFileSync(join(__dirname, '../data-sources/school/시간표/선수과목_수업계획서_2026.csv'), 'utf8'));
const files = Object.entries(unitFiles).map(([f, u]) => [f, u as UnitFile] as const);
const NEW_UNITS = new Set(['track-hmnart-5615', 'track-hmnart-5622', 'track-sclscn-5297', 'track-sclscn-5305', 'track-sclscn-5315', 'track-design-5126', 'track-design-5147', 'track-design-5161', 'track-engineering-4931', 'track-engineering-4938', 'dept-crecon-2771', 'dept-crecon-2798', 'dept-global-1513', 'dept-global-1528']);
const row = (code: string, found: string[], places = found.map(() => '같은 전공'), kind = '과목 찾음'): SyllabusRow => ({ code, name: code, term: '2026-1', text: '원문', kind, found, places });
const unit = (id: string, codes: string[], prerequisites: UnitFile['versions'][number]['prerequisites'] = []): UnitFile => ({ id, versions: [{ courses: codes.map((code) => ({ code })), prerequisites }] });
const S = 'syllabus-2026';

describe('수업계획서 선수과목 CSV', () => {
  it('1,112과목: 없음 638, 과목 찾음 281, 일부만 찾음 42, 글로만 있음 133, 비어 있음 18. 출처 이름은 syllabus-2026', () => {
    expect(rows).toHaveLength(1112);
    const count = (k: string) => rows.filter((r) => r.kind === k).length;
    expect([count('없음'), count('과목 찾음'), count('일부만 찾음'), count('글로만 있음'), count('비어 있음')]).toEqual([638, 281, 42, 133, 18]);
    expect(sourceOf(rows)).toBe(S);
  });

  it('"과목 찾음"이고 찾은 곳이 모두 "같은 전공"인 줄만 쓴다(248과목)', () => {
    expect(rows.filter(usable)).toHaveLength(248);
    expect(usable(row('A', ['B'], ['다른 전공']))).toBe(false);
    expect(usable(row('A', ['B', 'C'], ['같은 전공', '다른 전공']))).toBe(false);
    expect(usable(row('A', ['B'], ['같은 전공'], '일부만 찾음'))).toBe(false);
  });
});

describe('단위에 넣는 규칙', () => {
  it('단위의 판에 과목과 선수과목이 둘 다 있을 때만 넣고, 학교 과목표의 선수과목(source 없음)은 남긴다', () => {
    const official = { course: 'A', requires: ['Z'] };
    const older = { course: 'A', requires: ['B'], source: 'syllabus-2025' };
    const r = buildPrereqs([row('A', ['B', 'C']), row('D', ['B'])], [unit('u1', ['A', 'B', 'Z'], [official, older]), unit('u2', ['D'])], S);
    expect(r.units[0].versions[0].prerequisites).toEqual([official, { course: 'A', requires: ['B'], source: S }]);
    expect(r.units[1].versions[0].prerequisites).toEqual([]);
    expect(r.counts).toEqual(new Map([['u1', 1]]));
  });

  it('서로를(또는 돌고 돌아) 선수과목으로 적은 과목은 둘 다 뺀다', () => {
    expect([...cyclic(new Map([['A', ['B']], ['B', ['A']], ['C', ['A']]]))].sort()).toEqual(['A', 'B']);
    expect([...cyclic(new Map([['A', ['B']], ['B', ['C']], ['C', ['A']]]))].sort()).toEqual(['A', 'B', 'C']);
    const r = buildPrereqs([row('A', ['B']), row('B', ['A']), row('C', ['A'])], [unit('u', ['A', 'B', 'C'])], S);
    expect(r.units[0].versions[0].prerequisites).toEqual([{ course: 'C', requires: ['A'], source: S }]);
    expect(r.removed.sort()).toEqual(['u: A', 'u: B']);
  });

  it('다시 돌리면 지난번에 넣은 것(같은 source)을 지우고 새로 넣는다', () => {
    const once = buildPrereqs([row('A', ['B'])], [unit('u', ['A', 'B'])], S).units;
    const twice = buildPrereqs([row('A', ['B'])], once, S).units;
    expect(twice).toEqual(once);
  });

  it.runIf(sameData)('57개 단위로 세면 49개 단위에 293건, 서로를 적은 쌍(뷰티디자인매니지먼트 학과 T030107·T030116) 2건을 빼서 291건', () => {
    const old = files.filter(([, u]) => (u as unknown as { kind: string }).kind !== 'md' && !NEW_UNITS.has(u.id)).map(([, u]) => u);
    const r = buildPrereqs(rows, old, S);
    const entries = r.units.reduce((a, u) => a + u.versions.reduce((b, v) => b + (v.prerequisites ?? []).filter((p) => p.source === S).length, 0), 0);
    expect(r.counts.size).toBe(49);
    expect(entries).toBe(291);
    expect(r.removed.sort()).toEqual(['dept-design-5182: T030107', 'dept-design-5182: T030116']);
  });

  it.runIf(sameData)('저장소의 단위 파일과 과목 사전은 도구를 다시 돌린 결과와 같다(손으로 넣지 않았다)', () => {
    const r = buildPrereqs(rows, files.map(([, u]) => u), S);
    r.units.forEach((u, i) => expect(`${JSON.stringify(u, null, 2)}\n`, u.id).toBe(readFileSync(join(__dirname, `../src/data/curriculum/units/${files[i][0]}`), 'utf8')));
    expect(catalogText(catalogJson._note, applyRaw(catalogJson.courses as Course[], r.raw))).toBe(readFileSync(join(__dirname, '../src/data/curriculum/catalog.json'), 'utf8'));
    // 전체(71개 단위 + 마이크로디그리 29개): 65개 단위에 356건
    const entries = r.units.reduce((a, u) => a + u.versions.reduce((b, v) => b + (v.prerequisites ?? []).filter((p) => p.source === S).length, 0), 0);
    expect([r.counts.size, entries]).toEqual([65, 356]);
  });
});

describe('로드맵과 화면', () => {
  // 컴퓨터공학부 트랙의 과목처럼 수업계획서 선수과목이 들어간 과목을 하나 고른다
  const all = [...cur.units.values()].flatMap((u) => u.versions.flatMap((v) => v.prerequisites.map((p) => ({ unit: u.id, version: v, p }))));

  it('수업계획서 선수과목에는 source가 붙고, 학교 과목표의 선수과목과 따로 센다', () => {
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((x) => x.p.source === S)).toBe(true);
    const { version, p } = all[0];
    expect(unmetPrerequisites(cur, [version], p.course, new Set(), new Set())).toEqual([]);
    expect(unmetPrerequisites(cur, [version], p.course, new Set(), new Set(), 'recommended')).toEqual(p.requires);
    expect(unmetPrerequisites(cur, [version], p.course, new Set(), new Set(), 'all')).toEqual(p.requires);
  });

  it('로드맵 점검: 선수과목을 앞에 두지 않아도 막지 않고 "수업계획서에 적힌 선수과목이에요(권장)"로 알린다', () => {
    // 김상상의 제2트랙(경제금융투자): 경제정책 종합설계(R013015)는 수업계획서에 경제 금융투자 이해(CTS0016)가 적혀 있다. 기록에서 CTS0016을 뺀다
    const v = cur.units.get('track-econ-fin')!.versions[0];
    expect(v.prerequisites).toContainEqual({ course: 'R013015', requires: ['CTS0016'], source: S });
    const fresh = withStudent(kim, { records: kim.records.filter((r) => r.code !== 'CTS0016') });
    const r = roadmapFor(fresh, [{ term: 7, items: [{ kind: 'course', code: 'R013015', area: 'primary', status: 'planned' }] }]);
    const check = checkRoadmap(fresh, r, cur);
    expect(check.problems).toContainEqual({ kind: 'recommended-prerequisite', term: 7, code: 'R013015', requires: 'CTS0016', source: S });
    expect(ADVISORY_PROBLEMS.has('recommended-prerequisite')).toBe(true);
    expect(ko.plan.problem['recommended-prerequisite']('경제정책 종합설계', '경제 금융투자 이해(거시경제기초)')).toContain('경제정책 종합설계 전에 경제 금융투자 이해(거시경제기초) 권장(수업계획서)');
  });

  it('초안: 계획 안에 수업계획서 선수과목이 같이 있으면 그 뒤 학기에 넣는다', () => {
    // 1학년(기록 없음)이 빅데이터트랙 + 웹공학트랙을 고른 경우
    const fresh = withStudent(kim, { affiliation: '컴퓨터공학부', slots: { primary: 'track-bigdata', secondary: 'track-engineering-4910' }, completedTerms: 0, records: [] });
    const draft = draftPlan(fresh, cur);
    const at = new Map(draft.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' ? [[i.code, t.term] as const] : []))));
    const versions = ['track-bigdata', 'track-engineering-4910'].map((id) => cur.units.get(id)!.versions[0]);
    let checked = 0;
    for (const v of versions)
      for (const p of v.prerequisites)
        for (const r of p.requires) {
          if (!at.has(p.course) || !at.has(r)) continue;
          checked++;
          expect(at.get(r)!, `${r} → ${p.course}`).toBeLessThan(at.get(p.course)!);
        }
    expect(checked).toBeGreaterThan(0);
    expect(draft.unplaced).toEqual([]);
  });

  it('로드맵에 넣기: 수업계획서 선수과목을 계획해 두었으면 그 뒤 학기를 고른다', () => {
    const fresh = withStudent(kim, { records: kim.records.filter((r) => r.code !== 'CTS0016') });
    // 경제 금융투자 이해를 4학년 1학기(7)에 계획해 두면 경제정책 종합설계(1학기 과목)는 그 뒤 1학기인 9학기로 간다
    const r = roadmapFor(fresh, [
      { term: 7, items: [{ kind: 'course', code: 'CTS0016', area: 'secondary', status: 'planned' }] },
      { term: 9, items: [] },
    ]);
    const place = earliestTermFor(fresh, r, 'R013015', cur);
    expect(place).toEqual({ ok: true, term: 9 });
    // 계획에 없으면 막지 않는다(가장 이른 1학기인 7학기)
    expect(earliestTermFor(fresh, roadmapFor(fresh), 'R013015', cur)).toEqual({ ok: true, term: 7 });
  });

  it('과목 자세히 보기: 수업계획서 원문(글로만 있음, 일부만 찾음)을 과목코드로 바꾸지 않고 그대로 보여 준다', () => {
    const textOnly = rows.find((r) => r.kind === '글로만 있음' && cur.catalog.has(r.code))!;
    expect(cur.catalog.get(textOnly.code)!.syllabusPrerequisite).toEqual({ term: textOnly.term, text: textOnly.text, kind: 'text-only' });
    expect(courseNotes(cur, [], textOnly.code).syllabusText).toBe(ko.prerequisite.syllabusText(textOnly.text, textOnly.term));
    const partial = rows.find((r) => r.kind === '일부만 찾음' && cur.catalog.has(r.code))!;
    expect(cur.catalog.get(partial.code)!.syllabusPrerequisite?.kind).toBe('partial');
    // 교수 이름은 저장소에 옮기기 전에 가렸다
    expect(rows.some((r) => r.text.includes('이름 지움'))).toBe(true);
  });

  it('로드맵 과목 고르기: 권장 선수과목을 안내로 붙인다', () => {
    expect(courseOptionHints({ recentOffering: null, recommendedBefore: ['CTS0016'] }, cur)).toEqual([ko.prerequisite.recommended(['경제 금융투자 이해(거시경제기초)'])]);
    expect(courseOptionHints({ recentOffering: null, recommendedBefore: [] }, cur)).toEqual([]);
  });
});
