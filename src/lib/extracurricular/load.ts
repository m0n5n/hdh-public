// 비교과 프로그램 목록을 읽어 검사한다.
import { z } from 'zod';
import programsJson from '../../data/extracurricular/programs.json';
import talentProgramsJson from '../../data/extracurricular/talent-programs.json';
import { withCenter } from '../center/override';
import { loadCurriculum, type Curriculum } from '../curriculum/load';
import { withRecruiting, type RecruitFile, type RecruitItem } from './recruitTable';
import { ExCatalogSchema, TalentProgramsSchema, type Competency, type ExProgram, type Recruiting, type TalentArea, type TalentPrograms } from './schema';

/** 영역 기준(programs.json talent)에 가이드북의 기준 교과목과 지정 프로그램을 붙인 것 */
export type TalentAreaRule = TalentArea & Omit<TalentPrograms['areas'][number], 'id'>;

export interface ExCatalog {
  updatedAt: string;
  /** 학교가 정한 순서 그대로 */
  competencies: Competency[];
  /** 파일에 적힌 순서 그대로 */
  programs: ExProgram[];
  /** 한성인재인증 영역별 비교과 기준 */
  talent: { pointsPerArea: number; programsPerArea: number; minGpa: number; majorCourses: string[]; areas: TalentAreaRule[] };
  /** 스마트자기관리시스템 모집 목록(asOf 기준) */
  recruiting: { asOf: string; listUrl: string; items: Recruiting[] };
  byId: Map<string, ExProgram>;
}

/** 형식이 틀리거나 없는 역량·단위를 가리키면 이유를 담아 멈춘다('_'로 시작하는 메모 키는 버린다). */
export function parseExCatalog(raw: unknown, cur: Curriculum, talentRaw: unknown = talentProgramsJson): ExCatalog {
  const r = ExCatalogSchema.safeParse(raw);
  if (!r.success) throw new Error(`비교과 데이터 형식 오류: extracurricular/programs.json\n${z.prettifyError(r.error)}`);
  const data = r.data;
  const competencyIds = new Set(data.competencies.map((c) => c.id));
  if (competencyIds.size !== data.competencies.length) throw new Error('programs.json: 역량 id가 겹친다.');
  const byId = new Map<string, ExProgram>();
  for (const p of data.programs) {
    if (byId.has(p.id)) throw new Error(`programs.json: 프로그램 id가 겹친다(${p.id}).`);
    const badCompetency = p.competencies.find((c) => !competencyIds.has(c));
    if (badCompetency) throw new Error(`programs.json ${p.id}: 역량 "${badCompetency}"이(가) competencies에 없다.`);
    const badUnit = p.units.find((u) => !cur.units.has(u));
    if (badUnit) throw new Error(`programs.json ${p.id}: 단위 "${badUnit}"이(가) 교육과정 데이터에 없다.`);
    if (p.grades.from > p.grades.to) throw new Error(`programs.json ${p.id}: 학년 범위가 거꾸로다.`);
    if (p.applyPeriod && p.applyPeriod.from > p.applyPeriod.to) throw new Error(`programs.json ${p.id}: 신청 기간이 거꾸로다.`);
    byId.set(p.id, p);
  }
  for (const a of data.talent.areas) {
    const bad = a.competencies.find((c) => !competencyIds.has(c));
    if (bad) throw new Error(`programs.json talent ${a.id}: 역량 "${bad}"이(가) competencies에 없다.`);
  }
  for (const r of data.recruiting.items) {
    if (r.programId && !byId.has(r.programId)) throw new Error(`programs.json recruiting ${r.no}: 프로그램 "${r.programId}"이(가) programs에 없다.`);
    const bad = r.competencies.find((c) => !competencyIds.has(c));
    if (bad) throw new Error(`programs.json recruiting ${r.no}: 역량 "${bad}"이(가) competencies에 없다.`);
  }
  const t = TalentProgramsSchema.safeParse(talentRaw);
  if (!t.success) throw new Error(`비교과 데이터 형식 오류: extracurricular/talent-programs.json
${z.prettifyError(t.error)}`);
  const areas = data.talent.areas.map((a) => {
    const rule = t.data.areas.find((r) => r.id === a.id);
    if (!rule) throw new Error(`talent-programs.json: 영역 "${a.id}"이(가) 없다.`);
    return { ...a, title: rule.title, liberalCourses: rule.liberalCourses, programs: rule.programs };
  });
  if (t.data.areas.length !== areas.length) throw new Error('talent-programs.json: programs.json talent.areas에 없는 영역이 있다.');
  const talent = { pointsPerArea: data.talent.pointsPerArea, programsPerArea: data.talent.programsPerArea, minGpa: t.data.minGpa, majorCourses: t.data.majorCourses, areas };
  return { updatedAt: data.updatedAt, competencies: data.competencies, programs: data.programs, talent, recruiting: data.recruiting, byId };
}

/** 저장소의 비교과 파일(형식 검사 전) */
export const PROGRAMS_FILE = programsJson;

let cached: ExCatalog | null = null;
/** 비교과 목록(교육과정 데이터와 맞춰 검사한다). 한 번 검사한 것을 다시 쓴다. 운영 대시보드에서 적용한 모집 목록이 있으면 그것을 읽는다 */
export function loadExCatalog(): ExCatalog {
  cached ??= withCenter(
    'recruiting',
    (d) => parseExCatalog(withRecruiting(programsJson as unknown as RecruitFile, d.items as RecruitItem[], d.asOf), loadCurriculum()),
    () => parseExCatalog(programsJson, loadCurriculum()),
  );
  return cached;
}
