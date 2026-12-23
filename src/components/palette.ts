// 색 묶음(D-011) → Tailwind 클래스. 값은 src/styles/tokens.css(원본 design/tokens.json)에 있다.
// Tailwind가 찾을 수 있게 클래스 이름을 통째로 적는다(문자열을 이어 붙이지 않는다).
import type { CategoryHue } from '@/lib/curriculum/hues';

export interface HueClasses {
  /** 진한 글자 */
  text: string;
  /** 옅은 바탕(막대의 남음, 칩 바탕) */
  bg: string;
  /** 테두리 */
  border: string;
  /** 진한 채움(막대의 이수함, 점) */
  solid: string;
  /** 옅은 채움(막대의 계획함) */
  soft: string;
  /** 중간 진하기(막대의 수강 중, K-5). 같은 색조에 빗금 없이 */
  mid?: string;
  /** 카드·칸의 왼쪽 띠 */
  stripe: string;
}

/** 트랙·학과 색. 배정은 lib/curriculum/hues의 unitHues 한 곳에서 한다 */
export const CATEGORY: Record<CategoryHue, HueClasses> = {
  blue: { text: 'text-cat-blue', bg: 'bg-cat-blue-bg', border: 'border-cat-blue-line', solid: 'bg-cat-blue-solid', soft: 'bg-cat-blue-line', mid: 'bg-cat-blue-solid/55', stripe: 'border-l-cat-blue-solid' },
  teal: { text: 'text-cat-teal', bg: 'bg-cat-teal-bg', border: 'border-cat-teal-line', solid: 'bg-cat-teal-solid', soft: 'bg-cat-teal-line', mid: 'bg-cat-teal-solid/55', stripe: 'border-l-cat-teal-solid' },
  violet: { text: 'text-cat-violet', bg: 'bg-cat-violet-bg', border: 'border-cat-violet-line', solid: 'bg-cat-violet-solid', soft: 'bg-cat-violet-line', mid: 'bg-cat-violet-solid/55', stripe: 'border-l-cat-violet-solid' },
  orange: { text: 'text-cat-orange', bg: 'bg-cat-orange-bg', border: 'border-cat-orange-line', solid: 'bg-cat-orange-solid', soft: 'bg-cat-orange-line', mid: 'bg-cat-orange-solid/55', stripe: 'border-l-cat-orange-solid' },
  rose: { text: 'text-cat-rose', bg: 'bg-cat-rose-bg', border: 'border-cat-rose-line', solid: 'bg-cat-rose-solid', soft: 'bg-cat-rose-line', mid: 'bg-cat-rose-solid/55', stripe: 'border-l-cat-rose-solid' },
  green: { text: 'text-cat-green', bg: 'bg-cat-green-bg', border: 'border-cat-green-line', solid: 'bg-cat-green-solid', soft: 'bg-cat-green-line', mid: 'bg-cat-green-solid/55', stripe: 'border-l-cat-green-solid' },
  indigo: { text: 'text-cat-indigo', bg: 'bg-cat-indigo-bg', border: 'border-cat-indigo-line', solid: 'bg-cat-indigo-solid', soft: 'bg-cat-indigo-line', mid: 'bg-cat-indigo-solid/55', stripe: 'border-l-cat-indigo-solid' },
  amber: { text: 'text-cat-amber', bg: 'bg-cat-amber-bg', border: 'border-cat-amber-line', solid: 'bg-cat-amber-solid', soft: 'bg-cat-amber-line', mid: 'bg-cat-amber-solid/55', stripe: 'border-l-cat-amber-solid' },
};

/** 총 학점 막대(파랑 하나) */
export const TOTAL: HueClasses = { text: 'text-blue', bg: 'bg-tint', border: 'border-blue-soft', solid: 'bg-blue', soft: 'bg-blue-soft', mid: 'bg-blue/55', stripe: 'border-l-blue' };

