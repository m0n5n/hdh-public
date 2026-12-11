// 학교 비교과 프로그램 연간 목록(CSV)과 스마트자기관리시스템 모집 목록(CSV)을 src/data/extracurricular/programs.json으로 바꾸는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/extracurricular/import-annual.mts <연간목록.csv> [<모집중_YYYY-MM-DD.csv>] [<실제역량_매칭.csv>] [--track=<트랙_상시.csv>]  # 요약만 보여 줌
//   node --experimental-strip-types scripts/extracurricular/import-annual.mts ... --write  # 파일에 씀
// 핵심역량의 우선순위: 모집 목록 > 실제역량 매칭 CSV(스마트자기관리시스템 상세 페이지의 핵심역량 지수) > HDH 추정.
// 그다음 npm test로 형식 검사와 가상 학생 기대값을 돌린다. 바꾸는 규칙은 docs/extracurricular-import.md, 추정한 규칙은 docs/decisions.md 26.
//
// programs.json의 programs, recruiting, updatedAt만 새로 쓰고 competencies, talent는 그대로 둔다.
// 같은 CSV를 다시 넣으면 같은 파일이 나온다(id는 운영부서와 프로그램명의 해시).
// 이 파일은 src의 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게). 단위 이름과 키워드는 단위 JSON에서 읽는다.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export interface Period { from: string; to: string }
export type Unverified = 'competencies' | 'offered' | 'grades' | 'units' | 'type' | 'copied';

export interface Program {
  id: string;
  name: string;
  type: string;
  competencies: string[];
  competenciesNote?: string;
  points: number;
  pointsNote?: string;
  offered: (1 | 2)[];
  keywords: string[];
  units: string[];
  grades: { from: number; to: number };
  repeatable: boolean;
  international: boolean;
  department: string;
  area: string;
  note?: string;
  applyPeriod?: Period;
  runPeriod?: Period;
  certified?: boolean;
  url?: string;
  asOf?: string;
  source?: string;
  _unverified?: Unverified[];
}

export interface Recruiting {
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

export interface UnitInfo { id: string; name: string; keywords: string[] }

// ---------- CSV ----------

/** 따옴표 안의 쉼표·줄바꿈·따옴표와 BOM을 처리한다. 빈 줄은 버린다 */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

/** UTF-8로 읽고, 깨지면 엑셀 "CSV"(CP949)로 읽는다 */
export function decode(bytes: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  return utf8.includes('�') ? new TextDecoder('euc-kr').decode(bytes) : utf8;
}

function toRecords(table: string[][], required: string[], file: string): Record<string, string>[] {
  const [head, ...body] = table;
  const header = (head ?? []).map((h) => h.trim());
  const missing = required.filter((r) => !header.includes(r));
  if (missing.length > 0) throw new Error(`${file}: 머리글이 빠졌다(${missing.join(', ')})`);
  return body.map((cells) => Object.fromEntries(header.map((h, i) => [h, (cells[i] ?? '').trim()])));
}

export const ANNUAL_HEADERS = ['영역', '운영부서', '프로그램명', '중분류', '학기', '포인트', '기타'];
export const MATCH_HEADERS = ['운영부서', '프로그램명', '실제핵심역량', '기준연도', '인재인증(시스템)', '학년(시스템)', '맞춘방법'];
export const TRACK_HEADERS = ['단위', '운영부서', '프로그램명', '중분류', '학기', '포인트', '포인트기준', '내용', '출처', '메모'];
export const RECRUIT_HEADERS = ['프로그램번호', '프로그램명', '운영부서', '비교과포인트', '신청단위', '신청기간', '운영기간', '핵심역량', '분류', '인재인증', '상세주소'];

// ---------- 바꾸는 규칙 ----------

/** 학교 표의 가운뎃점(· U+00B7, ‧ U+2027)을 앱의 유형 표기(ㆍ U+318D)로 */
export function typeOf(middle: string): string {
  return middle.normalize('NFC').replace(/[·‧・]/g, 'ㆍ').trim();
}

/** 학기 표기 → offered. 방학 활동은 규정상 하계는 1학기, 동계는 2학기에 든다. 미정·상시는 [1, 2]로 두고 확인 필요 */
export function offeredOf(label: string): { offered: (1 | 2)[]; unverified: boolean } {
  const s = label.replace(/\s/g, '');
  const table: Record<string, (1 | 2)[]> = {
    '1학기': [1],
    '2학기': [2],
    '1,2학기': [1, 2],
    하계방학: [1],
    동계방학: [2],
    '하계/동계방학': [1, 2],
  };
  if (table[s]) return { offered: table[s], unverified: false };
  if (s === '미정' || s === '상시') return { offered: [1, 2], unverified: true };
  throw new Error(`모르는 학기 표기: "${label}"`);
}

/** "30" → 30, "10~50" → 10(범위는 pointsNote) */
export function pointsOf(text: string): { points: number; pointsNote?: string } {
  const s = text.replace(/\s/g, '');
  const m = /^(\d+)(?:[~\-–](\d+))?$/.exec(s);
  if (!m) throw new Error(`모르는 포인트 표기: "${text}"`);
  const lo = Number(m[1]);
  if (m[2] === undefined) return { points: lo };
  return { points: Math.min(lo, Number(m[2])), pointsNote: `${m[1]}~${m[2]}` };
}

/** "p26-" + 운영부서와 프로그램명의 sha1 앞 8자리 */
export function idOf(department: string, name: string): string {
  const key = `${department.normalize('NFC').trim()}|${name.normalize('NFC').trim()}`;
  return `p26-${createHash('sha1').update(key, 'utf8').digest('hex').slice(0, 8)}`;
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
const bySchoolOrder = (ids: Iterable<string>) => [...new Set(ids)].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));

