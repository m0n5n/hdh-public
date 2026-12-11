// 학교 API 구현(src/lib/school/schoolApi.ts)이 브라우저 번들(.next/static)에 들어가지 않았는지 확인한다(S-1).
// 빌드 뒤에 돌린다: node --experimental-strip-types scripts/check-school-bundle.mts  (찾으면 종료 코드 1)
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** schoolApi.ts에만 있는 글자들 */
export const SCHOOL_API_MARKERS = ['SCHOOL_API_BASE_URL', 'SCHOOL_SSO_AUTHORIZE_URL', 'school-response-invalid'] as const;

export function findSchoolApiInBundle(dir: string): { file: string; marker: string }[] {
  const hits: { file: string; marker: string }[] = [];
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(js|mjs|html|txt)$/.test(f)) {
        const text = readFileSync(p, 'utf8');
        for (const marker of SCHOOL_API_MARKERS) if (text.includes(marker)) hits.push({ file: p, marker });
      }
    }
  };
  walk(dir);
  return hits;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] ?? '.next/static';
  if (!existsSync(dir)) {
    console.error(`${dir}가 없어요. npm run build 뒤에 돌려 주세요.`);
    process.exit(2);
  }
  const hits = findSchoolApiInBundle(dir);
  if (hits.length) {
    console.error('브라우저 번들에 학교 API 코드가 들어갔어요:');
    for (const h of hits) console.error(`- ${h.file}: ${h.marker}`);
    process.exit(1);
  }
  console.log('브라우저 번들에 학교 API 코드가 없어요.');
}
