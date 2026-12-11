// 비교과 프로그램의 회차 수·운영 기간·핵심역량 지수를 src/data/extracurricular/sessions.json으로 만드는 도구(I-3 비교과 포인트 최적 조합의 시간 비용).
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/extracurricular/import-sessions.mts [<실제역량_매칭.csv>] [<hsportal_all.json>]          # 요약만 보여 줌
//   node --experimental-strip-types scripts/extracurricular/import-sessions.mts ... --write                                         # 파일에 씀
// 기본 입력:
//   data-sources/school/비교과프로그램/연간목록_실제역량_매칭_2026-11-27.csv (연간 목록 줄 ↔ 스마트자기관리시스템 번호)
//   data-sources/school/비교과프로그램/원자료/hdh_hsportal_all_2025-02_2026-11.json (스마트자기관리시스템 프로그램 상세: sessions, operate)
// 규칙:
// - 매칭 CSV의 운영부서·프로그램명으로 programs.json의 id를 찾는다(import-annual.mts의 idOf, 같은 이름이 또 있으면 -2, -3 순서).
// - 스마트자기관리시스템번호(빈칸으로 여러 개)마다 상세 자료의 회차 수(sessions)와 운영 기간(operate)을 붙인다.
// - 프로그램의 대표 회차 수는 운영 기간이 가장 늦게 시작한 운영분의 값이다(같으면 번호가 큰 것). 자료에 없으면 넣지 않는다(화면은 1회로 보고 "회차 정보 없음").
// - 핵심역량 지수(%)는 매칭 CSV의 여섯 칸 그대로다. 합이 0이면 넣지 않는다.
// 같은 입력이면 같은 파일이 나온다. 이 파일은 src의 소스 파일을 가져오지 않는다.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
// @ts-expect-error -- node --experimental-strip-types로 돌리려면 확장자를 적어야 한다(tsc는 .mts 확장자 가져오기를 막는다)
import { decode, idOf, parseCsv } from './import-annual.mts';

const DEFAULT_MATCH = 'data-sources/school/비교과프로그램/연간목록_실제역량_매칭_2026-11-27.csv';
const DEFAULT_PORTAL = 'data-sources/school/비교과프로그램/원자료/hdh_hsportal_all_2025-02_2026-11.json';
const PROGRAMS_FILE = 'src/data/extracurricular/programs.json';
const OUT_FILE = 'src/data/extracurricular/sessions.json';

/** 매칭 CSV의 역량 칸 → 역량 id(programs.json competencies 순서) */
export const WEIGHT_COLUMNS: [string, string][] = [
  ['창의력(%)', 'creativity'],
  ['융합능력(%)', 'convergence'],
  ['자기관리능력(%)', 'self-management'],
  ['대인관계능력(%)', 'interpersonal'],
  ['글로벌 소통능력(%)', 'global-communication'],
  ['글로벌 시민의식(%)', 'global-citizenship'],
];

export interface Run {
  /** 스마트자기관리시스템 프로그램 번호 */
  no: string;
  sessions: number;
  operate: { from: string; to: string } | null;
}

export interface SessionItem {
  /** 대표 회차 수(가장 늦게 시작한 운영분). 상세 자료에 없으면 없음 */
  sessions?: number;
  runs: Run[];
  /** 핵심역량 지수(%) */
  weights?: Record<string, number>;
}

/** "2025.01.13(Mon) ~ 2025.01.16(Thu)" → { from, to }. 모르는 모양이면 null */
export function operateOf(text: string): { from: string; to: string } | null {
  const m = /(\d{4})\.(\d{2})\.(\d{2})[^~]*~\s*(\d{4})\.(\d{2})\.(\d{2})/.exec(text ?? '');
  if (!m) return null;
  return { from: `${m[1]}-${m[2]}-${m[3]}`, to: `${m[4]}-${m[5]}-${m[6]}` };
}

export interface PortalFile {
  cols: string[];
  rows: (string | number)[][];
}

export function portalRuns(portal: PortalFile): Map<string, Run> {
  const col = (name: string) => {
    const i = portal.cols.indexOf(name);
    if (i < 0) throw new Error(`상세 자료에 "${name}" 칸이 없다`);
    return i;
  };
  const [ID, OPERATE, SESSIONS] = [col('id'), col('operate'), col('sessions')];
  const out = new Map<string, Run>();
  for (const r of portal.rows) {
    const no = String(r[ID]);
    const sessions = Number(r[SESSIONS]);
    if (!Number.isInteger(sessions) || sessions < 1) continue;
    out.set(no, { no, sessions, operate: operateOf(String(r[OPERATE] ?? '')) });
  }
  return out;
}

