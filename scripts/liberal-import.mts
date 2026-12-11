// 교양 교육과정(학교 자료)을 규칙 데이터로 옮기는 도구.
//  - catalog.json: 교양 과목(지금 개설 과목과 2016~2026년에 열렸던 옛 과목)을 넣는다. 전공 과목은 건드리지 않는다.
//  - common.json: 학번별 판(16 / 17~18 / 19~23 / 24 이후)의 교양 최소 학점(liberalArtsCredits)과 세부 요건(liberalRules)을 쓴다.
// 원자료는 data-sources/school/교양(학번별 이수요건 JSON, 개설 이력 CSV, 시간표 원자료)과
// data-sources/school/교육과정표/교양교과목_영역포함_2026-11-27.csv(상상력교양대학 교육과정소개 표 + 시간표 과목군)다.
// 쓰는 법은 docs/curriculum-import.md의 "교양 넣기". common.json과 catalog.json의 교양 부분은 손으로 고치지 않는다.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
// @ts-expect-error -- node --experimental-strip-types로 돌리려면 확장자를 적어야 한다(tsc는 .mts 확장자 가져오기를 막는다)
import { catalogText, parseCsv } from './curriculum-csv.mts';

const CODE = /^[A-Z][A-Z0-9]{2,9}$/;
/** 시간표 과목군 가운데 선택필수교양 배분이수 영역(글로벌인재학부의 한국어 집중 과목군 포함) */
export const DISTRIBUTION_AREAS = ['인문학', '사회과학', '자연과학 및 정보기술', '예술과 체육', '융합교양', '한국어 집중 과목군'];

export const SOURCES = {
  requirements: 'data-sources/school/교양/교양_학번별_이수요건_2026-11-27.json',
  history: 'data-sources/school/교양/교양과목_2016-2026_이력.csv',
  timetable: 'data-sources/school/교양/hdh_liberal_timetable_2016_2026.json',
  current: 'data-sources/school/교육과정표/교양교과목_영역포함_2026-11-27.csv',
};

export interface AreaSpan {
  from: string;
  to: string;
  area: string;
}
export interface LiberalCourse {
  code: string;
  name: string;
  credits: number;
  offered: (1 | 2)[];
  liberalArts?: boolean;
  liberalArea?: string;
  liberalAreas?: AreaSpan[];
  retired?: boolean;
  lastOffered?: string;
}
interface TimetableRow {
  code: string;
  name: string;
  isu: string;
  hakjum: string;
  gun: string;
}
interface Offering {
  term: string;
  credits: number;
  isu: string;
  gun: string;
}

/** 시간표 학기 열쇠(20261, 20263=여름, 20264=겨울)를 "2026-1"처럼 바꾼다. 여름은 1학기, 겨울은 2학기 뒤로 본다. */
export function termOfKey(key: string): string {
  const year = key.slice(0, 4);
  const t = key.slice(4);
  return `${year}-${t === '1' || t === '3' ? 1 : 2}`;
}
/** 이력 CSV의 학기 표기(2026-1, 2026-여름, 2026-겨울) */
export function termOfLabel(label: string): string {
  const [year, t] = label.trim().split('-');
  return `${year}-${t === '1' || t === '여름' ? 1 : 2}`;
}

/** 이력 CSV의 "영역(학기)" 칸: "인문학 2021-1~2023-1 | 예술과 체육 2024-1~2026-1" */
export function parseAreaSpans(text: string): AreaSpan[] {
  return text
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = /^(.*\S)\s+(\d{4}-\S+)~(\d{4}-\S+)$/.exec(s);
      if (!m) throw new Error(`영역(학기) 칸을 읽지 못했다: ${s}`);
      return { area: m[1], from: termOfLabel(m[2]), to: termOfLabel(m[3]) };
    });
}

function offeringsOf(timetable: { rows: Record<string, TimetableRow[]> }): Map<string, Offering[]> {
  const by = new Map<string, Offering[]>();
  for (const [key, rows] of Object.entries(timetable.rows)) {
    const termKey = key.split('|')[0];
    for (const r of rows) {
      const list = by.get(r.code) ?? [];
      list.push({ term: termKey, credits: Number(r.hakjum), isu: r.isu, gun: r.gun });
      by.set(r.code, list);
    }
  }
  for (const list of by.values()) list.sort((a, b) => a.term.localeCompare(b.term));
  return by;
}

const semestersOf = (terms: string[]): (1 | 2)[] => {
  const set = new Set(terms.map((t) => Number(termOfKey(t).slice(5)) as 1 | 2));
  return ([1, 2] as const).filter((x) => set.has(x));
};

