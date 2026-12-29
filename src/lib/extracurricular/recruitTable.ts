// 스마트자기관리시스템 모집 목록(CSV · 복사한 표)을 읽는 규칙. 변환 명령(scripts/extracurricular/import-annual.mts)과 운영 대시보드의 자료 관리가 같이 쓴다.
// 다른 소스 파일을 가져오지 않는다(Node가 바로 실행하는 변환 명령에서도 쓴다).
export interface Period { from: string; to: string }

export const RECRUIT_HEADERS = ['프로그램번호', '프로그램명', '운영부서', '비교과포인트', '신청단위', '신청기간', '운영기간', '핵심역량', '분류', '인재인증', '상세주소'];

/** 학교 표의 가운뎃점(· U+00B7, ‧ U+2027)을 앱의 유형 표기(ㆍ U+318D)로 */
export function typeOf(middle: string): string {
  return middle.normalize('NFC').replace(/[·‧・]/g, 'ㆍ').trim();
}

/** 포인트 표기 → 점수. 범위(10~50)면 낮은 값을 쓰고 원문을 남긴다 */
export function pointsOf(text: string): { points: number; pointsNote?: string } {
  const s = text.replace(/\s/g, '');
  const m = /^(\d+)(?:[~\-–](\d+))?$/.exec(s);
  if (!m) throw new Error(`모르는 포인트 표기예요: "${text}"`);
  const lo = Number(m[1]);
  if (m[2] === undefined) return { points: lo };
  return { points: Math.min(lo, Number(m[2])), pointsNote: `${m[1]}~${m[2]}` };
}

/** 핵심역량 이름 → id(programs.json competencies와 같은 순서) */
export const COMPETENCY_IDS: [string, string][] = [
  ['창의력', 'creativity'],
  ['융합능력', 'convergence'],
  ['자기관리능력', 'self-management'],
  ['대인관계능력', 'interpersonal'],
  ['글로벌소통능력', 'global-communication'],
  ['글로벌시민의식', 'global-citizenship'],
];
const ORDER = COMPETENCY_IDS.map(([, id]) => id);
export const bySchoolOrder = (ids: Iterable<string>) => [...new Set(ids)].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));

/** 모집 목록의 "융합능력·자기관리능력" → ['convergence', 'self-management'] */
export function competenciesFromText(text: string): string[] {
  const ids = text.split(/[·‧,ㆍ]/).map((t) => {
    const n = t.replace(/\s/g, '');
    const hit = COMPETENCY_IDS.find(([name]) => name === n);
    if (!hit) throw new Error(`모르는 핵심역량이에요: "${t}"`);
    return hit[1];
  });
  return bySchoolOrder(ids);
}

/** "2026.10.02(Fri) ~ 2026.11.27(Fri)", "2026.11.27(Fri) 15:00 ~ 17:00" → { from, to } */
export function periodOf(text: string): Period {
  const dates = [...text.matchAll(/(\d{4})\.(\d{2})\.(\d{2})/g)].map((m) => `${m[1]}-${m[2]}-${m[3]}`);
  if (dates.length === 0) throw new Error(`기간을 읽지 못했어요: "${text}"`);
  return { from: dates[0], to: dates.at(-1)! };
}

/** 이름 맞추기: 앞의 [말머리], 연도·학기(2026학년도 2학기, 26-2, 2027-동계 등), 띄어쓰기·기호를 뗀다 */
export function nameKey(name: string): string {
  return name
    .normalize('NFC')
    .replace(/^\s*(\[[^\]]*\]\s*)+/, '')
    .replace(/^(20)?2\d(학년도|년도|년)?\s*(-\s*)?((\d)\s*(학기)?|동계|하계|여름|겨울)?(\s*(\d)학기)?(\s*(동계|하계|여름|겨울))?/, '')
    .replace(/[^0-9A-Za-z가-힣]/g, '')
    .toLowerCase();
}

/** 방학 이름(동계·하계·여름·겨울)이 있으면 그 방학, 없으면 학기 */
const seasonOf = (text: string) => (/동계|겨울/.test(text) ? 'winter' : /하계|여름/.test(text) ? 'summer' : 'term');
const labelSeason = (label: string) => (/^동계/.test(label) ? 'winter' : /^하계방학/.test(label) ? 'summer' : /방학/.test(label) ? 'vacation' : 'term');

/** 모집 프로그램과 이름이 같은 연간 프로그램. 여럿이면 방학·학기가 맞는 것, 그래도 여럿이면 파일 순서 첫째 */
export function matchRecruit(name: string, candidates: { name: string; semesterLabel: string; id: string }[]): string | null {
  const key = nameKey(name);
  const hits = candidates.filter((c) => nameKey(c.name) === key);
  if (hits.length <= 1) return hits[0]?.id ?? null;
  const season = seasonOf(name);
  const same = hits.filter((h) => {
    const s = labelSeason(h.semesterLabel);
    return seasonOf(h.name) === season && (s === season || s === 'vacation' || (season === 'term' && s === 'term'));
  });
  return (same[0] ?? hits[0]).id;
}