/** 대표 운영분: 운영 시작이 가장 늦은 것, 같으면 번호가 큰 것 */
export function latestRun(runs: Run[]): Run {
  return [...runs].sort((a, b) => (b.operate?.from ?? '').localeCompare(a.operate?.from ?? '') || Number(b.no) - Number(a.no))[0];
}

export function buildSessions(match: Record<string, string>[], portal: PortalFile, programIds: Set<string>): { items: Record<string, SessionItem>; warnings: string[] } {
  const runs = portalRuns(portal);
  const warnings: string[] = [];
  const seen = new Map<string, number>();
  const items: Record<string, SessionItem> = {};
  for (const m of match) {
    const base = idOf(m['운영부서'], m['프로그램명']);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const id = n === 1 ? base : `${base}-${n}`;
    if (!programIds.has(id)) {
      warnings.push(`programs.json에 없는 줄: ${m['운영부서']} ${m['프로그램명']}`);
      continue;
    }
    const nos = (m['스마트자기관리시스템번호'] ?? '').split(/\s+/).filter((x) => /^\d+$/.test(x));
    const found = nos.flatMap((no) => (runs.has(no) ? [runs.get(no)!] : []));
    const weights = Object.fromEntries(WEIGHT_COLUMNS.map(([c, k]) => [k, Number(m[c] ?? 0) || 0]).filter(([, v]) => (v as number) > 0));
    const hasWeights = Object.keys(weights).length > 0;
    if (found.length === 0 && !hasWeights) continue;
    const sorted = [...found].sort((a, b) => Number(a.no) - Number(b.no));
    items[id] = {
      ...(found.length > 0 ? { sessions: latestRun(found).sessions } : {}),
      runs: sorted,
      ...(hasWeights ? { weights } : {}),
    };
  }
  return { items: Object.fromEntries(Object.entries(items).sort(([a], [b]) => a.localeCompare(b))), warnings };
}

function toRecords(table: string[][]): Record<string, string>[] {
  const [head, ...body] = table;
  const header = (head ?? []).map((h) => h.trim());
  for (const need of ['운영부서', '프로그램명', '스마트자기관리시스템번호']) if (!header.includes(need)) throw new Error(`매칭 CSV에 "${need}" 칸이 없다`);
  return body.map((cells) => Object.fromEntries(header.map((h, i) => [h, (cells[i] ?? '').trim()])));
}

function main(argv: string[]) {
  const write = argv.includes('--write');
  const files = argv.filter((a) => !a.startsWith('--'));
  const matchFile = files[0] ?? DEFAULT_MATCH;
  const portalFile = files[1] ?? DEFAULT_PORTAL;
  const match = toRecords(parseCsv(decode(readFileSync(matchFile))));
  const portal = JSON.parse(readFileSync(portalFile, 'utf8')) as PortalFile & { source?: string; collected?: string };
  const programs = JSON.parse(readFileSync(PROGRAMS_FILE, 'utf8')) as { programs: { id: string }[] };
  const { items, warnings } = buildSessions(match, portal, new Set(programs.programs.map((p) => p.id)));
  const withSessions = Object.values(items).filter((i) => i.sessions !== undefined).length;
  console.log(`프로그램 ${programs.programs.length}개 가운데 회차 수 ${withSessions}개, 역량 지수 ${Object.values(items).filter((i) => i.weights).length}개`);
  for (const w of warnings) console.log('주의:', w);
  const out = {
    _note:
      'scripts/extracurricular/import-sessions.mts로 만든다(손으로 고치지 않음). sessions는 스마트자기관리시스템 상세 페이지의 회차 수(가장 늦게 시작한 운영분), runs는 운영분마다의 회차 수와 운영 기간, weights는 핵심역량 지수(%). 회차 수가 없는 프로그램은 화면에서 1회로 보고 "회차 정보 없음"으로 보인다.',
    _source: `연간목록_실제역량_매칭(${matchFile}) + 스마트자기관리시스템 프로그램 상세(${portal.source ?? portalFile}, ${portal.collected?.slice(0, 10) ?? ''} 수집)`,
    asOf: portal.collected?.slice(0, 10) ?? '',
    items,
  };
  if (!write) {
    console.log('요약만 보였다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  writeFileSync(OUT_FILE, `${JSON.stringify(out, null, 1)}\n`);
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
