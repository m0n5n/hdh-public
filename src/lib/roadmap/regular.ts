// 남은 정규 학기(추가 요청 2026-11-28 1번): "남은 학기"는 로드맵에 학기가 몇 개 있는지가 아니라 정규 8학기 기준으로 센다.
// - 다닌 학기(completedTerms)와 지금 수강 중인 학기(로드맵의 이번 학기에 "수강 중" 항목이 있으면)를 뺀다.
// - 학기 순번은 실제로 다닌 학기만 세므로(terms.ts) 휴학한 학기는 세지 않는다.
// - 정규 마지막 학기(8번째 학기) 뒤의 학기는 "추가 학기"다.
// 홈·계획 허브·로드맵·이수 현황·할 일·상담 신호가 모두 이 값을 쓴다(V-1: regularTermNumbers 하나로 센다). 문장은 만들지 않는다(features가 content/ko.ts로).
import type { Student } from '../curriculum/schema';
import { NORMAL_TERMS } from '../engine/graduation';
import { graduationCalendar, type GraduationCalendar } from './critical-path';
import type { Roadmap } from './schema';

export interface RegularTerms {
  /** 지금 수강 중인 학기 순번(로드맵 이번 학기에 수강 중 항목이 있을 때). 없으면 null */
  attending: number | null;
  /** 앞으로 다닐 정규 학기 순번(수강 중인 학기 다음부터 8번째 학기까지) */
  terms: number[];
  /** 남은 정규 학기 수(= terms.length) */
  count: number;
  /** 자동 배치·대표 로드맵의 기본 목표 학기: 정규 마지막 학기(8). 이미 8학기를 넘겼으면 다음에 다닐 학기 */
  target: number;
  /** 목표 학기의 달력 학기와 학위수여 연월(예: 2027-2 → 2028년 2월) */
  graduation: GraduationCalendar;
}

/** 로드맵의 이번 학기(completedTerms + 1)에 수강 중(enrolled)인 과목·직접 입력 과목이 있는지 */
export function isAttending(student: Pick<Student, 'completedTerms'>, roadmap: Pick<Roadmap, 'terms'>): boolean {
  const now = roadmap.terms.find((t) => t.term === student.completedTerms + 1);
  return (now?.items ?? []).some((i) => (i.kind === 'course' || i.kind === 'custom') && i.status === 'enrolled');
}

/** 남은 정규 학기 순번: 다닌 학기 다음부터(수강 중이면 그 학기도 빼고) 8번째 학기까지. 휴학한 학기는 completedTerms에 들어가지 않는다 */
export function regularTermNumbers(completedTerms: number, attending: boolean): number[] {
  const first = completedTerms + 1 + (attending ? 1 : 0);
  return Array.from({ length: Math.max(0, NORMAL_TERMS - first + 1) }, (_, i) => first + i);
}

/** "남은 학기" 수 하나: 정규 8학기 − 다닌 학기 − 수강 중 학기(0 아래로 내려가지 않는다) */
export const regularTermsLeft = (completedTerms: number, attending: boolean): number => regularTermNumbers(completedTerms, attending).length;

/** 남은 정규 학기. attending은 이번 학기를 수강 중으로 볼지(기본: 로드맵의 이번 학기에 수강 중 항목이 있으면) */
export function regularTerms(student: Student, roadmap: Pick<Roadmap, 'terms'> | null, opts: { attending?: boolean } = {}): RegularTerms {
  const now = student.completedTerms + 1;
  const attending = (opts.attending ?? (roadmap ? isAttending(student, roadmap) : false)) ? now : null;
  const first = now + (attending ? 1 : 0);
  const terms = regularTermNumbers(student.completedTerms, attending !== null);
  const target = Math.max(NORMAL_TERMS, attending ?? first);
  return { attending, terms, count: terms.length, target, graduation: graduationCalendar(student, target) };
}

/** 정규 마지막 학기(8번째 학기) 뒤의 학기인지: 로드맵에서 "추가 학기"로 보인다 */
export const isExtraTerm = (term: number): boolean => term > NORMAL_TERMS;
