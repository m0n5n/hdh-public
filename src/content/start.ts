import { hasFinalConsonant, iga } from './korean';

// 처음 시작하기(/input, D-077)의 문구: 한 화면에 질문 하나. ko.ts에 두지 않는 까닭은 entrySelf.ts와 같다(처음 방문자 화면이 받지 않게).
export const start = {
  back: '뒤로',
  next: '다음',
  edit: '고치기',
  editOf: (label: string) => `${label} 고치기`,
  progress: (at: number, of: number) => `질문 ${at} / ${of}`,
  /** 목록이 길 때만 나오는 찾기 칸 */
  find: '이름으로 찾기',
  noMatch: '찾는 이름이 없어요. 다른 낱말로 찾아 보세요',
  group: (label: string, n: number) => `${label} ${n}개`,
  who: {
    title: '어떤 학생이에요?',
    freshman: '신입생이에요',
    freshmanSub: (year: number) => `${year}년 입학`,
    current: '다니고 있어요',
    currentSub: '휴학 중이거나 복학해도 여기예요',
  },
  year: { title: '언제 입학했어요?', option: (year: number) => `${year}년` },
  school: {
    title: '어느 학부 · 학과예요?',
    find: '학부 · 학과 · 트랙 이름으로 찾기',
    /** 트랙 이름으로 찾았을 때: 그 트랙이 있는 학부 */
    hit: (track: string) => `${iga(track)} 여기에 있어요`,
  },
  first: { title: '제1트랙을 골라 주세요', dept: '학과를 골라 주세요', sub: '나중에 바꿀 수 있어요' },
  second: {
    title: '제2트랙을 골라 주세요',
    dept: '제2전공도 하나요?',
    one: '학과 하나로 졸업해요',
    /** 종합정보시스템에는 제1 · 제2전공이 같은 학과로 나오는 학생이 있다 */
    oneSub: '학교 화면에 제1 · 제2전공이 같은 학과로 나와도 이걸 골라요',
  },
  unsure: '아직 모르겠어요 · 트랙 찾아보기',
  /** 트랙을 찾으러 갔다가 고른 조합을 들고 돌아오는 단추 */
  withPair: '이 조합으로 이어서 답하기',
  job: { title: '하고 싶은 일이 있나요?', sub: '고르면 로드맵의 목표가 돼요', none: '아직 몰라요' },
  paste: {
    title: '성적표를 붙여 넣어 주세요',
    how: '종합정보시스템 › 성적 › 성적조회(누적) 화면을 모두 복사해 붙여 넣어요',
    /** 올해 입학해 아직 성적이 나오지 않은 학생만 */
    none: '아직 받은 성적이 없어요',
    /** 지난 학번은 성적표가 있어야 졸업 시기를 센다 */
    trial: '지금 성적표가 없으면 체험 학생으로 둘러보기',
  },
  read: {
    title: (summary: string) => `${summary}. 맞나요?`,
    onlyNow: (n: number) => `듣는 과목 ${n}개를 읽었어요. 맞나요?`,
    onlyNowSub: '성적이 나온 과목은 아직 없어요',
    yes: '네, 맞아요',
    again: '다시 붙여 넣기',
    details: '읽은 과목 보기',
  },
  match: {
    title: (what: string) => `성적표에는 ${what}${hasFinalConsonant(what) ? '이라고' : '라고'} 나와요`,
    sub: '어느 쪽이 맞나요?',
    year: (year: number) => `${year}년 입학`,
    use: '성적표대로 바꿀게요',
    keep: '고른 대로 둘게요',
  },
  now: { title: '이번 학기에 듣는 과목이 있나요?', check: '이번 학기에 이 과목을 듣나요?', yes: '네, 맞아요', none: '지금은 없어요', pull: (name: string) => `${name} 빼기` },
  points: { title: '비교과 포인트는 몇 점이에요?', sub: '숫자만 적거나, 스마트자기관리시스템의 비교과 포인트 내역을 붙여 넣어요', placeholder: '예: 640', later: '나중에 넣을게요' },
  done: {
    title: '이대로 시작할까요?',
    row: { year: '입학', school: '소속', first: '제1트랙', firstDept: '학과', second: '제2트랙', secondDept: '제2전공', job: '하고 싶은 일', paste: '성적표', now: '이번 학기', points: '비교과' },
    freshman: (year: number) => `${year}년 · 신입생`,
    year: (year: number) => `${year}년`,
    pick: '골라 주세요',
    oneMajor: '없음 · 학과 하나로 졸업',
    noSecond: '없음',
    noJob: '아직 몰라요',
    record: (n: number, credits: number) => `${n}과목 ${credits}학점`,
    noRecord: '받은 성적 없음',
    now: (n: number) => (n > 0 ? `${n}과목` : '없음'),
    points: (n: number) => `${n}점`,
    noPoints: '나중에 넣기',
    more: '더 자세히 정하기',
    go: '내 로드맵 맞추러 가기',
  },
};
