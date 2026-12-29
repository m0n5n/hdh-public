// 계절학기에 열어 달라고 할 과목(D-060): 남은 전공필수 · 전공기초 가운데 한 해에 한 학기만 열리는 과목. 놓치면 1년을 기다린다.
// 학생에게는 희망강좌조사(매년 4월 · 10월)에 적을 과목으로, 센터에는 과목마다 몇 명이 기다리는지로 보인다. 순수 함수, 문장 없음.
import type { Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { criticalPath, type CriticalPath } from './critical-path';
import type { Roadmap } from './schema';
import { seasonalEligible } from './seasonal-rules';

export interface SeasonalWish {
  code: string;
  /** 이 학기에만 열린다 */
  semester: 1 | 2;
  /** 여유가 없어, 다음에 열릴 때 못 들으면 졸업이 밀린다(이미 늦은 과목도) */
  urgent: boolean;
}

/** 이번 학기에 듣고 있는 과목은 뺀다. 급한 것 먼저, 그다음은 늦어도 들어야 하는 학기가 빠른 순 */
export function seasonalWishes(student: Student, roadmap: Roadmap, cur: Curriculum, path: Pick<CriticalPath, 'nodes'> = criticalPath(student, roadmap, cur)): SeasonalWish[] {
  if (!seasonalEligible(student.completedTerms)) return [];
  const taking = new Set(roadmap.terms.flatMap((t) => (t.term === student.completedTerms + 1 ? t.items.flatMap((i) => (i.kind === 'course' && i.status === 'enrolled' ? [i.code] : [])) : [])));
  return path.nodes
    .filter((n) => n.source === 'major' && n.offered.length === 1 && !n.noOffering && !taking.has(n.code))
    .map((n) => ({ n, urgent: n.oneYear || n.late }))
    .sort((a, b) => Number(b.urgent) - Number(a.urgent) || (a.n.latest ?? 99) - (b.n.latest ?? 99) || a.n.code.localeCompare(b.n.code))
    .map(({ n, urgent }) => ({ code: n.code, semester: n.offered[0], urgent }));
}
