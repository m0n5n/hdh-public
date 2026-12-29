// 교육과정표(CSV)를 규칙 데이터(catalog.json, units/*.json)로 바꾸는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/curriculum-csv.mts 교육과정.csv            # 바뀔 내용만 보여 줌
//   node --experimental-strip-types scripts/curriculum-csv.mts 교육과정.csv --write    # 파일에 씀
// 그다음 npm test로 형식과 학점 검사를 돌린다.
//
// CSV 첫 줄(머리글)은 docs/templates/curriculum-template.csv와 같아야 한다. 엑셀에서 "CSV UTF-8"로 저장하면 되고,
// 그냥 "CSV"(한글 Windows의 CP949)로 저장해도 읽는다.
// 한 단위(트랙·학과·부전공·MD)의 모든 학번 판을 한 번에 넣는다. 넣은 단위의 파일은 통째로 새로 쓰고,
// CSV에 없는 단위와 과목은 그대로 둔다. 바꾸는 규칙은 src/lib/curriculum/table.ts에 있고 운영 대시보드의 자료 관리도 같은 것을 쓴다.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { decode, parseCsv } from '../src/lib/center/csv.ts';
import { build, catalogText, keepVersionNotes, toRows, unitFileObject, unitIndexText, type Course, type Unit } from '../src/lib/curriculum/table.ts';

export * from '../src/lib/curriculum/table.ts';
export { decode, parseCsv };

function main(argv: string[]) {
  const file = argv.find((a) => !a.startsWith('--'));
  const write = argv.includes('--write');
  if (!file) {
    console.log('쓰는 법: node --experimental-strip-types scripts/curriculum-csv.mts 교육과정.csv [--write]');
    process.exit(1);
  }
  const dir = join(process.cwd(), 'src/data/curriculum');
  const unitDir = join(dir, 'units');
  const catalog = JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8')) as { _note?: string; courses: Course[] };
  const existingUnits = readdirSync(unitDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(unitDir, f), 'utf8')) as Unit);
  const rows = toRows(parseCsv(decode(readFileSync(file))));
  const result = build(rows, { courses: catalog.courses, units: existingUnits });

  for (const w of result.warnings) console.log(`주의: ${w}`);
  console.log(`과목 ${result.courses.length}개(사전 전체), 단위 ${result.units.length}개: ${result.units.map((u) => `${u.id}(판 ${u.versions.length}개)`).join(', ')}`);
  if (!write) {
    console.log('바뀔 내용만 확인했다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  writeFileSync(join(dir, 'catalog.json'), catalogText(catalog._note, result.courses));
  for (const u of result.units) {
    const path = join(unitDir, `${u.id}.json`);
    const prev = existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>) : {};
    writeFileSync(path, `${JSON.stringify(unitFileObject(keepVersionNotes(u, prev as { versions?: Record<string, unknown>[] }), prev), null, 2)}\n`);
  }
  writeFileSync(join(unitDir, 'index.ts'), unitIndexText(readdirSync(unitDir).filter((f) => f.endsWith('.json'))));
  console.log('썼다. 이제 npm test로 확인한다.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
