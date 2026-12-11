// 대학원 자료(CSV)를 대학원 안내 데이터(src/data/grad/departments.json, faculty-fields.json)로 바꾸는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/grad-import.mts            # 맞춘 단위와 못 맞춘 줄만 보여 줌
//   node --experimental-strip-types scripts/grad-import.mts --write    # 파일에 씀
//
// 입력(data-sources/school/대학원/, 2026-11-27 수집, 설명은 그 폴더 README.md)
//   일반대학원_학과_2026-11-27.csv        일반대학원 28개 학과(계열별)와 가까운 학부 트랙·학과(HDH 추정)
//   트랙별_교수_전공분야_2026-11-27.csv  단과대학 홈페이지 트랙·학과별 교수소개 69쪽에서 센 값(이름·연락처 없음)
// 그리고 src/data/curriculum/directory.json(학교 트랙·학과 목록과 단위 id).
//
// 교수소개 줄은 "소속" 칸 이름으로 directory.json 단위와 맞춘다. "과목표 페이지" 칸은 교수소개 번호 + 1로 추정한 값이라
// 몇 곳이 어긋나서, 같은 단위에 줄이 여럿 걸릴 때만 고르는 데 쓴다(과목표 주소가 같은 줄 → 같은 단과대학 줄 → 앞 줄).
// 못 맞춘 줄(교수 0명, 단위 id 없음, 이름이 다름, 같은 단위의 다른 줄)은 넣지 않고 아래 출력과 PR 설명에 남긴다.
// 교수 이름·전화·이메일·연구실 위치·개인 홈페이지 주소는 원자료에 없고 여기서도 만들지 않는다.
// 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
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

