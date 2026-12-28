// 물어보기의 "언제" 질문(D-057): 학교 학사일정에 있는 일정의 날짜로 답한다. 규정 원문은 자격과 방법만 적혀 있어 날짜가 나오지 않는다.
// 질문의 낱말로 일정 하나를 고르고, 날짜는 학사일정 파일의 값 그대로다. 학사일정에 없는 일(장학금 · 기숙사 · 성적 발표)은 고르지 않는다.
import type { Calendar, CalendarEvent } from '../calendar';

const ASKS_DATE = /언제|며칠|날짜|일정|기간|마감/;
/** 날짜를 묻지만 학사일정으로 답할 수 없는 것: 결과 발표 · 한도 · 놓친 뒤 · 다른 제도 */
const NOT_CALENDAR = /결과|성적|장학|기숙사|서류|답장|최대|얼마나|놓쳤|놓치|늦게|쪼개|분할|분납|군대|입대|군 ?휴학|졸업은? 언제|졸업 ?시기|축제|열람실|장바구니|몇 ?번|횟수|유급|기간도/;

/** 위에서부터 처음 맞는 것. name은 학사일정의 이름에서 찾는다 */
const EVENTS: { ask: RegExp; name: RegExp }[] = [
  { ask: /트랙.*(변경|바꾸|바꿀|바꿔|옮)/, name: /^트랙변경 신청/ },
  { ask: /트랙.*(선택|고르|골라|고를|정하)/, name: /^트랙선택 신청/ },
  { ask: /(부전공|다전공|복수전공|제3트랙).*(취소|포기|그만)/, name: /^다전공 취소/ },
  { ask: /부전공|다전공|복수전공|제3트랙/, name: /^다전공 신청/ },
  { ask: /재입학/, name: /^재입학/ },
  { ask: /휴학|복학/, name: /^휴·복학/ },
  { ask: /전과|전부\(?과/, name: /전과신청/ },
  { ask: /조기졸업/, name: /^조기졸업/ },
  { ask: /유예/, name: /유예신청/ },
  { ask: /수강.*포기/, name: /^수강신청 포기/ },
  { ask: /수강.*(정정|고치|고칠|바꾸|바꿀)|정정/, name: /정정/ },
  { ask: /수강 ?신청/, name: /수강신청$/ },
  { ask: /등록금|등록 ?기간/, name: /^등록 기간/ },
  { ask: /(여름|겨울|계절) ?(계절)?학기.*(끝|종강)/, name: /계절학기 종강/ },
  { ask: /(여름|겨울|계절) ?(계절)?학기/, name: /계절학기.*개강/ },
  { ask: /중간고사/, name: /^중간고사/ },
  { ask: /기말고사/, name: /^기말고사/ },
  { ask: /졸업식|학위수여/, name: /학위수여식/ },
  { ask: /개강/, name: /^개강$|개강일/ },
  { ask: /종강/, name: /^종강$/ },
  { ask: /방학/, name: /방학/ },
];

export interface DateAnswer {
  /** 오늘 뒤에 끝나는 가장 가까운 일정. 학사일정에 아직 없으면 null */
  next: CalendarEvent | null;
  /** 이어지는 같은 종류의 일정(학년별 수강신청처럼 가까운 것) */
  also: CalendarEvent[];
  /** 가장 최근에 지난 것 */
  last: CalendarEvent | null;
}
const DAY = 86_400_000;
const ALSO_DAYS = 30;

/** 날짜를 묻는 질문이 아니거나 학사일정에 없는 일이면 null */
export function findDates(cal: Calendar, question: string, today: string): DateAnswer | null {
  if (!ASKS_DATE.test(question) || NOT_CALENDAR.test(question)) return null;
  const rule = EVENTS.find((e) => e.ask.test(question));
  if (!rule) return null;
  const all = cal.events.filter((e) => rule.name.test(e.name));
  const next = all.find((e) => e.end >= today) ?? null;
  const last = all.filter((e) => e.end < today).at(-1) ?? null;
  if (!next && !last) return null;
  const also = next ? all.filter((e) => e !== next && e.start >= next.start && Date.parse(e.start) - Date.parse(next.start) <= ALSO_DAYS * DAY) : [];
  return { next, also, last };
}
