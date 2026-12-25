// 졸업 후 5년이 어느 목표에서 적은 것인지(D-055). 목표를 바꾸면 예전 목표 이름을 남겨 "다시 보세요"라고 알리고, 고치거나 그대로 두기로 하면 지운다.
import type { Roadmap } from '../roadmap';
import { jobById } from './index';

const written = (r: Pick<Roadmap, 'afterGraduation'>) => r.afterGraduation.some((a) => a.text.trim());

/** 목표를 바꾼 로드맵. id가 'none'이면 목표를 비운다. before: 바꾸기 전 목표 이름 */
export function withGoalJob(r: Roadmap, id: string, before: string | null = jobById(r.goalJobId)?.name ?? r.targetJob ?? null): Roadmap {
  const name = jobById(id)?.name ?? null;
  const from = r.afterFor ?? before;
  return { ...r, goalJobId: id, targetJob: name ?? undefined, afterFor: written(r) && from && from !== name ? from : undefined };
}
/** 지금 목표가 아닌 목표에서 적은 5년 계획이면 그 목표 이름 */
export const afterFromOther = (r: Pick<Roadmap, 'afterGraduation' | 'afterFor'>): string | null => (written(r) ? (r.afterFor ?? null) : null);
