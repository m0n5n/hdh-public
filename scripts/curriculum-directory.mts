// 학교 홈페이지의 전체 트랙·학과 목록(data-sources/school/교육과정표/전체_단위목록.csv)을
// 단위 고르기 화면이 쓰는 목록(src/data/curriculum/directory.json)으로 바꾸는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/curriculum-directory.mts            # 바뀔 내용만 보여 줌
//   node --experimental-strip-types scripts/curriculum-directory.mts --write    # 파일에 씀
//
// 변환용ID가 있는 줄은 앱에서 고를 수 있는 단위(src/data/curriculum/units/<ID>.json)이고,
// 비어 있는 줄은 학교 홈페이지에 과목코드가 없어 아직 지원하지 않는 단위다(화면에 학교 링크와 함께 보여 준다).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// CSV 읽기는 scripts/curriculum-csv.mts와 같다(스크립트끼리 가져오지 않고 Node가 바로 실행할 수 있게 둔다).
/** 따옴표, 쉼표, 줄바꿈이 든 칸까지 읽는 CSV 해석기(RFC 4180). */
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

/** UTF-8로 읽다가 깨지면 한글 Windows 엑셀의 CP949(EUC-KR)로 다시 읽는다. */
function decode(bytes: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  return utf8.includes('�') ? new TextDecoder('euc-kr').decode(bytes) : utf8;
}

export interface DirectoryEntry {
  college: string;
  affiliation: string;
  name: string;
  status: string;
  unitId: string | null;
  url: string;
  graduationCheck: boolean;
  /** 단위 고르기에서 이 단위 옆에 보일 안내(예: 시간표에 전공으로 나오지 않음). 없으면 null */
  notice: string | null;
}

const HEADERS = ['단과대학', '학부과', '단위', '상태', '변환용ID', '최종수정일', '출처URL'];

/**
 * 일반 트랙과 졸업 규칙이 다를 수 있는 단위. 규칙을 지어내지 않고 화면에 "졸업요건 계산 확인 필요"를 보인다.
 * 미래플러스대학(성인 학습자 학과), 예술학부(실기 전공), 창의융합대학 학과(단과대학 단위 학과).
 */
/**
 * 과목표를 시간표로 만들었지만 졸업 학점이 모자라 보이는 단위(2026-11-27, data-sources/school/시간표/미지원단위_요약.csv).
 * 미래 모빌리티학과: 전공필수 18학점뿐(창의융합대학 심화전공은 21학점). 한국언어문화교육·패션뷰티크리에이션: 신설 학과라 저학년 과목 위주.
 */
export const TIMETABLE_GRADUATION_CHECK = ['dept-crecon-2798', 'dept-global-1513', 'dept-global-1528'];

export function needsGraduationCheck(college: string, affiliation: string, unitId: string | null): boolean {
  if (unitId && TIMETABLE_GRADUATION_CHECK.includes(unitId)) return true;
  if (college === '미래플러스대학') return true;
  if (affiliation === '예술학부') return true;
  return college === '창의융합대학' && !!unitId?.startsWith('dept-');
}

export function buildDirectory(text: string): DirectoryEntry[] {
  const [head, ...body] = parseCsv(text);
  if (!head || HEADERS.some((h, i) => head[i]?.trim() !== h)) throw new Error(`머리글은 ${HEADERS.join(',')}이어야 한다.`);
  const seen = new Set<string>();
  return body.map((cells, i) => {
    const [college, affiliation, name, status, unitId, , url, notice] = cells.map((c) => c.trim());
    if (!college || !affiliation || !name || !url) throw new Error(`${i + 2}번째 줄: 단과대학, 학부과, 단위, 출처URL은 비울 수 없다.`);
    if (unitId) {
      if (seen.has(unitId)) throw new Error(`${i + 2}번째 줄: 변환용ID ${unitId}가 두 번 나온다.`);
      seen.add(unitId);
    }
    return { college, affiliation, name, status, unitId: unitId || null, url, graduationCheck: needsGraduationCheck(college, affiliation, unitId || null), notice: notice || null };
  });
}

const SOURCE = 'data-sources/school/교육과정표/전체_단위목록.csv';

export function directoryText(entries: DirectoryEntry[]): string {
  const head = {
    _note: `학교 홈페이지 7개 단과대학의 트랙·학과 ${entries.length}개(2026-11-26 확인, 지원 상태는 2025~2026 시간표와 대조해 2026-11-27에 고침). ${SOURCE}를 scripts/curriculum-directory.mts로 옮겼다. 손으로 고치지 않는다.`,
    _unverified:
      'graduationCheck: 미래플러스대학, 예술학부, 창의융합대학 학과는 졸업 규칙이 일반 트랙과 다를 수 있어, 미래 모빌리티학과·한국언어문화교육·패션뷰티크리에이션은 시간표로 만든 과목표의 학점이 모자라 보여 화면에 "졸업요건 계산 확인 필요"를 보인다(규칙은 학교 확인 전까지 일반 트랙과 같게 계산한다).',
  };
  return `${JSON.stringify(head, null, 2).replace(/\n}$/, '')},\n  "units": [\n${entries.map((e) => `    ${JSON.stringify(e)}`).join(',\n')}\n  ]\n}\n`;
}

function main(argv: string[]) {
  const entries = buildDirectory(decode(readFileSync(join(process.cwd(), SOURCE))));
  const supported = entries.filter((e) => e.unitId);
  console.log(`단위 ${entries.length}개: 지원 ${supported.length}개, 아직 지원하지 않음 ${entries.length - supported.length}개, 졸업요건 확인 필요 ${entries.filter((e) => e.graduationCheck && e.unitId).length}개`);
  if (!argv.includes('--write')) {
    console.log('바뀔 내용만 확인했다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  writeFileSync(join(process.cwd(), 'src/data/curriculum/directory.json'), directoryText(entries));
  console.log('썼다: src/data/curriculum/directory.json');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
