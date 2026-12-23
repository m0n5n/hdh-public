// 화면마다 보이는 "규칙 갱신" 날짜(AL-1): 자료 목록(src/data/sources/sources.json)에서 가장 최근 확인일을 읽는다. 자료마다 날짜가 다른지도 알려 준다.
// 자료 신뢰 화면(viewModel.ts)보다 가볍게 따로 둔다. 상대 경로만 쓴다(테스트가 바로 가져온다).
import raw from '../../data/sources/sources.json';

type Checked = { id: string; checkedAt: string | null };
/** 날마다 바뀌는 목록이 아니라 HDH가 만든 자료(가상 로드맵 예시)는 규칙이 아니므로 뺀다 */
const NOT_RULES = new Set(['roadmaps', 'career']);

export interface BasisDate {
  /** 가장 최근에 확인한 날(YYYY-MM-DD) */
  latest: string;
  /** 자료마다 확인한 날이 다르면 true(바닥에 "자료별 기준일 보기" 링크) */
  mixed: boolean;
}

export function basisDateOf(datasets: readonly Checked[]): BasisDate {
  const dates = [...new Set(datasets.flatMap((d) => (d.checkedAt && !NOT_RULES.has(d.id) ? [d.checkedAt] : [])))].sort();
  return { latest: dates.at(-1) ?? '', mixed: dates.length > 1 };
}

export const BASIS_DATE: BasisDate = basisDateOf(raw.datasets);
