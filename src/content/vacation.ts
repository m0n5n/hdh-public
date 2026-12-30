// 학점이 모자란 학생이 방학에 채우는 방법(결정 85). 숫자는 lib/change creditFillPlan이 센다.
export const vacation = {
  title: '방학에 학점 채우기',
  lead: (gap: number) => `정규 학기만으로는 ${gap}학점이 모자라요`,
  help: '계절학기 · 학점교류로 채우는 방법 보기',
  close: '접기',
  exchangeOk: '타대학 학점교류를 신청할 수 있어요. 계절학기와 합쳐 방학마다 6학점까지예요',
  exchangeNo: (why: string) => `타대학 학점교류는 지금 조건으로 어려워요: ${why}`,
  exchangeCheck: (why: string) => `타대학 학점교류는 확인이 필요해요: ${why}`,
  exchangeTip: '학점교류는 교류대학의 타대학생 신청 기간에 따로 신청해요. 전공으로 인정받으려면 학과 승인이 먼저예요',
  put: (season: string) => `${season} 계절학기에 과목 넣기`,
  running: (season: string) => `${season} 계절학기 과목 넣기`,
  runningLead: '이미 신청해서 듣고 있는 계절학기 과목을 넣어요. 성적이 나오면 위의 "빠진 과목 넣기"로 옮겨요',
  /** 할 일(결정 84) */
  todo: {
    trackChange: (period: string) => `트랙을 바꿀 거면 ${period}에 신청해요`,
    extraUnit: (period: string) => `다전공을 더하거나 바꿀 거면 ${period}에 신청해요`,
    registration: (grade: number, period: string) => `${grade}학년 수강신청은 ${period}이에요`,
    category: (period: string) => `이수구분 변경 신청은 ${period}이에요`,
    drop: (period: string) => `수강신청 포기는 ${period}에만 돼요`,
    early: (period: string) => `조기졸업 신청은 ${period}이에요`,
    deferral: (period: string) => `졸업유예 신청은 ${period}이에요`,
    starts: (days: number) => `${days}일 뒤 시작해요`,
    now: (days: number) => (days === 0 ? '오늘까지예요' : `신청 중 · ${days}일 남았어요`),
    onlyThen: '이 기간에만 신청할 수 있어요',
    last: '이번이 마지막 기회일 수 있어요',
    claimed: '일반선택으로 적힌 전공 과목이 있어요. 졸업예정자 신청이라 대상인지 학사운영팀에 확인해요',
  },
  period: (start: string, end: string) => {
    const [, m, d] = start.split('-').map(Number);
    const [, m2, d2] = end.split('-').map(Number);
    return start === end ? `${m}월 ${d}일` : m === m2 ? `${m}월 ${d}~${d2}일` : `${m}월 ${d}일~${m2}월 ${d2}일`;
  },
  /** 남은 과목을 열리는 학기로 나눠 보기(결정 86) */
  semester: { label: '열리는 학기', all: '전체', of: (n: 1 | 2) => `${n}학기`, none: '이 학기에 열리는 과목이 없어요' },
} as const;
