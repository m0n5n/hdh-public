// 학교 시간표(CSV)에서 학점 출처 자료를 만드는 도구.
//  - 외부사이버(개설전공 U121 한양사이버·U122 KCU) 과목을 교과목 사전(catalog.json)에 넣는다. 이미 있는 과목(학생 성적표로 넣은 U121017 등)은 한 줄로 합친다.
//  - 과목 이름에 "(상상더학기)"가 붙은 줄을 상상더학기 개설 기록(src/data/rules/imagine-summer-offerings.json)으로 쓴다.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/credit-sources-import.mts            # 바뀔 내용만 보여 줌
//   node --experimental-strip-types scripts/credit-sources-import.mts --write    # 파일에 씀
// 기본 CSV는 data-sources/school/시간표/시간표_개설과목_2025-2026.csv(머리글: 학기,개설전공코드,개설전공,과목코드,과목명,영문명,이수구분,학점,학년,주야,수업방식,교양영역(과목군),비고,분반수).
// catalog.json의 외부사이버 과목은 손으로 고치지 않고 이 도구로 다시 만든다. 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_CSV = 'data-sources/school/시간표/시간표_개설과목_2025-2026.csv';
export const CYBER_PREFIXES = ['U121', 'U122'] as const;
const PROVIDER: Record<string, string> = { U121: '한양사이버', U122: 'KCU' };
/** 이 도구가 넣은 과목의 출처 표시(liberal-import.mts가 다시 넣을 때 지우지 않는 표시) */
export const CYBER_SOURCE = '학교 시간표 조회 외부사이버';
const IMAGINE_MARK = '(상상더학기)';

/** 따옴표, 쉼표, 줄바꿈이 든 칸까지 읽는 CSV 해석기(RFC 4180). scripts/curriculum-timetable.mts와 같다 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export interface TimetableRow {
  term: string;
  dept: string;
  code: string;
  name: string;
  kind: string;
  credits: number;
  method: string;
}

export function readTimetable(text: string): TimetableRow[] {
  const [head, ...body] = parseCsv(text);
  const col = (name: string) => {
    const i = head.indexOf(name);
    if (i < 0) throw new Error(`시간표 CSV에 "${name}" 칸이 없다`);
    return i;
  };
  const c = { term: col('학기'), dept: col('개설전공코드'), code: col('과목코드'), name: col('과목명'), kind: col('이수구분'), credits: col('학점'), method: col('수업방식') };
  return body.map((r) => ({ term: r[c.term], dept: r[c.dept], code: r[c.code], name: r[c.name], kind: r[c.kind], credits: Number(r[c.credits]), method: r[c.method] }));
}

const regular = (term: string) => /^\d{4}-[12]$/.test(term);

export interface CatalogCourse {
  code: string;
  name: string;
  credits: number;
  offered: (1 | 2)[];
  liberalArts?: boolean;
  retired?: boolean;
  lastOffered?: string;
  _source?: string;
  _unverified?: string[];
  [k: string]: unknown;
}

/** 시간표의 외부사이버 과목(정규학기 줄만). 마지막 해(시간표의 가장 늦은 해)에 열리지 않았으면 옛 과목(retired) */
export function cyberCourses(rows: TimetableRow[]): CatalogCourse[] {
  const cyber = rows.filter((r) => CYBER_PREFIXES.some((p) => r.dept === p) && regular(r.term));
  const lastYear = Math.max(...rows.filter((r) => regular(r.term)).map((r) => Number(r.term.slice(0, 4))));
  const first = rows.filter((r) => regular(r.term)).map((r) => r.term).sort()[0] ?? '';
  const lastTerm = rows.filter((r) => regular(r.term)).map((r) => r.term).sort().at(-1) ?? '';
  const by = new Map<string, TimetableRow[]>();
  for (const r of cyber) by.set(r.code, [...(by.get(r.code) ?? []), r]);
  return [...by.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([code, list]) => {
      const terms = [...new Set(list.map((r) => r.term))].sort();
      const last = terms.at(-1)!;
      const latest = list.filter((r) => r.term === last)[0];
      const offered = [...new Set(terms.map((t) => Number(t.slice(-1)) as 1 | 2))].sort();
      const provider = PROVIDER[code.slice(0, 4)] ?? code.slice(0, 4);
      return {
        code,
        name: latest.name,
        credits: latest.credits,
        offered,
        liberalArts: true,
        retired: Number(last.slice(0, 4)) < lastYear,
        lastOffered: last,
        _source: `${CYBER_SOURCE} ${first}~${lastTerm}(${provider}, 이수구분 ${latest.kind}, ${latest.method}, 개설 ${terms.join('·')})`,
        _unverified: ['외부사이버 강좌 원문(6243) 제목에는 "군E-러닝만 운영"이라고 적혀 있다. 시간표에 열린 과목이지만 운영 여부는 학교 확인 필요', '이수구분은 시간표 표기(일교)를 따라 교양으로 센다'],
      };
    });
}

