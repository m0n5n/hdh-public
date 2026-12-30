import { eun } from './korean';

// 상상력인재학부(자유전공)와 전공 고르기 칸의 문구. ko.ts에 두지 않는 까닭은 singleMajor.ts와 같다(처음 방문자 화면이 받지 않게).
export const openMajor = {
  option: (name: string) => `${name}(자유전공)`,
  /** 근거: 전공자율선택제 https://www.hansung.ac.kr/hansung/6023/subview.do */
  freshman: '2학년이 되기 전에 두 전공을 골라요. 제1트랙은 예술학부만 빼고 어디든 돼요',
  sub: '나중에 바꿀 수 있어요',
  current: '지금 듣고 있는 전공을 골라 주세요. 학교에 등록된 소속이 바뀌었으면 그 학부를 골라요',
  sameSchool: '같은 학부',
  otherSchool: '다른 학부',
  allSchool: '학교 전체',
  shortList: (name: string, missing: number) => `${eun(name)} 학교 홈페이지에 과목이 다 나와 있지 않아 전공 ${missing}학점이 빈칸으로 남아요. 그 과목은 학과에 확인해 주세요`,
  /** 입학 전 학생의 비교과 모집 칸 */
  recruitLater: '입학하면 여기에 신청할 수 있는 프로그램과 마감이 나와요',
  /** 트랙 조합의 찾기 */
  found: '상상력인재학부는 2학년이 되기 전에 두 전공을 골라요. 하고 싶은 일로 먼저 찾아 보세요',
  oldTrack: (name: string) => `${eun(name)} 지금 새로 고르는 트랙에 없어요. 듣고 있다면 첫 화면 「내 로드맵 짜기」에서 「다니고 있어요」를 골라요`,
  otherDept: (name: string) => `${eun(name)} 여기에 없어요. 첫 화면 「내 로드맵 짜기」에서 소속으로 골라요`,
};
