// 저장해 둔 값(브라우저 저장소·백업 파일)이 지금 교육과정으로 계산되는지 본다.
// 지금 데이터에 없는 전공·이수 과정·학번이 하나라도 있으면 규칙 묶음을 고를 수 없어 모든 화면이 멈춘다(지우기 화면까지).
// 그래서 읽을 때 걸러 처음 상태로 열고, 가져오기에서는 받지 않는다. 화면 문구·저장소를 가져오지 않는 순수 함수다(tests/broken-saved-data.test.ts).
import { BundleError, selectBundle, type Curriculum } from '@/lib/curriculum/load';
import { StudentSchema, type Student } from '@/lib/curriculum/schema';
import { RoadmapSchema, withCombination, type Roadmap } from '@/lib/roadmap';
import { DEMO_STORE_KEY, MY_STORE_KEY } from './boot';

export function studentFits(s: Student, cur: Curriculum): boolean {
  try {
    selectBundle(cur, s);
    return true;
  } catch (e) {
    if (e instanceof BundleError) return false;
    throw e;
  }
}

/** 이 학생이 이 로드맵의 조합으로 계산되는지 */
export const roadmapFits = (s: Student, r: Roadmap, cur: Curriculum): boolean => studentFits(withCombination(s, r), cur);

const field = (v: unknown, key: string): unknown => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>)[key] : undefined);

/**
 * 백업 파일의 내 정보와 내 로드맵을 지금 앱이 열 수 있는지. 내 정보가 파일에 없으면 지금 저장된 내 정보(currentMine)로 본다.
 * 체험 학생의 로드맵은 보지 않는다(읽을 때 지금 시드로 다시 만든다).
 */
export function backupFits(items: Readonly<Record<string, unknown>>, currentMine: unknown, cur: Curriculum): boolean {
  const mine = items[MY_STORE_KEY] ?? currentMine;
  if (mine === undefined || mine === null) return true;
  const student = StudentSchema.safeParse(field(mine, 'student'));
  if (!student.success || !studentFits(student.data, cur)) return items[MY_STORE_KEY] === undefined;
  const list = field(field(items[DEMO_STORE_KEY], 'roadmaps'), 'me');
  if (list === undefined) return true;
  if (!Array.isArray(list)) return false;
  return list.every((r) => {
    const parsed = RoadmapSchema.safeParse(r);
    return parsed.success && roadmapFits(student.data, parsed.data, cur);
  });
}
