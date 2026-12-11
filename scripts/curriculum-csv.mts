// 교육과정표(CSV)를 규칙 데이터(catalog.json, units/*.json)로 바꾸는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/curriculum-csv.mts 교육과정.csv            # 바뀔 내용만 보여 줌
//   node --experimental-strip-types scripts/curriculum-csv.mts 교육과정.csv --write    # 파일에 씀
// 그다음 npm test로 형식과 학점 검사를 돌린다.
//
// CSV 첫 줄(머리글)은 docs/templates/curriculum-template.csv와 같아야 한다. 엑셀에서 "CSV UTF-8"로 저장하면 되고,
// 그냥 "CSV"(한글 Windows의 CP949)로 저장해도 읽는다.
// 한 단위(트랙·학과·부전공·MD)의 모든 학번 판을 한 번에 넣는다. 넣은 단위의 파일은 통째로 새로 쓰고,
// CSV에 없는 단위와 과목은 그대로 둔다. 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export type Row = Record<string, string>;

/** 머리글 이름 → 내부 이름. 영어 머리글도 받는다. */
const HEADERS: Record<string, string> = {
  단위ID: 'unitId', unitId: 'unitId',
  단위이름: 'unitName', unitName: 'unitName',
  종류: 'kind', kind: 'kind',
  소속: 'affiliation', affiliation: 'affiliation',
  단과대학: 'college', college: 'college',
  적용학번시작: 'from', from: 'from',
  적용학번끝: 'to', to: 'to',
  과목코드: 'code', code: 'code',
  과목명: 'name', name: 'name',
  학점: 'credits', credits: 'credits',
  이수구분: 'category', category: 'category',
  개설학기: 'offered', offered: 'offered',
  선수과목: 'requires', requires: 'requires',
  출처: 'source', source: 'source',
};
const REQUIRED = ['unitId', 'unitName', 'kind', 'affiliation', 'from', 'code', 'name', 'credits', 'category', 'offered'];
const KINDS = ['track', 'department', 'minor', 'md'];
const KIND_ALIASES: Record<string, string> = { 트랙: 'track', 학과: 'department', 전공: 'department', 부전공: 'minor', 마이크로디그리: 'md', MD: 'md' };
const CATEGORIES = ['전공기초', '전공필수', '전공선택'];
const CATEGORY_ALIASES: Record<string, string> = { 전기: '전공기초', 전필: '전공필수', 전지: '전공필수', 전선: '전공선택', 전공지정: '전공필수' };
/** schema.ts의 CourseSchema와 같은 규칙 */
const CODE = /^[A-Z][A-Z0-9]{2,9}$/;
const UNIT_ID = /^[a-z0-9-]+$/;

export interface Course {
  code: string;
  name: string;
  credits: number;
  offered: (1 | 2)[];
  liberalArts?: boolean;
  liberalArea?: string;
  retired?: boolean;
  lastOffered?: string;
  liberalAreas?: unknown[];
}
export interface UnitVersion {
  years: { from: number; to?: number };
  courses: { code: string; category: string }[];
  prerequisites: { course: string; requires: string[]; source?: string }[];
}
export interface Unit {
  id: string;
  name: string;
  kind: string;
  affiliation: string;
  college: string | null;
  keywords: string[];
  _source?: string[];
  versions: UnitVersion[];
}

/** 따옴표, 쉼표, 줄바꿈이 든 칸까지 읽는 CSV 해석기(RFC 4180). */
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

/** UTF-8로 읽다가 깨지면 한글 Windows 엑셀의 CP949(EUC-KR)로 다시 읽는다. */
export function decode(bytes: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  return utf8.includes('�') ? new TextDecoder('euc-kr').decode(bytes) : utf8;
}

export function toRows(table: string[][]): Row[] {
  const [head, ...body] = table;
  if (!head) throw new Error('CSV가 비어 있다.');
  const keys = head.map((h) => {
    const k = HEADERS[h.trim()];
    if (!k) throw new Error(`모르는 머리글: "${h}". docs/templates/curriculum-template.csv의 머리글을 쓴다.`);
    return k;
  });
  const missing = REQUIRED.filter((k) => !keys.includes(k));
  if (missing.length > 0) throw new Error(`머리글이 빠졌다: ${missing.join(', ')}`);
  return body.map((cells) => Object.fromEntries(keys.map((k, i) => [k, (cells[i] ?? '').trim()])));
}

/** 출처 칸에서 주소(http…)만 뽑는다. 주소가 없으면 빈 배열 */
export function sourceUrls(v: string | undefined): string[] {
  return (v ?? '').match(/https?:\/\/[^\s,;]+/g) ?? [];
}