/** 모집 목록의 "융합능력·자기관리능력" → ['convergence', 'self-management'] */
export function competenciesFromText(text: string): string[] {
  const ids = text.split(/[·‧,ㆍ]/).map((t) => {
    const n = t.replace(/\s/g, '');
    const hit = COMPETENCY_IDS.find(([name]) => name === n);
    if (!hit) throw new Error(`모르는 핵심역량: "${t}"`);
    return hit[1];
  });
  return bySchoolOrder(ids);
}

/**
 * 모집 목록에 없는 프로그램의 역량을 이름·유형·영역으로 추정한다(HDH 추정, docs/decisions.md 26).
 * 이름에서 찾은 역량을 먼저, 유형·영역으로 찾은 역량을 뒤에 두고 앞에서 세 개까지. 학교가 정한 순서로 돌려준다.
 */
const NAME_RULES: [string, RegExp][] = [
  ['global-communication', /글로벌|외국|유학생|국제|영어|English|어학|Global|해외|Conversation|토익|TOEIC|한국어|언어/i],
  ['global-citizenship', /봉사|ESG|인권|장애|폭력예방|성평등|다문화|캠페인|현충원|안보|나눔|지역사회|환경/],
  ['creativity', /창업|아이디어|경진|해커톤|공모|디자인|창의|콘텐츠|영상|프로젝트|3D|작품/],
  ['convergence', /융합|AI|인공지능|코딩|데이터|SW|소프트웨어|학술|세미나|전공|트랙|캡스톤|프로그래밍/],
  ['interpersonal', /멘토링|소모임|짝선배|간담회|MT|총회|동아리|리더십|튜터링|버디|서포터즈|홍보대사|학생회/],
  ['self-management', /진로|취업|상담|검사|학습|컨설팅|자기|면접|커리어|자격|설계/],
];
const TYPE_RULES: Record<string, string> = {
  봉사: 'global-citizenship',
  '공모전ㆍ대회': 'creativity',
  '소모임ㆍ멘토링': 'interpersonal',
  '상담ㆍ검사': 'self-management',
  '어학ㆍ자격': 'global-communication',
};
const AREA_RULES: Record<string, string> = {
  전공역량강화: 'convergence',
  창업역량강화: 'creativity',
  학습역량강화: 'self-management',
  '심리·상담역량강화': 'self-management',
  '진로·취업역량강화': 'self-management',
};
export function estimateCompetencies(name: string, type: string, area: string): string[] {
  const fromName = NAME_RULES.filter(([, re]) => re.test(name)).map(([id]) => id);
  const fromKind = [TYPE_RULES[type], AREA_RULES[area.normalize('NFC')]].filter((x): x is string => !!x);
  const picked = [...new Set([...fromName, ...fromKind])].slice(0, 3);
  return bySchoolOrder(picked.length > 0 ? picked : ['self-management']);
}

