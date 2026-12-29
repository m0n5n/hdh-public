// 운영 대시보드의 과목별 계획 인원(AL-4)과 졸업 시기 · 진로 · 조합(D-059): npm run dummy:demand (미리보기) · npm run dummy:demand -- --write (src/data/dummy/demand.json · overview.json을 다시 쓴다)
// 규칙은 src/lib/demand/sample.ts. 교육과정이나 시간표를 고친 PR에서는 다시 만든다(tests/demand.test.ts가 저장본과 비교).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const load = async <T,>(p: string) => (await runnerImport<T>(join(root, p), { configFile: false, resolve: { alias: { '@': join(root, 'src') } }, logLevel: 'error' })).module;
const { loadCurriculum } = await load<typeof import('../src/lib/curriculum/load.ts')>('src/lib/curriculum/load.ts');
const { buildDemandSample, buildOverviewSample } = await load<typeof import('../src/lib/demand/sample.ts')>('src/lib/demand/sample.ts');
const { packageData } = await load<typeof import('../src/features/career/packageData.ts')>('src/features/career/packageData.ts');

const cur = loadCurriculum();
const file = buildDemandSample(cur);
for (const g of file.groups) console.log(`${g.affiliation ?? '전체'} ${g.count}명: ${g.result.courses.length}과목 · 5명 미만 ${g.result.hiddenCourses}과목 · ${g.result.courses.slice(0, 5).map((c) => `${cur.catalog.get(c.code)?.name} ${c.planned}`).join(', ')}`);
const overview = buildOverviewSample(packageData());
console.log(JSON.stringify(overview.overview, null, 1));
if (process.argv.includes('--write')) {
  writeFileSync(join(root, 'src/data/dummy/demand.json'), JSON.stringify(file, null, 1) + '\n');
  writeFileSync(join(root, 'src/data/dummy/overview.json'), JSON.stringify(overview, null, 1) + '\n');
  console.log('src/data/dummy/demand.json · overview.json을 다시 썼어요');
}
