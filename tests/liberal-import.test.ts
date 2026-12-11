// 교양 넣기 도구(scripts/liberal-import.mts): 저장소의 catalog.json·common.json 교양 부분이 원자료(data-sources/school/교양 등)를 도구로 옮긴 그대로인지 확인한다.
// 손으로 고치면 이 테스트가 깨진다. 원자료가 바뀌면 도구를 다시 돌린다(docs/curriculum-import.md "교양 넣기").
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import catalogJson from '../src/data/curriculum/catalog.json';
import commonJson from '../src/data/curriculum/common.json';
import { parseCsv } from '../scripts/curriculum-csv.mjs';
import { SOURCES, buildCommon, buildLiberalCourses, parseAreaSpans, parseOfferingKey, termOfKey } from '../scripts/liberal-import.mjs';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('교양 넣기 도구', () => {
  const built = buildLiberalCourses({ history: parseCsv(read(SOURCES.history)), current: parseCsv(read(SOURCES.current)), timetable: JSON.parse(read(SOURCES.timetable)) });

  it('학기·영역 표기를 읽는다', () => {
    expect([termOfKey('20261'), termOfKey('20263'), termOfKey('20264')]).toEqual(['2026-1', '2026-1', '2026-2']);
    expect(parseAreaSpans('인문학 2021-1~2023-1 | 예술과 체육 2024-1~2026-1')).toEqual([
      { area: '인문학', from: '2021-1', to: '2023-1' },
      { area: '예술과 체육', from: '2024-1', to: '2026-1' },
    ]);
    expect(parseOfferingKey('1학기 IT공과대학·창의융합대학 / 2학기 디자인대학')).toEqual({ 1: ['IT공과대학', '창의융합대학'], 2: ['디자인대학'] });
  });

  it('catalog.json의 교양 과목은 도구가 만든 것과 같다(트랙기초처럼 전공 과목표에도 있는 과목은 전공 값)', () => {
    const inCatalog = new Map(catalogJson.courses.map((c) => [c.code, c]));
    for (const c of built.courses) {
      const got = inCatalog.get(c.code);
      expect(got, c.code).toBeDefined();
      if (/^CT[A-Z]/.test(c.code)) continue; // 전공 과목표 값을 그대로 둔 트랙기초
      expect(got, c.code).toEqual(c);
    }
    // 가상 값은 남아 있지 않다
    expect(catalogJson.courses.filter((c) => /^(GE|FR)\d/.test(c.code))).toEqual([]);
  });

  it('지금 열리는 과목과 옛 과목: 옛 과목은 retired와 마지막 개설 학기, offered는 그 학기', () => {
    const think = built.courses.find((c) => c.code === 'REQ0001')!;
    expect(think).toMatchObject({ name: '사고와 표현I', credits: 2, retired: true, lastOffered: '2019-1', offered: [1] });
    const gen = built.courses.find((c) => c.code === 'GEN0925')!;
    expect(gen).toMatchObject({ offered: [1, 2], liberalArts: true });
    expect(gen.retired).toBeUndefined();
    // 학점이 1~4가 아닌 과목(글로벌 사회공헌Ⅱ·Ⅲ·Ⅳ 6·9학점)은 넣지 않는다
    expect(built.warnings.filter((w) => w.includes('1~4가 아니어서'))).toHaveLength(3);
  });

  it('common.json의 교양 요건은 학번별 이수요건 JSON을 도구로 옮긴 그대로다', () => {
    const req = JSON.parse(read(SOURCES.requirements));
    expect(buildCommon(JSON.parse(JSON.stringify(commonJson)), req, commonJson.updatedAt)).toEqual(commonJson);
  });
});