/** 교양 과목 목록을 만든다. warnings에는 넣지 못한 과목과 까닭을 담는다. */
export function buildLiberalCourses(input: { history: string[][]; current: string[][]; timetable: { rows: Record<string, TimetableRow[]> } }): { courses: LiberalCourse[]; warnings: string[] } {
  const warnings: string[] = [];
  const offerings = offeringsOf(input.timetable);
  const [histHead, ...histRows] = input.history;
  const [curHead, ...curRows] = input.current;
  const hi = (name: string) => histHead.indexOf(name);
  const ci = (name: string) => curHead.indexOf(name);
  const history = new Map(histRows.map((r) => [r[hi('과목코드')], r]));
  const current = new Map(curRows.map((r) => [r[ci('교과목코드')], r]));
  const codes = [...new Set([...history.keys(), ...current.keys()])].sort();
  const courses: LiberalCourse[] = [];

  for (const code of codes) {
    const h = history.get(code);
    const c = current.get(code);
    const offered = offerings.get(code) ?? [];
    if (!CODE.test(code)) {
      warnings.push(`${code}: 과목코드 형식이 schema.ts 규칙과 맞지 않아 넣지 않았다`);
      continue;
    }
    const name = (c?.[ci('교과목')] ?? h?.[hi('과목명')] ?? '').trim();
    const isCurrent = !!c || h?.[hi('2026 개설')] === 'O';
    const last = offered[offered.length - 1];
    const credits = c ? Number(c[ci('학점')]) : (last?.credits ?? Number(h?.[hi('학점')]));
    if (!Number.isInteger(credits) || credits < 1 || credits > 4) {
      warnings.push(`${code} ${name}: 학점(${c?.[ci('학점')] ?? h?.[hi('학점')]})이 1~4가 아니어서 넣지 않았다`);
      continue;
    }
    let sems: (1 | 2)[] = [];
    if (c) {
      sems = (['2025-1', '2025-2', '2026-1', '2026-2'] as const).filter((t) => c[ci(t)] === 'O').map((t) => Number(t.slice(5)) as 1 | 2);
      sems = [...new Set(sems)].sort();
      if (sems.length === 0) sems = semestersOf(offered.filter((o) => o.term >= '20251' && /[12]$/.test(o.term)).map((o) => o.term));
      if (sems.length === 0) sems = ([1, 2] as const).filter((x) => (c[ci('홈페이지 학기')] ?? '').includes(String(x)));
    } else if (isCurrent) {
      sems = semestersOf(offered.filter((o) => o.term >= '20251' && /[12]$/.test(o.term)).map((o) => o.term));
    }
    const lastRegular = [...offered].reverse().find((o) => /[12]$/.test(o.term)) ?? last;
    if (sems.length === 0 && lastRegular) sems = [Number(termOfKey(lastRegular.term).slice(5)) as 1 | 2];
    if (sems.length === 0) sems = [1, 2];

    // 지금 이수구분이 일반선택(일선)·전공선택(전선)이면 교양 과목이 아니다(로드맵에서 일반선택으로 고른다).
    const latestIsu = c?.[ci('교과구분')] ?? last?.isu ?? '';
    const liberalArts = !['일선', '전선'].includes(latestIsu);
    const spans = h ? parseAreaSpans(h[hi('영역(학기)')]) : [];
    const hasArea = spans.some((s) => DISTRIBUTION_AREAS.includes(s.area));
    const latestSpan = spans[spans.length - 1];
    const curArea = c?.[ci('영역(시간표 과목군)')]?.trim();
    const liberalArea = curArea && DISTRIBUTION_AREAS.includes(curArea) ? curArea : !c && latestSpan && DISTRIBUTION_AREAS.includes(latestSpan.area) ? latestSpan.area : undefined;

    const course: LiberalCourse = { code, name, credits, offered: sems };
    if (liberalArts) course.liberalArts = true;
    if (liberalArea && liberalArts) course.liberalArea = liberalArea;
    if (hasArea) course.liberalAreas = spans;
    if (!isCurrent) {
      course.retired = true;
      const lastLabel = h?.[hi('마지막 개설')];
      course.lastOffered = lastLabel ? termOfLabel(lastLabel) : lastRegular ? termOfKey(lastRegular.term) : undefined;
      if (!course.lastOffered) delete course.lastOffered;
    }
    courses.push(course);
  }
  return { courses, warnings };
}

