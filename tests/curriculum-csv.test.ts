// 교육과정표(CSV) 변환 도구. 실제 학교 과목 코드 형식과 엑셀 저장 방식(UTF-8, CP949)을 받는지 확인한다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import catalogJson from '../src/data/curriculum/catalog.json';
import changeRulesJson from '../src/data/curriculum/change-rules.json';
import commonJson from '../src/data/curriculum/common.json';
import programsJson from '../src/data/curriculum/programs.json';
import substitutionsJson from '../src/data/curriculum/substitutions.json';
import { unitFiles } from '../src/data/curriculum/units';
import { parseCurriculum } from '../src/lib/curriculum/load';
import { build, catalogText, decode, keepVersionNotes, parseCsv, sourceUrls, toRows, unitIndexText, type Course, type Unit } from '../scripts/curriculum-csv.mjs';

const HEAD = '단위ID,단위이름,종류,소속,단과대학,적용학번시작,적용학번끝,과목코드,과목명,학점,이수구분,개설학기,선수과목,출처';
const csv = (...lines: string[]) => toRows(parseCsv([HEAD, ...lines].join('\r\n')));

describe('CSV 읽기', () => {
  it('따옴표 안의 쉼표·줄바꿈·따옴표와 BOM을 처리한다', () => {
    expect(parseCsv('﻿a,"b,c","d\n""e"""\r\n1,2,3\n')).toEqual([
      ['a', 'b,c', 'd\n"e"'],
      ['1', '2', '3'],
    ]);
  });
  it('엑셀의 "CSV"(CP949)로 저장한 파일도 읽는다', () => {
    expect(decode(new Uint8Array([0xb0, 0xfa, 0xb8, 0xf1]))).toBe('과목');
    expect(decode(new TextEncoder().encode('과목'))).toBe('과목');
  });
  it('모르는 머리글이나 빠진 머리글을 알려 준다', () => {
    expect(() => toRows(parseCsv('단위ID,과목\n'))).toThrow(/모르는 머리글/);
    expect(() => toRows(parseCsv('단위ID,과목코드\n'))).toThrow(/머리글이 빠졌어요/);
  });
});

