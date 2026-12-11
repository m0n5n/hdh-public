// 운영 기록 자료(src/data/extracurricular/operated.json)를 읽어 검사한다. 자료가 커서 계산(operated.ts)과 나눴다.
import operatedJson from '../../data/extracurricular/operated.json';
import { loadExCatalog } from './load';
import { parseOperated, type OperatedCatalog } from './operated';

let cached: OperatedCatalog | null = null;
/** 저장소의 운영 기록(연간 목록과 맞춰 검사한다). 한 번 검사한 것을 다시 쓴다 */
export function loadOperated(): OperatedCatalog {
  cached ??= parseOperated(operatedJson, loadExCatalog());
  return cached;
}
