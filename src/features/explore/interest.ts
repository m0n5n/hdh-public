// 해 보고 싶은 것으로 트랙 찾기(D-060): 고른 활동마다 책자 진로 이름에 그 말이 있는 트랙을 찾고, 두 가지를 고르면 둘을 함께 이루는 학교 추천 조합을 먼저 보인다.
// 점수나 적성 판정은 만들지 않는다. 몇 가지와 이어지는지만 센다. 활동과 낱말은 src/data/career/interest.json(HDH가 고른 말).
import interestJson from '../../data/career/interest.json';
import { interestText as t } from '../../content/interest';
import type { TrackCareers } from '../../lib/career/trackCareers';
import type { PairUnit } from '../../lib/pairs';
import type { CareerSearchView, SearchRow } from './pairs';

export interface Interest {
  id: string;
  text: string;
  words: string[];
}
export const INTERESTS: readonly Interest[] = interestJson.items;
export const INTEREST_MAX = 3;
/** 맨 위에 보일 조합 수 */
const PAIRS_SHOWN = 4;

const squash = (s: string) => s.toLowerCase().replace(/\s+/g, '');
/** 그 활동의 말이 이름에 있는 진로 */
const jobsFor = (jobs: readonly string[], i: Interest) => jobs.filter((j) => i.words.some((w) => squash(j).includes(squash(w))));

export function buildInterestSearch(careers: TrackCareers, units: readonly PairUnit[], firsts: readonly PairUnit[], picked: readonly string[]): CareerSearchView {
  const wanted = picked.flatMap((id) => INTERESTS.filter((i) => i.id === id));
  const name = new Map([...firsts, ...units].map((u) => [u.id, u.name]));
  const school = new Map([...firsts, ...units].map((u) => [u.id, u.school]));
  const first = new Set(firsts.map((u) => u.id));
  const hits = new Map([...name.keys()].map((id) => [id, wanted.map((i) => jobsFor(careers.byUnit.get(id)?.jobs ?? [], i))]));
  const covers = (id: string) => hits.get(id)!.filter((jobs) => jobs.length > 0).length;
  const total = (id: string) => hits.get(id)!.reduce((n, jobs) => n + jobs.length, 0);
  const say = (lists: string[][]) => lists.flatMap((jobs, i) => (jobs.length > 0 ? [t.why(wanted[i].text, jobs[0], jobs.length - 1)] : [])).join(' · ');

  const seen = new Set<string>();
  const pairs = [...careers.recommends.values()].flat().flatMap((r) => {
    const [a, b] = first.has(r.from) ? [r.from, r.to] : [r.to, r.from];
    const key = [r.from, r.to].sort().join('|');
    if (!first.has(a) || !name.has(a) || !name.has(b) || seen.has(key)) return [];
    const both = wanted.map((_, i) => [...new Set([...hits.get(a)![i], ...hits.get(b)![i]])]);
    const n = both.filter((jobs) => jobs.length > 0).length;
    // 한 트랙만으로도 되는 것은 조합으로 권하지 않는다
    if (n < 2 || n <= Math.max(covers(a), covers(b))) return [];
    seen.add(key);
    const sizes = both.map((jobs) => jobs.length).filter((x) => x > 0);
    return [{ n, near: Number(school.get(a) === school.get(b)), least: Math.min(...sizes), all: sizes.reduce((x, y) => x + y, 0), rank: r.rank, row: { key: `${a}+${b}`, title: `${name.get(a)} + ${name.get(b)}`, why: `${t.book} · ${say(both)}`, a, b, career: both.find((jobs) => jobs.length > 0)![0] } satisfies SearchRow }];
  });
  const tracks = units
    .filter((u) => covers(u.id) > 0)
    .sort((x, y) => covers(y.id) - covers(x.id) || total(y.id) - total(x.id))
    .map((u): SearchRow => ({ key: u.id, title: u.name, why: say(hits.get(u.id)!), a: null, b: u.id, career: hits.get(u.id)!.find((jobs) => jobs.length > 0)![0] }));
  return {
    rows: [
      // 같은 학부의 짝부터(D-067), 그 안에서는 활동마다 이어진 진로가 고르게 많은 조합부터
      ...pairs
        .sort((x, y) => y.n - x.n || y.near - x.near || y.least - x.least || y.all - x.all || x.rank - y.rank || x.row.title.localeCompare(y.row.title, 'ko'))
        .slice(0, PAIRS_SHOWN)
        .map((p) => p.row),
      ...tracks,
    ],
    as: null,
  };
}
