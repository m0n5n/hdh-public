// 물어보기의 날짜 답 문구(D-057). ko.ts는 /guide가 함께 받아 성능 예산에 닿아 있어 따로 둔다.
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const day = (iso: string, withYear: boolean): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${withYear ? `${d.getUTCFullYear()}년 ` : ''}${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${WEEK[d.getUTCDay()]})`;
};
export const askDate = {
  period: (start: string, end: string) => (start === end ? day(start, true) : `${day(start, true)}부터 ${day(end, false)}까지`),
  headline: (name: string, period: string) => `${name}: ${period}`,
  ongoing: '지금이 그 기간이에요',
  none: (name: string) => `${name}의 다음 날짜는 아직 학사일정에 없어요`,
  last: (period: string) => `지난 일정은 ${period}이었어요`,
  check: '날짜는 바뀔 수 있으니 신청 전에 학교 학사일정에서 한 번 더 보세요',
  tag: '학교 학사일정 그대로',
  where: '학교 홈페이지 학부 학사일정',
} as const;
