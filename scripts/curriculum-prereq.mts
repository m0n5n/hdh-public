// 수업계획서의 "선수과목" 칸(CSV)을 단위 파일의 권장 선수과목(prerequisites, source: "syllabus-2026")과
// 교과목 사전의 원문(syllabusPrerequisite)으로 바꾸는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/curriculum-prereq.mts            # 바뀔 내용만 보여 줌
//   node --experimental-strip-types scripts/curriculum-prereq.mts --write    # 파일에 씀
//   node --experimental-strip-types scripts/curriculum-prereq.mts <선수과목_수업계획서.csv> --write
// 기본 CSV는 data-sources/school/시간표/선수과목_수업계획서_2026.csv다.
//
// 수업계획서는 교수가 적은 권장 사항이라 학교의 공식 선수과목 규칙이 아니다. 그래서 출처(source)를 붙여 넣고,
// 로드맵 점검은 막지 않고 안내만 한다(lib/roadmap/check.ts recommended-prerequisite). 학교 과목표의 선수과목(source 없음)은 건드리지 않는다.
//
// 넣는 규칙:
// - 분류가 "과목 찾음"이고 찾은 곳이 모두 "같은 전공"인 줄만 쓴다.
// - 단위의 학번 판에 그 과목과 선수과목이 둘 다 있을 때만 넣는다(선수과목마다 따로 본다).
// - 서로를 선수과목으로 적은 과목(순환)은 그 판에서 둘 다 뺀다.
// - "글로만 있음", "일부만 찾음"은 과목코드로 바꾸지 않고 과목 사전에 원문을 둔다(과목 자세히 보기에서 그대로 보여 준다).
//   "과목 찾음"도 "A 또는 B 중 한 과목"처럼 조건이 있을 수 있어 원문을 함께 둔다.
// 다시 돌리면 이 도구가 넣은 것(source가 syllabus-로 시작)을 지우고 새로 넣는다.
// 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

