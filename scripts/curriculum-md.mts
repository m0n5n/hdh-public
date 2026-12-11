// 마이크로디그리 과정표(CSV)를 단위 파일(units/md-*.json)과 교과목 사전(catalog.json)으로 바꾸는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/curriculum-md.mts            # 바뀔 내용만 보여 줌
//   node --experimental-strip-types scripts/curriculum-md.mts --write    # 파일에 씀
//   node --experimental-strip-types scripts/curriculum-md.mts <마이크로디그리_과목코드.csv> --write
// 기본 CSV는 data-sources/school/시간표/마이크로디그리_과목코드_2026.csv다(학교 Micro Degree 안내의 과정·과목 구성에 시간표 과목코드를 이름으로 붙인 표).
// 쓴 뒤에는 scripts/curriculum-timetable.mts --write로 새 과목의 최근 개설 정보를 넣고 npm test를 돌린다.
//
// 정한 것:
// - 과목코드 칸이 비어 있는 과목(시간표에 없음, "같은 이름 과목코드 여럿")은 과목코드를 고르지 않고 uncodedCourses(이름)에 둔다. 과목코드를 지어내지 않는다.
// - 유형(유형1 융합형·현장연계형·대학공동형, 유형2 현장심화형)과 이수 학점 9학점은 학교 안내 원문대로 단위의 md에 적는다.
// - 과목 사전에 없는 과목은 시간표의 과목명·학점·개설 학기로 더한다(여름학기는 1학기, 겨울학기는 2학기로 본다. 이미 있는 과목은 바꾸지 않는다).
// - 단위 파일에 사람이 적은 메모(_note, _unverified)와 이름·소속·키워드가 있으면 남긴다. 과정을 처음 넣을 때만 이 도구가 메모를 쓴다.
// 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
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

/** 과정 이름 → 단위 ID. 한 번 정하면 바꾸지 않는다(로드맵·가상 학생이 이 ID를 쓴다). 새 과정은 여기에 한 줄 더한다 */
export const MD_IDS: Record<string, string> = {
  'Dual Editor': 'md-dual-editor',
  'AI 활용': 'md-ai',
  '의료 데이터 처리 MD': 'md-medical-data',
  '비전공자를 위한 창의적 문제해결 데이터 활용 과정': 'md-data-problem-solving',
  'Physical AI MD': 'md-physical-ai',
  '안전·신뢰 AI 전문가 과정': 'md-trustworthy-ai',
  '온디바이스 인공지능 시스템 MD': 'md-on-device-ai',
  '이동약자 이동편의 증진 MD': 'md-mobility',
  'SAP ABAP 프로그래밍': 'md-sap-abap',
  '글로벌비즈니스 현장연계 과정': 'md-global-business',
  '마케팅 현장연계 과정': 'md-marketing',
  '확장현실 전문과정': 'md-xr',
  '클라우드컴퓨팅 서비스 전문과정': 'md-cloud',
  '글로벌 브랜드 이노베이션 코랩': 'md-global-brand',
  '개인정보보호 실무': 'md-privacy',
  '[HS-한컴] 데이터분석 시각화 전문가 과정': 'md-hancom-data-viz',
  '[HS-산업체] AI Core+NVidia MD': 'md-ai-core-nvidia',
  '과학기술 융합기초': 'md-science-tech',
  '예비창업 MD': 'md-startup-pre',
  '실전응용창업 MD': 'md-startup-applied',
  '[HS-한컴] 미래사회와 AI 디지털 업무혁신 MD': 'md-hancom-digital-work',
  'SAP 비즈니스 아카데미': 'md-sap-business',
  'AI전문과정': 'md-ai-expert',
  '만화/웹툰 전문가과정': 'md-webtoon',
  '디지털 사진 & 영상촬영 아카데미': 'md-photo-video',
  '영상CG & 시각효과 전문가 과정': 'md-vfx',
  '심리상담 전문가 과정': 'md-counseling',
  '창업 & 프랜차이즈 아카데미': 'md-franchise',
  '전기기사 전문과정 MD': 'md-electrical',
};