// ---------- common.json ----------
interface ReqGroup {
  label: string;
  credits: number;
  oneOf: string[];
  note?: string;
}
interface ReqVersion {
  id: string;
  years: { from?: number; to?: number };
  label: string;
  liberalArtsCredits?: number;
  required?: ReqGroup[];
  distribution?: { areas: string[]; minAreas: number; minCredits: number | null; rule: string } | null;
  freeCredits?: number | string;
  freeNote?: string;
  englishExemption?: { who: string[]; effect: string };
  variants?: Record<string, unknown>[];
  legacyAreaCredit?: { note: string; items: { codes: string[]; name: string; area: string }[] };
  offeringByCollege?: Record<string, string[] | string>;
  source?: string[];
}
interface Requirements {
  areas: { canonical: string[]; aliases: Record<string, string[]> };
  versions: ReqVersion[];
}

/** "1학기 A·B / 2학기 C·D" → { 1: [A, B], 2: [C, D] } */
export function parseOfferingKey(key: string): { 1: string[]; 2: string[] } {
  const out: { 1: string[]; 2: string[] } = { 1: [], 2: [] };
  for (const part of key.split('/')) {
    const m = /([12])학기\s+(.+)/.exec(part.trim());
    if (!m) throw new Error(`단과대학별 개설 학기를 읽지 못했다: ${key}`);
    out[Number(m[1]) as 1 | 2] = m[2].split('·').map((s) => s.trim());
  }
  return out;
}

const englishGroup = (label: string) => label.startsWith('영어커뮤니케이션');

/** 학번별 이수요건 JSON의 한 판 → common.json의 liberalRules */
export function liberalRulesOf(v: ReqVersion, req: Requirements): Record<string, unknown> {
  const rules: Record<string, unknown> = {
    label: v.label,
    required: (v.required ?? []).map((g) => ({ label: g.label, credits: g.credits, oneOf: g.oneOf, ...(englishGroup(g.label) ? { english: true } : {}), ...(g.note ? { note: g.note } : {}) })),
    distribution: v.distribution ? { areas: v.distribution.areas, minAreas: v.distribution.minAreas, minCredits: v.distribution.minCredits ?? null, rule: v.distribution.rule } : null,
    freeCredits: typeof v.freeCredits === 'number' ? v.freeCredits : null,
    freeNote: v.freeNote ?? null,
    englishExemption: v.englishExemption ?? null,
    variants: (v.variants ?? []).map((x) => variantOf(x, req)),
    legacyAreaCredit: (v.legacyAreaCredit?.items ?? []).map((i) => ({ name: i.name, area: i.area, codes: i.codes })),
    offeringByCollege: Object.entries(v.offeringByCollege ?? {})
      .filter(([k, codes]) => k !== 'note' && Array.isArray(codes))
      .map(([k, codes]) => ({ codes, terms: parseOfferingKey(k) })),
    areaAliases: req.areas.aliases,
    source: (v.source ?? []).join(' / '),
  };
  return rules;
}

