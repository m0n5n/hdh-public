// 로드맵의 목표 줄과 책자 진로 목표의 문구(D-054). ko.ts는 처음 방문자 화면(/guide)이 함께 받아 성능 예산에 닿아 있어, 로드맵만 쓰는 글은 여기 둔다.
export const careerGoal = {
  bookGroup: '내 두 트랙의 진로(트랙가이드북)',
  jobGroup: 'HDH 추천 직무',
  bookBadge: '트랙가이드북의 진로 이름',
  bookNote: '진로 이름과 같은 낱말이 있는 과목 · 자격증 · 비교과만 모아요',
  certPrep: (name: string) => `${name} 준비`,
  trackSelect: '트랙선택 신청',
  placePrep: (name: string, term: string) => `${name} → ${term}`,
  placeDrop: (name: string, term: string) => `${name}(${term}): 지금 목표와 이어지지 않아 빼요`,
  /** 과목 고르기: 목표와 같은 낱말이 있는 교양 · 일반선택 */
  pickWord: (reason: string) => `${reason} · 목표와 같은 낱말`,
  /** 졸업 후 5년 초안에서 자료가 없는 연차 */
  after: {
    work: (names: readonly string[]) => `${names.slice(0, 3).join(' · ')} 가운데 지원할 곳 정하기`,
    workFrom: (unit: string, page: number) => `트랙가이드북 ${page}쪽 ${unit}의 진출 분야`,
    start: (goal: string) => `${goal} 일을 시작할 회사와 부서 정하기`,
    review: (goal: string) => `${goal} 일을 돌아보고 다음 목표 정하기`,
    todoFrom: '직접 채울 자리',
    sub: '학교 책자 · 자격증 · 대학원 자료와 가상 예시에서 가져왔고, 자료가 없는 해는 직접 채울 자리예요',
  },
  finalYear: [
    { term: 7, name: '포트폴리오 · 이력서 정리' },
    { term: 8, name: '목표 직무 채용공고 확인하고 지원' },
  ],
  /** 이름이 맞는 과목이 없어 책자가 소개한 전공의 전공필수로 보일 때 */
  fromTracks: (rows: readonly { unitName: string; page: number }[]) => `이 진로를 소개한 ${rows.map((r) => `${r.unitName}(책자 ${r.page}쪽)`).join(', ')}의 전공필수예요`,
  mark: '목표',
  markNote: '보드의 과녁 표시가 목표를 위한 과목과 활동이에요',
  lane: {
    label: '졸업 뒤 목표까지',
    graduation: '졸업',
    after: '졸업 후',
    afterMore: (n: number) => `외 ${n}줄`,
    afterOpen: '졸업 후 계획 한 줄 적기(선택)',
    afterEdit: '졸업 후 계획 고치기',
    stale: (name: string) => `${name}일 때 적은 계획이에요. 지금 목표와 맞는지 보세요`,
    staleKeep: '그대로 둘게요',
    goal: '목표',
    goalNone: '어떤 일을 하고 싶은지 골라 보세요',
    goalPick: '목표 고르기',
    goalOpen: '준비한 것 보기',
    prepLead: (text: string) => `로드맵에 있는 준비: ${text}`,
    prep: (kind: string, have: number, total: number) => `${kind} ${have}/${total}`,
    prepNone: '이 조합에서 이어지는 과목 · 활동을 찾지 못했어요',
  },
} as const;
