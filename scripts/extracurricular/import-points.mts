// 학교 교외 비교과 배점표(CSV)를 src/data/extracurricular/outside-points.json으로 바꾸는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/extracurricular/import-points.mts <교외비교과_배점표_YYYY-MM-DD.csv>          # 요약만
//   node --experimental-strip-types scripts/extracurricular/import-points.mts <교외비교과_배점표_YYYY-MM-DD.csv> --write  # 파일에 씀
// 머리글: 구분,유형,분류,등급·조건,포인트,비고. 파일 이름의 날짜가 개정일(asOf)이 된다.
// 학교 표의 값은 그대로 옮긴다. 비고에 "확인 필요"가 있는 줄은 check: true로 표시해 화면에 "확인 필요"로 보인다.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export interface PointRow {
  section: string;
  type: string;
  category: string;
  condition: string;
  points: number;
  note?: string;
  check?: true;
}

/** 따옴표 안의 쉼표를 처리하는 CSV 읽기(import-annual.mts와 같은 규칙) */
function parseCsv(text: string): string[][] {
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

const HEAD = ['구분', '유형', '분류', '등급·조건', '포인트', '비고'];

export function buildPoints(text: string): PointRow[] {
  const [head, ...body] = parseCsv(text.normalize('NFC'));
  const h = head.map((x) => x.trim());
  if (HEAD.some((x, i) => h[i] !== x)) throw new Error(`머리글이 다르다: ${h.join(',')} (기대: ${HEAD.join(',')})`);
  return body.map((c) => {
    const [section, type, category, condition, points, note] = c.map((x) => (x ?? '').trim());
    if (!/^\d+$/.test(points)) throw new Error(`포인트가 숫자가 아니다: ${c.join(',')}`);
    return { section, type, category, condition, points: Number(points), ...(note ? { note } : {}), ...(/확인 필요/.test(note ?? '') ? { check: true as const } : {}) };
  });
}

const OUT = join(import.meta.dirname ?? '.', '..', '..', 'src', 'data', 'extracurricular', 'outside-points.json');

function main(argv: string[]): void {
  const file = argv.find((a) => !a.startsWith('--'));
  if (!file) {
    console.log('쓰는 법: node --experimental-strip-types scripts/extracurricular/import-points.mts <교외비교과_배점표_YYYY-MM-DD.csv> [--write]');
    process.exit(1);
  }
  const asOf = /(\d{4}-\d{2}-\d{2})/.exec(basename(file))?.[1];
  if (!asOf) throw new Error('파일 이름에 개정일(YYYY-MM-DD)을 넣는다.');
  const rows = buildPoints(readFileSync(file, 'utf8'));
  console.log(`${rows.length}줄`, rows.reduce<Record<string, number>>((m, r) => ((m[r.section] = (m[r.section] ?? 0) + 1), m), {}));
  if (!argv.includes('--write')) return console.log('요약만 보였다. 파일에 쓰려면 --write를 붙인다.');
  const head = {
    _note: '학교 교외 비교과 배점표를 scripts/extracurricular/import-points.mts로 옮겼다. 손으로 고치지 않고 새 배점표 CSV를 다시 넣는다(docs/extracurricular-import.md).',
    _source: '교외 비교과 배점표 안내 https://hsportal.hansung.ac.kr/ko/board/notice/view/12313 (원자료 data-sources/school/비교과프로그램/교외비교과_배점표_2025-12-02.csv)',
    asOf,
    claimUrl: 'https://hsportal.hansung.ac.kr/ko/certificate/national',
  };
  const text = `${JSON.stringify(head, null, 2).replace(/\n}$/, '')},\n  "rows": [\n${rows.map((r) => `    ${JSON.stringify(r)}`).join(',\n')}\n  ]\n}\n`;
  writeFileSync(OUT, text);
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
