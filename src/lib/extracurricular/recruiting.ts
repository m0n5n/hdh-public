// 스마트자기관리시스템 모집 목록(recruiting)의 마감 여부. 오늘 날짜는 인자로 받는다(같은 입력이면 같은 결과).
import type { ExCatalog } from './load';
import type { Period, Recruiting } from './schema';

export type RecruitStatus =
  /** 신청 기간 안. daysLeft는 마감일까지 남은 날(0이면 오늘 마감) */
  | { kind: 'open'; daysLeft: number }
  /** 신청 시작 전 */
  | { kind: 'upcoming'; daysUntil: number }
  /** 신청 마감 */
  | { kind: 'closed' };

const DAY = 24 * 60 * 60 * 1000;
const dayNumber = (iso: string): number => {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY);
};

/** today는 YYYY-MM-DD. 마감일 당일까지 신청할 수 있다고 본다 */
export function recruitStatus(period: Period, today: string): RecruitStatus {
  const t = dayNumber(today);
  const from = dayNumber(period.from);
  const to = dayNumber(period.to);
  if (t < from) return { kind: 'upcoming', daysUntil: from - t };
  if (t > to) return { kind: 'closed' };
  return { kind: 'open', daysLeft: to - t };
}

export interface OpenRecruit {
  item: Recruiting;
  daysLeft: number;
}

/** 외국인 유학생 대상: 연간 목록의 같은 프로그램이 유학생 대상이거나, 이름에 유학생이 들어 있음(연간 목록 변환과 같은 규칙) */
export const isInternationalRecruit = (item: Recruiting, catalog: ExCatalog): boolean =>
  /유학생/.test(item.name) || (!!item.programId && !!catalog.byId.get(item.programId)?.international);

/** 오늘 신청할 수 있는 모집 프로그램. 마감이 가까운 순, 같으면 목록 순서. 외국인 유학생 대상은 뺀다 */
export function openRecruiting(catalog: ExCatalog, today: string): OpenRecruit[] {
  return catalog.recruiting.items
    .map((item, i) => ({ item, i, status: recruitStatus(item.applyPeriod, today) }))
    .filter(({ item, status }) => status.kind === 'open' && !isInternationalRecruit(item, catalog))
    .sort((a, b) => (a.status.kind === 'open' && b.status.kind === 'open' ? a.status.daysLeft - b.status.daysLeft : 0) || a.i - b.i)
    .map(({ item, status }) => ({ item, daysLeft: status.kind === 'open' ? status.daysLeft : 0 }));
}

/** 내 트랙·부족한 역량과 이어진 모집(V-3 시기별 할 일 카드·캘린더 파일의 비교과 마감). 이유는 종류와 값으로만 */
export interface MatchedRecruit extends OpenRecruit {
  /** 연간 목록에서 내 트랙·학과·부전공·MD와 이어진 프로그램이면 그 단위 id */
  unit: string | null;
  /** 내가 가장 적게 쌓은 역량 가운데 이 모집이 채우는 것 */
  weak: string[];
}

/**
 * 오늘 신청할 수 있는 모집 가운데 내 단위와 이어졌거나 부족한 역량을 채우는 것.
 * 순서: 단위와 이어진 것 → 부족한 역량을 많이 채우는 것 → 마감이 가까운 것 → 목록 순서. 이미 마친(다시 해도 포인트가 없는) 프로그램은 뺀다.
 */
export function matchRecruits(catalog: ExCatalog, ctx: { units: readonly string[]; weakCompetencies: readonly string[]; completed: ReadonlySet<string> }, today: string): MatchedRecruit[] {
  return openRecruiting(catalog, today)
    .map((r, i) => {
      const program = r.item.programId ? catalog.byId.get(r.item.programId) : undefined;
      const unit = program ? (ctx.units.find((u) => program.units.includes(u)) ?? null) : null;
      const weak = ctx.weakCompetencies.filter((c) => r.item.competencies.includes(c));
      const done = !!program && ctx.completed.has(program.id) && !program.repeatable;
      return { ...r, unit, weak, i, done };
    })
    .filter((r) => !r.done && (r.unit !== null || r.weak.length > 0))
    .sort((a, b) => Number(b.unit !== null) - Number(a.unit !== null) || b.weak.length - a.weak.length || a.daysLeft - b.daysLeft || a.i - b.i)
    .map(({ item, daysLeft, unit, weak }) => ({ item, daysLeft, unit, weak }));
}
