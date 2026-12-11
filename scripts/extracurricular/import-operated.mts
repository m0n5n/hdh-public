// 스마트자기관리시스템에서 실제로 운영된 비교과 프로그램(2025·2026학년도)을 src/data/extracurricular/operated.json으로 만드는 도구(K-2 운영 기록).
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/extracurricular/import-operated.mts [<hsportal_all.json>] [<실제역량_매칭.csv>]          # 요약만 보여 줌
//   node --experimental-strip-types scripts/extracurricular/import-operated.mts ... --write                                         # 파일에 씀
// 기본 입력:
//   data-sources/school/비교과프로그램/원자료/hdh_hsportal_all_2025-02_2026-11.json (스마트자기관리시스템 전체 목록 1,110개의 상세)
//   data-sources/school/비교과프로그램/연간목록_실제역량_매칭_2026-11-27.csv (연간 목록 줄 ↔ 스마트자기관리시스템 번호, C-2)
// 규칙(docs/extracurricular-import.md "운영 기록"):
// - 학년도: 제목에 2026·26-·'26이 있으면 2026, 2025·25-·'25면 2025, 없으면 운영 시작일(없으면 신청 시작일)이 3월~다음 해 2월인 학년도.
//   C-2(스마트자기관리시스템_2025-2026_전체_역량_2026-11-27.csv)와 같은 규칙이고, 2025·2026학년도만 넣는다.
// - 학기: 제목의 "1학기"·"-1"·"_1"·하계·여름이면 1, "2학기"·"-2"·"_2"·동계·겨울이면 2. 없으면 운영 시작일의 달력 학기(3~8월 1학기, 9~2월 2학기).
//   그 달력 학기의 해가 학년도보다 앞이면 1학기(학기 시작 전 운영), 뒤면 2학기로 본다.
// - 연간 목록과 같은 프로그램: 매칭 CSV의 스마트자기관리시스템번호에 이 번호가 있으면 그 줄의 programs.json id(import-annual.mts의 idOf)를 programIds에 넣는다.
//   운영 기록은 연간 목록과 따로 두고(추천·계획에 넣지 않음) id만 잇기 때문에 프로그램이 두 번 생기지 않는다.
// - 포인트: 숫자 하나면 points. "10/30"처럼 회차·조건마다 다르면 points는 null이고 pointsOptions에 적힌 값들. 빈칸이면 둘 다 없다(기록할 수 없음).
// - 역량: 핵심역량 지수(c1~c6)가 0보다 큰 역량. 지수는 weights에 그대로 둔다(포인트와 단위가 다를 수 있어 역량별 포인트로 쓰지 않는다).
// - 상시·반복(recurring): 설문조사(K-NSSE, 교수-학습과정), 진단검사, 폭력예방·생명존중·장애인식개선·미디어중독 예방교육, 간부봉사, 동아리 박람회 가운데
//   이름에서 연도·학기·대상(재학생·대학생·학부생)을 뗀 핵심 이름이 2025·2026학년도 모두에 운영된 것만 true(운영 기록에서 확인한 것만).
// 같은 입력이면 같은 파일이 나온다. 이 파일은 src의 소스 파일을 가져오지 않는다.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
// @ts-expect-error -- node --experimental-strip-types로 돌리려면 확장자를 적어야 한다(tsc는 .mts 확장자 가져오기를 막는다)
import { decode, gradesFromSystem, idOf, parseCsv, typeOf } from './import-annual.mts';

const DEFAULT_PORTAL = 'data-sources/school/비교과프로그램/원자료/hdh_hsportal_all_2025-02_2026-11.json';
const DEFAULT_MATCH = 'data-sources/school/비교과프로그램/연간목록_실제역량_매칭_2026-11-27.csv';
const PROGRAMS_FILE = 'src/data/extracurricular/programs.json';
const OUT_FILE = 'src/data/extracurricular/operated.json';
const DETAIL_URL = 'https://hsportal.hansung.ac.kr/ko/program/all/view/';