export const MD_SOURCE = 'https://hansung.ac.kr/hansung/6215/subview.do';
export const TIMETABLE_SOURCE = 'https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp';

/** 학교 안내(Micro Degree과정, 2026-11-27 원문)의 유형별 이수체계 */
export const MD_FORMS = {
  융합형: { type: '유형1', category: '전공선택', note: '학제간 융합 및 트랙 간 협력형. 융합선택 또는 융합교양 1과목 이상 필수 수강' },
  현장연계형: { type: '유형1', category: '전공선택', note: '트랙과 현장 연계협력형. 프리인턴십 또는 캡스톤디자인 교과목 포함' },
  대학공동형: { type: '유형1', category: '일반교양', note: '타 대학과 공동으로 운영하는 대학 간 협력 교과과정' },
  현장심화형: { type: '유형2', category: 'MD전공선택', note: '2개 트랙 전공 외에 추가 선택 이수. 매 학년도 12월~1월 다전공 이수신청, 1년 안에 이수' },
} as const;
export type MdForm = keyof typeof MD_FORMS;

export interface MdRow {
  md: string;
  form: MdForm;
  name: string;
  code: string;
  ttName: string;
  credits: number;
  terms: string[];
  remark: string;
}

/** "(유형1) 융합형", "(유형 2) 현장심화형" → 융합형, 현장심화형 */
export function formOf(text: string): MdForm {
  const form = Object.keys(MD_FORMS).find((f) => text.includes(f));
  if (!form) throw new Error(`유형을 알 수 없다: "${text}"`);
  return form as MdForm;
}

export function readMdCsv(text: string): MdRow[] {
  const [head, ...body] = parseCsv(text);
  const col = (name: string) => {
    const i = head.findIndex((h) => h.trim() === name);
    if (i < 0) throw new Error(`머리글 "${name}"이 없다.`);
    return i;
  };
  const c = { md: col('MD과정'), form: col('유형'), name: col('과목명(학교 페이지)'), code: col('과목코드'), ttName: col('시간표 과목명'), credits: col('학점'), terms: col('개설학기(2025~2026)'), remark: col('비고') };
  return body.map((r) => ({
    md: r[c.md].trim(),
    form: formOf(r[c.form]),
    name: r[c.name].trim(),
    code: r[c.code].trim(),
    ttName: r[c.ttName].trim(),
    credits: Number(r[c.credits] || 0),
    terms: r[c.terms].trim().split(/\s+/).filter(Boolean),
    remark: r[c.remark].trim(),
  }));
}

/** 시간표 학기(20251, 20263 …) → 열리는 학기. 여름(3)은 1학기, 겨울(4)은 2학기로 본다 */
export function offeredOf(terms: string[]): (1 | 2)[] {
  const out = new Set<1 | 2>();
  for (const t of terms) out.add(t.endsWith('1') || t.endsWith('3') ? 1 : 2);
  return [...out].sort();
}

export interface Course {
  code: string;
  name: string;
  credits: number;
  offered: (1 | 2)[];
  [k: string]: unknown;
}
export interface MdUnit {
  id: string;
  name: string;
  kind: 'md';
  affiliation: string;
  college: null;
  keywords: string[];
  _note?: string;
  _source: string[];
  _unverified?: string[];
  md: { type: string; form: MdForm; credits: number; category: string };
  versions: { years: { from: number }; operatingYears: number[]; courses: { code: string; category: string }[]; uncodedCourses: string[]; prerequisites: unknown[] }[];
}

export interface MdBuild {
  units: MdUnit[];
  /** 과목 사전에 새로 더할 과목 */
  added: Course[];
  warnings: string[];
}

