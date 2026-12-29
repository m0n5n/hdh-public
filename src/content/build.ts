// 빈 로드맵에서 하나씩 짜는 과정의 문구(AO-1). 로드맵 화면만 쓰는 글이라 ko.ts에 두지 않는다(careerGoal.ts와 같은 까닭).
export const build = {
  /** 체험 · 새 로드맵의 처음 이름 */
  title: '내 로드맵',
  steps: {
    label: '로드맵 짜는 순서',
    goal: '목표 고르기',
    goalNone: '하고 싶은 일부터 골라요',
    courses: '과목 넣기',
    coursesLeft: (credits: number) => `${credits}학점 남았어요`,
    check: '졸업 확인',
    checkWait: '다 넣으면 알려 드려요',
    done: '마침',
    now: '지금 할 일',
  },
  /** 짜는 동안 머리의 결론 자리 */
  headline: '과목을 놓을 때마다 졸업까지 남은 것을 다시 세요',
  tray: {
    label: '넣을 과목',
    title: (term: string) => `${term} 추천 과목`,
    prev: '앞 학기 추천',
    next: '다음 학기 추천',
    hintDrag: '학기 칸으로 끌어 놓거나 누르세요',
    hintTap: '누르면 그 학기에 들어가요',
    addTo: (term: string) => `${term}에 넣기`,
    required: '필수',
    /** 필수 과목은 이수구분 대신 앞의 "필수"만 */
    line: (kind: string | null, credits: number, only: number | null) => [kind, `${credits}학점`, only ? `${only}학기만` : null].filter(Boolean).join(' · '),
    slotLine: (credits: number) => `${credits}학점 · 과목은 나중에`,
    slotArea: (area: string) => `교양 · ${area}`,
    slot: { liberal: '교양 고르기', free: '일반선택 고르기', major: '전공선택 고르기' },
    goal: '목표 과목',
    all: (n: number) => `이 학기 ${n}개 한 번에 넣기`,
    fill: '남은 학기 자동으로 채우기',
    other: '다른 과목 찾기',
    added: (name: string, term: string) => `${name}, ${term}에 넣었어요`,
    addedAll: (n: number, term: string) => `${term}에 ${n}개를 넣었어요. 마음에 안 들면 되돌리기를 누르세요`,
    filled: (n: number) => `남은 과목 ${n}개를 채웠어요. 마음에 안 들면 되돌리기를 누르세요`,
    noRoom: (name: string) => `${name}, 넣을 수 있는 학기가 없어요`,
  },
  /** 짜는 중인 학생의 홈 */
  home: { when: '로드맵을 짜는 중이에요', now: '이어서 과목을 놓아 보세요', go: '이어서 짜기' },
  term: {
    empty: '여기에 과목을 놓으세요',
    pick: '추천 과목 보기',
  },
  /** 트랙 조합 화면의 처음 온 사람(AO-1) */
  direct: '트랙을 이미 정했으면 직접 고르기',
  pick: '고른 조합',
  pickGoal: (career: string) => `목표: ${career}`,
  start: '이 조합으로 로드맵 짜기',
  /** 진로와 트랙을 고르고 로드맵을 열었을 때 */
  started: '빈 로드맵이 준비됐어요. 1학년 1학기부터 놓아 보세요',
} as const;
