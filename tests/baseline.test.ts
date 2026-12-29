// 자료 값에 묶인 시험이 지금 도는지 알린다(baseline.ts). 자료를 바꾼 뒤에도 실패하지 않는다: 건너뛴 시험 수와 새 지문만 보여 준다.
import { expect, it } from 'vitest';
import { BASELINE, fingerprint, sameData } from './baseline';

it('자료 지문', () => {
  if (!sameData) console.warn(`자료가 바뀌어 값에 묶인 시험을 건너뛰어요. 시험의 값까지 새 자료로 고쳤으면 tests/baseline.ts의 BASELINE을 '${fingerprint}'로 바꿔요(지금 '${BASELINE}')`);
  expect(fingerprint).toMatch(/^[0-9a-f]{16}$/);
  // 자료와 코드를 한 PR에서 함께 고치면(ci.yml DATA_DIFF) 시험의 값도 그 PR에서 맞춘다. 자료만 바꾼 PR은 막지 않는다
  if (process.env.DATA_DIFF === 'mixed') expect(fingerprint, '자료를 코드와 함께 바꿨어요. 값에 묶인 시험을 새 자료로 고치고 BASELINE을 바꿔 주세요').toBe(BASELINE);
});
