// 이름을 바꾼 체험 학생(AH, 2026-12-04): 공개 저장소로 옮기기 전에 시연 상황 세 명을 새 가상 학생으로 바꿨다.
// 옛 바로가기(#yoon · #seo · #cho)와 브라우저에 남은 옛 세션은 같은 시연 상황의 새 학생으로 넘긴다. 화면 문구·저장소를 가져오지 않는 순수 값이다.
import type { DemoStudentId } from '@/lib/school/demo';

/** 옛 바로가기 → 새 체험 학생 */
export const RENAMED_STUDENTS: Readonly<Record<string, DemoStudentId>> = { yoon: 'song', seo: 'oh', cho: 'lim' };

/** 주소·저장값의 학생 키를 지금 키로 바꾼다(바뀐 적 없는 키는 그대로) */
export const currentStudentKey = (key: string): string => RENAMED_STUDENTS[key] ?? key;