describe('규칙 데이터로 묶기', () => {
  const rows = csv(
    'track-real,실제트랙,트랙,사회과학부,,2023,2025,R09F101,거시경제학,3,전필,2,,https://example.ac.kr/a',
    'track-real,실제트랙,트랙,사회과학부,,2023,2025,R093112,미시경제학,3,전선,1,,',
    'track-real,실제트랙,트랙,사회과학부,,2023,2025,CTS9013,경제학입문,3,전기,1·2,,',
    'track-real,실제트랙,트랙,사회과학부,,2026,,R09F101,거시경제학,3,전공선택,2,CTS9013,',
    'track-real,실제트랙,트랙,사회과학부,,2026,,CTS9013,경제학입문,3,전공기초,1·2,,',
  );
  const out = build(rows);

  it('학교 과목 코드(R09F101, CTS9013)와 줄임말(전필·전선·전기, 트랙)을 받는다', () => {
    expect(out.units).toHaveLength(1);
    const u = out.units[0];
    expect(u).toMatchObject({ id: 'track-real', kind: 'track', college: null, _source: ['https://example.ac.kr/a'] });
    expect(u.versions.map((v) => v.years)).toEqual([{ from: 2023, to: 2025 }, { from: 2026 }]);
    expect(u.versions[0].courses).toEqual([
      { code: 'R09F101', category: '전공필수' },
      { code: 'R093112', category: '전공선택' },
      { code: 'CTS9013', category: '전공기초' },
    ]);
    expect(u.versions[1].prerequisites).toEqual([{ course: 'R09F101', requires: ['CTS9013'] }]);
    expect(out.courses.find((c) => c.code === 'CTS9013')).toEqual({ code: 'CTS9013', name: '경제학입문', credits: 3, offered: [1, 2] });
  });

  it('만든 파일을 저장소의 데이터 검사(parseCurriculum)가 그대로 받는다', () => {
    const merged = build(rows, { courses: catalogJson.courses as Course[], units: [] });
    const cur = parseCurriculum({
      catalog: { ...catalogJson, courses: merged.courses },
      common: commonJson,
      programs: programsJson,
      substitutions: substitutionsJson,
      changeRules: changeRulesJson,
      units: { ...unitFiles, 'track-real.json': merged.units[0] },
    });
    expect(cur.units.get('track-real')?.versions[1].courses).toEqual([
      { code: 'R09F101', category: '전공선택' },
      { code: 'CTS9013', category: '전공기초' },
    ]);
    expect(cur.catalog.get('R09F101')?.offered).toEqual([2]);
  });

  it('틀린 곳은 줄 번호와 함께 한꺼번에 알려 준다', () => {
    const bad = csv(
      'track-real,실제트랙,트랙,사회과학부,,2023,,ec101,경제,3,전필,1,,',
      'track-real,실제트랙,트랙,사회과학부,,2023,,R09F101,거시경제학,5,전공필,3,,',
    );
    expect(() => build(bad)).toThrow(/2번째 줄\(ec101\): 과목코드[\s\S]*3번째 줄\(R09F101\): 이수구분[\s\S]*3번째 줄\(R09F101\): 학점[\s\S]*개설학기/);
  });

  it('같은 과목의 학점이 줄마다 다르거나, 학번 판의 기간이 겹치면 막는다', () => {
    expect(() =>
      build(csv('a-unit,가,트랙,사회과학부,,2023,,R09F101,거시경제학,3,전필,2,,', 'b-unit,나,트랙,사회과학부,,2023,,R09F101,거시경제학,2,전선,2,,')),
    ).toThrow(/과목명·학점·개설학기가 달라요/);
    expect(() =>
      build(csv('a-unit,가,트랙,사회과학부,,2023,,R09F101,거시경제학,3,전필,2,,', 'a-unit,가,트랙,사회과학부,,2026,,R09F101,거시경제학,3,전선,2,,')),
    ).toThrow(/적용 기간이 겹쳐요/);
  });

  it('없는 선수과목을 막는다', () => {
    expect(() => build(csv('a-unit,가,트랙,사회과학부,,2023,,R09F101,거시경제학,3,전필,2,CTS9999,'))).toThrow(/선수과목 CTS9999/);
  });

  it('과목 사전에 있던 과목의 값이 바뀌면 경고한다', () => {
    const r = build(csv('a-unit,가,트랙,사회과학부,,2023,,CTS0013,경제원론I(미시경제기초),3,전기,1,,'), { courses: catalogJson.courses as Course[], units: [] });
    expect(r.warnings).toEqual(['CTS0013: 과목 사전의 값을 바꿔요(경제원론I(미시경제기초) 3학점 1·2학기 → 경제원론I(미시경제기초) 3학점 1학기).']);
  });

  it('템플릿 파일(docs/templates)을 그대로 읽을 수 있다', () => {
    const r = build(toRows(parseCsv(decode(readFileSync(join(__dirname, '../docs/templates/curriculum-template.csv'))))));
    expect(r.units[0].versions).toHaveLength(2);
  });
});

describe('파일 쓰기 모양', () => {
  it('과목 사전은 지금 catalog.json과 같은 모양(한 과목 한 줄)으로 쓴다', () => {
    const text = readFileSync(join(__dirname, '../src/data/curriculum/catalog.json'), 'utf8');
    expect(catalogText(catalogJson._note, catalogJson.courses as Course[])).toBe(text);
  });
  it('units/index.ts를 폴더의 파일 목록으로 다시 만든다', () => {
    expect(unitIndexText(['md-ai.json', 'track-econ-fin.json'])).toContain("import trackEconFin from './track-econ-fin.json';");
  });
});

