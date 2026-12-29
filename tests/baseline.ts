// 자료 값에 묶인 시험(D-060): "2027-1학기 수강신청은 2월 16일"처럼 지금 자료의 값을 적어 둔 시험은 그 자료일 때만 돌린다(it.runIf(sameData)).
// 센터가 자료 관리에서 받은 파일로 학사일정 · 모집 목록 · 과목표를 바꾸면 이 시험들은 건너뛰고, 자료와 상관없는 규칙 시험은 그대로 돈다.
// 시험에 적은 값까지 새 자료로 고쳤으면 BASELINE을 새로 적는다: npx vitest run tests/baseline.test.ts
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DATA = join(__dirname, '../src/data');
const UNITS = join(DATA, 'curriculum/units');
const files = [
  join(DATA, 'calendar/haksa-2026-2027.json'),
  join(DATA, 'extracurricular/programs.json'),
  join(DATA, 'curriculum/catalog.json'),
  ...readdirSync(UNITS).filter((f) => f.endsWith('.json')).sort().map((f) => join(UNITS, f)),
];

/** 시험에 적은 값이 나온 자료 */
export const BASELINE = '0dd3107fc250a64b';
export const fingerprint = files.reduce((h, f) => h.update(readFileSync(f)), createHash('sha256')).digest('hex').slice(0, 16);
export const sameData = fingerprint === BASELINE;
