// 과목을 고르는 목록이 함께 쓰는 문구: 대면 · 온라인 시간, 영역별 과목 고르기, 트랙별 남은 과목. ko.ts에 두지 않는 까닭은 build.ts와 같다(처음 방문자 화면이 받지 않게).
import type { ClassHours } from '../lib/curriculum/class-hours';

export const courseRows = {
  /** "대면 1.5시간 · 온라인 1.5시간". 학교 시간표에 없으면 null */
  hours: (h: ClassHours | null): string | null => {
    if (!h) return null;
    const parts = [h.face > 0 ? `대면 ${h.face}시간` : null, h.online === null ? '온라인 100%' : h.online > 0 ? `온라인 ${h.online}시간` : null].filter(Boolean);
    return `${parts.join(' · ')}${h.varies ? '(분반마다 달라요)' : ''}`;
  },
  hoursBasis: '일주일 수업 시간 · 2026년 시간표 기준',
  noHours: '수업 시간은 학교 시간표에서 확인해요',
  credits: (n: number) => `${n}학점`,
  picks: {
    label: (title: string) => `${title} 고르기`,
    areas: '영역으로 바로 가기',
    group: (name: string, n: number) => `${name} ${n}과목`,
    other: '그 밖의 교양',
    all: '과목',
    search: '과목 이름으로 찾기',
    none: '이름이 맞는 과목이 없어요',
    capped: (shown: number, total: number) => `${total}과목 가운데 ${shown}과목을 보여요. 이름으로 찾아 보세요`,
  },
  /** 이수구분: 보드의 좁은 칸은 짧게, 목록은 그대로 */
  kind: { 전공기초: '기초', 전공필수: '필수', 전공선택: '선택' } as Record<string, string>,
  remaining: {
    title: '남은 과목',
    open: '트랙별 남은 과목',
    close: '남은 과목 닫기',
    tabs: '넣을 과목 보기',
    recommend: '추천 과목',
    units: '트랙 고르기',
    hint: '누르면 넣을 수 있는 가장 가까운 학기에 들어가요',
    hintDrag: '학기 칸으로 끌어 놓거나 누르세요',
    /** 이수구분 머리: 앞으로 들어야 할 학점과 그 가운데 로드맵에 아직 없는 학점 */
    left: (left: number, short: number) => (left <= 0 ? '다 채웠어요' : short > 0 ? `${left}학점 남음 · ${short}학점 더 넣어요` : `${left}학점 남음 · 로드맵에 다 있어요`),
    year: (y: number) => `${y}학년`,
    only: (sem: number) => `${sem}학기만`,
    closed: '최근 시간표에 없어요',
    planned: (term: string) => `${term}에 있음`,
    addTo: '로드맵에 넣기',
    added: (name: string, term: string) => `${name}, ${term}에 넣었어요`,
    noRoom: (name: string) => `${name}, 넣을 수 있는 학기가 없어요. 다른 과목을 옮기면 자리가 나요`,
    full: '학점이 꽉 찼어요',
    empty: '남은 전공 과목이 없어요',
    /** 시간표 화면: 그 학기에 열리는 과목만 */
    inTerm: '내 트랙 남은 과목',
    inTermHint: '이 학기에 열리는 과목만 보여요',
    toList: '넣을 과목에 더하기',
  },
} as const;
