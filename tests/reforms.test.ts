// 학사 개편(2027학년도): 표 → 자료 변환과, 새 이름으로 찾기 · 보여 주기. 계산에 쓰는 옛 이름은 그대로인지도 본다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildReforms, readTable, reformsText } from '../scripts/curriculum-reforms.mjs';
import { loadCurriculum } from '../src/lib/curriculum/load';
import { collegeOf, loadDirectory } from '../src/lib/curriculum/directory';
import { affiliationOptions, unitsOfAffiliation } from '../src/features/entry/viewModel';
import { buildUnitPicker } from '../src/features/units/viewModel';

const cur = loadCurriculum();
const dir = loadDirectory();
const choices = [...cur.units.values()].filter((u) => u.kind !== 'md');
const CSV = join(__dirname, '../data-sources/school/교육과정표/학사개편.csv');
const HEAD = '종류,단과대학,지금이름,바뀌는이름,적용시점,확인일,출처URL';
const convert = (...lines: string[]) => buildReforms(readTable(new TextEncoder().encode([HEAD, ...lines].join('\n'))), dir.entries);
const TAIL = '2027학년도,2026-12-24,https://www.hansung.ac.kr/x';

describe('학사 개편표(학사개편.csv → reforms.json)', () => {
  it('저장소의 표를 다시 바꾸면 reforms.json과 같다', () => {
    const text = reformsText(buildReforms(readTable(readFileSync(CSV)), dir.entries));
    expect(text).toBe(readFileSync(join(__dirname, '../src/data/curriculum/reforms.json'), 'utf8'));
  });

  it('엑셀이 저장한 파일(BOM · 줄 끝 CRLF · 빈 줄 · 따옴표)도 읽는다', () => {
    const bytes = new TextEncoder().encode(`﻿${HEAD}\r\n학부과,디자인대학,글로벌패션산업학부,"AI패션학부",${TAIL}\r\n,,,,,,\r\n`);
    expect(buildReforms(readTable(bytes), dir.entries).map((r) => [r.kind, r.from, r.to])).toEqual([['affiliation', '글로벌패션산업학부', 'AI패션학부']]);
  });

  it('잘못 적으면 몇 번째 줄이 왜 틀렸는지 알려 준다', () => {
    expect(() => convert(`학부과,디자인대학,글로벌패션학부,AI패션학부,${TAIL}`)).toThrow('2번째 줄: 디자인대학에 "글로벌패션학부"이 없어요');
    expect(() => convert(`학부과,예술대학,글로벌패션산업학부,AI패션학부,${TAIL}`)).toThrow('2번째 줄: 학교 목록에 없는 단과대학');
    expect(() => convert(`학부,디자인대학,글로벌패션산업학부,AI패션학부,${TAIL}`)).toThrow('2번째 줄: 종류는');
    expect(() => convert(`학부과,디자인대학,글로벌패션산업학부,,${TAIL}`)).toThrow('2번째 줄: 빈칸');
    const line = `학부과,디자인대학,글로벌패션산업학부,AI패션학부,${TAIL}`;
    expect(() => convert(line, line)).toThrow('3번째 줄: 같은 내용이 두 번');
  });
});

describe('개편된 이름을 화면에서 보여 주기', () => {
  it('단과대학 · 학부 이름 곁에 새 이름을 함께 보인다', () => {
    const labels = buildUnitPicker(dir, choices).groups.map((g) => g.label);
    expect(labels).toContain('디자인대학 · 글로벌패션산업학부 → AI디자인대학 · AI패션학부 (2027학년도부터)');
    expect(labels).toContain('창의융합대학 · 융합보안학과 → AI융합대학 · AI학부 (2027학년도부터)');
    expect(labels).toContain('IT공과대학 · 기계전자공학부 → 전기전자공학부 (2027학년도부터)');
    // 바뀌지 않는 곳은 그대로
    expect(labels).toContain('미래융합사회과학대학 · 사회과학부');
  });

  it('새 이름으로 찾아도 지금 트랙 · 학과가 나온다', () => {
    const ids = (q: string) => buildUnitPicker(dir, choices, q).groups.flatMap((g) => g.options.map((o) => o.id));
    expect(ids('AI패션학부')).toEqual(['track-design-5105', 'track-design-5112', 'track-design-5119']);
    expect(ids('AI융합대학')).toEqual(expect.arrayContaining(['dept-convergence-security', 'dept-crecon-2779', 'dept-crecon-2771', 'dept-crecon-2798']));
    expect(ids('지능형실감미디어')).toHaveLength(1);
    expect(ids('패션디자인')).toEqual(['track-design-5112']);
  });

  it('새로 생기는 학과 두 곳은 고를 수 없는 목록에 "교육과정 확인 전"으로 나온다', () => {
    const items = buildUnitPicker(dir, choices).unsupported.flatMap((g) => g.items);
    for (const name of ['AI기계로봇공학과', '글로벌정책학과']) expect(items.find((i) => i.name === name)?.reason).toBe('2027학년도 신설 · 교육과정 확인 전');
    const found = buildUnitPicker(dir, choices, '기계로봇').unsupported;
    expect(found).toEqual([{ college: '창의융합대학 → AI융합대학 (2027학년도부터)', items: [expect.objectContaining({ name: 'AI기계로봇공학과' })] }]);
  });

  it('내 정보 입력의 소속 · 트랙 고르기에도 새 이름이 보이고, 고른 값은 지금 이름 그대로다', () => {
    const options = Object.fromEntries(affiliationOptions(dir, cur).map((o) => [o.id, o.label]));
    expect(options['ICT디자인학부']).toBe('ICT디자인학부 → AI융합디자인학부 (2027학년도부터)');
    expect(options['융합보안학과']).toBe('융합보안학과 → AI학부 소속 (2027학년도부터)');
    expect(options['사회과학부']).toBe('사회과학부');
    expect(unitsOfAffiliation(dir, cur, '컴퓨터공학부').map((o) => o.label)).toContain('디지털콘텐츠ㆍ가상현실트랙 → 지능형실감미디어공학트랙 (2027학년도 11월 트랙 선택부터)');
  });

  it('계산에 쓰는 단과대학 · 학부 이름은 바뀌지 않는다(트랙 변경 기준이 옛 이름으로 적혀 있음)', () => {
    expect(dir.byUnit.get('dept-convergence-security')).toMatchObject({ college: '창의융합대학', affiliation: '융합보안학과' });
    expect(collegeOf({ college: null, affiliation: 'ICT디자인학부' }, dir)).toBe('디자인대학');
    expect(loadDirectory(undefined, { reforms: [] }).entries).toEqual(dir.entries);
  });
});
