// 담당 교수와 주간 · 야간(결정 88). 이름은 학교 시간표에 공개된 것만 쓴다. 평가 · 별점은 두지 않는다.
export const professors = {
  title: '담당 교수',
  one: (name: string) => `${name} 교수님`,
  more: (name: string, n: number) => `${name} 교수님 외 ${n}명`,
  tbd: '담당 교수 미정',
  none: '학교 시간표에서 확인해요',
  loading: '불러오고 있어요',
  failed: '담당 교수를 불러오지 못했어요. 학교 시간표에서 확인해요',
  basis: (year: number, semester: number) => `${year}년 ${semester}학기 학교 시간표 기준이에요. 학기마다 바뀔 수 있어요`,
  shift: { label: '내 학적', day: '주간', night: '야간', ask: '주간인지 야간인지 고르면 신청할 수 있는 과목만 넣어요', failed: '주간 · 야간 자료를 불러오지 못해 과목을 가려내지 못했어요. 새로 고쳐 주세요' },
  only: { day: '주간에만 열려요', night: '야간에만 열려요' },
  blocked: (kind: 'day' | 'night') => (kind === 'day' ? '주간 분반만 열려서 야간 학생은 신청할 수 없어요. 학교에 확인해요' : '야간 분반만 열려서 주간 학생은 신청할 수 없어요. 학교에 확인해요'),
  review: '에브리타임 수강평',
  reviewSoon: '연결 준비 중이에요. 연결되면 이 과목의 수강평이 여기에 나와요',
  lookup: '학교 시간표에서 보기',
} as const;
