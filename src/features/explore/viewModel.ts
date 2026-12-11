// 전공 설계(/design) 화면 값(#75): 학과 소속 학생이 학과 전공을 이수하는 세 가지 방식(심화전공 / 학과 전공 + 부전공 / 학과 전공 + 제2전공)을
// 계산 엔진(assess)으로 센 값. 화면 컴포넌트는 그리기만 한다. 학과 소속이 아니면 계산하지 않는다(트랙제 학생은 안내문만 본다).
// 상대 경로만 쓴다(테스트가 바로 가져온다).
import { BundleError, type Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { applyChange, assess, type Assessment, type Change } from '../../lib/engine';

export type DesignOptionId = 'deep' | 'convergence-2' | 'convergence-1';
export const DESIGN_OPTION_IDS: readonly DesignOptionId[] = ['deep', 'convergence-2', 'convergence-1'];

/** 함께 이수할 전공 후보(프로토타입: 세 트랙) */
export const DESIGN_PARTNERS = [
  ['track-bigdata', '빅데이터트랙'],
  ['track-econ-fin', '경제금융투자트랙'],
  ['track-biz-econ', '기업ㆍ경제분석트랙'],
] as const;
export type DesignPartnerId = (typeof DESIGN_PARTNERS)[number][0];

const DESC: Record<DesignOptionId, string> = { deep: '학과 전공 하나를 깊게', 'convergence-2': '학과 전공 + 부전공', 'convergence-1': '학과 전공 + 제2전공' };

/** 학생이 이미 고른 전공은 후보에서 뺀다(같은 전공을 두 번 고르면 규칙 묶음을 만들 수 없다) */
export function designPartners(student: Pick<Student, 'slots'>): readonly (readonly [DesignPartnerId, string])[] {
  const mine = new Set<string>(Object.values(student.slots).filter((x): x is string => !!x));
  return DESIGN_PARTNERS.filter(([id]) => !mine.has(id));
}

export interface DesignOption {
  id: DesignOptionId;
  name: string;
  desc: string;
  x: Assessment;
}

export interface DesignView {
  partners: readonly (readonly [DesignPartnerId, string])[];
  /** 계산에 쓴 함께 이수할 전공(고른 것이 후보에 없으면 첫 후보) */
  partner: DesignPartnerId | null;
  /** 맨 앞 = 지금(심화전공). 조합을 만들 수 없는 방식은 빠진다 */
  options: DesignOption[];
}

/**
 * 세 가지 방식의 판정. 학과 소속이 아니면 null(계산하지 않는다).
 * 조합 오류(BundleError)가 나는 방식은 목록에서 빼고, 다른 오류는 그대로 던진다.
 */
export function buildDesign(input: { student: Student; cur: Curriculum; isDept: boolean; partner?: string | null; withMd?: boolean }): DesignView | null {
  const { student, cur } = input;
  if (!input.isDept) return null;
  const partners = designPartners(student);
  const partner = partners.find(([id]) => id === input.partner)?.[0] ?? partners[0]?.[0] ?? null;
  const md: Change['additions'] = input.withMd ? [{ type: 'md', unit: 'md-privacy' }] : [];
  const options = DESIGN_OPTION_IDS.flatMap((id): DesignOption[] => {
    if (id !== 'deep' && !partner) return [];
    const change: Change =
      id === 'deep' ? { program: 'deep', additions: md } : id === 'convergence-2' ? { program: 'convergence-2', slots: { minor: partner! }, additions: md } : { program: 'convergence-1', slots: { secondary: partner! }, additions: md };
    try {
      const x = assess(applyChange(student, change), cur);
      return [{ id, name: x.report.programName, desc: DESC[id], x }];
    } catch (e) {
      if (e instanceof BundleError) return [];
      throw e;
    }
  });
  return { partners, partner, options };
}