function variantOf(x: Record<string, unknown>, req: Requirements): Record<string, unknown> {
  const who = String(x.who);
  const affiliation = who.replace(/\(.*$/, '').trim();
  const fromYear = /(\d{4})학번부터/.exec(who)?.[1];
  const out: Record<string, unknown> = { who, affiliation, ...(fromYear ? { fromYear: Number(fromYear) } : {}) };
  if (x.replace) out.replace = Object.entries(x.replace as Record<string, string[]>).map(([label, oneOf]) => ({ label, oneOf }));
  if (x.requiredCourses) {
    out.required = (x.requiredCourses as { code: string; name: string; credits: number }[]).map((c) => ({ label: c.name, credits: c.credits, oneOf: [c.code] }));
  }
  if (x.distribution) {
    const d = x.distribution as { minAreas: number; minCredits: number; extraArea?: string; note?: string };
    const extra = d.extraArea ? DISTRIBUTION_AREAS.filter((a) => !req.areas.canonical.includes(a) && d.extraArea!.startsWith(a)) : [];
    out.distribution = { areas: [...req.areas.canonical, ...extra], minAreas: d.minAreas, minCredits: d.minCredits, rule: `배분이수 영역 중 ${d.minAreas}개 영역 이상에서 1과목 이상, 총 ${d.minCredits}학점(${d.extraArea ?? ''})` };
    if (d.note) out._unverified = [`글로벌인재학부 배분이수 학점: ${d.note}`];
  }
  if (typeof x.freeCredits === 'number') out.freeCredits = x.freeCredits;
  if (typeof x.liberalArtsCredits === 'number') out.liberalArtsCredits = x.liberalArtsCredits;
  if (x.note) out.note = x.note;
  return out;
}

interface CommonVersionJson {
  id: string;
  years: { from: number; to?: number };
  liberalArtsCredits: number;
  liberalRules?: unknown;
  _unverified?: string[];
  _note?: string;
  [k: string]: unknown;
}
interface CommonJson {
  _source?: string[];
  updatedAt: string;
  versions: CommonVersionJson[];
  [k: string]: unknown;
}

export const LIBERAL_SOURCES = [
  '교양교육과정 이수학점 https://www.hansung.ac.kr/hansung/6219/subview.do',
  '평점(A+ 4.5 ~ F 0, 11학번 이후 F 포함) https://www.hansung.ac.kr/hansung/6231/subview.do',
  '교양 과목: 상상력교양대학 교육과정소개 https://hansung.ac.kr/LibArt/5417/subview.do https://hansung.ac.kr/LibArt/5432/subview.do https://hansung.ac.kr/LibArt/5437/subview.do',
  '교양 과목코드·영역·개설 학기: 학교 시간표 조회 https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp (2016-1~2026-겨울)',
];

/** 기존 common.json에 교양 요건을 넣은 새 common.json. 교양이 아닌 값(졸업학점, 비교과 등)은 그 학번을 덮던 기존 판에서 가져온다. */
export function buildCommon(prev: CommonJson, req: Requirements, updatedAt: string): CommonJson {
  const targets = req.versions.filter((v) => v.years.from !== undefined && v.required);
  const versions = targets
    .map((v) => {
      const from = v.years.from!;
      const base = prev.versions.find((p) => p.years.from <= from && (p.years.to === undefined || from <= p.years.to)) ?? prev.versions.find((p) => p.id === `common-${from}`);
      if (!base) throw new Error(`${from}학번을 덮는 common.json 판이 없다`);
      // 교양 요건과 그에 딸린 메모(_unverified, _note)는 이 도구가 새로 쓴다.
      const rest: Record<string, unknown> = { ...base };
      for (const k of ['liberalRules', '_unverified', '_note']) delete rest[k];
      const years = v.years.to !== undefined ? { from, to: v.years.to } : { from };
      return { ...rest, id: `common-${from}`, years, liberalArtsCredits: v.liberalArtsCredits!, liberalRules: liberalRulesOf(v, req) } as CommonVersionJson;
    })
    .sort((a, b) => a.years.from - b.years.from);
  const _source = [...(prev._source ?? []).filter((s) => !LIBERAL_SOURCES.includes(s)), ...LIBERAL_SOURCES];
  return { ...prev, _source, updatedAt, versions };
}

/** 학생 성적표(종합정보시스템)로만 확인한 과목의 출처 표시. 교양 자료에 없는 과목(외부사이버 U121·U122)은 다시 넣을 때 지우지 않는다 */
export const TRANSCRIPT_SOURCE = '학생 성적표(종합정보시스템)';
/** scripts/credit-sources-import.mts의 CYBER_SOURCE와 같다(이 파일은 다른 소스 파일을 가져오지 않는다) */
export const CYBER_SOURCE = '학교 시간표 조회 외부사이버';
/**
 * 교양 시간표 개설 기록보다 뒤에 성적표로 확인한 개설 학기(2026-11-27 확인).
 * CTS0010 경영데이터의 이해: 시간표 기록은 2017-2가 마지막이지만 2024-2 개설을 성적표에서 확인했다.
 */
export const TRANSCRIPT_LAST_OFFERED: Record<string, { lastOffered: string; note: string }> = {
  CTS0010: {
    lastOffered: '2024-2',
    note: '교양 시간표 개설 기록으로는 2017-2가 마지막이지만, 학생 성적표에서 2024-2 개설을 확인해 마지막 개설을 2024-2로 고쳤다(scripts/liberal-import.mts TRANSCRIPT_LAST_OFFERED). 2024-2에 어느 과목군으로 열렸는지는 확인 필요',
  },
};

/** catalog.json의 교양 과목을 바꾼다. 전공 과목(교양이 아닌 과목)과 순서는 그대로 두고 교양 과목을 뒤에 붙인다. */
export function mergeCatalog(prevCourses: { code: string; liberalArts?: boolean; _source?: string }[], liberal: LiberalCourse[], unitCodes: ReadonlySet<string>): { courses: unknown[]; warnings: string[] } {
  const warnings: string[] = [];
  const liberalCodes = new Set(liberal.map((c) => c.code));
  // 성적표로만 확인한 과목과 scripts/credit-sources-import.mts가 넣은 외부사이버(U121·U122) 과목
  const fromTranscript = (c: { _source?: string }) => typeof c._source === 'string' && (c._source.startsWith(TRANSCRIPT_SOURCE) || c._source.startsWith(CYBER_SOURCE));
  // 가상 교양·일반선택 예시(GE…, FR…)와 지난번에 넣은 교양 과목은 지우고 새로 넣는다.
  // 트랙기초처럼 단위(units/*.json) 과목표에도 있는 과목은 전공 과목표 값을 그대로 둔다(옛 교양 이력에 토대교양으로 나온다).
  // 교양 자료에 없고 성적표로만 확인한 교양 과목(외부사이버)은 그대로 둔다.
  const keep = prevCourses.filter(
    (c) => !/^(GE|FR)\d/.test(c.code) && (!c.liberalArts || (fromTranscript(c) && !liberalCodes.has(c.code))) && (!liberalCodes.has(c.code) || unitCodes.has(c.code)),
  );
  const added = liberal
    .filter((c) => {
      if (!unitCodes.has(c.code)) return true;
      warnings.push(`${c.code} ${c.name}: 전공 과목표에도 있는 과목이라 전공 과목표 값을 그대로 뒀다`);
      return false;
    })
    .map((c) => {
      const seen = TRANSCRIPT_LAST_OFFERED[c.code];
      const last = (c as { lastOffered?: string }).lastOffered;
      if (!seen || !last || last >= seen.lastOffered) return c;
      return { ...c, lastOffered: seen.lastOffered, _source: TRANSCRIPT_SOURCE, _unverified: [seen.note] };
    });
  return { courses: [...keep, ...added], warnings };
}

export const CATALOG_NOTE =
  '교과목 사전. 전공 과목(코드가 CT·M0·R0·V0·Y0 등으로 시작)은 학교 홈페이지 트랙·학과 "교육과정소개" 표(2026-11-26 확인)의 과목코드·과목명·학점이고, 개설 학기는 그 표의 학기를 단위끼리 합친 것이다(data-sources/README.md). 교양 과목(GEN·REQ·CC… 등)은 scripts/liberal-import.mts가 상상력교양대학 교육과정소개 표와 학교 시간표 조회(2016~2026 개설 기록)로 넣는다. retired는 지금 열리지 않는 옛 과목(offered는 마지막으로 열린 학기), liberalAreas는 학기별 선택필수교양 영역이다.';

function main(argv: string[]) {
  const write = argv.includes('--write');
  const root = process.cwd();
  const read = (p: string) => readFileSync(join(root, p), 'utf8');
  const req = JSON.parse(read(SOURCES.requirements)) as Requirements;
  const { courses: liberal, warnings } = buildLiberalCourses({ history: parseCsv(read(SOURCES.history)), current: parseCsv(read(SOURCES.current)), timetable: JSON.parse(read(SOURCES.timetable)) });
  const dir = join(root, 'src/data/curriculum');
  const catalog = JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8')) as { _note?: string; courses: { code: string; liberalArts?: boolean }[] };
  const unitDir = join(dir, 'units');
  const unitCodes = new Set(
    readdirSync(unitDir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(readFileSync(join(unitDir, f), 'utf8')) as { kind: string; versions: { courses: { code: string }[] }[] })
      // 마이크로디그리는 교양 과목으로 이루어지기도 하므로(AI 활용) 전공 과목표로 보지 않는다.
      .filter((u) => u.kind !== 'md')
      .flatMap((u) => u.versions.flatMap((v) => v.courses.map((c) => c.code))),
  );
  const merged = mergeCatalog(catalog.courses, liberal, unitCodes);
  const common = JSON.parse(readFileSync(join(dir, 'common.json'), 'utf8')) as CommonJson;
  const updatedAt = argv.find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a)) ?? common.updatedAt;
  const next = buildCommon(common, req, updatedAt);

  for (const w of [...warnings, ...merged.warnings]) console.log(`주의: ${w}`);
  const retired = liberal.filter((c) => c.retired).length;
  console.log(`교양 과목 ${liberal.length}개(지금 개설 ${liberal.length - retired}, 옛 과목 ${retired}), 사전 전체 ${merged.courses.length}개`);
  console.log(`common.json 판: ${next.versions.map((v) => `${v.id}(교양 ${v.liberalArtsCredits})`).join(', ')}`);
  if (!write) {
    console.log('바뀔 내용만 확인했다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  writeFileSync(join(dir, 'catalog.json'), catalogText(CATALOG_NOTE, merged.courses as never));
  writeFileSync(join(dir, 'common.json'), `${JSON.stringify(next, null, 2)}\n`);
  console.log('썼다. 이제 npm test로 확인한다.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
