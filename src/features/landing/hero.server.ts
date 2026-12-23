// 첫 장면의 실제 로드맵(AL-5) 값을 빌드 때 센다. src/app/page.tsx(서버 컴포넌트)만 가져온다: 브라우저 묶음에는 계산 모듈도 교육과정 자료도 들어가지 않는다.
// 학기 줄 · 졸업 시기 · 다음 학기 과목은 오늘 날짜와 상관없는 값이라(tests/landing.test.ts) 규칙 갱신일을 기준 날짜로 넘긴다(Date.now()를 쓰지 않는다).
import { cur } from '@/features/demo/data';
import { GRADE_LABEL } from '@/features/demo/gradeLabel';
import { computeLandingView } from './compute';
import { LANDING_STUDENT } from './features';
import { heroRoadmapOf, type HeroRoadmap } from './viewModel';

export function landingHero(): HeroRoadmap {
  return heroRoadmapOf(computeLandingView(cur.updatedAt, GRADE_LABEL[LANDING_STUDENT]));
}