const squash = (s: string) => s.normalize('NFC').replace(/[\sㆍ·‧・]/g, '');
const SUFFIX = /(트랙|학과|전공|마이크로디그리)$/;

/**
 * 프로그램명에 앱에 있는 단위 이름이 들어 있으면 그 단위를 잇는다.
 * "경제금융투자트랙"처럼 이름 전체가 있거나, "기업경제분석/금융데이터분석 경제금융투자트랙"의 "기업경제분석"처럼
 * 핵심 이름(트랙·학과·전공을 뗀 것)과 같은 종류 낱말(트랙·학과·전공)이 함께 있으면 잇는다.
 * 핵심 이름은 다른 단위의 이름 전체에 들어 있는 부분에서는 찾지 않는다
 * ("뷰티디자인매니지먼트학과" 안의 "뷰티디자인"으로 뷰티디자인학과를 잇지 않는다).
 */
export function unitsOf(name: string, units: UnitInfo[]): string[] {
  const n = squash(name);
  const parts = units.map((u) => {
    const full = squash(u.name);
    const suffix = SUFFIX.exec(full)?.[1];
    return { id: u.id, full, suffix, core: suffix ? full.slice(0, -suffix.length) : full };
  });
  const fullHits = parts.filter((p) => n.includes(p.full));
  const masked = fullHits.reduce((s, p) => s.split(p.full).join('|'), n);
  return parts
    .filter((p) => fullHits.includes(p) || (!!p.suffix && p.core.length >= 2 && masked.includes(p.core) && n.includes(p.suffix)))
    .map((p) => p.id);
}

/** 이름에서 찾는 키워드(단위 키워드 + 희망 직무에 들어갈 만한 낱말). 이름에 그대로 들어 있는 것만 */
export const EXTRA_KEYWORDS = [
  '경제', '금융', '투자', '데이터', '분석', '통계', 'AI', '코딩', '프로그래밍', 'SW', '보안', '개인정보', '기업', '경영', '회계', '재무',
  '마케팅', '창업', '취업', '진로', '면접', '영어', '토익', '글로벌', '봉사', '상담', '학습', '디자인', '콘텐츠', '리서치', '캡스톤', '자격증',
];
export function keywordsOf(name: string, vocabulary: string[]): string[] {
  return vocabulary.filter((k) => name.includes(k));
}

/** 규정상 같은 프로그램을 다시 해도 포인트를 받는 것: 상담·검사와 학습(법) 컨설팅 */
export const isRepeatable = (name: string, type: string) => type === '상담ㆍ검사' || /학습\s*(법\s*)?컨설팅/.test(name);

/** 외국인 유학생 대상: 기타 칸이 외국인유학생이거나 이름에 유학생이 들어 있음 */
export const isInternational = (name: string, note: string) => /외국인\s*유학생/.test(note) || /유학생/.test(name);

/** 기타 칸의 대상 → 학년(신입생 1학년, 고학년 3~4학년). 그 밖은 1~4학년 */
export function gradesOf(note: string): { grades: { from: number; to: number }; unverified: boolean } {
  const n = note.replace(/\s/g, '');
  if (n === '신입생') return { grades: { from: 1, to: 1 }, unverified: true };
  if (n === '고학년') return { grades: { from: 3, to: 4 }, unverified: true };
  return { grades: { from: 1, to: 4 }, unverified: false };
}

