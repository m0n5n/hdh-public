// 전화 대신 물어보기(AN-5): 종류 가르기(kind) → 학교 원문 찾기(find) → (있으면) AI가 줄인 글 검사(guard).
// AI 연결(llm)과 횟수 제한(limit)은 서버만 쓴다: src/app/api/ask/route.ts가 직접 가져온다.
export { careOf, claimsMissing, isSchoolTalk, kindOf, type AskKind, type MineId } from './kind';
export { findAnswer, findNear, linesOf, readQuestion, yearsOf, type AskFound, type AskHit } from './find';
export { MAX_QUESTION, maskPersonal, type AiAnswer } from './guard';
