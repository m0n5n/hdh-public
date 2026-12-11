// 체험 저장값(hdh-demo-v1)의 데이터 버전 맞추기(AE-1 원인 1).
// 예전 배포에서 만든 체험 로드맵이 브라우저에 남으면(예: 체험 학생 한다온이 경제 트랙이던 때의 로드맵, 지금 교육과정에 없는 임시 과목코드)
// 화면마다 학생 프로필과 로드맵이 서로 다른 조합을 보게 된다. 읽을 때 한 번 확인해 그 체험 학생의 로드맵을 지금 시드로 다시 만든다.
// 화면 문구·저장소를 가져오지 않는 순수 함수다(tests/demo-seed.test.ts).
import type { Student } from '@/lib/curriculum/schema';
import type { PlanItem, Roadmap } from '@/lib/roadmap';

/** 체험 데이터의 버전. 체험 학생 시드(src/data/scenarios)나 로드맵 만들기가 크게 바뀌면 올린다(3: AH에서 시연 상황 세 명을 새 가상 학생으로 바꿈) */
export const SEED_VERSION = 3;

export type StaleReason = 'version' | 'slots' | 'unknown-code';

export interface ReconcileResult {
  roadmaps: Roadmap[];
  /** 다시 만들었으면 그 이유(첫 번째 것). 그대로면 null */
  reason: StaleReason | null;
  /** 학생이 직접 고친 부분 가운데 옮기지 못한 것이 있는지(있으면 화면이 한 줄 알린다) */
  lostEdits: boolean;
}

const sameSlots = (a: Roadmap['slots'], b: Student['slots']) => a.primary === b.primary && (a.secondary ?? null) === (b.secondary ?? null);

/** 로드맵에 있는, 지금 교육과정 데이터에 없는 과목코드 */
export function unknownCodesOf(r: Pick<Roadmap, 'terms'>, known: (code: string) => boolean): string[] {
  return [...new Set(r.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && !known(i.code) ? [i.code] : []))))];
}

/** 로드맵의 마친 학기 과목이 학생 이수 기록과 다른지(다른 시드로 만든 로드맵) */
function pastDiffers(r: Pick<Roadmap, 'terms'>, student: Student): boolean {
  const done = new Set(r.terms.filter((t) => t.term <= student.completedTerms).flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.status === 'done' ? [i.code] : []))));
  const recorded = new Set(student.records.map((x) => x.code));
  return [...done].some((c) => !recorded.has(c));
}

/**
 * 어느 조건으로 옛 데이터인지(하나라도면 다시 만든다).
 * - version: 저장값에 버전이 없거나 옛 버전
 * - slots: 대표 로드맵의 조합이 학생 조합과 다르고, 마친 학기 과목도 학생 이수 기록과 다르다(다른 시드로 만든 로드맵).
 *   조합만 다른 것은 "트랙 바꾸면? → 내 로드맵으로"로 고른 계획이라 그대로 둔다
 * - unknown-code: 지금 교육과정 데이터에 없는 과목코드가 있다
 */
export function staleReason(list: Roadmap[], student: Student, savedVersion: number | undefined, known: (code: string) => boolean): StaleReason | null {
  if (savedVersion === undefined || savedVersion < SEED_VERSION) return 'version';
  const rep = list.find((r) => r.representative) ?? list[0];
  if (rep && !sameSlots(rep.slots, student.slots) && pastDiffers(rep, student)) return 'slots';
  if (list.some((r) => unknownCodesOf(r, known).length > 0)) return 'unknown-code';
  return null;
}

/** 학생이 직접 더한 비교과(지금 시드에 없는 것) */
const ownActivities = (old: Roadmap, fresh: Roadmap) => {
  const names = new Set(fresh.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'activity' ? [i.name] : []))));
  return old.terms.flatMap((t) => t.items.filter((i): i is Extract<PlanItem, { kind: 'activity' }> => i.kind === 'activity' && !names.has(i.name)).map((item) => ({ term: t.term, item })));
};

/**
 * 체험 학생 한 명의 저장 로드맵을 확인하고, 옛 데이터면 fresh(지금 시드로 만든 대표 로드맵)로 바꾼다.
 * 옮기는 것: 대표 로드맵의 제목·졸업 후 계획·학생이 더한 비교과(앞으로의 학기에 한해). 다른 로드맵(조합 시뮬레이션)은 옮기지 않는다.
 */
export function reconcileDemoRoadmaps(list: Roadmap[], student: Student, savedVersion: number | undefined, known: (code: string) => boolean, fresh: () => Roadmap): ReconcileResult {
  const reason = staleReason(list, student, savedVersion, known);
  if (!reason) return { roadmaps: list, reason: null, lostEdits: false };
  const base = fresh();
  const old = list.find((r) => r.representative) ?? list[0];
  if (!old) return { roadmaps: [base], reason, lostEdits: false };
  const first = student.completedTerms + 1;
  const acts = ownActivities(old, base);
  const movable = acts.filter((a) => a.term >= first);
  const terms = base.terms.map((t) => ({ ...t, items: [...t.items, ...movable.filter((a) => a.term === t.term).map((a) => a.item)] }));
  const missingTerms = movable.filter((a) => !base.terms.some((t) => t.term === a.term));
  const moved: Roadmap = {
    ...base,
    title: old.title || base.title,
    afterGraduation: old.afterGraduation.some((g) => g.text.trim()) ? old.afterGraduation : base.afterGraduation,
    goalJobId: old.goalJobId ?? base.goalJobId,
    terms,
  };
  const lostEdits = list.length > 1 || acts.length > movable.length || missingTerms.length > 0;
  return { roadmaps: [moved], reason, lostEdits };
}