/** 기존 catalog에 외부사이버 과목을 합친다. 같은 코드가 있으면 하나로(시간표 값으로 개설 학기·마지막 개설을 고치고 출처를 잇는다) */
export function mergeCyber(prev: CatalogCourse[], cyber: CatalogCourse[]): { courses: CatalogCourse[]; added: string[]; merged: string[] } {
  const added: string[] = [];
  const merged: string[] = [];
  const byCode = new Map(cyber.map((c) => [c.code, c]));
  const courses = prev.map((c) => {
    const hit = byCode.get(c.code);
    if (!hit) return c;
    byCode.delete(c.code);
    merged.push(c.code);
    // 성적표로 넣은 과목: 출처 앞머리(학생 성적표)를 지키고 시간표 출처를 붙인다
    const src = typeof c._source === 'string' && !c._source.includes(CYBER_SOURCE) ? `${c._source.split(', 시간표')[0]}, ${hit._source}` : hit._source;
    return { ...c, name: hit.name, credits: hit.credits, offered: hit.offered, liberalArts: true, retired: hit.retired, lastOffered: hit.lastOffered, _source: src, _unverified: hit._unverified };
  });
  for (const c of byCode.values()) {
    added.push(c.code);
    courses.push(c);
  }
  return { courses, added, merged };
}

export interface ImagineOffering {
  code: string;
  name: string;
  terms: string[];
}

/** 과목 이름에 "(상상더학기)"가 붙은 시간표 줄 → 과목별 개설 학기 */
export function imagineOfferings(rows: TimetableRow[]): ImagineOffering[] {
  const by = new Map<string, ImagineOffering>();
  for (const r of rows.filter((x) => x.name.includes(IMAGINE_MARK))) {
    const o = by.get(r.code) ?? { code: r.code, name: r.name.replace(IMAGINE_MARK, '').trim(), terms: [] };
    if (!o.terms.includes(r.term)) o.terms.push(r.term);
    by.set(r.code, o);
  }
  return [...by.values()].map((o) => ({ ...o, terms: o.terms.sort() })).sort((a, b) => a.code.localeCompare(b.code));
}

/** catalog.json을 한 과목 한 줄로(기존 파일과 같은 모양) 쓴다. scripts/curriculum-timetable.mts의 catalogText와 같다 */
function catalogText(note: string | undefined, courses: unknown[]): string {
  const lines = courses.map((c) => `    ${JSON.stringify(c).replace(/":/g, '": ').replace(/,"/g, ', "').replace(/,(\d)/g, ', $1').replace(/^\{/, '{ ').replace(/\}$/, ' }')}`);
  return `{\n${note ? `  "_note": ${JSON.stringify(note)},\n` : ''}  "courses": [\n${lines.join(',\n')}\n  ]\n}\n`;
}

function main(argv: string[]) {
  const write = argv.includes('--write');
  const csvPath = argv.find((a) => !a.startsWith('--')) ?? DEFAULT_CSV;
  const root = process.cwd();
  const rows = readTimetable(readFileSync(join(root, csvPath), 'utf8'));
  const cyber = cyberCourses(rows);
  const catalogPath = join(root, 'src/data/curriculum/catalog.json');
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8')) as { _note?: string; courses: CatalogCourse[] };
  const result = mergeCyber(catalog.courses, cyber);
  const imagine = imagineOfferings(rows);
  console.log(`외부사이버 과목 ${cyber.length}개: 새로 ${result.added.length}개(${result.added.join(', ')}), 합침 ${result.merged.length}개(${result.merged.join(', ')})`);
  console.log(`상상더학기 개설 기록 ${imagine.length}과목: ${imagine.map((o) => `${o.code} ${o.name}(${o.terms.join('·')})`).join(', ')}`);
  if (!write) {
    console.log('바꾸지 않았다. --write를 붙이면 파일에 쓴다.');
    return;
  }
  writeFileSync(catalogPath, catalogText(catalog._note, result.courses));
  const offerings = {
    _note: '학교 시간표에서 과목 이름에 "(상상더학기)"가 붙은 과목(scripts/credit-sources-import.mts가 만든다. 손으로 고치지 않는다). 로드맵 상상더학기 묶음에서 "상상더학기 개설 기록" 칩을 단다. 실제 개설 과목은 해마다 5월 학사공지로 나온다.',
    source: csvPath,
    items: imagine,
  };
  writeFileSync(join(root, 'src/data/rules/imagine-summer-offerings.json'), `${JSON.stringify(offerings, null, 2)}\n`);
  console.log('썼다: src/data/curriculum/catalog.json, src/data/rules/imagine-summer-offerings.json. 이제 npm test로 확인한다.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
