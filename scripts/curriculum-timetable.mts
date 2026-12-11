// 학교 시간표의 과목별 개설 학기(CSV)를 교과목 사전(catalog.json)과 대조해 최근 개설 정보(recentOffering)를 넣는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/curriculum-timetable.mts                 # 바뀔 내용만 보여 줌
//   node --experimental-strip-types scripts/curriculum-timetable.mts --write         # 파일에 씀
//   node --experimental-strip-types scripts/curriculum-timetable.mts <과목별_개설학기.csv> --write
// 기본 CSV는 data-sources/school/시간표/과목별_개설학기_2025-2026.csv다. 다음 학기 시간표가 나오면 같은 모양의 CSV를 만들어 다시 돌린다
// (머리글에 "2027-1"처럼 학기 칸을 더하면 된다. 마지막 해가 바뀐다).
//
// 대조하는 과목: units/*.json의 과목표에 있는 과목 가운데 지금 열리는 과목(retired가 아닌 것). 교양 과목(마이크로디그리에만 있는 GEN 과목 등)은
// scripts/liberal-import.mts가 옛 과목 여부를 정하므로 대조하지 않는다(timetableScope).
// - 마지막 해에 정규학기(1·2학기)로 열린 과목: recentOffering을 지운다. 그 해에 열린 학기가 개설 학기(offered)에 없으면 더한다(빼지는 않는다).
// - 마지막 해에 열리지 않았고 그 전에 정규학기로 열린 과목: not-latest-year와 마지막으로 열린 학기
// - 계절학기에만 열린 과목: seasonal-only
// - CSV 어디에도 없는 과목: not-in-timetable
// 개설 학기(offered)는 학교 과목표 값이라 열리지 않았다고 지우지 않는다. 화면과 로드맵 점검은 recentOffering으로 안내만 한다.
// 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게). CSV 읽기와 catalog 쓰기 모양은 scripts/curriculum-csv.mts와 같다.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** 따옴표, 쉼표, 줄바꿈이 든 칸까지 읽는 CSV 해석기(RFC 4180). */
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

export interface RecentOffering {
  status: 'not-latest-year' | 'not-in-timetable' | 'seasonal-only';
  years: { from: number; to: number };
  lastTerm?: string;
}
export interface Course {
  code: string;
  name: string;
  credits: number;
  offered: (1 | 2)[];
  retired?: boolean;
  recentOffering?: RecentOffering;
  [k: string]: unknown;
}

export interface Timetable {
  /** 학기 칸(머리글 순서). 예: 2025-1, 2025-2, 2026-1, 2026-2, 2026-여름, 2026-겨울 */
  terms: string[];
  years: { from: number; to: number };
  /** 과목코드 → 열린 학기 */
  opened: Map<string, Set<string>>;
}

const TERM = /^(\d{4})-(1|2|여름|겨울)$/;
/** 같은 해 안의 순서: 1학기, 여름, 2학기, 겨울 */
const ORDER: Record<string, number> = { '1': 0, 여름: 1, '2': 2, 겨울: 3 };
const termKey = (t: string) => {
  const m = TERM.exec(t)!;
  return Number(m[1]) * 10 + ORDER[m[2]];
};

/** 과목별 개설학기 CSV를 읽는다. 학기 칸에 무엇이든 적혀 있으면(O) 그 학기에 열린 것으로 본다 */
export function readTimetable(text: string): Timetable {
  const [head, ...body] = parseCsv(text);
  if (!head || head[0]?.trim() !== '과목코드') throw new Error('첫 칸 머리글은 "과목코드"여야 한다(data-sources/school/시간표/과목별_개설학기_2025-2026.csv 모양).');
  const termCols = head.map((h, i) => [h.trim(), i] as const).filter(([h]) => TERM.test(h));
  if (termCols.length === 0) throw new Error('학기 칸(예: 2026-1, 2026-여름)이 없다.');
  const years = termCols.map(([h]) => Number(h.slice(0, 4)));
  const opened = new Map<string, Set<string>>();
  for (const cells of body) {
    const code = cells[0]?.trim();
    if (!code) continue;
    const set = opened.get(code) ?? new Set<string>();
    for (const [h, i] of termCols) if ((cells[i] ?? '').trim() !== '') set.add(h);
    opened.set(code, set);
  }
  return { terms: termCols.map(([h]) => h), years: { from: Math.min(...years), to: Math.max(...years) }, opened };
}

/** 한 과목의 최근 개설 정보. 마지막 해에 정규학기로 열렸으면 null */
export function recentOfferingOf(tt: Timetable, code: string): { recent: RecentOffering | null; latestSemesters: (1 | 2)[] } {
  const set = tt.opened.get(code) ?? new Set<string>();
  const latestSemesters = ([1, 2] as const).filter((s) => set.has(`${tt.years.to}-${s}`));
  if (latestSemesters.length > 0) return { recent: null, latestSemesters: [...latestSemesters] };
  const sorted = [...set].sort((a, b) => termKey(a) - termKey(b));
  const regular = sorted.filter((t) => /-(1|2)$/.test(t));
  const years = tt.years;
  if (regular.length > 0) return { recent: { status: 'not-latest-year', years, lastTerm: regular[regular.length - 1] }, latestSemesters: [] };
  if (sorted.length > 0) return { recent: { status: 'seasonal-only', years, lastTerm: sorted[sorted.length - 1] }, latestSemesters: [] };
  return { recent: { status: 'not-in-timetable', years }, latestSemesters: [] };
}

