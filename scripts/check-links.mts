// 바깥 링크 점검(#78): 자료 신뢰(/sources) 화면이 보여 주는 바깥 주소(src/data/sources/sources.json의 links)를 주소마다 한 번씩 열어
// 없어진 주소(404·410)를 알려 준다. 학교 서버가 느리거나 막힌 응답(시간 초과, 403, 5xx)은 "확인 못 함"으로만 적고 문제로 세지 않는다.
//   npm run check-links            없어진 주소가 있으면 종료 코드 1
//   npm run check-links -- --warn  경고만 하고 종료 코드 0(CI)
// 선택: --file <json>(기본 src/data/sources/sources.json)  --timeout 15000  --only <주소 일부>
import { readFileSync } from 'node:fs';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const file = arg('file', 'src/data/sources/sources.json');
const timeout = Number(arg('timeout', '15000'));
const only = arg('only', '');
const warnOnly = process.argv.includes('--warn');

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

/** 파일 안의 links 배열에 있는 http(s) 주소와 그 주소를 쓴 자료 이름 */
export function collectLinks(json: Json): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const walk = (v: Json, name: string) => {
    if (Array.isArray(v)) return v.forEach((x) => walk(x, name));
    if (!v || typeof v !== 'object') return;
    const here = typeof v.name === 'string' ? v.name : name;
    if (Array.isArray(v.links)) for (const l of v.links) if (typeof l === 'string' && /^https?:\/\//.test(l)) out.set(l, [...(out.get(l) ?? []), here]);
    for (const [k, x] of Object.entries(v)) if (k !== 'links') walk(x, here);
  };
  walk(json, '');
  return out;
}

type Result = { url: string; status: number | null; note: string };

async function open(url: string): Promise<Result> {
  const once = async (method: 'HEAD' | 'GET'): Promise<number> => {
    const res = await fetch(url, { method, redirect: 'follow', signal: AbortSignal.timeout(timeout), headers: { 'user-agent': 'link-check' } });
    return res.status;
  };
  try {
    let status = await once('HEAD');
    // HEAD를 받지 않는 서버가 있어 한 번 더 GET으로 본다
    if (status >= 400) status = await once('GET');
    return { url, status, note: '' };
  } catch (e) {
    return { url, status: null, note: e instanceof Error ? e.name : 'error' };
  }
}

const links = [...collectLinks(JSON.parse(readFileSync(file, 'utf8')) as Json)].filter(([url]) => !only || url.includes(only));
const results: (Result & { used: string[] })[] = [];
// 같은 서버에 한꺼번에 몰리지 않게 네 개씩
for (let i = 0; i < links.length; i += 4) results.push(...(await Promise.all(links.slice(i, i + 4).map(async ([url, used]) => ({ ...(await open(url)), used })))));

const gone = results.filter((r) => r.status === 404 || r.status === 410);
const unknown = results.filter((r) => r.status === null || (r.status >= 400 && r.status !== 404 && r.status !== 410));
console.log(`바깥 링크 ${results.length}개: 열림 ${results.length - gone.length - unknown.length} · 없어짐 ${gone.length} · 확인 못 함 ${unknown.length}`);
for (const r of gone) console.log(`${warnOnly && process.env.GITHUB_ACTIONS ? '::warning::' : ''}없어진 주소(${r.status}): ${r.url} ← ${[...new Set(r.used)].join(', ')}`);
for (const r of unknown) console.log(`확인 못 함(${r.status ?? r.note}): ${r.url}`);
if (gone.length > 0 && !warnOnly) process.exit(1);
