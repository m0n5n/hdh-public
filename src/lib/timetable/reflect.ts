// 시간표 판 → 로드맵 반영(AF-6). 판에 놓은 과목을 그 학기에 '계획함'으로 넣고, 같은 과목이 다른 앞으로의 학기에 계획돼 있으면 이 학기로 옮긴다.
// 원본 로드맵은 바꾸지 않는다(되돌리기는 화면의 로드맵 기록이 한다). 한도 밖(K-MOOC)은 로드맵 칸이 따로 있어 건드리지 않는다.
import type { Area } from '../curriculum/schema';
import { withCourse, type Roadmap } from '../roadmap';
import type { PlanEntry } from './index';

export interface ReflectResult {
  roadmap: Roadmap;
  /** 새로 넣은 과목 */
  added: string[];
  /** 다른 학기에서 이 학기로 옮긴 과목 */
  moved: string[];
  /** 이미 이 학기에 있던 과목 */
  kept: string[];
}

export function reflectPlan(roadmap: Roadmap, term: number, entries: readonly PlanEntry[], areaOf: (code: string) => Area): ReflectResult {
  const added: string[] = [];
  const moved: string[] = [];
  const kept: string[] = [];
  let r = roadmap;
  for (const e of entries) {
    if (e.outsideCap) continue;
    const here = r.terms.find((t) => t.term === term)?.items.some((i) => i.kind === 'course' && i.code === e.code && i.status !== 'dropped');
    if (here) {
      kept.push(e.code);
      continue;
    }
    const elsewhere = r.terms.find((t) => t.term > term && t.items.some((i) => i.kind === 'course' && i.code === e.code && i.status === 'planned'));
    const area = (elsewhere?.items.find((i) => i.kind === 'course' && i.code === e.code) as { area: Area } | undefined)?.area ?? areaOf(e.code);
    if (elsewhere) {
      r = { ...r, terms: r.terms.map((t) => (t.term === elsewhere.term ? { ...t, items: t.items.filter((i) => !(i.kind === 'course' && i.code === e.code)) } : t)) };
      moved.push(e.code);
    } else added.push(e.code);
    r = withCourse(r, term, e.code, area);
  }
  return { roadmap: r, added, moved, kept };
}