function withoutLiberalHistory(c: Course): Course {
  const rest: Record<string, unknown> = { ...c };
  for (const k of ['retired', 'lastOffered', 'liberalArts', 'liberalArea', 'liberalAreas']) delete rest[k];
  return rest as unknown as Course;
}

function parseOffered(v: string, where: string): (1 | 2)[] {
  const parts = v.replace(/학기/g, '').split(/[·,/\s]+/).filter(Boolean);
  const out = [...new Set(parts.map(Number))].sort();
  if (out.length === 0 || out.some((x) => x !== 1 && x !== 2)) throw new Error(`${where}: 개설학기는 1, 2, 1·2 가운데 하나로 적는다("${v}").`);
  return out as (1 | 2)[];
}

export interface BuildResult {
  courses: Course[];
  units: Unit[];
  warnings: string[];
}

/** CSV 행을 과목 사전과 단위 파일로 묶는다. 틀린 곳은 줄 번호와 함께 한꺼번에 알려 준다. */
export function build(rows: Row[], existing: { courses: Course[]; units: Unit[] } = { courses: [], units: [] }): BuildResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const courses = new Map<string, Course>(existing.courses.map((c) => [c.code, { ...c }]));
  const fromCsv = new Map<string, { course: Course; line: number }>();
  const units = new Map<string, Unit>();
  const versionKey = (from: number, to: number | undefined) => `${from}~${to ?? ''}`;

  rows.forEach((r, i) => {
    const line = i + 2; // 머리글이 1번째 줄
    const where = `${line}번째 줄(${r.code || '과목코드 없음'})`;
    for (const k of REQUIRED) if (!r[k]) errors.push(`${where}: ${k} 칸이 비었다.`);
    if (r.code && !CODE.test(r.code)) errors.push(`${where}: 과목코드는 영문 대문자로 시작하는 3~10자의 대문자·숫자로 적는다.`);
    if (r.unitId && !UNIT_ID.test(r.unitId)) errors.push(`${where}: 단위ID는 영문 소문자, 숫자, -만 쓴다(예: track-econ-fin).`);
    const kind = KIND_ALIASES[r.kind] ?? r.kind;
    if (r.kind && !KINDS.includes(kind)) errors.push(`${where}: 종류는 track, department, minor, md(또는 트랙, 학과, 부전공, 마이크로디그리) 가운데 하나다.`);
    const category = CATEGORY_ALIASES[r.category] ?? r.category;
    if (r.category && !CATEGORIES.includes(category)) errors.push(`${where}: 이수구분은 전공기초, 전공필수, 전공선택(또는 전기, 전필, 전선) 가운데 하나다.`);
    const credits = Number(r.credits);
    if (r.credits && !(Number.isInteger(credits) && credits >= 1 && credits <= 4)) errors.push(`${where}: 학점은 1~4의 정수다.`);
    const from = Number(r.from);
    const to = r.to ? Number(r.to) : undefined;
    if (r.from && !(Number.isInteger(from) && from >= 2000)) errors.push(`${where}: 적용학번시작은 2023처럼 네 자리 연도다.`);
    if (to !== undefined && !(Number.isInteger(to) && to >= from)) errors.push(`${where}: 적용학번끝은 비우거나 시작보다 크거나 같은 연도다.`);
    let offered: (1 | 2)[] = [1, 2];
    try {
      if (r.offered) offered = parseOffered(r.offered, where);
    } catch (e) {
      errors.push((e as Error).message);
    }
    if (errors.some((e) => e.startsWith(`${line}번째 줄`))) return;

    // 과목 사전: 같은 과목이 여러 줄에 나오면 이름·학점·개설학기가 같아야 한다.
    const course: Course = { code: r.code, name: r.name, credits, offered };
    const seen = fromCsv.get(r.code);
    if (seen) {
      const a = seen.course;
      if (a.name !== course.name || a.credits !== course.credits || a.offered.join() !== course.offered.join()) {
        errors.push(`${where}: ${seen.line}번째 줄의 같은 과목과 과목명·학점·개설학기가 다르다.`);
      }
    } else {
      fromCsv.set(r.code, { course, line });
      const old = courses.get(r.code);
      if (old && (old.name !== course.name || old.credits !== course.credits || old.offered.join() !== course.offered.join())) {
        warnings.push(`${r.code}: 과목 사전의 값을 바꾼다(${old.name} ${old.credits}학점 ${old.offered.join('·')}학기 → ${course.name} ${course.credits}학점 ${course.offered.join('·')}학기).`);
      }
      // 옛 교양 이력으로 "지금 열리지 않는 교양"(retired)이 된 트랙기초 과목이 전공 과목표에 들어오면 전공 과목으로 되돌린다
      // (scripts/liberal-import.mts도 전공 과목표에 있는 과목은 전공 값을 그대로 둔다).
      const base: Course | undefined = old?.retired && kind !== 'md' ? withoutLiberalHistory(old) : old;
      if (base !== old) warnings.push(`${r.code}: 옛 교양 과목(마지막 개설 ${old?.lastOffered ?? '?'})이던 것을 전공 과목으로 바꾼다.`);
      courses.set(r.code, { ...base, ...course });
    }

    // 단위와 학번 판
    let unit = units.get(r.unitId);
    if (!unit) {
      unit = { id: r.unitId, name: r.unitName, kind, affiliation: r.affiliation, college: r.college || null, keywords: [], versions: [] };
      const prev = existing.units.find((u) => u.id === r.unitId);
      if (prev) unit.keywords = prev.keywords;
      units.set(r.unitId, unit);
    } else if (unit.name !== r.unitName || unit.kind !== kind || unit.affiliation !== r.affiliation || unit.college !== (r.college || null)) {
      errors.push(`${where}: 같은 단위ID(${r.unitId})인데 단위이름·종류·소속·단과대학이 앞줄과 다르다.`);
      return;
    }
    // 출처 칸에 주소 말고 메모가 붙어 있으면(예: "https://… + 시간표 [P01C]") 주소만 남긴다.
    const urls = sourceUrls(r.source);
    if (urls.length > 0) unit._source = [...new Set([...(unit._source ?? []), ...urls])];
    let version = unit.versions.find((v) => versionKey(v.years.from, v.years.to) === versionKey(from, to));
    if (!version) {
      version = { years: to === undefined ? { from } : { from, to }, courses: [], prerequisites: [] };
      unit.versions.push(version);
    }
    if (version.courses.some((c) => c.code === r.code)) {
      errors.push(`${where}: 같은 단위·학번 판에 같은 과목이 두 번 있다.`);
      return;
    }
    version.courses.push({ code: r.code, category });
    const requires = r.requires ? r.requires.split(/[;,/\s]+/).filter(Boolean) : [];
    if (requires.length > 0) version.prerequisites.push({ course: r.code, requires });
  });

  // 선수과목은 과목 사전에 있어야 하고, 학번 판의 기간은 겹치면 안 된다.
  for (const unit of units.values()) {
    unit.versions.sort((a, b) => a.years.from - b.years.from);
    unit.versions.forEach((v, i) => {
      for (const p of v.prerequisites) for (const code of p.requires) if (!courses.has(code)) errors.push(`${unit.id} ${v.years.from}학번 판: 선수과목 ${code}가 과목 사전에 없다.`);
      const next = unit.versions[i + 1];
      if (next && (v.years.to === undefined || v.years.to >= next.years.from)) {
        errors.push(`${unit.id}: ${v.years.from}학번 판과 ${next.years.from}학번 판의 적용 기간이 겹친다(앞 판의 적용학번끝을 적는다).`);
      }
    });
  }
  if (errors.length > 0) throw new Error(`CSV에서 고칠 곳 ${errors.length}개:\n- ${errors.join('\n- ')}`);
  // 과목 사전은 원래 순서를 지키고 새 과목만 뒤에 붙인다(변경 내용을 PR에서 보기 쉽게).
  return { courses: [...courses.values()], units: [...units.values()], warnings };
}