function records(text: string): Record<string, string>[] {
  const [head, ...body] = parseCsv(text);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

/** src/lib/curriculum/directory.ts의 nameKey와 같은 규칙(띄어쓰기·가운뎃점·&를 빼고 비교) */
export const nameKey = (s: string) => s.normalize('NFC').replace(/[\sㆍ·‧・&]/g, '').toLowerCase();

export interface DirUnit {
  name: string;
  unitId: string | null;
  url: string;
}

/** 주소를 비교할 모양으로(https://www. 차이를 없앤다) */
const urlKey = (u: string) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
/** 주소의 단과대학 부분(HmnArt, SclScn, Design, Engineering, CreCon …) */
const collegeOf = (u: string) => urlKey(u).split('/')[1] ?? '';

export interface FacultyRow {
  facultyPage: string;
  coursePageGuess: string;
  label: string;
  professors: number;
  ranks: { rank: string; count: number }[];
  fields: string[];
  withLabSite: number;
}

export function facultyRows(text: string): FacultyRow[] {
  return records(text).map((r) => ({
    facultyPage: r['교수소개페이지'],
    coursePageGuess: r['과목표페이지(추정=번호+1)'],
    label: r['소속(페이지 표기)'],
    professors: Number(r['교수 수'] || 0),
    ranks: (r['교수·부교수·조교수 등'] || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => {
        const m = /^(.+?)\s+(\d+)$/.exec(x);
        return m ? { rank: m[1], count: Number(m[2]) } : { rank: x, count: 0 };
      }),
    fields: (r['전공 분야(중복 제거)'] || '')
      .split('·')
      .map((x) => x.trim())
      .filter(Boolean),
    withLabSite: Number(r['홈페이지 링크 있는 교수 수'] || 0),
  }));
}

export type UnmatchedReason = 'no-professors' | 'no-unit-id' | 'no-name-match' | 'duplicate';
export interface FacultyMatch {
  matched: { unitId: string; row: FacultyRow; coursePageAgrees: boolean }[];
  unmatched: { row: FacultyRow; reason: UnmatchedReason; detail: string }[];
}

/**
 * 교수소개 줄 → 단위. 이름(nameKey)이 같은 단위만 맞춘다. 이름은 같은데 단위 id가 없으면(HDH가 아직 과목표를 넣지 못한 단위) 넣지 않는다.
 * 같은 단위에 여러 줄이 걸리면 과목표 주소가 같은 줄, 같은 단과대학 줄, 앞 줄 순으로 하나만 남긴다.
 */
export function matchFaculty(rows: FacultyRow[], units: DirUnit[]): FacultyMatch {
  const unmatched: FacultyMatch['unmatched'] = [];
  const candidates = new Map<string, { row: FacultyRow; unit: DirUnit; order: number }[]>();
  rows.forEach((row, order) => {
    if (row.professors === 0 || row.label === '') {
      unmatched.push({ row, reason: 'no-professors', detail: '교수 0명(페이지가 비어 있음)' });
      return;
    }
    const same = units.filter((u) => nameKey(u.name) === nameKey(row.label));
    const withId = same.filter((u) => u.unitId !== null);
    if (withId.length === 0) {
      unmatched.push(same.length > 0 ? { row, reason: 'no-unit-id', detail: `학교 목록의 "${same[0].name}"은 HDH 단위 id가 없음(과목표 미지원)` } : { row, reason: 'no-name-match', detail: '학교 목록에 같은 이름의 트랙·학과가 없음' });
      return;
    }
    // 같은 이름 단위가 둘 이상이면 과목표 주소가 같은 것, 없으면 같은 단과대학 것
    const unit = withId.find((u) => urlKey(u.url) === urlKey(row.coursePageGuess)) ?? withId.find((u) => collegeOf(u.url) === collegeOf(row.facultyPage)) ?? withId[0];
    const list = candidates.get(unit.unitId!) ?? [];
    list.push({ row, unit, order });
    candidates.set(unit.unitId!, list);
  });
  const matched: FacultyMatch['matched'] = [];
  for (const [unitId, list] of candidates) {
    const score = (x: (typeof list)[number]) => (urlKey(x.unit.url) === urlKey(x.row.coursePageGuess) ? 2 : collegeOf(x.unit.url) === collegeOf(x.row.facultyPage) ? 1 : 0);
    const best = [...list].sort((a, b) => score(b) - score(a) || a.order - b.order)[0];
    matched.push({ unitId, row: best.row, coursePageAgrees: urlKey(best.unit.url) === urlKey(best.row.coursePageGuess) });
    for (const x of list) if (x !== best) unmatched.push({ row: x.row, reason: 'duplicate', detail: `같은 단위(${unitId})에 더 맞는 줄(${best.row.facultyPage})이 있음` });
  }
  matched.sort((a, b) => rows.indexOf(a.row) - rows.indexOf(b.row));
  return { matched, unmatched };
}

/**
 * 일반대학원 CSV의 "가까운 학부 트랙·학과" 칸에서 쉼표로 나눌 수 없는 표기를 학교 목록 이름으로 푼다.
 * 칸 전체가 HDH 추정이므로 이 풀이도 추정이다(대학원 교학팀 확인 필요).
 */
export const NEAR_ALIASES: Record<string, string[]> = {
  '문학문화콘텐츠트랙·학과': ['문학문화콘텐츠트랙', '문학문화콘텐츠학과'],
  '동양화·서양화·무용 전공': ['동양화전공', '서양화전공', '한국무용전공', '현대무용전공', '발레전공'],
  '한국무용·현대무용·발레전공': ['한국무용전공', '현대무용전공', '발레전공'],
  '기업경영트랙(마케팅)': ['기업경영트랙'],
  '(가까운 학부 단위 확인 필요)': [],
};

export interface GradDepartment {
  id: string;
  name: string;
  field: string;
  nearUnits: string[];
  /** 원문 칸에 있지만 HDH 단위 id로 맞추지 못한 이름(학교 목록에 id가 없거나 없는 이름) */
  nearUnmatched: string[];
  _hdhGuess: true;
}

export function buildDepartments(text: string, units: DirUnit[]): GradDepartment[] {
  return records(text).map((r, i) => {
    const raw = r['가까운 학부 트랙·학과(HDH 추정, 대학원 교학팀 확인 필요)'] ?? '';
    const names = raw
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
      .flatMap((x) => NEAR_ALIASES[x] ?? [x]);
    const nearUnits: string[] = [];
    const nearUnmatched: string[] = [];
    for (const n of names) {
      const u = units.find((x) => x.unitId !== null && nameKey(x.name) === nameKey(n));
      if (u) {
        if (!nearUnits.includes(u.unitId!)) nearUnits.push(u.unitId!);
      } else if (!nearUnmatched.includes(n)) nearUnmatched.push(n);
    }
    return { id: `gd-${String(i + 1).padStart(2, '0')}`, name: r['일반대학원 학과'], field: r['계열'], nearUnits, nearUnmatched, _hdhGuess: true };
  });
}

/** 특수대학원 7개(https://www.hansung.ac.kr/hansung/6093/subview.do, README의 "경영·행정·예술·국방과학·지식서비스&컨설팅·부동산·교육대학원") */
export const SPECIAL_SCHOOLS = ['경영대학원', '행정대학원', '예술대학원', '국방과학대학원', '지식서비스&컨설팅대학원', '부동산대학원', '교육대학원'];

const REASON_TEXT: Record<UnmatchedReason, string> = { 'no-professors': '교수 0명', 'no-unit-id': '단위 id 없음', 'no-name-match': '이름 다름', duplicate: '같은 단위의 다른 줄' };

function main() {
  const dir = join('data-sources', 'school', '대학원');
  const write = process.argv.includes('--write');
  const directory = JSON.parse(readFileSync(join('src', 'data', 'curriculum', 'directory.json'), 'utf8')) as { units: DirUnit[] };
  const departments = buildDepartments(readFileSync(join(dir, '일반대학원_학과_2026-11-27.csv'), 'utf8'), directory.units);
  const rows = facultyRows(readFileSync(join(dir, '트랙별_교수_전공분야_2026-11-27.csv'), 'utf8'));
  const { matched, unmatched } = matchFaculty(rows, directory.units);
  console.log(`일반대학원 ${departments.length}개 학과, 특수대학원 ${SPECIAL_SCHOOLS.length}개. 교수소개 ${rows.length}줄 가운데 ${matched.length}개 단위를 맞춤, ${unmatched.length}줄 못 맞춤`);
  for (const m of matched) if (!m.coursePageAgrees) console.log(`  과목표 추정 어긋남(이름으로 맞춤) ${m.row.facultyPage} ${m.row.label} → ${m.unitId}`);
  for (const u of unmatched) console.log(`  못 맞춤(${REASON_TEXT[u.reason]}) ${u.row.facultyPage} "${u.row.label}": ${u.detail}`);
  for (const d of departments) if (d.nearUnmatched.length > 0) console.log(`  ${d.name}: 단위 id 없는 이름 ${d.nearUnmatched.join(', ')}`);
  if (!write) return;
  const out = join('src', 'data', 'grad');
  mkdirSync(out, { recursive: true });
  const departmentsJson = {
    _note: '한성대학교 일반대학원 학과(계열별)와 가까운 학부 단위. scripts/grad-import.mts가 data-sources/school/대학원/일반대학원_학과_2026-11-27.csv와 directory.json으로 만든다. 손으로 고치지 않는다. 학위과정(석사·박사)은 원문 목록에 없어 넣지 않았다. 학과 사무실 위치·전화는 넣지 않는다(학교 페이지 링크로).',
    _source: ['https://www.hansung.ac.kr/hansung/6092/subview.do', 'https://www.hansung.ac.kr/hansung/6093/subview.do'],
    _hdhGuess: true,
    _unverified: '가까운 학부 단위(nearUnits)는 HDH가 학과 이름·분야로 짝지은 추정이다. 대학원 교학팀 확인 필요.',
    collectedAt: '2026-11-27',
    pages: { general: 'https://www.hansung.ac.kr/hansung/6092/subview.do', special: 'https://www.hansung.ac.kr/hansung/6093/subview.do' },
    departments,
    specialSchools: SPECIAL_SCHOOLS.map((name) => ({ name })),
  };
  const facultyJson = {
    _note: '트랙·학과별 교수 수, 직위별 수, 전공 분야, 홈페이지(대개 연구실 사이트) 링크가 있는 교수 수. 단과대학 홈페이지 교수소개 쪽에서 센 값(data-sources/school/대학원/트랙별_교수_전공분야_2026-11-27.csv)을 scripts/grad-import.mts가 소속 이름으로 단위와 맞춰 만든다. 손으로 고치지 않는다. 교수 이름·연락처·연구실 위치·개인 홈페이지 주소는 없다(교수소개 공식 페이지 주소만).',
    _source: ['https://www.hansung.ac.kr/HmnArt/index.do', 'https://www.hansung.ac.kr/SclScn', 'https://www.hansung.ac.kr/Design', 'https://www.hansung.ac.kr/Engineering', 'https://www.hansung.ac.kr/CreCon'],
    _unverified: '"연구실 사이트가 있는 교수 수"는 교수소개에 홈페이지 링크가 있는 교수 수로 어림한 값이다(학교에 따로 연구실 목록이 없음).',
    collectedAt: '2026-11-27',
    units: Object.fromEntries(
      matched.map((m) => [m.unitId, { label: m.row.label, professors: m.row.professors, ranks: m.row.ranks, fields: m.row.fields, withLabSite: m.row.withLabSite, facultyPage: m.row.facultyPage }]),
    ),
  };
  writeFileSync(join(out, 'departments.json'), JSON.stringify(departmentsJson, null, 2) + '\n');
  writeFileSync(join(out, 'faculty-fields.json'), JSON.stringify(facultyJson, null, 2) + '\n');
  console.log(`썼다: ${out}/departments.json, ${out}/faculty-fields.json`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
