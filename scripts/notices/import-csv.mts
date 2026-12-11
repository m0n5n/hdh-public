// 학교 공지 목록(CSV)을 앱 데이터(src/data/notices/notices.json)로 바꾸는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/notices/import-csv.mts <공지.csv> [원자료.json ...]           # 바뀔 내용만 보여 줌
//   node --experimental-strip-types scripts/notices/import-csv.mts <공지.csv> [원자료.json ...] --write   # 파일에 씀
//
// notices.json은 CSV 칸을 그대로 옮긴다(본문은 옮기지 않고 제목·부서·날짜·링크만). 원자료 JSON(게시판에서 받은 목록)을 함께 주면
// 게시판 분류(cat)로 아래 분류 규칙을 돌려 CSV의 분류와 다른 줄을 "주의"로 알려 준다.
// 분류 규칙은 data-sources/school/공지사항/README.md의 "분류 규칙"을 코드로 옮긴 것이고, 여기 한곳에만 둔다(docs/notices-import.md).
// 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const NOTICE_CATEGORIES = ['현장실습', 'IPP', '추천채용', '교환학생', '해외연수', '학사', '기타'] as const;
/** 학사 공지(계절학기 · K-MOOC · 학점교류, AF-5): 제목에 이 낱말이 있으면 "학사"로 나눈다. 한성대 공지사항(6172)에서 이 낱말로 찾아 CSV에 더한다 */
export const ACADEMIC_KEYWORDS = ['계절학기', 'K-MOOC', 'KMOOC', '학점교류'] as const;
export type NoticeCategory = (typeof NOTICE_CATEGORIES)[number];

export interface NoticeInput {
  title: string;
  department: string;
  /** 출처게시판(예: "한성대 공지사항(한성공지)", "대학일자리플러스센터 교내 추천채용") */
  board: string;
  /** 한성대 공지사항의 게시판 분류(원자료 JSON의 cat: 현장실습, 국제, 강소기업채용 등). 모르면 null */
  boardCategory: string | null;
}

/**
 * 공지 분류 규칙. 위에서부터 처음 맞는 것.
 * 학사. 제목에 계절학기 · K-MOOC · 학점교류(ACADEMIC_KEYWORDS) → 학사(AF-5)
 * 0. 대학일자리플러스센터 추천채용 게시판, 한성공지의 강소기업채용 분류, "추천 채용 리스트" 주간 글 → 추천채용
 * 1. 제목에 "일학습병행" → IPP
 * 2. 그 밖의 "현장실습" 분류 → 현장실습
 * 3. 제목에 "교환학생" 또는 "국제교류 프로그램 설명회" → 교환학생
 * 4. 제목 검색으로 더한 해외봉사·해외인턴십(KOICA, 해외봉사, WFK, 글로벌 챌린저, 해외인턴십) → 해외연수
 * 5. 그 밖의 "국제" 분류 → 해외연수. 교내 외국인 학생 버디 프로그램(글로벌버디)은 기타
 * 맞는 규칙이 없으면 null(모은 범위 밖의 글)
 */
export function classifyNotice(n: NoticeInput): NoticeCategory | null {
  const t = n.title.normalize('NFC');
  if (ACADEMIC_KEYWORDS.some((k) => t.toUpperCase().includes(k))) return '학사';
  if (n.board.includes('추천채용') || n.boardCategory === '강소기업채용' || /추천\s*채용\s*리스트/.test(t)) return '추천채용';
  if (t.includes('일학습병행')) return 'IPP';
  if (n.boardCategory === '현장실습') return '현장실습';
  if (t.includes('교환학생') || t.includes('국제교류 프로그램 설명회')) return '교환학생';
  if (/KOICA|해외봉사|WFK|글로벌\s*챌린저|해외\s*인턴십/.test(t)) return '해외연수';
  if (n.boardCategory === '국제') return /글로벌\s*버디/.test(t) ? '기타' : '해외연수';
  return null;
}

// ---------- CSV ----------
/** 따옴표, 쉼표, 줄바꿈이 든 칸까지 읽는 CSV 해석기(RFC 4180). scripts/curriculum-csv.mts와 같다 */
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

/** UTF-8로 읽다가 깨지면 한글 Windows 엑셀의 CP949(EUC-KR)로 다시 읽는다 */
export function decode(bytes: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  return utf8.includes('�') ? new TextDecoder('euc-kr').decode(bytes) : utf8;
}

const HEADERS = ['분류', '세부', '제목', '부서', '기업기관', '게시일', '마감일', '마감_제목표기', 'URL', '출처게시판', '확인일'] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface Notice {
  id: string;
  category: NoticeCategory;
  detail: string;
  title: string;
  department: string;
  organization: string | null;
  postedAt: string;
  /** 게시판이 따로 적어 둔 마감일. 없으면 null */
  deadline: string | null;
  /** 제목에 적힌 마감(예: "11/29", "채용시"). 연도가 없다. 없으면 null */
  deadlineInTitle: string | null;
  url: string;
  board: string;
  checkedAt: string;
}

/** 같은 CSV를 다시 넣으면 같은 id가 나온다(주소의 sha1 앞 10자리) */
export const noticeId = (url: string) => `n-${createHash('sha1').update(url).digest('hex').slice(0, 10)}`;