/** 연간 목록(programs.json)의 학년도. 이 해 운영 기록을 기록하면 이어진 연간 목록 프로그램도 마친 것으로 본다 */
export const ANNUAL_YEAR = 2026;
/** 넣는 학년도 */
export const YEARS = [2025, 2026] as const;
/** 핵심역량 지수 칸 c1~c6 → 역량 id(programs.json competencies 순서) */
export const COMPETENCY_ORDER = ['creativity', 'convergence', 'self-management', 'interpersonal', 'global-communication', 'global-citizenship'];
/** 앱의 비교과 유형 7가지(lib/extracurricular/schema.ts PROGRAM_TYPES) */
const PROGRAM_TYPES = ['봉사', '공모전ㆍ대회', '특강ㆍ워크숍', '소모임ㆍ멘토링', '어학ㆍ자격', '상담ㆍ검사', '현장체험활동'];

export interface PortalFile {
  source?: string;
  collected?: string;
  cols: string[];
  rows: (string | number)[][];
}

export interface Period {
  from: string;
  to: string;
}

export interface Operated {
  id: string;
  no: string;
  year: number;
  semester: 1 | 2;
  name: string;
  department: string;
  /** 스마트자기관리시스템 분류 그대로(예: "진로·취업지원 현장체험활동") */
  category: string;
  /** 분류 앞쪽(학습역량강화 등) */
  area?: string;
  /** 분류 뒤쪽을 앱 유형으로(7가지 가운데 하나일 때만) */
  type?: string;
  points: number | null;
  pointsOptions?: number[];
  certified: boolean;
  target: string;
  grades: string;
  gradeRange?: { from: number; to: number };
  sessions: number;
  competencies: string[];
  weights?: Record<string, number>;
  applyPeriod?: Period;
  runPeriod?: Period;
  programIds: string[];
  recurring?: true;
  international?: true;
}

const dates = (text: string): string[] => [...String(text ?? '').matchAll(/(\d{4})\.(\d{2})\.(\d{2})/g)].map((m) => `${m[1]}-${m[2]}-${m[3]}`);
/** "2025.01.13(Mon) ~ 2025.01.16(Thu)", "2026.09.17(Thu) 13:00" → { from, to }. 날짜가 없으면 없음 */
export function periodOf(text: string): Period | undefined {
  const d = dates(text);
  return d.length > 0 ? { from: d[0], to: d.at(-1)! } : undefined;
}

/** 날짜 → 달력 학기(3~8월 1학기, 9~2월 2학기. 1·2월은 앞 해 2학기) */
export function calendarTermOf(date: string): { year: number; semester: 1 | 2 } {
  const [y, m] = date.split('-').map(Number);
  if (m >= 3 && m <= 8) return { year: y, semester: 1 };
  return m >= 9 ? { year: y, semester: 2 } : { year: y - 1, semester: 2 };
}

