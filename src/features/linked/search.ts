// 통합 검색에 넣을 SW연계전공 줄: 다른 트랙 학생도 이름으로 찾을 수 있게. 고르면 학교 공지를 연다.
// 검색 창은 계산 엔진을 쓰지 않는다. ./viewModel.ts(엔진을 쓴다)와 나눠 두어 다른 화면의 묶음이 잘게 쪼개지지 않게 한다(scripts/perf-budget.mts).
import { koLinked as t } from '../../content/ko-linked';
import type { SearchDoc } from '../../lib/search';

export interface RawLinked {
  url: string;
  majors: readonly { id: string; name: string; since: number; partner: string }[];
}

export const linkedDocs = (data: RawLinked): SearchDoc[] =>
  data.majors.map((m) => ({ kind: 'rule', id: `linked:${m.id}`, title: t.name(m.name), sub: t.search(m.since, m.partner), keywords: ['연계전공', 'SW연계전공', 'AI·SW'], to: { url: data.url } }));
