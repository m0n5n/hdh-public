// 트랙 조합의 "해 보고 싶은 것으로 찾기"(D-060) 문구. 활동 이름은 src/data/career/interest.json에 있다.
export const interestText = {
  open: '하고 싶은 일이 아직 없으면',
  title: '해 보고 싶은 것을 골라 보세요',
  sub: (max: number) => `${max}개까지 · 학교 책자에 그 일이 적힌 트랙과 조합을 찾아요. 적성 검사는 아니에요`,
  max: (n: number) => `${n}개까지 고를 수 있어요`,
  /** 고른 활동과 이어진 진로: "숫자와 자료에서 답 찾기 → 데이터사이언티스트 외 3개" */
  why: (text: string, job: string, more: number) => `${text}: ${job}${more > 0 ? ` 외 ${more}개` : ''}`,
  book: '학교 추천 조합',
} as const;
