// SW연계전공 화면 문구. ko.ts는 모든 화면이 처음에 받으므로(scripts/perf-budget.mts), 몇 화면에서만 쓰는 이 문구는 따로 둔다.
// 값은 features/linked/viewModel.ts가 끼운다.
export const koLinked = {
  title: '함께 할 수 있는 연계전공',
  name: (name: string) => `${name} 연계전공`,
  isNew: (year: number) => `${year}학년도 신설`,
  overlap: (unit: string, n: number) => `${unit} 과목 ${n}개가 이 과정 과목이에요`,
  passed: (n: number) => (n > 0 ? `그중 ${n}개를 이미 들었어요` : null),
  before: (from: string, to: string, hour: string) => `${from}부터 ${to} ${hour}까지 신청해요`,
  open: (to: string, hour: string) => `${to} ${hour}까지 신청해요`,
  closed: (to: string) => `이번 신청은 ${to}에 끝났어요. 다음 신청은 학교 공지를 확인하세요`,
  hour: (h: number) => (h === 12 ? '낮 12시' : h > 12 ? `오후 ${h - 12}시` : `오전 ${h}시`),
  need: (credits: number, basic: number, required: number) => `${credits}학점(전공기초 ${basic}, 전공필수 ${required} 포함)을 들으면 졸업증명서에 적혀요`,
  who: (terms: number) => `SW 비전공자를 위한 과정이고, ${terms}학기 이상 마쳤거나 마칠 예정이면 신청해요`,
  how: '종합정보시스템 › 신청서비스 › 다전공 이수신청. 신청하지 않으면 인정되지 않아요',
  count: '이름이 똑같은 과목만 셌어요. AI · SW 과목은 일반선택으로 인정되고, 남은 학점 계산에는 넣지 않았어요',
  askSw: (affiliation: string, contact: string) => `${affiliation} 트랙이 있으면 신청할 수 있는지 먼저 물어보세요(${contact})`,
  checked: (date: string) => `${date}에 확인한 학교 공지 기준이고 참고용이에요`,
  notice: '학교 공지',
  todo: (name: string) => `${name} 연계전공 신청`,
  search: (year: number, partner: string) => `SW연계전공 · ${partner} 전공과 이어져요 · ${year}학년도 신설 · 학교 공지`,
} as const;
