// 오늘 날짜(D-016 P-2 "오늘 마감" 고치기): 학교 일정·모집 마감은 한국 날짜(Asia/Seoul)로 적혀 있으므로,
// 기기 시간대와 상관없이 한국 날짜로 오늘을 정한다. 기준 시각(ms)은 부르는 쪽이 넘긴다(계산 모듈 안에서 Date.now()를 쓰지 않는다).
// 마감일은 날짜만 있는 값(YYYY-MM-DD)이라 "그날 끝까지 신청할 수 있다"고 보고 하루 단위로 센다(lib/extracurricular/recruiting.ts).

/** 학교가 쓰는 시간대 */
export const SCHOOL_TIME_ZONE = 'Asia/Seoul';

/** 기준 시각(ms) → 그 시각의 한국 날짜 YYYY-MM-DD */
// 날짜 형식기는 만들 때 비싸다(휴대폰에서 한 번에 수 ms, AF-1). 시간대마다 하나만 만들어 다시 쓴다(값은 같다)
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatterOf(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    formatters.set(timeZone, f);
  }
  return f;
}

/** 1989-01-01T00:00+09:00. 이 뒤로 한국은 서머타임이 없어 늘 UTC+9다(그 앞은 Intl로 센다) */
const SEOUL_FIXED_FROM = Date.UTC(1988, 11, 31, 15);
const SEOUL_OFFSET_MS = 9 * 60 * 60 * 1000;

export function schoolDate(ms: number, timeZone: string = SCHOOL_TIME_ZONE): string {
  // 한국 시간은 더하기 한 번으로 센다(AF-1: 휴대폰에서 Intl 시간대 자료를 처음 읽는 데 수십 ms가 걸렸다). 값은 Intl과 같다(tests/calendar.test.ts)
  if (timeZone === SCHOOL_TIME_ZONE && ms >= SEOUL_FIXED_FROM) return new Date(ms + SEOUL_OFFSET_MS).toISOString().slice(0, 10);
  const parts = formatterOf(timeZone).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}
