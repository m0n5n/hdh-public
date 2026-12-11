// 첫 화면 "숫자로 보면"의 자동 테스트 수(AA): npm test(vitest)를 실제로 돌려 통과한 테스트 수를 .test-count.json에 남긴다.
// 빌드 직전(package.json prebuild)에 돈다. 첫 화면(src/features/landing/stats.server.ts)이 이 파일을 읽고, 없으면 그 칸을 숨긴다.
// 테스트가 하나라도 실패하거나 돌릴 수 없으면 파일을 지운다(숫자를 지어내지 않는다). 빌드는 멈추지 않는다: 테스트 통과 여부는 CI의 test 단계가 본다.
// 정의는 docs/measure/numbers.md. 손으로 돌리기: node --experimental-strip-types scripts/test-count.mts
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** vitest JSON 결과(--reporter=json) → 통과·실패·파일 수(src/features/landing/stats.ts TestCountFile과 같은 모양). 모양이 다르면 null */
function testCountOf(result: { numPassedTests?: unknown; numFailedTests?: unknown; testResults?: unknown } | null): { passed: number; failed: number; files: number } | null {
  if (!result || typeof result.numPassedTests !== 'number' || typeof result.numFailedTests !== 'number') return null;
  return { passed: result.numPassedTests, failed: result.numFailedTests, files: Array.isArray(result.testResults) ? result.testResults.length : 0 };
}

const OUT = '.test-count.json';
const dir = mkdtempSync(join(tmpdir(), 'hdh-test-count-'));
const raw = join(dir, 'vitest.json');
try {
  try {
    execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vitest', 'run', '--reporter=json', `--outputFile=${raw}`], { stdio: 'ignore', timeout: 10 * 60_000 });
  } catch {
    // 실패한 테스트가 있어도 결과 파일은 남는다: 아래에서 failed를 보고 정한다
  }
  const count = testCountOf(JSON.parse(readFileSync(raw, 'utf8')));
  if (!count || count.failed > 0 || count.passed === 0) throw new Error(count ? `실패한 테스트 ${count.failed}개` : '결과를 읽지 못했어요');
  writeFileSync(OUT, `${JSON.stringify(count)}\n`);
  console.log(`자동 테스트 ${count.passed.toLocaleString()}개 통과(${count.files}개 파일) → ${OUT}`);
} catch (e) {
  rmSync(OUT, { force: true });
  console.warn(`경고: 테스트 수를 세지 못했어요(${e instanceof Error ? e.message : e}). 첫 화면은 테스트 칸을 숨겨요`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
