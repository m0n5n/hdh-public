// 새 계획에 학년 차례로 놓는 학교 진로 · 취업 비교과(D-055). 프로그램은 학교 목록(src/data/extracurricular/programs.json)에 있는 것이고, 어느 학기에 놓을지는 HDH가 정한 값이다.
export const CAREER_STEPS: readonly { term: number; programId: string }[] = [
  { term: 3, programId: 'p26-45b560e4' }, // 진로캠프
  { term: 5, programId: 'p26-e7dcf1b7' }, // 현직자(졸업생) 직무 토크 콘서트
  { term: 6, programId: 'p26-ad99fb08' }, // 자기주도 일경험
  { term: 6, programId: 'p26-ec55622d' }, // 처음 쓰는 이력서 자기소개서 & 면접 클래스(2학기에 열려 4학년 지원 전에 3학년 2학기)
  { term: 8, programId: 'p26-0fae2c54' }, // 취업캠프
];
/** 자격증 준비를 놓는 학기(HDH가 정한 값): 기사는 4학년부터 응시할 수 있어 4학년 1학기, 그 밖은 3학년 1학기 */
export const certPrepTerm = (name: string): number => (/기사$/.test(name) && !/산업기사$/.test(name) ? 7 : 5);
export const CAREER_STEP_IDS: ReadonlySet<string> = new Set(CAREER_STEPS.map((s) => s.programId));
