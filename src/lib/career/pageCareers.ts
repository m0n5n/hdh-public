// 트랙가이드북에 직업 이름이 없는 전공의 진로: 학교 소개 페이지에 적힌 직업 이름 그대로(src/data/career/page-careers.json). HDH가 더한 이름은 없다.
import { z } from 'zod';
import raw from '../../data/career/page-careers.json';
import type { TrackCareers } from './trackCareers';

const PageCareersSchema = z.strictObject({
  _source: z.string().min(1),
  _note: z.string(),
  checkedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  units: z.array(z.strictObject({ unitId: z.string().regex(/^[a-z0-9-]+$/), jobs: z.array(z.string().min(1).max(50)).min(1), url: z.url() })).min(1),
});
export type PageCareers = Map<string, { jobs: string[]; url: string }>;

let cached: PageCareers | null = null;
export const loadPageCareers = (): PageCareers => (cached ??= new Map(PageCareersSchema.parse(raw).units.map((u) => [u.unitId, { jobs: u.jobs, url: u.url }])));

/** 이 진로 이름이 적힌 곳: 트랙가이드북(진로 · 연계 추천의 진로 분야)이 먼저, 없으면 학교 소개 페이지. 어디에도 없으면 null */
export function careerNameSource(name: string, book: TrackCareers, pages: PageCareers): 'book' | 'page' | null {
  if ([...book.byUnit.values()].some((u) => u.jobs.includes(name)) || [...book.recommends.values()].some((l) => l.some((r) => r.field === name))) return 'book';
  return [...pages.values()].some((u) => u.jobs.includes(name)) ? 'page' : null;
}
