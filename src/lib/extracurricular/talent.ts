// 한성인재인증 영역별 비교과 기준 진행(https://www.hansung.ac.kr/css/2640/subview.do, 가이드북 p.11~13).
// 영역마다 비교과 250포인트와 그 영역 지정 프로그램 가운데 서로 다른 2개 이상. 교양 기준 교과목·캡스톤디자인(종합설계)·평점 3.0 조건은
// 계산하지 않고 화면에서 문구로만 안내한다.
// 영역 포인트 = 학생의 역량별 포인트(competencyPoints) 가운데 그 영역의 두 역량 합.
// 영역 프로그램 = 마친 프로그램(completedPrograms)의 이름을 그 영역 지정 프로그램 이름과 맞춰(programCoreName) 센 서로 다른 지정 프로그램 수.
import type { Student } from '../curriculum/schema';
import type { ExCatalog } from './load';

export interface TalentAreaProgress {
  id: string;
  name: string;
  competencies: string[];
  points: number;
  pointsNeeded: number;
  /** 마친 프로그램과 이름이 맞은 서로 다른 지정 프로그램 수 */
  programs: number;
  programsNeeded: number;
  /** 이름이 맞은 지정 프로그램(가이드북 이름, 목록 순서) */
  matched: string[];
  /** 비교과 두 조건(포인트, 프로그램 수)을 모두 채움 */
  done: boolean;
}

/**
 * 프로그램 이름의 핵심: [말머리]·(괄호), 연도·학년도, 학기, 차수·회차, 방학 이름, 띄어쓰기·기호를 떼고 소문자로.
 * 예: "[인재인증] 2026 제21회 한성인 글쓰기 대회" → "한성인글쓰기대회", "2026년 2학기 현직자(졸업생) 직무 토크 콘서트" → "현직자직무토크콘서트"
 */
export function programCoreName(name: string): string {
  return name
    .normalize('NFC')
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/제\s*\d+\s*(회|기|차)|\d+\s*학기|\d+(차|회|기)(?![가-힣])/g, ' ')
    .replace(/(19|20)\d{2}\s*(학년도|학년|년도|년)?(\s*[-_]\s*\d(?![0-9]))?/g, ' ')
    .replace(/(^|[^0-9])\d{2}\s*[-_]\s*\d(?![0-9])/g, '$1 ')
    .replace(/[-_]\s*(동계|하계|여름|겨울)(방학)?/g, ' ')
    .replace(/[^0-9A-Za-z가-힣]/g, '')
    .toLowerCase();
}

const WATCHING = ['방청', '관람', '참관', '평가단'];

/**
 * 마친 프로그램 이름에 맞는 지정 프로그램. 핵심 이름이 같으면 그것, 아니면 핵심 이름을 품은 지정 프로그램 가운데 가장 긴 것.
 * 없으면 null. 예: "2026 사회봉사단 H.U.V" → "사회봉사단", "2026 독서클럽 발표대회" → "독서클럽 발표대회"(독서클럽이 아님),
 * "한성인 프레젠테이션 대회 방청" → null. 이 규칙은 HDH가 정했다(학교가 세는 방법 확인 필요)
 */
export function matchDesignated(programName: string, designated: string[]): string | null {
  const core = programCoreName(programName);
  if (!core) return null;
  const cores = designated.map((d) => ({ d, c: programCoreName(d) }));
  const exact = cores.find((x) => x.c === core);
  if (exact) return exact.d;
  // 대회를 보기만 하는 방청·관람·참관, 평가단은 그 프로그램을 마친 것으로 보지 않는다
  const watching = WATCHING.filter((w) => core.includes(w));
  const inside = cores
    .filter((x) => x.c.length >= 3 && core.includes(x.c) && watching.every((w) => x.c.includes(w)))
    .sort((a, b) => b.c.length - a.c.length);
  return inside[0]?.d ?? null;
}

/**
 * 역량별 포인트가 없는 학생이면 빈 배열.
 * extraNames: 연간 목록 밖에서 마친 프로그램 이름(운영 기록, operated.ts). 이름은 연간 목록 프로그램과 같은 규칙으로 맞춘다
 */
export function talentProgress(student: Student, catalog: ExCatalog, extraNames: string[] = []): TalentAreaProgress[] {
  const points = student.competencyPoints;
  if (!points) return [];
  const { areas, pointsPerArea, programsPerArea } = catalog.talent;
  const completed = [...new Set(student.completedPrograms)].flatMap((id) => {
    const p = catalog.byId.get(id);
    return p ? [p] : [];
  });
  return areas.map((a) => {
    const sum = a.competencies.reduce((s, c) => s + (points[c] ?? 0), 0);
    const names = a.programs.map((p) => p.name);
    const hit = new Set([...completed.map((p) => p.name), ...extraNames].map((n) => matchDesignated(n, names)).filter((n): n is string => n !== null));
    const matched = names.filter((n) => hit.has(n));
    return {
      id: a.id,
      name: a.name,
      competencies: a.competencies,
      points: sum,
      pointsNeeded: pointsPerArea,
      programs: matched.length,
      programsNeeded: programsPerArea,
      matched,
      done: sum >= pointsPerArea && matched.length >= programsPerArea,
    };
  });
}