export interface OfferingResult {
  courses: Course[];
  summary: { checked: number; same: number; semestersAdded: string[]; 'not-latest-year': number; 'not-in-timetable': number; 'seasonal-only': number };
  warnings: string[];
}

/** 과목 사전에 최근 개설 정보를 넣는다. scope는 대조할 과목(과목표에 있는 과목코드) */
export function applyTimetable(courses: Course[], tt: Timetable, scope: ReadonlySet<string>): OfferingResult {
  const summary: OfferingResult['summary'] = { checked: 0, same: 0, semestersAdded: [], 'not-latest-year': 0, 'not-in-timetable': 0, 'seasonal-only': 0 };
  const warnings: string[] = [];
  const out = courses.map((c) => {
    const { recentOffering: _old, ...rest } = c;
    void _old;
    if (!scope.has(c.code) || c.retired) return rest as Course;
    summary.checked++;
    const { recent, latestSemesters } = recentOfferingOf(tt, c.code);
    if (!recent) {
      const missing = latestSemesters.filter((s) => !c.offered.includes(s));
      if (missing.length === 0) {
        summary.same++;
        return rest as Course;
      }
      const offered = [...new Set([...c.offered, ...missing])].sort() as (1 | 2)[];
      summary.semestersAdded.push(c.code);
      warnings.push(`${c.code} ${c.name}: ${tt.years.to}년 ${missing.join('·')}학기에도 열려 개설 학기를 ${c.offered.join('·')} → ${offered.join('·')}로 바꾼다.`);
      return { ...rest, offered } as Course;
    }
    summary[recent.status]++;
    return { ...rest, recentOffering: recent } as Course;
  });
  return { courses: out, summary, warnings };
}

/** catalog.json을 한 과목 한 줄로(기존 파일과 같은 모양) 쓴다. scripts/curriculum-csv.mts의 catalogText와 같다 */
export function catalogText(note: string | undefined, courses: Course[]): string {
  const lines = courses.map((c) => `    ${JSON.stringify(c).replace(/":/g, '": ').replace(/,"/g, ', "').replace(/,(\d)/g, ', $1').replace(/^\{/, '{ ').replace(/\}$/, ' }')}`);
  return `{\n${note ? `  "_note": ${JSON.stringify(note)},\n` : ''}  "courses": [\n${lines.join(',\n')}\n  ]\n}\n`;
}

/** units 폴더의 과목표에 나오는 과목코드(모든 학번 판). md가 false면 마이크로디그리는 뺀다 */
export function unitCourseCodes(unitDir: string, md = true): Set<string> {
  return new Set(
    readdirSync(unitDir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(readFileSync(join(unitDir, f), 'utf8')) as { kind: string; versions: { courses: { code: string }[] }[] })
      .filter((u) => md || u.kind !== 'md')
      .flatMap((u) => u.versions.flatMap((v) => v.courses.map((c) => c.code))),
  );
}

/** scripts/liberal-import.mts가 넣는 교양 과목의 원자료(첫 칸이 과목코드) */
export const LIBERAL_SOURCES = ['data-sources/school/교양/교양과목_2016-2026_이력.csv', 'data-sources/school/교육과정표/교양교과목_영역포함_2026-11-27.csv'];

/**
 * 대조할 과목: 과목표(units)에 있는 과목. 다만 교양 과목(liberal-import가 넣는 과목)은 그 도구가 옛 과목 여부를 정하므로 뺀다.
 * 트랙기초처럼 전공 과목표(마이크로디그리 말고)에도 있는 교양 이력 과목은 전공 과목이라 대조한다(liberal-import도 전공 값을 남긴다).
 */
export function timetableScope(root: string): Set<string> {
  const unitDir = join(root, 'src/data/curriculum/units');
  const majors = unitCourseCodes(unitDir, false);
  const liberal = new Set(LIBERAL_SOURCES.flatMap((p) => parseCsv(readFileSync(join(root, p), 'utf8')).slice(1).map((r) => r[0].trim())));
  return new Set([...unitCourseCodes(unitDir)].filter((c) => majors.has(c) || !liberal.has(c)));
}

export const DEFAULT_CSV = 'data-sources/school/시간표/과목별_개설학기_2025-2026.csv';

function main(argv: string[]) {
  const file = argv.find((a) => !a.startsWith('--')) ?? DEFAULT_CSV;
  const write = argv.includes('--write');
  const root = process.cwd();
  const dir = join(root, 'src/data/curriculum');
  const catalog = JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8')) as { _note?: string; courses: Course[] };
  const tt = readTimetable(readFileSync(join(root, file), 'utf8'));
  const result = applyTimetable(catalog.courses, tt, timetableScope(root));
  for (const w of result.warnings) console.log(`주의: ${w}`);
  const s = result.summary;
  console.log(`시간표 ${tt.terms.join(', ')}(과목 ${tt.opened.size}개)와 과목표의 과목 ${s.checked}개를 대조했다.`);
  console.log(`${tt.years.to}년 시간표와 같음 ${s.same}, 개설 학기를 더함 ${s.semestersAdded.length}, ${tt.years.to}년 미개설 ${s['not-latest-year']}, ${tt.years.from}~${tt.years.to} 시간표에 없음 ${s['not-in-timetable']}, 계절학기만 ${s['seasonal-only']}`);
  if (!write) {
    console.log('바뀔 내용만 확인했다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  writeFileSync(join(dir, 'catalog.json'), catalogText(catalog._note, result.courses));
  console.log('썼다: src/data/curriculum/catalog.json. 이제 npm test로 확인한다.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
