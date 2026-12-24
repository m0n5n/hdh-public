// 트랙가이드북의 "졸업 후 진로"와 "연계트랙 추천" 표(AN-2). 학교 책자의 글 그대로이고 HDH가 더한 진로는 없다.
// unsure(책자를 보고도 확실하지 않은 줄)는 여기서 걸러 화면까지 가지 않는다. 만든 방법과 뺀 줄은 docs/measure/track-careers.md.
import { z } from 'zod';
import raw from '../../data/career/track-careers.json';

export const PAIR_KINDS = ['단대 간 융합', '단대 내 융합', '전공 심화'] as const;
const UnitId = z.string().regex(/^[a-z0-9-]+$/);
export const TrackCareerSchema = z.strictObject({
  unitId: UnitId,
  name: z.string().min(1),
  college: z.string().min(1),
  affiliation: z.string().min(1),
  /** 책자 쪽수(전공 소개) */
  page: z.number().int().positive(),
  /** 직업 이름만 */
  jobs: z.array(z.strictObject({ name: z.string().min(1).max(50), unsure: z.literal(true).optional() })),
  /** 책자에 직업 이름 대신(또는 함께) 적힌 진출 분야 · 기관 */
  workplaces: z.array(z.string().min(1)),
});
export const PairRecommendSchema = z.strictObject({
  from: UnitId,
  to: UnitId,
  kind: z.enum(PAIR_KINDS),
  rank: z.number().int().min(1).max(9),
  /** 책자의 "진로 분야" 글 그대로 */
  field: z.string().min(1),
  /** 책자 쪽수(연계트랙 추천 표) */
  page: z.number().int().positive(),
  unsure: z.literal(true).optional(),
});
export const TrackCareersSchema = z.strictObject({
  _source: z.string().min(1),
  _note: z.string(),
  checkedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  units: z.array(TrackCareerSchema).min(1),
  recommends: z.array(PairRecommendSchema),
});

export interface TrackCareer {
  unitId: string;
  page: number;
  jobs: string[];
  workplaces: string[];
}
export type PairRecommend = Omit<z.infer<typeof PairRecommendSchema>, 'unsure'>;
export interface TrackCareers {
  byUnit: Map<string, TrackCareer>;
  /** 추천한 전공 → 추천받은 전공들(구분 · 순위는 책자 순서) */
  recommends: Map<string, PairRecommend[]>;
  checkedAt: string;
}

export function parseTrackCareers(input: unknown): TrackCareers {
  const data = TrackCareersSchema.parse(input);
  const byUnit = new Map(data.units.map((u) => [u.unitId, { unitId: u.unitId, page: u.page, jobs: u.jobs.filter((j) => !j.unsure).map((j) => j.name), workplaces: u.workplaces }]));
  const recommends = new Map<string, PairRecommend[]>();
  for (const { unsure, ...r } of data.recommends) {
    if (unsure) continue;
    recommends.set(r.from, [...(recommends.get(r.from) ?? []), r]);
  }
  return { byUnit, recommends, checkedAt: data.checkedAt };
}

let cached: TrackCareers | null = null;
export const loadTrackCareers = (): TrackCareers => (cached ??= parseTrackCareers(raw));
