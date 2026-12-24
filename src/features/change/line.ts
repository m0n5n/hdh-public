// 트랙 바꾸면?의 전 · 후 그림 값(AN-4): 두 전공을 두 선으로 놓고, 바꾸는 자리가 지금 학기 다음부터 새 전공으로 이어진다.
// 과목은 지금 로드맵(지난 학기 · 이번 학기)과 바꾼 뒤 자동 배치한 로드맵(다음 학기부터)에서 읽기만 한다. 상대 경로만 쓴다(테스트가 바로 가져온다).
import { ko } from '../../content/ko';
import type { ChangeRequest } from '../../lib/change';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { NORMAL_TERMS } from '../../lib/engine/graduation';
import type { Roadmap } from '../../lib/roadmap';

export interface LineStop {
  term: number;
  /** "3-2" */
  label: string;
  now: boolean;
  /** 이미 마친 학기 */
  done: boolean;
  /** 그대로 가는 전공 · 바꾸는 자리(지금까지는 옛 전공, 다음 학기부터 새 전공)의 과목 이름 */
  keep: string[];
  change: string[];
}
export interface ChangeLine {
  /** 그대로 가는 전공. 자리가 하나뿐인 학과 전공이면 null */
  keep: { name: string; role: 'primary' | 'secondary' } | null;
  from: string;
  to: string;
  /** 새 전공이 시작되는 칸 번호(0부터) */
  startsAt: number;
  stops: LineStop[];
}

/** 제1 · 제2 자리를 바꿀 때만 그린다(부전공 · MD 더하기는 두 선이 갈라지지 않는다) */
export function buildChangeLine(input: { student: Student; before: Roadmap; after: Roadmap; request: ChangeRequest; graduationTerm: number; cur: Curriculum }): ChangeLine | null {
  const { student, before, after, request, cur } = input;
  if (request.type !== 'slot' || request.role === 'minor') return null;
  const role = request.role;
  const from = student.slots[role];
  if (!from) return null;
  const other = role === 'primary' ? 'secondary' : 'primary';
  const otherUnit = student.slots[other];
  const name = (id: string) => cur.units.get(id)?.name ?? id;
  const nowTerm = student.completedTerms + 1;
  const names = (r: Roadmap, term: number, area: 'primary' | 'secondary') =>
    (r.terms.find((t) => t.term === term)?.items ?? []).flatMap((i) => (i.kind === 'course' && i.area === area ? [cur.catalog.get(i.code)?.name ?? i.code] : []));
  const last = Math.max(NORMAL_TERMS, input.graduationTerm);
  const stops = Array.from({ length: last }, (_, i): LineStop => {
    const term = i + 1;
    const r = term <= nowTerm ? before : after;
    return {
      term,
      label: term <= NORMAL_TERMS ? `${Math.ceil(term / 2)}-${((term - 1) % 2) + 1}` : ko.change.line.extra(term - NORMAL_TERMS),
      now: term === nowTerm,
      done: term < nowTerm,
      keep: otherUnit ? names(r, term, other) : [],
      change: names(r, term, role),
    };
  });
  return { keep: otherUnit ? { name: name(otherUnit), role: other } : null, from: name(from), to: name(request.unit), startsAt: Math.min(nowTerm, last), stops };
}
