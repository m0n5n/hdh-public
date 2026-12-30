// 전공 설계(/design) 화면의 고르기 문구(D-079). ko.ts에 두지 않는 까닭은 build.ts와 같다(처음 방문자 화면이 받지 않게).
export const majors = {
  lead: { all: '어느 쪽을 골라도', one: (name: string) => `${name}이면` },
  partner: {
    title: '함께 이수할 전공',
    all: (n: number) => `모든 전공에서 찾기 ${n}`,
    pick: '전공',
    empty: '함께 이수할 전공을 골라 보세요',
    none: '겹치는 과목이 있는 전공을 찾지 못했어요. 아래에서 직접 찾아봐요',
    taken: (credits: number) => `내가 들은 과목 ${credits}학점이 이 전공 과목표에도 있어요`,
    shared: (courses: number) => `내 전공 과목표와 ${courses}과목이 겹쳐요`,
    career: (matched: number, total: number) => `과목 ${total}개 가운데 ${matched}개가 목표 직무와 이어져요`,
    apart: '내 전공 과목표와 겹치는 과목이 없어요',
  },
  md: {
    title: '마이크로디그리(MD) 더하기',
    all: (n: number) => `모든 MD에서 찾기 ${n}`,
    pick: '마이크로디그리',
    off: '더하지 않음',
    progress: (earned: number, required: number, courses: number) => (courses === 0 ? `${required}학점을 다 채웠어요` : `${earned} / ${required}학점 · ${courses}과목 남았어요`),
    /** 과목코드를 하나도 찾지 못한 과정 */
    cannot: (credits: number) => `${credits}학점 과정이에요. 과목코드를 확인하지 못해 들은 과목을 셀 수 없어요`,
    inMajor: (courses: number) => `더 들을 과목 가운데 ${courses}개는 내 전공 과목표에도 있어요`,
    outside: '더 들을 과목이 내 전공 과목표에는 없어요. 따로 들어야 해요',
    unknown: (courses: number) => `과목 ${courses}개는 과목코드를 확인하지 못해 빼고 셌어요. 스마트융합교육센터에 확인해요`,
    /** 학교 Micro Degree과정 안내(docs/verified-facts.md) */
    apply: { 유형1: '과목을 모두 들으면 신청하지 않아도 인정돼요', 유형2: '매 학년도 12월 ~ 1월에 신청해야 하는 과정이에요' } as Record<string, string>,
  },
} as const;
