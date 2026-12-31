// 자료 신뢰 페이지(/sources, M-4)의 자료 목록(src/data/sources/sources.json)을 데이터 파일에서 만드는 도구.
// 자료마다 이름, 출처 링크(_source 등의 주소), 확인일(checkedAt·asOf·updatedAt…, 없으면 출처 글 속 날짜), 건수,
// "HDH 추정"(_hdhGuess, 가상 값 표시) 수, "학교 확인 필요"(_unverified) 수, 다음에 다시 받아야 할 때를 적는다.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/sources-index.mts           # 요약만 보여 줌
//   node --experimental-strip-types scripts/sources-index.mts --write   # 파일에 씀(npm run build 앞에도 돈다: prebuild)
// 같은 데이터면 같은 파일이 나온다(시계를 쓰지 않는다). tests/sources.test.ts가 지금 데이터로 만든 값과 파일이 같은지 본다.
// 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게).
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const OUT = 'src/data/sources/sources.json';

/** 다시 받을 주기: 7일(공지·모집), 학기(시간표·수업계획서·프로그램 목록), 학년도(교육과정·규정), 바뀔 때(학교가 바꾸면) */
export type Refresh = 'days7' | 'term' | 'year' | 'change';

export interface DatasetSpec {
  id: string;
  name: string;
  /** 저장소 기준 파일 경로. 끝이 /이면 그 폴더의 .json 전부 */
  files: string[];
  /** 건수를 셀 배열의 위치(점으로 잇는다). 비우면 파일 수 */
  count?: string;
  unit: string;
  refresh: Refresh;
  /** 모든 건이 HDH 추정(학교 자료가 아닌 HDH 추천·가상 예시) */
  allEstimate?: boolean;
  /** 항목 안에서 출처 주소로 읽을 열쇠(예: 용어 사전의 url) */
  linkKey?: string;
  /** 데이터에 주소 없이 이름으로만 적힌 출처의 주소(규칙 데이터 common.json _source에 같은 주소가 있다) */
  extraLinks?: string[];
}

/** 화면에 보이는 순서. id는 화면 주소 조각(#src-…)과 출처 배지가 쓴다 */
export const DATASETS: DatasetSpec[] = [
  { id: 'rules', name: '졸업요건·이수과정 규칙', files: ['src/data/curriculum/common.json', 'src/data/curriculum/programs.json'], count: 'versions', unit: '판', refresh: 'year' },
  { id: 'units', name: '트랙·학과·부전공·마이크로디그리 교육과정', files: ['src/data/curriculum/units/'], unit: '단위', refresh: 'year' },
  { id: 'catalog', name: '교과목 사전(과목 이름·학점·개설 학기)', files: ['src/data/curriculum/catalog.json'], count: 'courses', unit: '과목', refresh: 'term', extraLinks: ['https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp'] },
  { id: 'change-rules', name: '트랙 변경·전부(과)·대체 과목', files: ['src/data/curriculum/change-rules.json', 'src/data/curriculum/substitutions.json'], unit: '파일', refresh: 'year' },
  { id: 'timetable', name: '시간표(강의시간 · 분반)', files: ['src/data/timetable/'], count: 'courses', unit: '과목', refresh: 'term' },
  { id: 'course-style', name: '수업계획서(평가 방식·수업 방식)', files: ['src/data/curriculum/course-style.json'], count: 'courses', unit: '과목', refresh: 'term' },
  { id: 'calendar', name: '학사일정', files: ['src/data/calendar/haksa-2026-2027.json'], count: 'events', unit: '일정', refresh: 'year' },
  { id: 'extracurricular', name: '비교과 프로그램 연간 목록', files: ['src/data/extracurricular/programs.json'], count: 'programs', unit: '프로그램', refresh: 'term' },
  { id: 'operated', name: '비교과 운영 기록·모집 회차', files: ['src/data/extracurricular/operated.json', 'src/data/extracurricular/sessions.json'], count: 'items', unit: '건', refresh: 'days7' },
  { id: 'outside-points', name: '교외 비교과 배점표·한성인재인증', files: ['src/data/extracurricular/outside-points.json', 'src/data/extracurricular/talent-programs.json'], unit: '파일', refresh: 'year' },
  { id: 'certifications', name: '트랙 관련 자격증과 시험 일정', files: ['src/data/certifications/certifications.json'], count: 'certifications', unit: '자격증', refresh: 'term' },
  { id: 'notices', name: '학교 게시판 공지', files: ['src/data/notices/notices.json'], count: 'notices', unit: '건', refresh: 'days7' },
  { id: 'overseas', name: '해외 프로그램·교류대학', files: ['src/data/overseas/programs.json', 'src/data/overseas/partners.json'], count: 'programs', unit: '프로그램', refresh: 'term' },
  { id: 'grad', name: '대학원·학석사연계과정', files: ['src/data/grad/combined-degree.json', 'src/data/grad/departments.json', 'src/data/grad/faculty-fields.json'], unit: '파일', refresh: 'year' },
  { id: 'consult', name: '상담 창구·상담 프로그램', files: ['src/data/consult/desks.json', 'src/data/consult/programs.json'], count: 'desks', unit: '창구', refresh: 'term' },
  { id: 'credit-rules', name: '학점 인정 제도·학위·휴학·현장실습 규정', files: ['src/data/rules/credit-sources.json', 'src/data/rules/diploma.json', 'src/data/rules/leave.json', 'src/data/rules/practicum.json', 'src/data/rules/retake.json', 'src/data/rules/international.json', 'src/data/rules/imagine-summer-offerings.json'], unit: '파일', refresh: 'year' },
  { id: 'qa', name: '학교 원문 검색 색인', files: ['src/data/qa/qa-index.json'], count: 'paragraphs', unit: '문단', refresh: 'change' },
  { id: 'glossary', name: '용어 사전', files: ['src/data/glossary/terms.json'], count: 'terms', unit: '용어', refresh: 'change', linkKey: 'url' },
  { id: 'career', name: '직무 → 키워드 대응표(HDH 추천)', files: ['src/data/career/jobs.json'], count: 'jobs', unit: '직무', refresh: 'change', allEstimate: true },
  { id: 'roadmaps', name: '공개 로드맵 예시(가상)', files: ['src/data/roadmaps/shared.json'], count: 'items', unit: '로드맵', refresh: 'change', allEstimate: true },
];

