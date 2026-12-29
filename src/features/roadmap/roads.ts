// 졸업 뒤 길의 이름표(D-062). 로드맵 첫 화면은 이것만 받고, 계산(afterRoad.ts)은 시트를 열 때 받는다.
export const ROADS = ['job', 'grad'] as const;
export type RoadId = (typeof ROADS)[number];