/** 과정마다 단위를 만든다. prev는 지금 있는 단위 파일(메모와 이름을 남긴다), catalog는 지금 과목 사전 */
export function buildMd(rows: MdRow[], catalog: Course[], prev: Map<string, Record<string, unknown>> = new Map(), year = 2026): MdBuild {
  const known = new Map(catalog.map((c) => [c.code, c]));
  const added = new Map<string, Course>();
  const warnings: string[] = [];
  const order: string[] = [];
  const byMd = new Map<string, MdRow[]>();
  for (const r of rows) {
    if (!byMd.has(r.md)) {
      byMd.set(r.md, []);
      order.push(r.md);
    }
    byMd.get(r.md)!.push(r);
  }
  const units = order.map((md) => {
    const id = MD_IDS[md];
    if (!id) throw new Error(`과정 "${md}"의 단위 ID가 없다. scripts/curriculum-md.mts의 MD_IDS에 한 줄 더한다.`);
    const list = byMd.get(md)!;
    const form = list[0].form;
    const courses: { code: string; category: string }[] = [];
    const uncoded: string[] = [];
    const many: string[] = [];
    for (const r of list) {
      if (!r.code) {
        if (!uncoded.includes(r.name)) uncoded.push(r.name);
        if (r.remark.startsWith('같은 이름 과목코드 여럿')) many.push(`${r.name}(${r.remark.replace(/^같은 이름 과목코드 여럿:\s*/, '')})`);
        continue;
      }
      if (courses.some((c) => c.code === r.code)) continue;
      // 마이크로디그리 판정은 과목코드로만 세므로 category는 쓰지 않는다(형식을 맞추려고 전공선택으로 적는다)
      courses.push({ code: r.code, category: '전공선택' });
      if (!known.has(r.code) && !added.has(r.code)) {
        if (!(r.credits >= 1 && r.credits <= 4) || r.terms.length === 0) {
          warnings.push(`${md} ${r.code} ${r.ttName}: 학점(${r.credits})이나 개설 학기가 없어 과목 사전에 넣지 못했다.`);
          courses.pop();
          if (!uncoded.includes(r.name)) uncoded.push(r.name);
          continue;
        }
        added.set(r.code, { code: r.code, name: r.ttName || r.name, credits: r.credits, offered: offeredOf(r.terms) });
      }
    }
    const old = prev.get(id) ?? {};
    const info = MD_FORMS[form];
    const unverified = (old._unverified as string[] | undefined) ?? [
      ...(uncoded.length > 0 ? [`과목코드를 찾지 못한 과목 ${uncoded.length}개(${uncoded.join(', ')})는 uncodedCourses에 두었다. 이수 여부를 계산하지 못하므로 스마트융합교육센터 확인 필요.`] : []),
      ...(many.length > 0 ? [`같은 이름의 과목코드가 여럿이라 고르지 않은 과목: ${many.join(', ')}.`] : []),
      ...(info.type === '유형2' ? ['유형2(현장심화형)는 2개 트랙 전공 외에 추가로 이수하는 과정이고 다전공 이수신청이 필요하다. 지금 계산은 MD 과목 학점을 일반선택으로 센다(확인 필요).'] : []),
      ...(form === '융합형' ? ['융합형은 "융합선택 또는 융합교양 1과목 이상 필수 수강" 조건이 있다. 이 조건은 계산하지 않는다(확인 필요).'] : []),
    ];
    const coded = courses.reduce((a, c) => a + (known.get(c.code)?.credits ?? added.get(c.code)?.credits ?? 0), 0);
    if (coded < 9) warnings.push(`${md}: 과목코드를 찾은 과목이 ${coded}학점이라 9학점을 채울 수 없다.`);
    const unit: MdUnit = {
      id,
      name: (old.name as string | undefined) ?? md,
      kind: 'md',
      affiliation: (old.affiliation as string | undefined) ?? '스마트융합교육센터',
      college: null,
      keywords: (old.keywords as string[] | undefined) ?? [],
      _note:
        (old._note as string | undefined) ??
        `과정 이름·유형·과목 구성은 학교 Micro Degree과정 안내(${MD_SOURCE}, 2026-11-27 원문은 data-sources/school/학사안내)의 ${year}학년도 운영 과정 그대로다. 과목코드·학점은 2025~2026 학교 시간표(${TIMETABLE_SOURCE})에서 과목명으로 찾았다(data-sources/school/시간표/마이크로디그리_과목코드_${year}.csv). scripts/curriculum-md.mts로 넣었다. 마이크로디그리 판정은 과목코드로만 세므로 category는 쓰지 않는다(형식을 맞추려고 전공선택으로 적었다).`,
      _source: (old._source as string[] | undefined) ?? [MD_SOURCE, TIMETABLE_SOURCE],
      ...(unverified.length > 0 ? { _unverified: unverified } : {}),
      md: { type: info.type, form, credits: 9, category: info.category },
      versions: [{ years: { from: 2017 }, operatingYears: [year], courses, uncodedCourses: uncoded, prerequisites: [] }],
    };
    return unit;
  });
  return { units, added: [...added.values()], warnings };
}