/**
 * 스마트자기관리시스템의 학년 칸 → 학년 범위. "전체 학년/전체 성별"만 있으면 null(바꾸지 않음).
 * 회차마다 값이 다르면(" | "로 이어짐) 가장 넓은 범위. "4학년이상"은 4학년
 */
export function gradesFromSystem(text: string): { from: number; to: number } | null {
  const parts = text.split('|').map((t) => t.split('/')[0].trim()).filter(Boolean);
  if (parts.length === 0 || parts.every((t) => t.startsWith('전체 학년'))) return null;
  const nums = parts.flatMap((t) => (t.startsWith('전체 학년') ? [1, 4] : [...t.matchAll(/(\d)학년/g)].map((m) => Number(m[1]))));
  if (nums.length === 0) throw new Error(`모르는 학년 표기: "${text}"`);
  return { from: Math.min(...nums), to: Math.max(...nums) };
}

/** 매칭 CSV의 맞춘방법·기준연도 → 역량 출처 메모. 이름이 같은 올해 운영분이면 없음 */
export function competenciesNoteOf(method: string, year: string): string | undefined {
  const notes = [
    ...(/비슷한 이름|다른 학기 운영분/.test(method) ? ['같은 프로그램의 다른 운영분 기준'] : []),
    ...(year === '2025' || /전년도\(2025\) 운영분/.test(method) ? ['2025학년도 운영분 기준'] : []),
  ];
  return notes.length > 0 ? notes.join(' · ') : undefined;
}

/**
 * 학부·학과 이름으로 단위를 잇는 규칙(HDH 추정, 프로그램에 _unverified: units).
 * 1) 별칭: 학교 목록에 옛 학과 이름이나 줄임말로 적힌 것
 * 2) 학부 이름: 그 학부의 단위를 모두 잇는다
 * 둘 다 그 묶음의 단위가 이름으로 이미 하나라도 이어졌으면 더하지 않는다("예술학부 한국무용전공"은 한국무용전공만)
 */
export const UNIT_ALIASES: [string, string[]][] = [
  ['경제학과', ['track-biz-econ', 'track-econ-fin']],
  ['융합보안', ['dept-convergence-security']],
  ['BA트랙', ['track-sclscn-5338']],
  ['무용전공', ['dept-hmnart-5664', 'dept-hmnart-5671', 'dept-hmnart-5678']],
  ['무용학과', ['dept-hmnart-5664', 'dept-hmnart-5671', 'dept-hmnart-5678']],
  ['영어영문학', ['track-hmnart-5572', 'track-hmnart-5579', 'track-hmnart-5643']],
  ['역사전공', ['track-hmnart-5601', 'track-hmnart-5608', 'track-hmnart-5629', 'track-hmnart-5636']],
  ['역사트랙', ['track-hmnart-5601', 'track-hmnart-5608', 'track-hmnart-5629', 'track-hmnart-5636']],
];
export interface Affiliation { name: string; units: string[] }
/** 이름 규칙(unitsOf)으로 이은 단위(linked)에 더할 단위. 없으면 빈 배열 */
export function aliasUnitsOf(name: string, linked: string[], affiliations: Affiliation[], known: Set<string>): string[] {
  const n = squash(name);
  const out = new Set(linked);
  for (const [alias, ids] of UNIT_ALIASES) {
    if (!n.includes(squash(alias)) || ids.some((id) => out.has(id))) continue;
    for (const id of ids) if (known.has(id)) out.add(id);
  }
  for (const a of affiliations) {
    if (!n.includes(squash(a.name))) continue;
    if (a.units.some((u) => out.has(u))) continue;
    for (const id of a.units) if (known.has(id)) out.add(id);
  }
  return [...out].filter((id) => !linked.includes(id));
}

// ---------- 모집 목록 ----------

