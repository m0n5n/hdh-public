// 결과보고서에 쓸 숫자 한 장(AL-6): 저장소의 자료와 시험 결과를 세어 docs/report-numbers.md를 만든다. 손으로 고치지 않는다.
//   npm run build            # .test-count.json(단위 시험을 실제로 돌린 수)
//   npm run judging          # test-results/judging/*.json(화면 점검 결과)
//   node --experimental-strip-types scripts/report-numbers.mts
// 결과 파일이 없으면 그 줄은 "재지 않음"으로 적는다(숫자를 지어내지 않는다).
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const json = <T,>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
/** 한국 날짜 YYYY-MM-DD */
const day = (d: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(d);
const today = day(new Date());
const n = (v: number) => v.toLocaleString('ko-KR');
const rows: [string, string, string, string][] = [];
const add = (name: string, value: string, how: string, at = today) => rows.push([name, value, how, at]);

const UNITS = 'src/data/curriculum/units';
const kinds = readdirSync(UNITS)
  .filter((f) => f.endsWith('.json'))
  .map((f) => json<{ kind?: string }>(join(UNITS, f)).kind);
const kindCount = (k: string) => `${n(kinds.filter((x) => x === k).length)}개`;
add('트랙', kindCount('track'), '`src/data/curriculum/units/*.json`의 `kind: track`');
add('학과 · 전공', kindCount('department'), '같은 폴더의 `kind: department`');
add('마이크로디그리', kindCount('md'), '같은 폴더의 `kind: md`');
add('과목', `${n(Object.keys(json<{ courses: object }>('src/data/curriculum/catalog.json').courses).length)}개`, '`src/data/curriculum/catalog.json`의 `courses`');
add('비교과 프로그램', `${n(json<{ programs: unknown[] }>('src/data/extracurricular/programs.json').programs.length)}개`, '`src/data/extracurricular/programs.json`의 `programs`');
add('자격증', `${n(json<{ certifications: unknown[] }>('src/data/certifications/certifications.json').certifications.length)}개`, '`src/data/certifications/certifications.json`의 `certifications`');
add('체험 학생(가상)', `${n(readdirSync('src/data/scenarios').filter((f) => f.endsWith('.json')).length)}명`, '`src/data/scenarios/*.json`');

const COUNT = '.test-count.json';
if (existsSync(COUNT)) {
  const c = json<{ passed: number; failed: number; files: number }>(COUNT);
  add('계산 · 데이터 · 화면 값 시험', `${n(c.passed)}개 통과 · 실패 ${n(c.failed)}(파일 ${n(c.files)}개)`, '`npm run test:count`', day(statSync(COUNT).mtime));
} else add('계산 · 데이터 · 화면 값 시험', '재지 않음', '`npm run test:count`');

const list = execFileSync('npx', ['playwright', 'test', '--list'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const total = /Total: (\d+) tests? in (\d+) files?/.exec(list);
add('끝-끝 시험(PC · 휴대폰 합)', total ? `${n(Number(total[1]))}개(파일 ${n(Number(total[2]))}개)` : '재지 않음', '`npx playwright test --list`(목록 수, 통과 수는 PR의 GitHub Actions)');

const JUDGING = 'test-results/judging';
const judged = existsSync(JUDGING) ? readdirSync(JUDGING).filter((f) => f.endsWith('.json')) : [];
if (judged.length > 0) {
  const at = day(statSync(join(JUDGING, judged[0])).mtime);
  for (const [id, name] of [['pc', 'PC 1440'], ['mobile', '휴대폰 375']] as const) {
    const sweeps = judged.filter((f) => f.startsWith(id) && !f.includes('numbers')).map((f) => json<{ rows: { problems: string[] }[]; dead: string[] }>(join(JUDGING, f)));
    const opened = sweeps.reduce((a, s) => a + s.rows.length, 0);
    const bad = sweeps.reduce((a, s) => a + s.rows.filter((r) => r.problems.length > 0).length, 0);
    add(`화면 점검 ${name}`, `${n(opened)}번 열어 문제 ${n(bad)} · 죽은 링크 ${n(sweeps.reduce((a, s) => a + s.dead.length, 0))}`, '`npm run judging`', at);
  }
  const same = judged.filter((f) => f.includes('numbers')).flatMap((f) => json<{ same: boolean }[]>(join(JUDGING, f)));
  add('예상 졸업 시기가 세 화면에서 같은가', `${n(same.filter((r) => r.same).length)} / ${n(same.length)}(학생 × 크기)`, '`npm run judging`(홈 · 이수 현황 · 졸업 내비)', at);
} else add('화면 점검', '재지 않음', '`npm run judging`');

writeFileSync(
  'docs/report-numbers.md',
  `# 보고서용 숫자 한 장

\`node --experimental-strip-types scripts/report-numbers.mts\`가 세어 만든 표다. 손으로 고치지 않는다. 여기에 없는 숫자(사용자 수, 만족도, 정확도)는 잰 적이 없으니 보고서에 적지 않는다.

| 무엇 | 값 | 세는 방법 | 센 날 |
|---|---|---|---|
${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}

- 과목은 폐지되거나 이름이 바뀐 옛 과목도 넣은 사전의 수다. 지금 열리는 과목 수가 아니다.
- 학과 · 전공 가운데 졸업요건 확인이 필요한 곳은 화면에 그렇게 적혀 있다.
`,
);
console.log(rows.map((r) => `${r[0]}: ${r[1]}`).join('\n'));
