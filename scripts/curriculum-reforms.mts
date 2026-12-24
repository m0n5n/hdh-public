// 학사 개편표(data-sources/school/교육과정표/학사개편.csv)를 앱이 쓰는 자료(src/data/curriculum/reforms.json)로 바꾸는 도구.
// 단과대학·학부·학과 이름이 바뀌거나 새 학과가 생기면 표에 한 줄을 더하고 이 도구를 돌린다(docs/reforms.md).
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/curriculum-reforms.mts            # 바뀔 내용만 보여 줌
//   node --experimental-strip-types scripts/curriculum-reforms.mts --write    # 파일에 씀
//
// 옛 이름은 지우지 않는다. 트랙 변경 기준과 지금 재학생의 소속이 옛 이름으로 적혀 있어서, 새 이름은 곁에 함께 보인다.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const HEADERS = ['종류', '단과대학', '지금이름', '바뀌는이름', '적용시점', '확인일', '출처URL'];
/** 표의 종류 칸 → 자료의 kind */
const KINDS = { 단과대학: 'college', 학부과: 'affiliation', 소속: 'belongs', 단위: 'unit', 신설: 'added' } as const;

export interface ReformRow {
  kind: (typeof KINDS)[keyof typeof KINDS];
  /** 지금 단과대학 이름(directory.json과 같은 글자) */
  college: string;
  /** 지금 이름. 신설이면 새 학과가 들어가는 학부 */
  from: string;
  to: string;
  /** 언제부터. 예: 2027학년도, 2027학년도 11월 트랙 선택 */
  when: string;
  checkedAt: string;
  source: string;
}
export interface DirectoryName {
  college: string;
  affiliation: string;
  name: string;
}

/** 엑셀이 저장한 표: 쉼표와 따옴표만 쓴다. UTF-8이 아니면 한글 Windows의 CP949로 읽는다 */
export function readTable(bytes: Uint8Array): string[][] {
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  const text = (utf8.includes('�') ? new TextDecoder('euc-kr').decode(bytes) : utf8).replace(/^﻿/, '');
  return text
    .split(/\r?\n/)
    .filter((l) => l.replace(/,/g, '').trim() !== '')
    .map((l) => [...l.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] !== undefined ? m[1].replace(/""/g, '"') : m[2]).trim()));
}

export function buildReforms(table: string[][], directory: readonly DirectoryName[]): ReformRow[] {
  const [head, ...body] = table;
  if (!head || HEADERS.some((h, i) => head[i] !== h)) throw new Error(`첫 줄은 ${HEADERS.join(',')}이어야 해요.`);
  const colleges = new Set(directory.map((d) => d.college));
  const seen = new Set<string>();
  return body.map((cells, i) => {
    const at = `${i + 2}번째 줄`;
    const [kindName, college, from, to, when, checkedAt, source] = cells;
    if (HEADERS.some((_, k) => !cells[k])) throw new Error(`${at}: 빈칸이 있어요.`);
    const kind = KINDS[kindName as keyof typeof KINDS];
    if (!kind) throw new Error(`${at}: 종류는 ${Object.keys(KINDS).join(', ')} 가운데 하나예요(지금 "${kindName}").`);
    if (!colleges.has(college)) throw new Error(`${at}: 학교 목록에 없는 단과대학이에요: ${college}`);
    const inCollege = directory.filter((d) => d.college === college);
    const known = kind === 'college' ? from === college : kind === 'unit' ? inCollege.some((d) => d.name === from) : inCollege.some((d) => d.affiliation === from);
    // 새 학과가 들어가는 학부는 이번에 함께 생긴 이름일 수 있어 확인하지 않는다
    if (kind !== 'added' && !known) throw new Error(`${at}: ${college}에 "${from}"이 없어요. 전체_단위목록.csv의 글자와 똑같이 적어요.`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(checkedAt)) throw new Error(`${at}: 확인일은 2026-12-24처럼 적어요.`);
    if (!/^https:\/\//.test(source)) throw new Error(`${at}: 출처URL은 https://로 시작해요.`);
    const key = `${kind}|${college}|${kind === 'added' ? to : from}`;
    if (seen.has(key)) throw new Error(`${at}: 같은 내용이 두 번 있어요: ${kind === 'added' ? to : from}`);
    seen.add(key);
    return { kind, college, from, to, when, checkedAt, source };
  });
}

const SOURCE = 'data-sources/school/교육과정표/학사개편.csv';
const TARGET = 'src/data/curriculum/reforms.json';

export function reformsText(rows: ReformRow[]): string {
  const head = {
    _note: `학교 홈페이지에 적힌 학사 개편 ${rows.length}건. ${SOURCE}를 scripts/curriculum-reforms.mts로 옮겼다. 손으로 고치지 않는다(docs/reforms.md).`,
    _unverified: '지금 재학생의 소속 이름도 함께 바뀌는지, 바뀐 학부·신설 학과의 교육과정과 졸업요건은 학교 확인 전이다. 이름만 보여 주고 계산에는 쓰지 않는다.',
  };
  return `${JSON.stringify(head, null, 2).replace(/\n}$/, '')},\n  "reforms": [\n${rows.map((r) => `    ${JSON.stringify(r)}`).join(',\n')}\n  ]\n}\n`;
}

function main(argv: string[]) {
  const root = process.cwd();
  const directory = JSON.parse(readFileSync(join(root, 'src/data/curriculum/directory.json'), 'utf8')).units as DirectoryName[];
  const rows = buildReforms(readTable(readFileSync(join(root, SOURCE))), directory);
  for (const r of rows) console.log(r.kind === 'added' ? `신설: ${r.to}(${r.from}, ${r.when})` : `${r.from} → ${r.to}(${r.when}부터)`);
  console.log(`모두 ${rows.length}건`);
  if (!argv.includes('--write')) {
    console.log('바뀔 내용만 확인했어요. 파일에 쓰려면 --write를 붙여요.');
    return;
  }
  writeFileSync(join(root, TARGET), reformsText(rows));
  console.log(`썼어요: ${TARGET}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