/** "2026.10.02(Fri) ~ 2026.11.27(Fri)", "2026.11.27(Fri) 15:00 ~ 17:00" → { from, to } */
export function periodOf(text: string): Period {
  const dates = [...text.matchAll(/(\d{4})\.(\d{2})\.(\d{2})/g)].map((m) => `${m[1]}-${m[2]}-${m[3]}`);
  if (dates.length === 0) throw new Error(`기간을 읽지 못했다: "${text}"`);
  return { from: dates[0], to: dates.at(-1)! };
}

/** 이름 맞추기: 앞의 [말머리], 연도·학기(2026학년도 2학기, 26-2, 2026-동계 등), 띄어쓰기·기호를 뗀다 */
export function nameKey(name: string): string {
  return name
    .normalize('NFC')
    .replace(/^\s*(\[[^\]]*\]\s*)+/, '')
    .replace(/^(20)?26(학년도|년도|년)?\s*(-\s*)?((\d)\s*(학기)?|동계|하계|여름|겨울)?(\s*(\d)학기)?(\s*(동계|하계|여름|겨울))?/, '')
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

// ---------- 만들기 ----------

export interface BuildResult {
  programs: Program[];
  recruiting: Recruiting[];
  warnings: string[];
}

export interface BuildExtra {
  /** 연간목록_실제역량_매칭 CSV 줄. 없으면 역량은 모집 목록 > 추정 */
  match?: Record<string, string>[];
  /** 트랙 홈페이지의 상시 비교과(트랙_상시_비교과 CSV) */
  track?: Record<string, string>[];
  /** 학부 이름과 그 학부 단위(directory.json). 없으면 학부 이름으로 잇지 않는다 */
  affiliations?: Affiliation[];
}

