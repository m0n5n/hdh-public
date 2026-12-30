// 입학 전 학생(예비 신입생)인지. 이번 학기 할 일 · 모집 마감 · 계절학기 시기처럼 재학생에게만 맞는 안내를 보이지 않는 데 쓴다. 오늘 날짜는 인자.
import type { Student } from '../../lib/curriculum/schema';

/** 첫 학기가 아직 시작하지 않은 학생(입학하는 해 3월 1일 전) */
export const notYetEnrolled = (s: Pick<Student, 'completedTerms' | 'admissionYear'>, today: string): boolean => s.completedTerms === 0 && today < `${s.admissionYear}-03-01`;
