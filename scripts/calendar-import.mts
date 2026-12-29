// 학교 학부학사일정(CSV)을 날짜 데이터(src/data/calendar/haksa-<시작>-<끝>.json)로 바꾸는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/calendar-import.mts                  # 바뀔 내용만 보여 줌
//   node --experimental-strip-types scripts/calendar-import.mts --write          # 파일에 씀
//   node --experimental-strip-types scripts/calendar-import.mts <학사일정.csv> --write
// 기본 CSV는 data-sources/school/학사안내/학사일정_2026_2027.csv다(학교 [학부학사일정] https://www.hansung.ac.kr/hansung/6096/subview.do).
// CSV 머리글: 학년도표시, 시작일, 끝일, 일정, 출처. 같은 줄이 두 번 나오면 한 번만 넣는다.
// 화면이 찾는 신청 기간에는 kind를 붙인다(KINDS). 새 학년도 일정이 나오면 CSV를 바꿔 다시 돌린다.
// 바꾸는 규칙은 src/lib/calendar/table.ts에 있고 운영 대시보드의 자료 관리도 같은 것을 쓴다.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildCalendar, calendarText, KINDS } from '../src/lib/calendar/table.ts';

export * from '../src/lib/calendar/table.ts';

export const DEFAULT_CSV = 'data-sources/school/학사안내/학사일정_2026_2027.csv';

function main(argv: string[]) {
  const file = argv.find((a) => !a.startsWith('--')) ?? DEFAULT_CSV;
  const root = process.cwd();
  const cal = buildCalendar(readFileSync(join(root, file), 'utf8'));
  const out = `src/data/calendar/haksa-${cal.years.from}-${cal.years.to}.json`;
  console.log(`일정 ${cal.events.length}건(같은 줄 ${cal.duplicates}건은 뺐다), 신청 기간 ${cal.events.filter((e) => e.kind).length}건 → ${out}`);
  for (const k of KINDS) console.log(`  ${k.kind}: ${cal.events.filter((e) => e.kind === k.kind).map((e) => `${e.start}~${e.end}`).join(', ') || '없음'}`);
  if (!argv.includes('--write')) {
    console.log('바뀔 내용만 확인했다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  mkdirSync(join(root, 'src/data/calendar'), { recursive: true });
  writeFileSync(join(root, out), calendarText(cal, file));
  console.log(`썼다: ${out}. 새 파일이면 src/lib/calendar/index.ts의 목록에 더한다.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