describe('단위 파일을 다시 쓸 때 사람이 적어 둔 것', () => {
  const unit: Unit = { id: 'track-x', name: '가', kind: 'track', affiliation: '나', college: null, keywords: [], versions: [{ years: { from: 2023 }, courses: [{ code: 'AAA1', category: '전공기초' }], prerequisites: [] }] };
  const entryConditions = [{ type: 'manual', text: '트랙기초 조건' }];

  it('적용 학번이 같은 판의 트랙 선택 조건과 운영 학년도는 남긴다', () => {
    const kept = keepVersionNotes(unit, { versions: [{ years: { from: 2023 }, entryConditions, operatingYears: [2026], courses: [] }] });
    expect(kept.versions[0]).toMatchObject({ entryConditions, operatingYears: [2026], courses: [{ code: 'AAA1', category: '전공기초' }] });
  });

  it('적용 학번이 달라진 판으로는 옮기지 않는다(다시 확인해서 적는다)', () => {
    const kept = keepVersionNotes(unit, { versions: [{ years: { from: 2023, to: 2025 }, entryConditions }] });
    expect(kept.versions[0]).not.toHaveProperty('entryConditions');
  });
});

describe('시간표로 만든 과목표를 넣을 때(2026-11-27)', () => {
  it('출처 칸에 메모가 붙어 있으면 주소만 남긴다', () => {
    expect(sourceUrls('https://hansung.ac.kr/HmnArt/5615/subview.do + 시간표 [P01C]')).toEqual(['https://hansung.ac.kr/HmnArt/5615/subview.do']);
    expect(sourceUrls('https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp [R01D] 2026 시간표')).toEqual(['https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp']);
    expect(sourceUrls('')).toEqual([]);
    const r = build(csv('a-unit,가,트랙,사회과학부,,2023,,R09F101,거시경제학,3,전필,2,,https://example.ac.kr/a + 시간표 [X]', 'a-unit,가,트랙,사회과학부,,2023,,R093112,미시경제학,3,전선,1,,https://info.example.ac.kr/t [X] 2025 시간표'));
    expect(r.units[0]._source).toEqual(['https://example.ac.kr/a', 'https://info.example.ac.kr/t']);
  });

  it('옛 교양 과목(retired)이던 트랙기초가 전공 과목표에 들어오면 전공 과목으로 되돌린다', () => {
    const old: Course = { code: 'CTA0008', name: '인테리어디자인과 코디네이션', credits: 3, offered: [2], liberalArts: true, retired: true, lastOffered: '2017-2' };
    const r = build(csv('a-unit,가,트랙,디자인대학,,2023,,CTA0008,인테리어디자인과 코디네이션,3,전기,1·2,,'), { courses: [old], units: [] });
    expect(r.courses[0]).toEqual({ code: 'CTA0008', name: '인테리어디자인과 코디네이션', credits: 3, offered: [1, 2] });
    expect(r.warnings.some((w) => w.includes('전공 과목으로 바꿔요'))).toBe(true);
  });

  it('다른 도구가 넣은 선수과목(source가 있는 것)은 다시 넣어도 남긴다. 과목이 빠진 판으로는 옮기지 않는다', () => {
    const unit: Unit = { id: 'track-x', name: '가', kind: 'track', affiliation: '나', college: null, keywords: [], versions: [{ years: { from: 2023 }, courses: [{ code: 'AAA1', category: '전공기초' }, { code: 'AAA2', category: '전공선택' }], prerequisites: [] }] };
    const prereq = { course: 'AAA2', requires: ['AAA1'], source: 'syllabus-2026' };
    expect(keepVersionNotes(unit, { versions: [{ years: { from: 2023 }, prerequisites: [prereq] }] }).versions[0].prerequisites).toEqual([prereq]);
    const without = { ...unit, versions: [{ ...unit.versions[0], courses: [{ code: 'AAA2', category: '전공선택' }] }] };
    expect(keepVersionNotes(without, { versions: [{ years: { from: 2023 }, prerequisites: [prereq] }] }).versions[0].prerequisites).toEqual([]);
    // 학교 과목표(CSV)의 선수과목(source 없음)은 CSV에서 다시 읽으므로 옮기지 않는다
    expect(keepVersionNotes(unit, { versions: [{ years: { from: 2023 }, prerequisites: [{ course: 'AAA2', requires: ['AAA1'] }] }] }).versions[0].prerequisites).toEqual([]);
  });
});