function parseCsv(text: string): string[][] {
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

export interface SyllabusRow {
  code: string;
  name: string;
  /** 확인한 학기(예: 2026-2) */
  term: string;
  text: string;
  kind: string;
  found: string[];
  places: string[];
}

export function readSyllabus(text: string): SyllabusRow[] {
  const [head, ...body] = parseCsv(text);
  const col = (name: string) => {
    const i = head.findIndex((h) => h.trim() === name);
    if (i < 0) throw new Error(`머리글 "${name}"이 없다.`);
    return i;
  };
  const c = { code: col('과목코드'), name: col('과목명'), term: col('확인한 학기'), text: col('선수과목(수업계획서 원문)'), kind: col('분류'), found: col('찾은 선수과목 코드'), places: col('찾은 곳') };
  return body.map((r) => ({
    code: r[c.code].trim(),
    name: r[c.name].trim(),
    term: r[c.term].trim(),
    text: r[c.text].trim(),
    kind: r[c.kind].trim(),
    found: r[c.found].trim().split(/\s+/).filter(Boolean),
    places: r[c.places].split('|').map((x) => x.trim()).filter(Boolean),
  }));
}

/** 권장 선수과목으로 쓸 줄: "과목 찾음"이고 찾은 곳이 모두 "같은 전공" */
export const usable = (r: SyllabusRow) => r.kind === '과목 찾음' && r.found.length > 0 && r.places.length === r.found.length && r.places.every((p) => p === '같은 전공');

/** 원문을 과목 사전에 둘 분류 → 사전의 kind */
const RAW_KINDS: Record<string, 'text-only' | 'partial' | 'found'> = { '글로만 있음': 'text-only', '일부만 찾음': 'partial', '과목 찾음': 'found' };

export interface Prereq {
  course: string;
  requires: string[];
  source?: string;
}
export interface UnitFile {
  id: string;
  versions: { courses: { code: string }[]; prerequisites?: Prereq[] }[];
  [k: string]: unknown;
}

/** 순환(A → B → … → A)에 든 과목. 그 과목의 권장 선수과목은 판에서 뺀다 */
export function cyclic(edges: Map<string, string[]>): Set<string> {
  const out = new Set<string>();
  const visit = (start: string) => {
    const stack: [string, string[]][] = [[start, [start]]];
    const seen = new Set<string>();
    while (stack.length > 0) {
      const [node, path] = stack.pop()!;
      for (const next of edges.get(node) ?? []) {
        if (next === start) for (const p of path) out.add(p);
        else if (!seen.has(next)) {
          seen.add(next);
          stack.push([next, [...path, next]]);
        }
      }
    }
  };
  for (const k of edges.keys()) visit(k);
  return out;
}

export interface PrereqResult {
  units: UnitFile[];
  /** 단위별로 넣은 선수과목 쌍(과목 → 선수과목) 수 */
  counts: Map<string, number>;
  /** 순환이라 뺀 과목(단위 ID: 과목코드) */
  removed: string[];
  /** 과목 사전에 둘 원문 */
  raw: Map<string, { term: string; text: string; kind: 'text-only' | 'partial' | 'found' }>;
}

export function buildPrereqs(rows: SyllabusRow[], units: UnitFile[], source: string): PrereqResult {
  const use = rows.filter(usable);
  const counts = new Map<string, number>();
  const removed: string[] = [];
  const out = units.map((u) => ({
    ...u,
    versions: u.versions.map((v) => {
      const codes = new Set(v.courses.map((c) => c.code));
      // 지난번에 수업계획서로 넣은 것(source가 syllabus-로 시작)은 지우고 새로 넣는다. 그 밖의 선수과목은 남긴다
      const official = (v.prerequisites ?? []).filter((p) => !p.source || !p.source.startsWith('syllabus-'));
      const edges = new Map<string, string[]>();
      for (const r of use) {
        if (!codes.has(r.code)) continue;
        const requires = r.found.filter((f) => f !== r.code && codes.has(f));
        if (requires.length > 0) edges.set(r.code, [...new Set(requires)]);
      }
      const loop = cyclic(edges);
      for (const c of loop) removed.push(`${u.id}: ${c}`);
      const added = [...edges]
        .map(([course, requires]) => ({ course, requires: requires.filter((r) => !loop.has(r) || !loop.has(course)) }))
        .filter((p) => !loop.has(p.course) && p.requires.length > 0)
        .map((p) => ({ ...p, source }));
      const n = added.reduce((a, p) => a + p.requires.length, 0);
      if (n > 0) counts.set(u.id, (counts.get(u.id) ?? 0) + n);
      return { ...v, prerequisites: [...official, ...added] };
    }),
  }));
  const raw = new Map<string, { term: string; text: string; kind: 'text-only' | 'partial' | 'found' }>();
  for (const r of rows) {
    const kind = RAW_KINDS[r.kind];
    if (kind && r.text) raw.set(r.code, { term: r.term, text: r.text, kind });
  }
  return { units: out, counts, removed, raw };
}

export interface Course {
  code: string;
  syllabusPrerequisite?: { term: string; text: string; kind: string };
  [k: string]: unknown;
}

/** 과목 사전의 원문을 바꾼다(이 도구가 넣은 것을 지우고 새로 넣는다) */
export function applyRaw(courses: Course[], raw: PrereqResult['raw']): Course[] {
  return courses.map((c) => {
    const { syllabusPrerequisite: _old, ...rest } = c;
    void _old;
    const r = raw.get(c.code);
    return r ? { ...rest, syllabusPrerequisite: r } : rest;
  });
}

/** catalog.json을 한 과목 한 줄로(기존 파일과 같은 모양) 쓴다. scripts/curriculum-csv.mts의 catalogText와 같다 */
export function catalogText(note: string | undefined, courses: Course[]): string {
  const lines = courses.map((c) => `    ${JSON.stringify(c).replace(/":/g, '": ').replace(/,"/g, ', "').replace(/,(\d)/g, ', $1').replace(/^\{/, '{ ').replace(/\}$/, ' }')}`);
  return `{\n${note ? `  "_note": ${JSON.stringify(note)},\n` : ''}  "courses": [\n${lines.join(',\n')}\n  ]\n}\n`;
}

export const DEFAULT_CSV = 'data-sources/school/시간표/선수과목_수업계획서_2026.csv';
/** 수업계획서 학기에서 출처 이름을 만든다(2026-1·2026-2 → syllabus-2026) */
export const sourceOf = (rows: SyllabusRow[]) => `syllabus-${Math.max(...rows.map((r) => Number(r.term.slice(0, 4))).filter(Number.isFinite))}`;

function main(argv: string[]) {
  const file = argv.find((a) => !a.startsWith('--')) ?? DEFAULT_CSV;
  const write = argv.includes('--write');
  const root = process.cwd();
  const dir = join(root, 'src/data/curriculum');
  const unitDir = join(dir, 'units');
  const rows = readSyllabus(readFileSync(join(root, file), 'utf8'));
  const source = sourceOf(rows);
  const files = readdirSync(unitDir).filter((f) => f.endsWith('.json'));
  const units = files.map((f) => JSON.parse(readFileSync(join(unitDir, f), 'utf8')) as UnitFile);
  const result = buildPrereqs(rows, units, source);
  const catalog = JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8')) as { _note?: string; courses: Course[] };
  const known = new Set(catalog.courses.map((c) => c.code));
  const byKind = (k: string) => rows.filter((r) => r.kind === k).length;
  console.log(`수업계획서 ${rows.length}과목: 없음 ${byKind('없음')}, 과목 찾음 ${byKind('과목 찾음')}, 일부만 찾음 ${byKind('일부만 찾음')}, 글로만 있음 ${byKind('글로만 있음')}, 비어 있음 ${byKind('비어 있음')}`);
  console.log(`권장 선수과목으로 쓸 줄(과목 찾음 + 모두 같은 전공) ${rows.filter(usable).length}과목, 출처 ${source}`);
  const total = [...result.counts.values()].reduce((a, b) => a + b, 0);
  console.log(`넣을 선수과목 ${total}건, 단위 ${result.counts.size}개`);
  if (result.removed.length > 0) console.log(`순환이라 뺀 과목: ${result.removed.join(', ')}`);
  const rawKnown = [...result.raw.keys()].filter((c) => known.has(c));
  console.log(`과목 사전에 둘 원문 ${rawKnown.length}과목(사전에 없는 과목 ${result.raw.size - rawKnown.length}개는 건너뜀)`);
  if (!write) {
    console.log('바뀔 내용만 확인했다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  result.units.forEach((u, i) => writeFileSync(join(unitDir, files[i]), `${JSON.stringify(u, null, 2)}\n`));
  writeFileSync(join(dir, 'catalog.json'), catalogText(catalog._note, applyRaw(catalog.courses, result.raw)));
  console.log('썼다. 이제 npm test로 확인한다.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
