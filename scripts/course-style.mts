// 공개 수업계획서를 과목별로 요약한 CSV(수업스타일_과목별_<연도>.csv)를 수업 스타일 데이터(src/data/curriculum/course-style.json)로 바꾸는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/course-style.mts                  # 바뀔 내용만 보여 줌
//   node --experimental-strip-types scripts/course-style.mts --write          # 파일에 씀
//   node --experimental-strip-types scripts/course-style.mts <수업스타일_과목별.csv> --write
// 기본 CSV는 data-sources/school/수업스타일/수업스타일_과목별_2026.csv다(칸 뜻과 태그 기준은 그 폴더의 README.md).
// 출처: 한성대 시간표 및 강의계획서조회(https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp, 로그인 없이 공개).
//
// 넣는 규칙
// - 교과목 사전(catalog.json)에 있는 과목만 넣는다(화면에 나올 수 있는 과목). catalog.json은 고치지 않는다.
// - 값은 CSV 그대로 옮긴다. 평가 비율 평균의 합이 100이 아닌 과목도 값을 바꾸지 않고 warnings에 적는다.
// - 태그는 README의 기준으로 CSV가 이미 붙인 것을 id로만 바꾼다("PBL·TBL"은 교수법에 그렇게 적었다는 뜻일 뿐이다).
// - 교수 이름·연락처·수강 대상 글(교수가 적은 글)은 넣지 않는다. 과목 단위 값만 둔다.
// 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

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

/** 평가 항목(CSV 머리글 앞부분 → 데이터 키) */
export const GRADING = [
  ['출석', 'attendance'],
  ['중간', 'midterm'],
  ['기말', 'final'],
  ['과제', 'assignment'],
  ['발표', 'presentation'],
  ['태도', 'attitude'],
] as const;

/** 핵심역량(CSV 머리글 → 비교과 programs.json의 역량 id). 수업계획서 칸: creative·energetic·networking·trustful·efficient·readyjumsu */
export const COMPETENCIES = [
  ['창의력', 'creativity'],
  ['융합능력', 'convergence'],
  ['자기관리능력', 'self-management'],
  ['대인관계능력', 'interpersonal'],
  ['글로벌소통능력', 'global-communication'],
  ['글로벌시민의식', 'global-citizenship'],
] as const;

/** README "스타일 태그 기준"의 태그 → id */
export const TAGS: Record<string, string> = {
  '시험 중심': 'exam-heavy',
  '과제 중심': 'work-heavy',
  'PBL·TBL': 'pbl-tbl',
  실습형: 'hands-on',
  토론: 'discussion',
  플립러닝: 'flipped',
  '온라인 섞임': 'online-mix',
  'AI 활용': 'ai',
  '영어 강의': 'english',
  캡스톤: 'capstone',
  '산업체 연계': 'industry',
};

/** 수업 방식 → id(bangbup: G 강의 S 실습 K 실기 T 토론 P 발표) */
export const METHODS: Record<string, string> = { 강의: 'lecture', 실습: 'practice', 실기: 'studio', 토론: 'discussion', 발표: 'presentation' };
/** 교수법 → id(CMIF_LESSON_METHOD_2020) */
export const PEDAGOGY: Record<string, string> = {
  강의식: 'lecture',
  PBL: 'pbl',
  'PBL(문제해결형)': 'pbl-problem',
  'PBL(현장문제형)': 'pbl-field-problem',
  'PBL(현장평가형)': 'pbl-field-review',
  'PBL(현장통합형)': 'pbl-field-integrated',
  플립러닝: 'flipped',
  TBL: 'tbl',
  토의토론식: 'discussion',
};
/** 운영 방식 → id */
export const DELIVERY: Record<string, string> = { 오프라인: 'offline', 블렌디드: 'blended', '100%온라인': 'online', 플립러닝: 'flipped', 실시간원격: 'remote' };

export type Triple = [min: number, max: number, avg: number];
/** 칸이 비어 있으면(수업계획서에 적지 않은 분반만 있는 과목) null. 지어내지 않는다 */
export type MaybeTriple = Triple | null;
export interface CourseStyleRow {
  code: string;
  sections: number;
  terms: string[];
  grading: Record<(typeof GRADING)[number][1], MaybeTriple>;
  examShare: number;
  workShare: number;
  methods: string[];
  pedagogy: string[];
  delivery: string[];
  sectionsWith: { ai: number; english: number; capstone: number; industry: number; teamTeaching: number };
  /** 역량 비율 평균. 수업계획서에 역량을 적지 않았으면 null */
  competencies: Record<(typeof COMPETENCIES)[number][1], number> | null;
  tags: string[];
  varies: boolean;
}