/** catalog.json을 한 과목 한 줄로(기존 파일과 같은 모양) 쓴다. scripts/curriculum-csv.mts의 catalogText와 같다 */
export function catalogText(note: string | undefined, courses: Course[]): string {
  const lines = courses.map((c) => `    ${JSON.stringify(c).replace(/":/g, '": ').replace(/,"/g, ', "').replace(/,(\d)/g, ', $1').replace(/^\{/, '{ ').replace(/\}$/, ' }')}`);
  return `{\n${note ? `  "_note": ${JSON.stringify(note)},\n` : ''}  "courses": [\n${lines.join(',\n')}\n  ]\n}\n`;
}

/** units/index.ts를 폴더의 JSON 파일 목록으로 다시 만든다(scripts/curriculum-csv.mts와 같다) */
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

export const DEFAULT_CSV = 'data-sources/school/시간표/마이크로디그리_과목코드_2026.csv';

/** 단위 파일 키 순서: 머리 칸 → 메모 → md → versions(다른 단위 파일과 같은 모양) */
export function unitText(u: MdUnit, prev: Record<string, unknown>): string {
  const { versions, md, ...head } = u;
  // 사람이 더 적은 메모(_로 시작하는 다른 키)도 남긴다
  const extra = Object.fromEntries(Object.entries(prev).filter(([k]) => k.startsWith('_') && !(k in head)));
  // 이미 있던 판의 prerequisites(다른 도구가 넣은 것)는 남긴다
  const oldVersions = (prev.versions as { prerequisites?: unknown[] }[] | undefined) ?? [];
  const merged = versions.map((v, i) => ({ ...v, prerequisites: oldVersions[i]?.prerequisites ?? v.prerequisites }));
  return `${JSON.stringify({ ...head, ...extra, md, versions: merged }, null, 2)}\n`;
}

function main(argv: string[]) {
  const file = argv.find((a) => !a.startsWith('--')) ?? DEFAULT_CSV;
  const write = argv.includes('--write');
  const root = process.cwd();
  const dir = join(root, 'src/data/curriculum');
  const unitDir = join(dir, 'units');
  const catalog = JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8')) as { _note?: string; courses: Course[] };
  const prev = new Map<string, Record<string, unknown>>();
  for (const id of Object.values(MD_IDS)) {
    const path = join(unitDir, `${id}.json`);
    if (existsSync(path)) prev.set(id, JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>);
  }
  const result = buildMd(readMdCsv(readFileSync(join(root, file), 'utf8')), catalog.courses, prev);
  for (const w of result.warnings) console.log(`주의: ${w}`);
  const full = result.units.filter((u) => u.versions[0].uncodedCourses.length === 0);
  console.log(`과정 ${result.units.length}개(과목코드를 모두 찾은 과정 ${full.length}개), 과목 사전에 더할 과목 ${result.added.length}개`);
  console.log(`모두 찾은 과정: ${full.map((u) => u.name).join(', ')}`);
  if (!write) {
    console.log('바뀔 내용만 확인했다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  for (const u of result.units) writeFileSync(join(unitDir, `${u.id}.json`), unitText(u, prev.get(u.id) ?? {}));
  writeFileSync(join(dir, 'catalog.json'), catalogText(catalog._note, [...catalog.courses, ...result.added]));
  writeFileSync(join(unitDir, 'index.ts'), unitIndexText(readdirSync(unitDir).filter((f) => f.endsWith('.json'))));
  console.log('썼다. 이제 scripts/curriculum-timetable.mts --write와 npm test를 돌린다.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
