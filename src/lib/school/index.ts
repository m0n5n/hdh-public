// 학교 데이터 연결 자리(S-1). 브라우저에서 가져와도 되는 것만 내보낸다. 학교 API 구현은 server.ts로만.
export * from './ports';
export * from './map';
export * from './schema';
export { CLIENT_SOURCE_KIND, clientSchoolData, resolveServerSourceKind, SERVER_SOURCE_ENV } from './config';
export { createDemoSource, demoStudents, DEMO_ENROLLMENTS, DEMO_STUDENT_IDS, type DemoStudentId } from './demo';
export { createDummySource, type DummyRecord } from './dummy';
export { createRosterSource, type Roster } from './roster';