const num = (where: string, v: string): number => {
  const n = Number(v.trim());
  if (v.trim() === '' || !Number.isFinite(n)) throw new Error(`${where}: 숫자가 아니다("${v}")`);
  return n;
};

const ids = (where: string, value: string, table: Record<string, string>, sep: string): string[] =>
  value
    .split(sep)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      const id = table[x];
      if (!id) throw new Error(`${where}: 모르는 값 "${x}"(README의 칸 뜻에 없는 값이면 도구의 표에 더한다)`);
      return id;
    });

/** 학기 "20261" → "2026-1" */
const termOf = (where: string, t: string) => {
  const m = /^(\d{4})([12])$/.exec(t.trim());
  if (!m) throw new Error(`${where}: 학기 "${t}"는 20261처럼 적는다`);
  return `${m[1]}-${m[2]}`;
};

export function readStyleCsv(text: string): CourseStyleRow[] {
  const [head, ...body] = parseCsv(text);
  const col = (name: string) => {
    const i = head.findIndex((h) => h.trim() === name);
    if (i < 0) throw new Error(`머리글 "${name}"이 없다`);
    return i;
  };
  return body.map((r, i) => {
    const where = `${i + 2}번째 줄`;
    const get = (name: string) => r[col(name)] ?? '';
    const n = (name: string) => num(`${where} ${name}`, get(name));
    const blank = (...names: string[]) => names.every((x) => get(x).trim() === '');
    const grading = Object.fromEntries(
      GRADING.map(([k, id]) => [id, blank(`${k}_최소`, `${k}_최대`, `${k}_평균`) ? null : [n(`${k}_최소`), n(`${k}_최대`), n(`${k}_평균`)]]),
    ) as CourseStyleRow['grading'];
    const competencies = blank(...COMPETENCIES.map(([k]) => `역량_${k}`)) ? null : (Object.fromEntries(COMPETENCIES.map(([k, id]) => [id, n(`역량_${k}`)])) as NonNullable<CourseStyleRow['competencies']>);
    const code = get('과목코드').trim();
    if (!/^[A-Z][A-Z0-9]{2,9}$/.test(code)) throw new Error(`${where}: 과목코드 "${code}"`);
    return {
      code,
      sections: n('조사한분반수'),
      terms: get('학기').split('·').filter(Boolean).map((t) => termOf(where, t)).sort(),
      grading,
      examShare: n('시험비중_평균'),
      workShare: n('과제발표비중_평균'),
      methods: ids(`${where} 수업방식`, get('수업방식'), METHODS, '·'),
      pedagogy: ids(`${where} 교수법`, get('교수법'), PEDAGOGY, '·'),
      delivery: ids(`${where} 운영방식`, get('운영방식'), DELIVERY, '·'),
      sectionsWith: { ai: n('AI활용_분반'), english: n('영어강의_분반'), capstone: n('캡스톤_분반'), industry: n('산업체연계_분반'), teamTeaching: n('팀티칭_분반') },
      competencies,
      tags: ids(`${where} 스타일태그`, get('스타일태그'), TAGS, '|'),
      varies: get('분반마다다름').trim() === 'Y',
    };
  });
}

export interface StyleBuild {
  courses: CourseStyleRow[];
  /** 교과목 사전에 없어 넣지 않은 과목 수 */
  skipped: number;
  /** 평가 비율 평균의 합이 100이 아닌 과목(값은 그대로 둔다) */
  warnings: { code: string; sum: number }[];
  terms: string[];
}

export function buildStyles(rows: CourseStyleRow[], catalogCodes: ReadonlySet<string>): StyleBuild {
  const seen = new Set<string>();
  for (const r of rows) {
    if (seen.has(r.code)) throw new Error(`과목코드가 두 번 나온다: ${r.code}`);
    seen.add(r.code);
  }
  const courses = rows.filter((r) => catalogCodes.has(r.code)).sort((a, b) => a.code.localeCompare(b.code));
  const warnings = courses
    .map((c) => ({ code: c.code, sum: GRADING.reduce((a, [, id]) => a + (c.grading[id]?.[2] ?? 0), 0) }))
    .filter((w) => w.sum !== 100);
  return { courses, skipped: rows.length - courses.length, warnings, terms: [...new Set(rows.flatMap((r) => r.terms))].sort() };
}