export function build(annual: Record<string, string>[], recruit: Record<string, string>[], units: UnitInfo[], asOf: string | null, extra: BuildExtra = {}): BuildResult {
  const warnings: string[] = [];
  const known = new Set(units.map((u) => u.id));
  const matchQueue = new Map<string, Record<string, string>[]>();
  for (const m of extra.match ?? []) {
    const key = `${m['운영부서'].normalize('NFC')}|${m['프로그램명'].normalize('NFC')}`;
    matchQueue.set(key, [...(matchQueue.get(key) ?? []), m]);
  }
  const vocabulary = [...new Set([...units.flatMap((u) => u.keywords), ...EXTRA_KEYWORDS])];
  const seen = new Map<string, number>();
  const labels: { name: string; semesterLabel: string; id: string }[] = [];

  const programs: Program[] = annual.map((r) => {
    const name = r['프로그램명'].normalize('NFC');
    const department = r['운영부서'].normalize('NFC');
    const area = r['영역'].normalize('NFC');
    const note = r['기타'].normalize('NFC');
    const type = typeOf(r['중분류']);
    const base = idOf(department, name);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const id = n === 1 ? base : `${base}-${n}`;
    if (n > 1) warnings.push(`운영부서·이름이 같은 줄이 또 있어 ${id}로 적음: ${name}`);
    const { offered, unverified: offeredUnverified } = offeredOf(r['학기']);
    const { grades, unverified: gradesUnverified } = gradesOf(note);
    const unverified: Unverified[] = ['competencies'];
    if (offeredUnverified) unverified.push('offered');
    if (gradesUnverified) unverified.push('grades');
    labels.push({ name, semesterLabel: r['학기'].replace(/\s/g, ''), id });
    let competencies = estimateCompetencies(name, type, area);
    let competenciesNote: string | undefined;
    let certified: boolean | undefined;
    let programGrades = grades;
    // 운영부서·이름이 같은 줄이 여럿이면 매칭 CSV도 같은 순서로 하나씩 쓴다
    const m = matchQueue.get(`${department}|${name}`)?.shift();
    if (extra.match && !m) warnings.push(`매칭 CSV에 없는 프로그램: ${department} ${name}`);
    if (m && !m['맞춘방법'].startsWith('못 찾음')) {
      if (m['실제핵심역량']) {
        competencies = competenciesFromText(m['실제핵심역량']);
        competenciesNote = competenciesNoteOf(m['맞춘방법'], m['기준연도']);
        unverified.splice(unverified.indexOf('competencies'), 1);
      }
      if (m['인재인증(시스템)'].trim().toUpperCase() === 'Y') certified = true;
      const g = gradesFromSystem(m['학년(시스템)']);
      if (g) {
        programGrades = g;
        if (unverified.includes('grades')) unverified.splice(unverified.indexOf('grades'), 1);
      }
    }
    const nameUnits = unitsOf(name, units);
    const aliasUnits = extra.affiliations ? aliasUnitsOf(name, nameUnits, extra.affiliations, known) : [];
    if (aliasUnits.length > 0) unverified.push('units');
    return {
      id,
      name,
      type,
      competencies,
      ...(competenciesNote ? { competenciesNote } : {}),
      ...pointsOf(r['포인트']),
      offered,
      keywords: keywordsOf(name, vocabulary),
      units: [...nameUnits, ...aliasUnits],
      grades: programGrades,
      repeatable: isRepeatable(name, type),
      international: isInternational(name, note),
      department,
      area,
      ...(note ? { note } : {}),
      ...(certified ? { certified } : {}),
      _unverified: unverified,
    };
  });
  for (const [key, rest] of matchQueue) if (rest.length > 0) warnings.push(`연간 목록에 없는 매칭 CSV 줄: ${key}`);

  for (const r of extra.track ?? []) {
    const name = r['프로그램명'].normalize('NFC');
    const department = r['운영부서'].normalize('NFC');
    const unit = r['단위'].trim();
    if (!known.has(unit)) throw new Error(`트랙 상시 비교과: 모르는 단위 "${unit}" (${name})`);
    const type = typeOf(r['중분류']);
    const area = '전공역량강화';
    const { offered, unverified: offeredUnverified } = offeredOf(r['학기']);
    const unverified: Unverified[] = ['competencies', 'type'];
    if (offeredUnverified) unverified.push('offered');
    if (r['메모'].includes('내용이 같')) unverified.push('copied');
    const note = [r['내용'], r['포인트기준']].filter(Boolean).join(' · ').normalize('NFC');
    programs.push({
      id: idOf(department, name),
      name,
      type,
      competencies: estimateCompetencies(name, type, area),
      ...pointsOf(r['포인트']),
      offered,
      keywords: keywordsOf(name, vocabulary),
      units: [unit],
      grades: { from: 1, to: 4 },
      repeatable: false,
      international: false,
      department,
      area,
      ...(note ? { note } : {}),
      source: r['출처'],
      _unverified: unverified,
    });
  }

  const byId = new Map(programs.map((p) => [p.id, p]));
  const recruiting: Recruiting[] = recruit.map((r) => {
    const name = r['프로그램명'].normalize('NFC');
    const programId = matchRecruit(name, labels);
    const item: Recruiting = {
      no: r['프로그램번호'],
      name,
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
    const p = programId ? byId.get(programId) : undefined;
    if (p) {
      if (p.url) warnings.push(`모집 목록 두 줄이 같은 프로그램을 가리킴(뒤의 것을 씀): ${p.name}`);
      p.competencies = item.competencies;
      delete p.competenciesNote;
      p._unverified = p._unverified?.filter((u) => u !== 'competencies');
      Object.assign(p, { applyPeriod: item.applyPeriod, runPeriod: item.runPeriod, certified: item.certified, url: item.url, ...(asOf ? { asOf } : {}) });
    }
    return item;
  });
  for (const p of programs) if (p._unverified?.length === 0) delete p._unverified;
  return { programs, recruiting, warnings };
}

// ---------- 파일 ----------

const ROOT = join(import.meta.dirname ?? '.', '..', '..');
const PROGRAMS_FILE = join(ROOT, 'src', 'data', 'extracurricular', 'programs.json');
const UNITS_DIR = join(ROOT, 'src', 'data', 'curriculum', 'units');

export function readUnits(dir = UNITS_DIR): UnitInfo[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => {
      const u = JSON.parse(readFileSync(join(dir, f), 'utf8')) as { id: string; name: string; keywords?: string[] };
      return { id: u.id, name: u.name, keywords: u.keywords ?? [] };
    });
}

