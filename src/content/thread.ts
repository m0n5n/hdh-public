// 하나로 이어지는 길(D-082)의 문구: 화면 위 네 단계와 화면 끝의 "다음". ko.ts에 두지 않는 까닭은 build.ts와 같다.
export const thread = {
  label: '지금 단계',
  steps: { info: '내 정보', goal: '목표', roadmap: '로드맵', todo: '이번 학기' },
  state: { done: '끝', now: '지금', todo: '아직' },
  next: '다음',
  to: {
    roadmap: { name: '로드맵 이어서 맞추기', desc: '남은 학기의 과목을 골라요' },
    timetable: { name: '시간표 짜기', desc: '로드맵에 넣은 과목으로 시작해요' },
    activities: { name: '비교과 고르기', desc: '졸업에 필요한 800점을 채워요' },
    'consult-card': { name: '상담 준비하기', desc: '물어볼 것을 카드로 정리해요' },
    home: { name: '지금 할 일 보기', desc: '이번 학기에 할 일을 확인해요' },
  },
} as const;