export interface Dataset {
  id: string;
  name: string;
  files: string[];
  count: number;
  unit: string;
  checkedAt: string | null;
  estimate: number;
  unverified: number;
  refresh: Refresh;
  /** 다음에 다시 받아야 할 날(refresh가 change면 null) */
  dueAt: string | null;
  links: string[];
  /** links에 다 담지 못한 주소 수 */
  moreLinks: number;
}

export interface SourcesIndex {
  _note: string;
  datasets: Dataset[];
}

const DATE_KEYS = ['checkedAt', 'asOf', 'updatedAt', 'collectedAt', 'scheduleCheckedAt', 'collected'];
/** 출처 글 속의 주소. "주소(설명)"은 괄호 앞에서 끊고, 괄호 뒤로 주소가 이어지면("…지역(안)_정수.pdf") 주소의 일부로 본다 */
const URL_RE = /https?:\/\/(?:[^\s"'(),，]|\([^\s"'(),，]*\)(?=[\w/-]))+/g;
const DATE_RE = /20\d\d-\d\d-\d\d/g;
const MAX_LINKS = 6;

type Json = unknown;

function walk(o: Json, visit: (key: string, value: Json, depth: number) => void, depth = 0) {
  if (Array.isArray(o)) for (const v of o) walk(v, visit, depth + 1);
  else if (o && typeof o === 'object')
    for (const [k, v] of Object.entries(o as Record<string, Json>)) {
      visit(k, v, depth);
      walk(v, visit, depth + 1);
    }
}

const strings = (v: Json): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
const entries = (v: Json): number => (Array.isArray(v) ? v.length : v === undefined || v === null || v === false ? 0 : 1);

function at(o: Json, path: string): Json {
  return path.split('.').reduce<Json>((x, k) => (x && typeof x === 'object' ? (x as Record<string, Json>)[k] : undefined), o);
}

/** 확인일 다음에 다시 받을 날. 학기는 다음 3-01 또는 9-01, 학년도는 다음 3-01 */
export function dueDate(checkedAt: string | null, refresh: Refresh): string | null {
  if (!checkedAt || refresh === 'change') return null;
  const [y, m, d] = checkedAt.split('-').map(Number);
  if (refresh === 'days7') {
    const t = new Date(Date.UTC(y, m - 1, d + 7));
    return t.toISOString().slice(0, 10);
  }
  if (refresh === 'term') return m < 3 ? `${y}-03-01` : m < 9 ? `${y}-09-01` : `${y + 1}-03-01`;
  return m < 3 ? `${y}-03-01` : `${y + 1}-03-01`;
}

export function summarize(spec: DatasetSpec, files: { path: string; json: Json }[]): Dataset {
  let count = 0;
  let estimate = 0;
  let unverified = 0;
  const dates: string[] = [];
  const textDates: string[] = [];
  const links: string[] = [];
  for (const { json } of files) {
    if (spec.count) count += entries(at(json, spec.count));
    const top = (json ?? {}) as Record<string, Json>;
    for (const k of DATE_KEYS) if (typeof top[k] === 'string' && /^20\d\d-\d\d-\d\d/.test(top[k] as string)) dates.push((top[k] as string).slice(0, 10));
    // detailUrl은 뒤에 번호를 붙여 쓰는 상세 주소의 앞부분이라 그대로는 열리지 않는다(#78). 링크로 내지 않는다(목록 주소는 _source에 있다)
    for (const k of ['url', 'claimUrl', 'gradSchoolUrl']) if (typeof top[k] === 'string') links.push(top[k] as string);
    walk(json, (key, value, depth) => {
      if (key === '_unverified') unverified += Array.isArray(value) ? value.length : 1;
      if (key === 'unverified') unverified += value === true ? 1 : Array.isArray(value) ? value.length : 0;
      if (key === '_hdhGuess' && value === true) estimate += 1;
      if (key === '_note' && depth > 0 && typeof value === 'string' && value.includes('가상')) estimate += 1;
      if (spec.linkKey && key === spec.linkKey && depth > 0 && typeof value === 'string') links.push(value);
      if (key === '_source' || key === 'source' || key === 'totalsSource' || key === 'returnStepsSource') {
        for (const s of strings(value)) {
          links.push(...(s.match(URL_RE) ?? []));
          textDates.push(...(s.match(DATE_RE) ?? []));
        }
      }
      if (key === '_note' && depth === 0 && typeof value === 'string') {
        textDates.push(...(value.match(DATE_RE) ?? []));
        links.push(...(value.match(URL_RE) ?? []));
      }
    });
    if (Array.isArray(top.sources))
      for (const s of top.sources as Record<string, Json>[]) {
        if (typeof s?.url === 'string') links.push(s.url);
        if (typeof s?.file === 'string') textDates.push(...(s.file.match(DATE_RE) ?? []));
      }
  }
  if (!spec.count) count = files.length;
  links.push(...(spec.extraLinks ?? []));
  if (spec.allEstimate) estimate = count;
  const checkedAt = [...(dates.length > 0 ? dates : textDates)].sort().at(-1) ?? null;
  const uniq = [...new Set(links.map((l) => l.replace(/[.。]+$/, '')))];
  return {
    id: spec.id,
    name: spec.name,
    files: files.map((f) => f.path),
    count,
    unit: spec.unit,
    checkedAt,
    estimate,
    unverified,
    refresh: spec.refresh,
    dueAt: dueDate(checkedAt, spec.refresh),
    links: uniq.slice(0, MAX_LINKS),
    moreLinks: Math.max(0, uniq.length - MAX_LINKS),
  };
}

/** read(path) → 파일 글, list(dir) → 폴더 안 파일 이름 */
export function buildSources(read: (path: string) => string, list: (dir: string) => string[]): SourcesIndex {
  const datasets = DATASETS.map((spec) => {
    const paths = spec.files.flatMap((f) => (f.endsWith('/') ? list(f).filter((n) => n.endsWith('.json')).sort().map((n) => f + n) : [f]));
    return summarize(spec, paths.map((path) => ({ path, json: JSON.parse(read(path)) as Json })));
  });
  return { _note: '자료 신뢰 페이지의 자료 목록. scripts/sources-index.mts가 데이터 파일에서 만든다(손으로 고치지 않는다).', datasets };
}

export const sourcesText = (ix: SourcesIndex): string => `${JSON.stringify(ix, null, 2)}\n`;

function main(argv: string[]) {
  const root = process.cwd();
  const ix = buildSources(
    (f) => readFileSync(join(root, f), 'utf8'),
    (d) => readdirSync(join(root, d)),
  );
  for (const d of ix.datasets) console.log(`  ${d.name}: ${d.count}${d.unit}, 확인일 ${d.checkedAt ?? '-'}, 추정 ${d.estimate}, 확인 필요 ${d.unverified}`);
  if (!argv.includes('--write')) {
    console.log('바뀔 내용만 확인했다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  mkdirSync(join(root, 'src/data/sources'), { recursive: true });
  writeFileSync(join(root, OUT), sourcesText(ix));
  console.log(`썼다: ${OUT}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