/** catalog.json을 한 과목 한 줄로(기존 파일과 같은 모양) 쓴다. */
export function catalogText(note: string | undefined, courses: Course[]): string {
  const lines = courses.map((c) => `    ${JSON.stringify(c).replace(/":/g, '": ').replace(/,"/g, ', "').replace(/,(\d)/g, ', $1').replace(/^\{/, '{ ').replace(/\}$/, ' }')}`);
  return `{\n${note ? `  "_note": ${JSON.stringify(note)},\n` : ''}  "courses": [\n${lines.join(',\n')}\n  ]\n}\n`;
}

/** units/index.ts를 폴더의 JSON 파일 목록으로 다시 만든다. */
export function unitIndexText(files: string[]): string {
  const ident = (f: string) => f.replace(/\.json$/, '').replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
  const sorted = [...files].sort();
  return [
    '// 교육과정 단위 파일 목록. scripts/curriculum-csv.mts가 이 폴더의 JSON 파일로 다시 만든다(손으로 고쳐도 된다).',
    '// (tests/data.test.ts가 이 폴더의 JSON 파일이 모두 목록에 있는지 확인한다.)',
    ...sorted.map((f) => `import ${ident(f)} from './${f}';`),
    '',
    'export const unitFiles: Record<string, unknown> = {',
    ...sorted.map((f) => `  '${f}': ${ident(f)},`),
    '};',
    '',
  ].join('\n');
}

