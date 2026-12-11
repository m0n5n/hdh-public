// 비교과 모듈의 입구: 프로그램 목록, 맞춤 추천, 졸업 기준까지 학기별 계획.
export * from './schema';
export * from './load';
export * from './recommend';
export * from './plan';
export * from './carry';
export * from './recruiting';
export * from './talent';
export * from './optimize';
// 운영 기록(operated.ts)은 자료가 커서(1,079개) 입구에서 내보내지 않는다. 쓰는 곳에서 './operated'를 바로 가져온다