/** 학년도: 제목의 연도가 먼저, 없으면 날짜(3월~다음 해 2월). C-2 final2.py와 같은 규칙 */
export function academicYearOf(title: string, start: string | undefined): number | null {
  if (/2026|(^|\D)26\s*[-년학]|['’]26/.test(title)) return 2026;
  if (/2025|(^|\D)25\s*[-년학]|['’]25/.test(title)) return 2025;
  return start ? calendarTermOf(start).year : null;
}

/** 학기: 제목에 적힌 학기·방학, 없으면 운영 시작일의 달력 학기 */
export function semesterOf(title: string, start: string | undefined, year: number): 1 | 2 {
  const t = title.normalize('NFC');
  const explicit = /(?:^|[^\d])(?:20)?2[56]\s*[-_]\s*([12])(?!\d)|([12])\s*학기/.exec(t);
  if (explicit) return Number(explicit[1] ?? explicit[2]) as 1 | 2;
  if (/하계|여름/.test(t)) return 1;
  if (/동계|겨울/.test(t)) return 2;
  if (!start) return 1;
  const c = calendarTermOf(start);
  if (c.year < year) return 1;
  if (c.year > year) return 2;
  return c.semester;
}

/** "10" → { points: 10 }, "10/30" → { points: null, pointsOptions: [10, 30] }, "" → { points: null } */
export function pointsOf(text: string): { points: number | null; pointsOptions?: number[] } {
  const s = String(text ?? '').replace(/\s/g, '');
  if (/^\d+$/.test(s)) return { points: Number(s) };
  if (/^\d+(\/\d+)+$/.test(s)) return { points: null, pointsOptions: [...new Set(s.split('/').map(Number))].sort((a, b) => a - b) };
  if (s === '') return { points: null };
  throw new Error(`모르는 포인트 표기: "${text}"`);
}

/** 상시·반복으로 볼 활동(작업 지시의 목록). 이 가운데 두 학년도에 모두 운영된 것만 recurring */
export const RECURRING_PATTERNS: RegExp[] = [
  /K-?NSSE/i,
  /교수\s*-?\s*학습\s*과정.*설문/,
  /진단\s*(검사|평가)|K-?CESA|자가진단|MLST/i,
  /폭력\s*예방/,
  /생명\s*존중/,
  /장애\s*인식\s*개선/,
  /미디어\s*중독/,
  /간부\s*봉사/,
  /동아리.*박람회/,
];

/** 상시·반복 활동의 핵심 이름: 말머리·연도·학기·대상(재학생·대학생·학부생)·기호를 뗀다. 동아리(&학습) 박람회는 하나로 */
export function recurringKey(name: string): string | null {
  const n = name.normalize('NFC');
  if (!RECURRING_PATTERNS.some((re) => re.test(n))) return null;
  if (/동아리.*박람회/.test(n)) return '동아리박람회';
  return n
    .replace(/\[[^\]]*\]/g, '')
    .replace(/['’]?(20)?2[56]\s*(학년도|년도|년)?\s*([-_]\s*[12])?\s*(학기)?/g, '')
    .replace(/[12]\s*학기|[12]차/g, '')
    .replace(/재학생|대학생|학부생/g, '')
    .replace(/[^0-9A-Za-z가-힣]/g, '')
    .toLowerCase();
}

function toRecords(table: string[][]): Record<string, string>[] {
  const [head, ...body] = table;
  const header = (head ?? []).map((h) => h.trim());
  for (const need of ['운영부서', '프로그램명', '스마트자기관리시스템번호']) if (!header.includes(need)) throw new Error(`매칭 CSV에 "${need}" 칸이 없다`);
  return body.map((cells) => Object.fromEntries(header.map((h, i) => [h, (cells[i] ?? '').trim()])));
}

/** 매칭 CSV → 스마트자기관리시스템 번호별 연간 목록 id(매칭 CSV 순서, import-sessions.mts와 같은 -2, -3 규칙) */
export function annualLinks(match: Record<string, string>[], programIds: Set<string>): { links: Map<string, string[]>; warnings: string[] } {
  const seen = new Map<string, number>();
  const links = new Map<string, string[]>();
  const warnings: string[] = [];
  for (const m of match) {
    const base = idOf(m['운영부서'], m['프로그램명']);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const id = n === 1 ? base : `${base}-${n}`;
    const nos = (m['스마트자기관리시스템번호'] ?? '').split(/\s+/).filter((x) => /^\d+$/.test(x));
    if (nos.length === 0) continue;
    if (!programIds.has(id)) {
      warnings.push(`programs.json에 없는 줄: ${m['운영부서']} ${m['프로그램명']}`);
      continue;
    }
    for (const no of nos) links.set(no, [...new Set([...(links.get(no) ?? []), id])]);
  }
  return { links, warnings };
}

export interface BuildOperatedResult {
  items: Operated[];
  /** 2025·2026학년도가 아니어서 뺀 줄 수 */
  skipped: number;
  /** 연간 목록과 이은 운영 기록 수 */
  linked: number;
  warnings: string[];
}

export function buildOperated(portal: PortalFile, match: Record<string, string>[], programIds: Set<string>): BuildOperatedResult {
  const col = (name: string) => {
    const i = portal.cols.indexOf(name);
    if (i < 0) throw new Error(`상세 자료에 "${name}" 칸이 없다`);
    return i;
  };
  const C = Object.fromEntries(
    ['id', 'title', 'sub', 'dept', 'category', 'target', 'grade', 'pts', 'certified', 'apply', 'operate', 'sessions', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'].map((k) => [k, col(k)]),
  ) as Record<string, number>;
  const { links, warnings } = annualLinks(match, programIds);
  const items: Operated[] = [];
  let skipped = 0;
  const seenNo = new Set<string>();
  for (const r of portal.rows) {
    const get = (k: string) => String(r[C[k]] ?? '').normalize('NFC').trim();
    const no = get('id');
    if (seenNo.has(no)) throw new Error(`상세 자료에 번호가 겹친다(${no})`);
    seenNo.add(no);
    const title = get('title');
    const runPeriod = periodOf(get('operate'));
    const applyPeriod = periodOf(get('apply'));
    const start = runPeriod?.from ?? applyPeriod?.from;
    const year = academicYearOf(title, start);
    if (year === null || !(YEARS as readonly number[]).includes(year)) {
      skipped++;
      continue;
    }
    const category = get('category');
    const [area, ...rest] = category.split(/\s+/);
    const type = typeOf(rest.join(' '));
    const weightsList = COMPETENCY_ORDER.map((id, i) => [id, Number(r[C[`c${i + 1}`]] ?? 0) || 0] as const).filter(([, v]) => v > 0);
    const gradeText = get('grade');
    const gradeRange = gradesFromSystem(gradeText);
    const target = get('target');
    const programIdsOf = links.get(no) ?? [];
    const pts = pointsOf(get('pts'));
    items.push({
      id: `op-${no}`,
      no,
      year,
      semester: semesterOf(title, start, year),
      name: title,
      department: get('sub') || get('dept'),
      category,
      ...(rest.length > 0 && area ? { area } : {}),
      ...(PROGRAM_TYPES.includes(type) ? { type } : {}),
      points: pts.points,
      ...(pts.pointsOptions ? { pointsOptions: pts.pointsOptions } : {}),
      certified: Number(r[C.certified]) === 1,
      target,
      grades: gradeText,
      ...(gradeRange ? { gradeRange } : {}),
      sessions: Number(r[C.sessions]) || 1,
      competencies: weightsList.map(([id]) => id),
      ...(weightsList.length > 0 ? { weights: Object.fromEntries(weightsList) } : {}),
      ...(applyPeriod ? { applyPeriod } : {}),
      ...(runPeriod ? { runPeriod } : {}),
      programIds: programIdsOf,
      ...(/유학생/.test(title) || /외국인\s*유학생/.test(target) ? { international: true as const } : {}),
    });
  }
  // 상시·반복: 핵심 이름이 두 학년도 모두에 있으면
  const yearsByKey = new Map<string, Set<number>>();
  for (const it of items) {
    const k = recurringKey(it.name);
    if (k) yearsByKey.set(k, new Set([...(yearsByKey.get(k) ?? []), it.year]));
  }
  for (const it of items) {
    const k = recurringKey(it.name);
    if (k && YEARS.every((y) => yearsByKey.get(k)!.has(y))) it.recurring = true;
  }
  items.sort((a, b) => Number(a.no) - Number(b.no));
  return { items, skipped, linked: items.filter((i) => i.programIds.length > 0).length, warnings };
}

/** 한 운영 기록을 한 줄로(검토할 때 줄 단위로 비교하기 쉽게) */
export function operatedText(file: { items: Operated[] } & Record<string, unknown>): string {
  const { items, ...head } = file;
  const headText = JSON.stringify(head, null, 2).replace(/\n}$/, '');
  return `${headText},\n  "items": [\n${items.map((i) => `    ${JSON.stringify(i)}`).join(',\n')}\n  ]\n}\n`;
}

export function operatedFile(portal: PortalFile, result: BuildOperatedResult, sources: { portal: string; match: string }) {
  return {
    _note:
      'scripts/extracurricular/import-operated.mts로 만든다(손으로 고치지 않음). 스마트자기관리시스템에서 실제로 운영된 2025·2026학년도 프로그램(운영 기록, kind: operated). 연간 목록(programs.json)과 같은 프로그램은 programIds로 잇고 따로 프로그램을 만들지 않는다. 추천·자동 계획에는 넣지 않고 "내가 한 활동 기록하기"와 "지난 운영 기록"에서만 쓴다.',
    _source: `스마트자기관리시스템 프로그램 상세(${portal.source ?? sources.portal}, ${portal.collected?.slice(0, 10) ?? ''} 수집) + 연간목록_실제역량_매칭(${sources.match})`,
    _unverified:
      'semester: 제목에 학기가 없으면 운영 시작일로 HDH가 정했다(3~8월 1학기, 9~2월 2학기). recurring: 같은 이름 활동이 2025·2026학년도 모두에 운영된 것을 보고 HDH가 단 표시이고, 해마다 포인트를 다시 주는지는 운영부서 확인 필요. programIds: 매칭 CSV의 "비슷한 이름" 맞춤도 그대로 잇는다.',
    kind: 'operated',
    annualYear: ANNUAL_YEAR,
    asOf: portal.collected?.slice(0, 10) ?? '',
    // 상세 주소는 detailUrl + no
    detailUrl: DETAIL_URL,
    years: [...YEARS],
    items: result.items,
  };
}

function main(argv: string[]) {
  const write = argv.includes('--write');
  const files = argv.filter((a) => !a.startsWith('--'));
  const portalPath = files[0] ?? DEFAULT_PORTAL;
  const matchPath = files[1] ?? DEFAULT_MATCH;
  const portal = JSON.parse(readFileSync(portalPath, 'utf8')) as PortalFile;
  const match = toRecords(parseCsv(decode(readFileSync(matchPath))));
  const programs = JSON.parse(readFileSync(PROGRAMS_FILE, 'utf8')) as { programs: { id: string }[] };
  const result = buildOperated(portal, match, new Set(programs.programs.map((p) => p.id)));
  const byYear = YEARS.map((y) => `${y}학년도 ${result.items.filter((i) => i.year === y).length}개`).join(', ');
  console.log(`상세 ${portal.rows.length}개 가운데 운영 기록 ${result.items.length}개(${byYear}), 학년도 밖 ${result.skipped}개`);
  console.log(`연간 목록과 이은 운영 기록 ${result.linked}개, 연간 목록 프로그램 ${new Set(result.items.flatMap((i) => i.programIds)).size}개`);
  console.log(`포인트 하나 ${result.items.filter((i) => i.points !== null).length}개, 여러 값 ${result.items.filter((i) => i.pointsOptions).length}개, 없음 ${result.items.filter((i) => i.points === null && !i.pointsOptions).length}개`);
  console.log(`상시·반복 ${result.items.filter((i) => i.recurring).length}개: ${result.items.filter((i) => i.recurring).map((i) => i.name).join(' / ')}`);
  for (const w of result.warnings) console.log('주의:', w);
  if (!write) {
    console.log('요약만 보였다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  writeFileSync(OUT_FILE, operatedText(operatedFile(portal, result, { portal: portalPath, match: matchPath })));
  console.log(`썼다: ${OUT_FILE}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
