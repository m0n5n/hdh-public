// 로드맵의 목표 줄과 책자 진로 목표의 문구(D-054). ko.ts는 처음 방문자 화면(/guide)이 함께 받아 성능 예산에 닿아 있어, 로드맵만 쓰는 글은 여기 둔다.
export const careerGoal = {
  bookGroup: '내 두 트랙의 진로(트랙가이드북)',
  pageGroup: '내 전공의 진로(학교 소개 페이지)',
  jobGroup: 'HDH 추천 직무',
  bookBadge: '트랙가이드북의 진로 이름',
  pageBadge: '학교 소개 페이지의 진로 이름',
  /** 이름이 맞는 과목만 고르므로 가까운 진로는 과목이 같을 수 있다 */
  coursesSub: '진로와 이름이 맞는 과목이에요. 비슷한 진로끼리는 같을 수 있어요',
  certsSub: '소개 페이지 자격증 중 맞는 것',
  /** 내 전공의 소개 페이지에 맞는 자격증이 없을 때 */
  certsOther: '내 전공 소개에는 없어서, 다른 전공 소개에 적힌 것을 보여 드려요',
  certsEmpty: '이 진로와 이름이 맞는 자격증을 찾지 못했어요',
  /** 이름이 맞는 것은 없지만 내 전공 소개 페이지에 자격증이 적혀 있을 때(넷까지) */
  certsListed: (names: readonly string[]) => `이 진로와 이름이 맞는 것은 없어요. 내 전공 소개에 적힌 자격증: ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` 외 ${names.length - 4}개` : ''}`,
  /** 자격증을 적은 다른 전공(둘까지) */
  certListed: (units: readonly string[]) => `${units.slice(0, 2).join(', ')}${units.length > 2 ? ` 외 ${units.length - 2}곳` : ''} 소개`,
  bookNote: '진로 이름과 같은 낱말이 있는 과목 · 자격증 · 비교과만 모아요',
  certPrep: (name: string) => `${name} 준비`,
  trackSelect: '트랙선택 신청',
  placePrep: (name: string, term: string) => `${name} → ${term}`,
  placeDrop: (name: string, term: string) => `${name}(${term}): 지금 목표와 이어지지 않아 빼요`,
  /** 과목 고르기: 목표와 같은 낱말이 있는 교양 · 일반선택 */
  pickWord: (reason: string) => `${reason} · 목표와 같은 낱말`,
  finalYear: [
    { term: 7, name: '포트폴리오 · 이력서 정리' },
    { term: 8, name: '목표 직무 채용공고 확인하고 지원' },
  ],
  /** 이름이 맞는 과목이 없어 책자가 소개한 전공의 전공필수로 보일 때 */
  fromTracks: (rows: readonly { unitName: string; page: number | null }[]) => `이 진로를 소개한 ${rows.map((r) => (r.page === null ? `${r.unitName}(소개 페이지)` : `${r.unitName}(책자 ${r.page}쪽)`)).join(', ')}의 전공필수예요`,
  mark: '목표',
  markNote: '보드의 과녁 표시가 목표를 위한 과목과 활동이에요',
  lane: {
    label: '졸업 뒤 목표까지',
    graduation: '졸업',
    goal: '목표',
    goalNone: '어떤 일을 하고 싶은지 골라 보세요',
    goalPick: '목표 고르기',
    goalOpen: '준비한 것 보기',
    prepLead: (text: string) => `로드맵에 있는 준비: ${text}`,
    prep: (kind: string, have: number, total: number) => `${kind} ${have}/${total}`,
    prepNone: '이 조합에서 이어지는 과목 · 활동을 찾지 못했어요',
  },
} as const;