/**
 * CSV에는 없고 사람이 단위 파일의 학번 판에 적어 둔 것(트랙 선택 조건 entryConditions, 운영 학년도 operatingYears)을
 * 적용 학번이 같은 새 판으로 옮긴다. 적용 학번이 달라진 판의 것은 옮기지 않는다(다시 확인해서 적는다).
 */
export function keepVersionNotes(unit: Unit, prev: { versions?: Record<string, unknown>[] }): Unit {
  const KEEP = ['entryConditions', 'operatingYears'];
  // 다른 도구가 넣은 선수과목(source가 있는 것, 예: scripts/curriculum-prereq.mts의 수업계획서 선수과목)은 남긴다.
  // 판에 과목과 선수과목이 모두 남아 있을 때만 옮긴다.
  const same = (a: { from: number; to?: number }, b: unknown) => {
    const y = b as { from?: number; to?: number } | undefined;
    return !!y && y.from === a.from && y.to === a.to;
  };
  return {
    ...unit,
    versions: unit.versions.map((v) => {
      const old = prev.versions?.find((p) => same(v.years, p.years));
      if (!old) return v;
      const codes = new Set(v.courses.map((c) => c.code));
      const kept = ((old.prerequisites ?? []) as UnitVersion['prerequisites']).filter(
        (p) => p.source && codes.has(p.course) && p.requires.every((r) => codes.has(r)) && !v.prerequisites.some((q) => q.course === p.course),
      );
      return {
        ...v,
        ...Object.fromEntries(KEEP.filter((k) => old[k] !== undefined).map((k) => [k, old[k]])),
        prerequisites: [...v.prerequisites, ...kept],
      };
    }),
  };
}

/**
 * 단위 파일에 쓸 객체. 사람이 적은 메모(_note, _unverified 등)와 sampleOnly는 남기고,
 * 키 순서는 기존 파일을 따른다(머리 칸 → 메모 → versions). 다시 넣어도 바뀐 내용만 diff에 보이게 한다.
 */
export function unitFileObject(u: Unit, prev: Record<string, unknown>): Record<string, unknown> {
  const { versions, _source, ...head } = u;
  const notes: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(prev)) {
    if (k === '_source') {
      if (_source) notes._source = _source;
    } else if (k.startsWith('_')) notes[k] = v;
  }
  if (_source && !('_source' in notes)) notes._source = _source;
  return { ...head, ...notes, versions, ...(prev.sampleOnly !== undefined ? { sampleOnly: prev.sampleOnly } : {}) };
}

function main(argv: string[]) {
  const file = argv.find((a) => !a.startsWith('--'));
  const write = argv.includes('--write');
  if (!file) {
    console.log('쓰는 법: node --experimental-strip-types scripts/curriculum-csv.mts 교육과정.csv [--write]');
    process.exit(1);
  }
  const dir = join(process.cwd(), 'src/data/curriculum');
  const unitDir = join(dir, 'units');
  const catalog = JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8')) as { _note?: string; courses: Course[] };
  const existingUnits = readdirSync(unitDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(unitDir, f), 'utf8')) as Unit);
  const rows = toRows(parseCsv(decode(readFileSync(file))));
  const result = build(rows, { courses: catalog.courses, units: existingUnits });

  for (const w of result.warnings) console.log(`주의: ${w}`);
  console.log(`과목 ${result.courses.length}개(사전 전체), 단위 ${result.units.length}개: ${result.units.map((u) => `${u.id}(판 ${u.versions.length}개)`).join(', ')}`);
  if (!write) {
    console.log('바뀔 내용만 확인했다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  writeFileSync(join(dir, 'catalog.json'), catalogText(catalog._note, result.courses));
  for (const u of result.units) {
    const path = join(unitDir, `${u.id}.json`);
    const prev = existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>) : {};
    writeFileSync(path, `${JSON.stringify(unitFileObject(keepVersionNotes(u, prev as { versions?: Record<string, unknown>[] }), prev), null, 2)}\n`);
  }
  writeFileSync(join(unitDir, 'index.ts'), unitIndexText(readdirSync(unitDir).filter((f) => f.endsWith('.json'))));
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