/** 파일 크기를 줄이려고 평가 비율·역량·분반 수를 정해진 순서의 배열로 적는다(lib/curriculum/style.ts가 다시 이름을 붙인다) */
export function compact(c: CourseStyleRow) {
  return {
    code: c.code,
    sections: c.sections,
    terms: c.terms,
    grading: GRADING.map(([, id]) => c.grading[id]),
    examShare: c.examShare,
    workShare: c.workShare,
    methods: c.methods,
    pedagogy: c.pedagogy,
    delivery: c.delivery,
    sectionsWith: [c.sectionsWith.ai, c.sectionsWith.english, c.sectionsWith.capstone, c.sectionsWith.industry, c.sectionsWith.teamTeaching],
    competencies: c.competencies ? COMPETENCIES.map(([, id]) => c.competencies![id]) : null,
    tags: c.tags,
    ...(c.varies ? { varies: true } : {}),
  };
}

export const SOURCE_URL = 'https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp';

export function styleText(b: StyleBuild, csvPath: string, collected: string): string {
  const head = {
    _note: `공개 수업계획서(${b.terms.join('·')})를 과목별로 요약한 ${csvPath}를 scripts/course-style.mts로 옮겼다. 손으로 고치지 않는다. 교과목 사전에 있는 과목만 넣었다(사전에 없는 ${b.skipped}과목은 뺐다). 교수가 적은 계획이라 분반마다 다르고 실제 수업과 다를 수 있다.`,
    _source: [SOURCE_URL],
    _fields: `grading은 ${GRADING.map(([k]) => k).join('·')} 순서의 [최소, 최대, 평균](%, 비었으면 null), competencies는 ${COMPETENCIES.map(([k]) => k).join('·')} 순서의 평균(%), sectionsWith는 AI 활용·영어 강의·캡스톤·산업체 연계·팀티칭 분반 수`,
    collected,
    terms: b.terms,
    warnings: b.warnings,
  };
  return `${JSON.stringify(head, null, 2).replace(/\n}$/, '')},\n  "courses": [\n${b.courses.map((c) => `    ${JSON.stringify(compact(c))}`).join(',\n')}\n  ]\n}\n`;
}

export const DEFAULT_CSV = 'data-sources/school/수업스타일/수업스타일_과목별_2026.csv';
/** 수집한 날(README 제목). 다음 학기 자료를 넣을 때 --collected=YYYY-MM-DD로 바꾼다 */
export const DEFAULT_COLLECTED = '2026-11-27';
export const OUT = 'src/data/curriculum/course-style.json';

function main(argv: string[]) {
  const file = argv.find((a) => !a.startsWith('--')) ?? DEFAULT_CSV;
  const collected = argv.find((a) => a.startsWith('--collected='))?.slice('--collected='.length) ?? DEFAULT_COLLECTED;
  const root = process.cwd();
  const catalog = JSON.parse(readFileSync(join(root, 'src/data/curriculum/catalog.json'), 'utf8')) as { courses: { code: string }[] };
  const built = buildStyles(readStyleCsv(readFileSync(join(root, file), 'utf8')), new Set(catalog.courses.map((c) => c.code)));
  console.log(`과목 ${built.courses.length}개(교과목 사전 ${catalog.courses.length}개 가운데), 사전에 없어 뺀 과목 ${built.skipped}개, 학기 ${built.terms.join('·')} → ${OUT}`);
  console.log(`평가 비율 평균 합이 100이 아닌 과목 ${built.warnings.length}개(값은 그대로): ${built.warnings.slice(0, 8).map((w) => `${w.code}(${w.sum})`).join(', ')}${built.warnings.length > 8 ? ' …' : ''}`);
  if (!argv.includes('--write')) {
    console.log('바뀔 내용만 확인했다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  writeFileSync(join(root, OUT), styleText(built, file, collected));
  console.log(`${OUT}에 썼다.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