/** 핵심역량 색(키는 programs.json의 역량 id와 한성인재인증 영역 id) */
const COMPETENCY: Record<string, HueClasses> = {
  creativity: { text: 'text-comp-creativity', bg: 'bg-comp-creativity-bg', border: 'border-comp-creativity-line', solid: 'bg-comp-creativity-solid', soft: 'bg-comp-creativity-line', stripe: 'border-l-comp-creativity-solid' },
  convergence: { text: 'text-comp-convergence', bg: 'bg-comp-convergence-bg', border: 'border-comp-convergence-line', solid: 'bg-comp-convergence-solid', soft: 'bg-comp-convergence-line', stripe: 'border-l-comp-convergence-solid' },
  'self-management': { text: 'text-comp-self-management', bg: 'bg-comp-self-management-bg', border: 'border-comp-self-management-line', solid: 'bg-comp-self-management-solid', soft: 'bg-comp-self-management-line', stripe: 'border-l-comp-self-management-solid' },
  interpersonal: { text: 'text-comp-interpersonal', bg: 'bg-comp-interpersonal-bg', border: 'border-comp-interpersonal-line', solid: 'bg-comp-interpersonal-solid', soft: 'bg-comp-interpersonal-line', stripe: 'border-l-comp-interpersonal-solid' },
  'global-communication': { text: 'text-comp-global-communication', bg: 'bg-comp-global-communication-bg', border: 'border-comp-global-communication-line', solid: 'bg-comp-global-communication-solid', soft: 'bg-comp-global-communication-line', stripe: 'border-l-comp-global-communication-solid' },
  'global-citizenship': { text: 'text-comp-global-citizenship', bg: 'bg-comp-global-citizenship-bg', border: 'border-comp-global-citizenship-line', solid: 'bg-comp-global-citizenship-solid', soft: 'bg-comp-global-citizenship-line', stripe: 'border-l-comp-global-citizenship-solid' },
  'creative-convergence': { text: 'text-comp-creative-convergence', bg: 'bg-comp-creative-convergence-bg', border: 'border-comp-creative-convergence-line', solid: 'bg-comp-creative-convergence-solid', soft: 'bg-comp-creative-convergence-line', stripe: 'border-l-comp-creative-convergence-solid' },
  community: { text: 'text-comp-community', bg: 'bg-comp-community-bg', border: 'border-comp-community-line', solid: 'bg-comp-community-solid', soft: 'bg-comp-community-line', stripe: 'border-l-comp-community-solid' },
  global: { text: 'text-comp-global', bg: 'bg-comp-global-bg', border: 'border-comp-global-line', solid: 'bg-comp-global-solid', soft: 'bg-comp-global-line', stripe: 'border-l-comp-global-solid' },
};
export const competencyHue = (id: string): HueClasses => COMPETENCY[id] ?? TOTAL;

/** 이수구분 칩: 옅은 바탕 + 진한 글자 + 테두리. 키는 화면에 나오는 이름 그대로 */
const CREDIT_KIND: Record<string, string> = {
  전공기초: 'border border-ck-major-basic-line bg-ck-major-basic-bg text-ck-major-basic',
  전공필수: 'border border-ck-major-required-line bg-ck-major-required-bg text-ck-major-required',
  전공선택: 'border border-ck-major-elective-line bg-ck-major-elective-bg text-ck-major-elective',
  교양필수: 'border border-ck-liberal-required-line bg-ck-liberal-required-bg text-ck-liberal-required',
  선택필수교양: 'border border-ck-liberal-elective-line bg-ck-liberal-elective-bg text-ck-liberal-elective',
  교양: 'border border-ck-liberal-line bg-ck-liberal-bg text-ck-liberal',
  일반선택: 'border border-ck-free-line bg-ck-free-bg text-ck-free',
  '학점 출처': 'border border-ck-source-line bg-ck-source-bg text-ck-source',
};
export const creditKindClass = (label: string): string | null => CREDIT_KIND[label] ?? null;

/** 색 없는 점(D-015): 학점 출처·교과 밖 항목(비교과·학사제도·교외활동·해외)의 카드 점 */
export const NEUTRAL_DOT = 'border border-muted bg-card';

/** 이수구분의 색 점(D-015 과목 카드 한 줄). 색은 이수구분 칩(ck-*)과 같다. 교양 셋은 한 색 */
const CREDIT_DOT: Record<string, string> = {
  'major-basic': 'bg-ck-major-basic',
  'major-required': 'bg-ck-major-required',
  'major-elective': 'bg-ck-major-elective',
  'liberal-required': 'bg-ck-liberal',
  'liberal-elective': 'bg-ck-liberal',
  liberal: 'bg-ck-liberal',
  free: 'bg-ck-free',
  // 학점 출처(K-MOOC 등)·항목 종류는 글자가 뜻을 전하므로 회색 테두리 점(한 화면 색조 4개 이하, D-015)
  source: NEUTRAL_DOT,
};
export const creditDotClass = (key: string): string => CREDIT_DOT[key] ?? CREDIT_DOT.free;

/** 이수구분 이름 → 색 열쇠(D-018: 칩은 회색, 색은 점에만). 모르는 이름은 null */
const CREDIT_LABEL_KEY: Record<string, string> = {
  전공기초: 'major-basic',
  전공필수: 'major-required',
  전공선택: 'major-elective',
  교양필수: 'liberal-required',
  선택필수교양: 'liberal-elective',
  교양: 'liberal',
  일반선택: 'free',
  '학점 출처': 'source',
};
export const creditLabelKey = (label: string): string | null => CREDIT_LABEL_KEY[label] ?? null;

/** 항목 종류의 색 점(D-011b): 필터 칩·범례 */
export const KIND_DOT: Record<'all' | 'course' | 'activity' | 'program' | 'external' | 'overseas', string> = {
  all: 'bg-muted',
  course: 'bg-kind-course-dot',
  activity: 'bg-kind-activity-dot',
  program: 'bg-kind-program-dot',
  external: 'bg-kind-external-dot',
  overseas: 'bg-kind-overseas-dot',
};

