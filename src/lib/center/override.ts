// 센터가 바꾼 자료(D-060): 운영 대시보드의 자료 관리에서 "이 브라우저에 적용"한 학사일정 · 모집 목록 · 과목표를
// 저장소의 자료(src/data) 대신 읽는다. 읽는 곳은 loadCalendar · loadExCatalog · loadCurriculum 세 함수뿐이라 모든 화면이 같은 자료를 본다.
// 여기는 읽기만 한다(쓰기는 features/admin/dataStore.ts). 서버와 테스트에는 브라우저 저장소가 없어 언제나 저장소의 자료다.
export const CENTER_DATA_KEY = 'hdh-center-data-v1';

export interface Applied<T> {
  /** 적용한 날(YYYY-MM-DD) */
  at: string;
  data: T;
}
export interface CenterData {
  /** 학사일정 파일 전체 */
  calendar?: Applied<unknown>;
  /** 모집 목록 { asOf, items } */
  recruiting?: Applied<{ asOf: string; items: unknown[] }>;
  /** 고친 단위 파일과, 새로 생기거나 값이 바뀐 과목 */
  curriculum?: Applied<{ units: Record<string, unknown>; courses: { code: string }[] }>;
}

let read: CenterData | null = null;

/** 화면을 여는 동안 한 번만 읽는다. 적용하거나 되돌리면 화면을 새로 연다 */
export function centerData(): CenterData {
  if (read) return read;
  read = {};
  if (typeof window === 'undefined') return read;
  try {
    const raw = window.localStorage.getItem(CENTER_DATA_KEY);
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (typeof v === 'object' && v !== null) read = v as CenterData;
  } catch {
    // 저장이 막혔거나 깨진 값: 저장소의 자료를 쓴다
  }
  return read;
}

const broken = new Set<keyof CenterData>();
/** 적용한 자료를 읽지 못해 저장소의 자료로 되돌아간 종류(운영 대시보드가 알린다) */
export const brokenCenterData = (): ReadonlySet<keyof CenterData> => broken;

/** 적용한 자료로 만들어 보고, 없거나 형식이 틀리면 저장소의 자료로 만든다. 자료가 틀려도 학생 화면은 멈추지 않는다 */
export function withCenter<K extends keyof CenterData, T>(kind: K, make: (data: NonNullable<CenterData[K]>['data']) => T, base: () => T): T {
  const applied = centerData()[kind];
  if (!applied) return base();
  try {
    return make(applied.data as NonNullable<CenterData[K]>['data']);
  } catch {
    broken.add(kind);
    return base();
  }
}
