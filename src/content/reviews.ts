// 교수님 · 수강평 연결의 화면 예시(결정 82). 실제 교수 이름 · 수강평 · 별점은 쓰지 않는다. 글자와 예시 문장은 교수 글자마다 정해 둔 것이고 과목의 평가가 아니다.
const PROFS = ['A', 'B', 'C', 'D', 'E'] as const;
export type VirtualProf = (typeof PROFS)[number];

export const reviews = {
  title: '교수님 · 수강평',
  badge: '가상 예시',
  prof: (p: VirtualProf) => `${p} 교수님`,
  /** 과목 줄에 붙는 짧은 글 */
  inline: (p: VirtualProf) => `${p}\u00a0교수님(가상)`,
  open: '에브리타임 수강평 보기(가상 연결)',
  close: '수강평 접기',
  note: '에브리타임과 실제로 연결하지 않았어요. 교수님과 수강평은 모두 지어낸 화면 예시이고, 이 과목의 평가가 아니에요',
  list: {
    A: ['예시 문장: 수업 자료가 미리 올라와요', '예시 문장: 과제가 매주 있어요'],
    B: ['예시 문장: 질문을 편하게 받아 줘요', '예시 문장: 조별 과제가 한 번 있어요'],
    C: ['예시 문장: 실습이 많아요', '예시 문장: 시험은 수업 내용에서 나와요'],
    D: ['예시 문장: 설명이 차근차근해요', '예시 문장: 발표가 한 번 있어요'],
    E: ['예시 문장: 사례를 많이 다뤄요', '예시 문장: 출석을 매번 확인해요'],
  } as Record<VirtualProf, string[]>,
} as const;

/** 과목코드마다 늘 같은 가상 교수 글자. 실제 담당 교수와는 관계없다 */
export const virtualProf = (code: string): VirtualProf => PROFS[[...code].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % PROFS.length];