/** 진행 고리 색(D-011b): 고리마다 다른 색(채운 선) */
export const RING: Record<CategoryHue, string> = {
  blue: 'stroke-cat-blue-solid',
  amber: 'stroke-cat-amber-solid',
  green: 'stroke-cat-green-solid',
  rose: 'stroke-cat-rose-solid',
  teal: 'stroke-cat-teal-solid',
  violet: 'stroke-cat-violet-solid',
  indigo: 'stroke-cat-indigo-solid',
  orange: 'stroke-cat-orange-solid',
};

/** 선택필수교양 영역 5개 */
/** U-2: dot은 이름 앞 작은 점(영역 글자색) */
const LIBERAL_AREA: Record<string, { chip: string; stripe: string; dot: string }> = {
  인문학: { chip: 'border border-la-humanities-line bg-la-humanities-bg text-la-humanities', stripe: 'border-l-la-humanities-line', dot: 'bg-la-humanities' },
  사회과학: { chip: 'border border-la-social-line bg-la-social-bg text-la-social', stripe: 'border-l-la-social-line', dot: 'bg-la-social' },
  '자연과학 및 정보기술': { chip: 'border border-la-science-line bg-la-science-bg text-la-science', stripe: 'border-l-la-science-line', dot: 'bg-la-science' },
  '예술과 체육': { chip: 'border border-la-arts-line bg-la-arts-bg text-la-arts', stripe: 'border-l-la-arts-line', dot: 'bg-la-arts' },
  융합교양: { chip: 'border border-la-convergence-line bg-la-convergence-bg text-la-convergence', stripe: 'border-l-la-convergence-line', dot: 'bg-la-convergence' },
};
export const liberalAreaClass = (name: string): { chip: string; stripe: string; dot: string } | null => LIBERAL_AREA[name] ?? null;

/** 섹션(D-014): 내비게이션 네 묶음. 색은 묶음 허브 머리 · 탭·상단 메뉴의 고른 표시 · 화면 머리의 얇은 띠 · 아이콘 배지 바탕에만 쓴다 */
export type SectionId = 'plan' | 'check' | 'act' | 'help';
export interface SectionClasses {
  /** 진한 글자(고른 탭 글자, 허브 머리의 묶음 이름) */
  text: string;
  /** 옅은 바탕(아이콘 배지, 허브 머리) */
  bg: string;
  border: string;
  /** 진한 채움(고른 표시 막대, 화면 머리의 색 띠) */
  solid: string;
  /** 고리 그러데이션 양 끝(SVG stop-color에 쓰는 CSS 변수) */
  ringFrom: string;
  ringTo: string;
  /** 허브 머리의 옅은 그러데이션(bg → 카드) */
  wash: string;
  /** 화면 머리의 얇은 색 띠(진한 색 → 투명) */
  band: string;
}
export const SECTION: Record<SectionId, SectionClasses> = {
  plan: { text: 'text-sec-plan', bg: 'bg-sec-plan-bg', border: 'border-sec-plan-line', solid: 'bg-sec-plan-solid', ringFrom: 'var(--color-sec-plan-ring-from)', ringTo: 'var(--color-sec-plan-ring-to)', wash: 'from-sec-plan-bg', band: 'from-sec-plan-solid' },
  check: { text: 'text-sec-check', bg: 'bg-sec-check-bg', border: 'border-sec-check-line', solid: 'bg-sec-check-solid', ringFrom: 'var(--color-sec-check-ring-from)', ringTo: 'var(--color-sec-check-ring-to)', wash: 'from-sec-check-bg', band: 'from-sec-check-solid' },
  act: { text: 'text-sec-act', bg: 'bg-sec-act-bg', border: 'border-sec-act-line', solid: 'bg-sec-act-solid', ringFrom: 'var(--color-sec-act-ring-from)', ringTo: 'var(--color-sec-act-ring-to)', wash: 'from-sec-act-bg', band: 'from-sec-act-solid' },
  help: { text: 'text-sec-help', bg: 'bg-sec-help-bg', border: 'border-sec-help-line', solid: 'bg-sec-help-solid', ringFrom: 'var(--color-sec-help-ring-from)', ringTo: 'var(--color-sec-help-ring-to)', wash: 'from-sec-help-bg', band: 'from-sec-help-solid' },
};

/** 과목 이수구분 칩(홈 "다음 학기 과목" · 첫 화면 로드맵). 이름을 늘 함께 적는다 */
export const COURSE_KIND_CHIP: Record<'basic' | 'required' | 'elective' | 'liberal' | 'free', string> = {
  basic: 'bg-ck-major-basic-bg text-ck-major-basic',
  required: 'bg-ck-major-required-bg text-ck-major-required',
  elective: 'bg-ck-major-elective-bg text-ck-major-elective',
  liberal: 'bg-ck-liberal-required-bg text-ck-liberal-required',
  free: 'bg-ck-free-bg text-ck-free',
};