const DIRECTORY_FILE = join(ROOT, 'src', 'data', 'curriculum', 'directory.json');
/** directory.json의 학부(이름이 "학부"로 끝나는 소속)와 그 학부의 단위 */
export function readAffiliations(file = DIRECTORY_FILE): Affiliation[] {
  const dir = JSON.parse(readFileSync(file, 'utf8')) as { units: { affiliation: string; unitId: string | null }[] };
  const map = new Map<string, string[]>();
  for (const u of dir.units) if (u.unitId && u.affiliation.endsWith('학부')) map.set(u.affiliation, [...(map.get(u.affiliation) ?? []), u.unitId]);
  return [...map].map(([name, units]) => ({ name, units }));
}

/** 한 프로그램을 한 줄로 쓴다(검토할 때 줄 단위로 비교하기 쉽게) */
export function programsText(file: Record<string, unknown>): string {
  const { programs, recruiting, ...head } = file as { programs: unknown[]; recruiting: { items: unknown[] } & Record<string, unknown> };
  const { items, ...recruitHead } = recruiting;
  const headText = JSON.stringify(head, null, 2).replace(/\n}$/, '');
  const recruitText = `  "recruiting": {\n${Object.entries(recruitHead).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n')}\n    "items": [\n${items.map((i) => `      ${JSON.stringify(i)}`).join(',\n')}\n    ]\n  }`;
  return `${headText},\n${recruitText},\n  "programs": [\n${programs.map((p) => `    ${JSON.stringify(p)}`).join(',\n')}\n  ]\n}\n`;
}

const NOTE = {
  _note:
    '2026학년도 학교 공식 비교과 프로그램 목록(325개), 2026-11-26 스마트자기관리시스템 모집 목록(33개), 2026-11-27 스마트자기관리시스템 상세 페이지의 핵심역량 지수(연간목록_실제역량_매칭), 트랙 홈페이지 상시 프로그램(11개)을 scripts/extracurricular/import-annual.mts로 옮겼다. programs와 recruiting은 손으로 고치지 않고 CSV를 다시 넣는다(docs/extracurricular-import.md).',
  _source:
    '원자료: data-sources/school/비교과프로그램/2026_비교과프로그램_연간목록.csv, 스마트자기관리시스템_모집중_비교과_2026-11-26.csv, 연간목록_실제역량_매칭_2026-11-27.csv(https://hsportal.hansung.ac.kr/ko/program/all), 트랙_상시_비교과_2026-11-26.csv(각 트랙 홈페이지 비교과프로그램). 유형 7가지와 핵심역량 6가지: https://www.hansung.ac.kr/css/2639/subview.do. 한성인재인증: https://www.hansung.ac.kr/css/2640/subview.do',
  _unverified:
    '프로그램마다 _unverified에 HDH가 정한 값을 적었다. competencies: 모집 목록과 스마트자기관리시스템 상세 페이지 어디에서도 찾지 못한 프로그램의 역량은 이름·유형·영역으로 HDH가 추정했다(올해 운영분이 없어 작년이나 다른 운영분 값을 쓴 것은 competenciesNote). units: 학부·학과 이름으로 이은 단위. type: 트랙 홈페이지 프로그램의 유형. copied: 경제금융투자트랙 페이지가 기업ㆍ경제분석트랙 페이지와 같음. offered: 학기가 미정·상시라 1·2학기로 두었다. grades: 기타 칸의 신입생은 1학년, 고학년은 3~4학년으로 보았다. 포인트가 범위로 공지된 프로그램의 points는 최솟값이다(pointsNote에 범위). 한성인재인증의 "영역 프로그램 2개"는 가이드북의 영역별 지정 프로그램(talent-programs.json)과 이름으로 맞춰 센다. 규칙: docs/decisions.md 26.',
};