export interface RecruitItem {
  no: string;
  name: string;
  department: string;
  points: number;
  applyUnit: string;
  applyPeriod: Period;
  runPeriod: Period;
  competencies: string[];
  category: string;
  certified: boolean;
  url: string;
  programId: string | null;
}

/** 모집 목록 한 줄 → 모집 항목. 읽을 수 없는 칸이 있으면 던진다 */
export function recruitItem(r: Record<string, string>, programId: string | null): RecruitItem {
  return {
    no: r['프로그램번호'],
    name: r['프로그램명'].normalize('NFC'),
    department: r['운영부서'].normalize('NFC'),
    points: pointsOf(r['비교과포인트']).points,
    applyUnit: r['신청단위'],
    applyPeriod: periodOf(r['신청기간']),
    runPeriod: periodOf(r['운영기간']),
    competencies: competenciesFromText(r['핵심역량']),
    category: typeOf(r['분류']),
    certified: r['인재인증'].trim().toUpperCase() === 'Y',
    url: r['상세주소'],
    programId,
  };
}

/** 표 → 모집 항목. 줄마다 고칠 곳을 모아 준다(운영 대시보드) */
export function readRecruit(table: string[][], idOf: (row: Record<string, string>) => string | null): { items: RecruitItem[]; errors: string[] } {
  const [head = [], ...body] = table;
  const header = head.map((h) => h.trim());
  const missing = RECRUIT_HEADERS.filter((h) => !header.includes(h));
  if (missing.length > 0) return { items: [], errors: [`머리글이 빠졌어요: ${missing.join(', ')}`] };
  const errors: string[] = body.length === 0 ? ['비교과가 한 줄도 없어요.'] : [];
  const items: RecruitItem[] = [];
  const seen = new Map<string, number>();
  body.forEach((cells, i) => {
    const line = i + 2;
    const r = Object.fromEntries(header.map((h, j) => [h, (cells[j] ?? '').trim()]));
    const bad = (text: string) => errors.push(`${line}번째 줄(${r['프로그램명'] || '이름 없음'}): ${text}`);
    if (!/^\d+$/.test(r['프로그램번호'])) return void bad(`프로그램번호는 숫자예요("${r['프로그램번호']}").`);
    if (!r['프로그램명'] || !r['운영부서'] || !r['신청단위'] || !r['분류']) return void bad('프로그램명 · 운영부서 · 신청단위 · 분류 칸을 채워 주세요.');
    if (!/^https?:\/\//.test(r['상세주소'])) return void bad('상세주소는 https://로 시작해요.');
    const before = seen.get(r['프로그램번호']);
    if (before) return void bad(`${before}번째 줄과 프로그램번호가 같아요.`);
    seen.set(r['프로그램번호'], line);
    try {
      const item = recruitItem(r, idOf(r));
      if (item.applyPeriod.from > item.applyPeriod.to || item.runPeriod.from > item.runPeriod.to) return void bad('기간의 끝이 시작보다 앞서요.');
      items.push(item);
    } catch (e) {
      bad((e as Error).message);
    }
  });
  return { items, errors };
}

export type RecruitFile = { recruiting: { asOf: string; items: unknown[] }; programs: ProgramLike[] };
type ProgramLike = { id: string; asOf?: string; applyPeriod?: Period; runPeriod?: Period; url?: string; certified?: boolean };

/** 비교과 파일(programs.json)의 모집 목록을 새 표로 바꾼다. 연간 목록의 프로그램에 붙어 있던 지난 모집의 신청 · 운영 기간과 주소도 새것으로 바꾼다 */
export function withRecruiting<T extends RecruitFile>(file: T, items: readonly RecruitItem[], asOf: string): T {
  const by = new Map(items.filter((i) => i.programId).map((i) => [i.programId!, i]));
  return {
    ...file,
    recruiting: { ...file.recruiting, asOf, items: [...items] },
    programs: file.programs.map((p) => {
      const item = by.get(p.id);
      if (!item && !p.asOf) return p;
      const rest: Record<string, unknown> = { ...p };
      for (const k of ['applyPeriod', 'runPeriod', 'url', 'asOf']) delete rest[k];
      return (item ? { ...rest, applyPeriod: item.applyPeriod, runPeriod: item.runPeriod, certified: item.certified, url: item.url, asOf } : rest) as ProgramLike;
    }),
  };
}

/** 한 프로그램을 한 줄로 쓴다(검토할 때 줄 단위로 비교하기 쉽게) */
export function programsText(file: Record<string, unknown>): string {
  const { programs, recruiting, ...head } = file as { programs: unknown[]; recruiting: { items: unknown[] } & Record<string, unknown> };
  const { items, ...recruitHead } = recruiting;
  const headText = JSON.stringify(head, null, 2).replace(/\n}$/, '');
  const recruitText = `  "recruiting": {\n${Object.entries(recruitHead).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n')}\n    "items": [\n${items.map((i) => `      ${JSON.stringify(i)}`).join(',\n')}\n    ]\n  }`;
  return `${headText},\n${recruitText},\n  "programs": [\n${programs.map((p) => `    ${JSON.stringify(p)}`).join(',\n')}\n  ]\n}\n`;
}