export interface RawItem {
  url: string;
  cat?: string;
}

export function build(text: string, raw: RawItem[] = []): { notices: Notice[]; warnings: string[] } {
  const [head, ...body] = parseCsv(text);
  if (!head || HEADERS.some((h, i) => head[i]?.trim() !== h)) throw new Error(`머리글은 ${HEADERS.join(',')}이어야 한다.`);
  const cats = new Map(raw.map((r) => [r.url, r.cat ?? null]));
  const errors: string[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();
  const notices: Notice[] = [];
  body.forEach((cells, i) => {
    const line = i + 2;
    const [category, detail, title, department, organization, postedAt, deadline, deadlineInTitle, url, board, checkedAt] = cells.map((c) => (c ?? '').trim());
    const where = `${line}번째 줄`;
    if (!(NOTICE_CATEGORIES as readonly string[]).includes(category)) errors.push(`${where}: 분류는 ${NOTICE_CATEGORIES.join(', ')} 가운데 하나다("${category}").`);
    if (!title || !url || !board) errors.push(`${where}: 제목, URL, 출처게시판은 비울 수 없다.`);
    if (!DATE.test(postedAt)) errors.push(`${where}: 게시일은 YYYY-MM-DD로 적는다("${postedAt}").`);
    if (deadline && !DATE.test(deadline)) errors.push(`${where}: 마감일은 비우거나 YYYY-MM-DD로 적는다("${deadline}").`);
    if (!DATE.test(checkedAt)) errors.push(`${where}: 확인일은 YYYY-MM-DD로 적는다("${checkedAt}").`);
    if (url && seen.has(url)) errors.push(`${where}: 같은 주소의 공지가 두 번 있다(${url}).`);
    seen.add(url);
    if (errors.some((e) => e.startsWith(where))) return;
    const ruled = classifyNotice({ title, department, board, boardCategory: cats.get(url) ?? null });
    if (ruled !== category) warnings.push(`${where}: CSV 분류는 ${category}인데 분류 규칙으로는 ${ruled ?? '모은 범위 밖'}이다(${title.slice(0, 40)}).`);
    notices.push({
      id: noticeId(url),
      category: category as NoticeCategory,
      detail,
      title,
      department,
      organization: organization || null,
      postedAt,
      deadline: deadline || null,
      deadlineInTitle: deadlineInTitle || null,
      url,
      board,
      checkedAt,
    });
  });
  if (errors.length > 0) throw new Error(`CSV에서 고칠 곳 ${errors.length}개:\n- ${errors.join('\n- ')}`);
  return { notices, warnings };
}

export const SOURCES = [
  { label: '한성대 공지사항', url: 'https://hansung.ac.kr/hansung/6172/subview.do' },
  { label: '대학일자리플러스센터 추천채용', url: 'https://career.hansung.ac.kr/ko/recruitment/recommend' },
];

/** 한 공지를 한 줄로 쓴다(검토할 때 줄 단위로 비교하기 쉽게) */
export function noticesText(notices: Notice[], csvName: string): string {
  const asOf = notices.reduce((m, n) => (n.checkedAt > m ? n.checkedAt : m), '');
  const head = {
    _note: `학교 게시판의 현장실습·IPP·추천채용·교환학생·해외연수 공지 ${notices.length}건(제목·부서·날짜·링크만, 본문은 옮기지 않음). ${csvName}를 scripts/notices/import-csv.mts로 옮겼다. 손으로 고치지 않고 CSV를 다시 넣는다(docs/notices-import.md).`,
    _source: '모은 게시판, 기간, 분류 규칙: data-sources/school/공지사항/README.md',
    asOf,
    sources: SOURCES,
  };
  return `${JSON.stringify(head, null, 2).replace(/\n}$/, '')},\n  "notices": [\n${notices.map((n) => `    ${JSON.stringify(n)}`).join(',\n')}\n  ]\n}\n`;
}

function readRaw(path: string): RawItem[] {
  const v = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  if (!Array.isArray(v)) throw new Error(`${path}: 원자료는 공지 배열이어야 한다.`);
  return v as RawItem[];
}

function main(argv: string[]) {
  const write = argv.includes('--write');
  const [csvPath, ...rawPaths] = argv.filter((a) => !a.startsWith('--'));
  if (!csvPath) {
    console.log('쓰는 법: node --experimental-strip-types scripts/notices/import-csv.mts <공지.csv> [원자료.json ...] [--write]');
    process.exit(1);
  }
  const { notices, warnings } = build(decode(readFileSync(csvPath)), rawPaths.flatMap(readRaw));
  const count = NOTICE_CATEGORIES.map((c) => `${c} ${notices.filter((n) => n.category === c).length}`).join(', ');
  console.log(`공지 ${notices.length}건: ${count}`);
  for (const w of warnings) console.log(`주의: ${w}`);
  if (!write) {
    console.log('바뀔 내용만 확인했다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  const out = join(process.cwd(), 'src/data/notices/notices.json');
  writeFileSync(out, noticesText(notices, basename(csvPath)));
  console.log(`썼다: ${out}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
