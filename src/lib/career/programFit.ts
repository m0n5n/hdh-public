// 목표 준비로 셀 비교과인지(D-055). 이름에 진로 낱말이 있어도 친목 · 행사 · 설문은 준비로 세지 않고, 다른 전공 · 단과대학의 행사는 빼며,
// 어느 전공 행사인지 자료에 없는 단과대 행사는 그 단과대학 학생에게만 보인다.
import { loadDirectory } from '../curriculum/directory';
import type { ExProgram } from '../extracurricular';

/** 친목 · 총회 · 안내 · 설문 · 참관단처럼 진로 준비라고 말할 수 없는 활동의 이름 */
const NOT_PREPARATION = /개강\s*총회|종강\s*총회|MT|대면식|오리엔테이션|새로 배움터|간담회|설명회|설문|만족도|실태조사|현황조사|의 밤|인의밤|평가단|모니터링단|홍보단|방청|짝선|짝후배|박람회|페스티벌|예방\s*교육|장애인식/;
export const isPreparation = (name: string): boolean => !NOT_PREPARATION.test(name);

/** 모든 학생에게 열린 교양 단과대학 */
const COMMON_COLLEGE = '상상력교양대학';
const squash = (s: string) => s.replace(/\s+/g, '');

/** 내 전공 조합의 학생이 갈 수 있는 활동인지: 전공이 적혀 있으면 내 전공, 단과대학이 연 것이면 내 단과대학. 학군단 활동은 후보생만 */
export function isForUnits(p: Pick<ExProgram, 'units' | 'department'>, ids: readonly string[]): boolean {
  if (p.units.length > 0) return p.units.some((u) => ids.includes(u));
  const dept = squash(p.department ?? '');
  if (/^R\.?O\.?T\.?C/i.test(dept)) return false;
  if (!dept.endsWith('대학') || dept === COMMON_COLLEGE) return true;
  // 단과대학 이름은 학교 전공 목록에서 읽는다(과목표 자료에는 비어 있다)
  const { byUnit } = loadDirectory();
  return ids.some((id) => squash(byUnit.get(id)?.college ?? '') === dept);
}
