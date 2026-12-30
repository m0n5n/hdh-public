// 학과 전공만 하는 학생(단일전공 = 심화전공)의 문구. 입력(/input)과 트랙 조합(/explore)만 쓴다.
// ko.ts는 처음 방문자 화면(/guide)이 함께 받아 성능 예산에 닿아 있어 따로 둔다(careerGoal.ts와 같은 까닭).
export const singleMajor = {
  /** 제2전공 칸의 맨 위 항목 */
  none: '없음 (학과 전공만)',
  sameDept: '제1 · 제2전공에 같은 학과가 나와도 「없음」을 골라요',
  label: '학과 전공만 하는 계획이에요',
  /** 학과를 고른 자리: 제2전공은 원할 때만(D-065) */
  enough: '학과 전공만으로 졸업할 수 있어요',
  add: '제2전공 더하기',
  fields: (names: string[]) => `진출 분야: ${names.join(' · ')}`,
  together: '학기로 보면',
  credits: (n: number) => `심화전공이라 학과 전공 ${n}학점을 들어요`,
  make: '학과 전공으로 4년 계획 만들기',
};
