// K-MOOC 학점인정 유의사항(결정 83). 규칙은 학교 안내(6241)와 credit-sources.json에 있는 값만 쓴다.
export const kmoocGuide = {
  title: 'K-MOOC 신청 전에 꼭 확인해요',
  /** 마감이 지난 학기의 실제 날짜 */
  past: (term: string, date: string) => `${term}분 서류는 ${date}에 마감했어요. 학교 안내에 적힌 "말"보다 빨라요`,
  soon: (term: string, date: string, days: number) => `${term}분 서류 마감은 ${date}이에요. ${days === 0 ? '오늘까지예요' : `${days}일 남았어요`}`,
  next: (term: string, months: string, check: string) => `다음 신청은 ${term}분이에요. ${months}에 이수하고, 마감 공지는 ${check}부터 확인해요`,
  months: { 1: '1~6월', 2: '7~12월' } as Record<1 | 2, string>,
  term: (year: number, semester: 1 | 2) => `${year}년 ${semester}학기`,
  day: (iso: string) => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8, 10))}일`,
  open: '유의사항 모두 보기',
  close: '유의사항 접기',
  groups: (x: { minutes: number; hours: number; office: string }) => [
    {
      title: '듣기 전',
      items: [
        `1학점은 동영상 ${x.minutes}분 또는 학습인정 ${x.hours}시간부터예요`,
        '자율교양으로만 인정돼요. 전공은 채울 수 없어요',
        '재학 중 최대 3학점, 본교 개발 강좌를 들으면 6학점까지예요',
        '초과학기에는 신청할 수 없고, 졸업예정학기에는 3학점까지예요',
      ],
    },
    {
      title: '듣는 동안',
      items: ['이수증이 나오는 날이 서류 마감보다 빠른지 먼저 확인해요', `마감일은 학기마다 공지로 정해져요. ${x.office}에 직접 물어보면 확실해요`],
    },
    {
      title: '다 들은 뒤',
      items: [`이수증을 받으면 바로 신청서와 함께 ${x.office}에 내요`, '수료만으로는 학점이 들어오지 않아요. 심의와 승인이 끝나야 인정돼요', '성적은 P/F라 평점에는 들어가지 않아요'],
    },
  ],
  source: '학교 K-MOOC 학점인정 안내',
  filed: '서류는 어떻게 됐나요?',
  filedOption: { certified: '이수증만 받았어요', reviewing: '냈고 심의를 기다려요', recognized: '학점으로 인정됐어요', missed: '마감을 놓쳤어요(인정 안 됨)' },
  missedTag: '인정 안 됨',
} as const;