function main(argv: string[]): void {
  const write = argv.includes('--write');
  const [annualPath, recruitPath, matchPath] = argv.filter((a) => !a.startsWith('--'));
  const trackPath = argv.find((a) => a.startsWith('--track='))?.slice('--track='.length);
  if (!annualPath) {
    console.log('쓰는 법: node --experimental-strip-types scripts/extracurricular/import-annual.mts <연간목록.csv> [<모집중_YYYY-MM-DD.csv>] [<실제역량_매칭.csv>] [--track=<트랙_상시.csv>] [--write]');
    process.exit(1);
  }
  const read = (path: string, headers: string[]) => toRecords(parseCsv(decode(readFileSync(path))), headers, path);
  const annual = toRecords(parseCsv(decode(readFileSync(annualPath))), ANNUAL_HEADERS, annualPath);
  const recruit = recruitPath ? toRecords(parseCsv(decode(readFileSync(recruitPath))), RECRUIT_HEADERS, recruitPath) : [];
  const asOf = recruitPath ? (/(\d{4}-\d{2}-\d{2})/.exec(basename(recruitPath))?.[1] ?? null) : null;
  if (recruitPath && !asOf) throw new Error('모집 목록 파일 이름에 기준 날짜(YYYY-MM-DD)를 넣는다.');
  const match = matchPath ? read(matchPath, MATCH_HEADERS) : undefined;
  const track = trackPath ? read(trackPath, TRACK_HEADERS) : undefined;
  const { programs, recruiting, warnings } = build(annual, recruit, readUnits(), asOf, { match, track, affiliations: readAffiliations() });

  const count = (f: (p: Program) => string) => programs.reduce<Record<string, number>>((m, p) => ((m[f(p)] = (m[f(p)] ?? 0) + 1), m), {});
  console.log(`프로그램 ${programs.length}개`);
  console.log('유형', count((p) => p.type));
  console.log('열리는 학기', count((p) => p.offered.join(',')));
  const annualPrograms = programs.slice(0, annual.length);
  console.log('역량 추정', annualPrograms.filter((p) => p._unverified?.includes('competencies')).length, '/ 모집 목록에서', programs.filter((p) => p.url).length);
  console.log(
    '매칭 CSV로 바꾼 역량',
    `2026 운영분 ${annualPrograms.filter((p) => !p.url && !p._unverified?.includes('competencies') && !p.competenciesNote?.includes('2025')).length}개,`,
    `전년도 운영분 ${annualPrograms.filter((p) => !p.url && p.competenciesNote?.includes('2025')).length}개`,
  );
  console.log('학부·학과 이름으로 이은 프로그램', annualPrograms.filter((p) => p._unverified?.includes('units')).length);
  console.log('트랙 상시 프로그램', programs.length - annual.length);
  console.log('단위 연결', programs.filter((p) => p.units.length > 0).map((p) => `${p.name} → ${p.units.join(', ')}`));
  console.log('모집 목록', `${recruiting.length}개, 연간 목록과 이름이 맞음 ${recruiting.filter((r) => r.programId).length}개`);
  console.log('연간 목록에 없는 모집 프로그램', recruiting.filter((r) => !r.programId).map((r) => r.name));
  for (const w of warnings) console.log('주의:', w);

  const prev = JSON.parse(readFileSync(PROGRAMS_FILE, 'utf8')) as Record<string, unknown> & { recruiting?: Record<string, unknown> };
  const next = {
    ...NOTE,
    updatedAt: asOf ?? prev.updatedAt,
    competencies: prev.competencies,
    talent: prev.talent,
    recruiting: { asOf: asOf ?? prev.recruiting?.asOf, listUrl: 'https://hsportal.hansung.ac.kr/ko/program/all', items: recruiting },
    programs,
  };
  if (!write) {
    console.log('요약만 보였다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  writeFileSync(PROGRAMS_FILE, programsText(next));
  console.log(`썼다: ${PROGRAMS_FILE}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
