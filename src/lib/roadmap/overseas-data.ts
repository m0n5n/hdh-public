// 해외 프로그램(src/data/overseas/programs.json)과 교류대학(partners.json) 읽기.
// 데이터는 scripts/overseas/import.mts가 학교 CSV에서 만든다. 여기서는 형식을 검사하고 로드맵에 넣을 항목을 만든다.
import { z } from 'zod';
import partnersJson from '../../data/overseas/partners.json';
import programsJson from '../../data/overseas/programs.json';
import type { Area } from '../curriculum/schema';
import type { PlanItem } from './schema';

const BucketSchema = z.enum(['major', 'liberal', 'free']);
export type Bucket = z.infer<typeof BucketSchema>;
const TermRuleSchema = z.object({
  default: z.array(z.object({ bucket: BucketSchema, credits: z.number().int().min(0) })),
  max: z.number().int().min(1),
  buckets: z.array(BucketSchema).min(1),
  fixed: z.boolean().optional(),
  passFail: z.boolean().optional(),
  passFailOnly: z.array(BucketSchema).optional(),
  majorMax: z.number().int().optional(),
  freeMax: z.number().int().optional(),
});
export type TermRule = z.infer<typeof TermRuleSchema>;
const VariantSchema = z.object({ id: z.string(), label: z.string(), placement: z.enum(['term', 'vacation']), terms: z.array(TermRuleSchema).min(1).max(2) });
export type OverseasVariant = z.infer<typeof VariantSchema>;
export const CAP_GROUPS = ['exchange', 'international', 'koica', 'practicum'] as const;
export type CapGroup = (typeof CAP_GROUPS)[number];
export const LANGUAGE_TESTS = ['TOEIC', 'iBT', 'IELTS', 'Duolingo', '공인영어', '일본어'] as const;
export type LanguageTest = (typeof LANGUAGE_TESTS)[number];

export const OverseasProgramSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  group: z.enum(['학기 파견', '방학 단기', '해외 인턴십', '해외봉사', '외부 파견', '장학']),
  department: z.string(),
  source: z.string(),
  recentNotices: z.array(z.string().url()),
  termsAbroad: z.object({ min: z.number().int(), max: z.number().int() }).nullable(),
  eligibility: z.object({
    minCompletedTerms: z.number().int().nullable(),
    minGpa: z.number().nullable(),
    language: z.array(z.object({ test: z.enum(LANGUAGE_TESTS), min: z.number().nullable() })),
    englishProgramOk: z.boolean().optional(),
    termAfterReturn: z.boolean().optional(),
    notInFinalTerm: z.boolean().optional(),
    industryCreditsBelow: z.number().int().optional(),
  }),
  plan: z
    .object({
      semester: z.union([z.literal(1), z.literal(2)]).optional(),
      variants: z.array(VariantSchema).min(1),
      bases: z.array(z.object({ id: z.string(), label: z.string(), source: z.string(), terms: z.array(TermRuleSchema).min(1) })).optional(),
      caps: z.array(z.enum(CAP_GROUPS)),
      majorApproval: z.string().nullable(),
      majorPerUnit: z.number().int().optional(),
      partners: z.boolean(),
      returnChecklist: z.boolean(),
    })
    .nullable(),
  unverified: z.array(z.string()),
  /** 학교 CSV 한 줄 그대로(화면에 기간·비용·선발 시기를 보여 줄 때 쓴다) */
  csv: z.record(z.string(), z.string()),
});
export type OverseasProgram = z.infer<typeof OverseasProgramSchema>;
export const PartnerSchema = z.object({ id: z.string(), country: z.string(), name: z.string(), website: z.string(), source: z.string(), checkedAt: z.string() });
export type Partner = z.infer<typeof PartnerSchema>;

export interface OverseasData {
  checkedAt: string;
  programs: OverseasProgram[];
  partners: Partner[];
  returnSteps: string[];
  returnStepsSource: string;
}

export function loadOverseas(programs: unknown = programsJson, partners: unknown = partnersJson): OverseasData {
  const p = z.object({ checkedAt: z.string(), programs: z.array(OverseasProgramSchema), returnSteps: z.array(z.string()).length(8), returnStepsSource: z.string().url() }).parse(programs);
  const q = z.object({ partners: z.array(PartnerSchema) }).parse(partners);
  const ids = new Set<string>();
  for (const x of p.programs) {
    if (ids.has(x.id)) throw new Error(`해외 프로그램 id가 겹친다: ${x.id}`);
    ids.add(x.id);
  }
  return { checkedAt: p.checkedAt, programs: p.programs, partners: q.partners, returnSteps: p.returnSteps, returnStepsSource: p.returnStepsSource };
}

let cached: OverseasData | null = null;
/** 저장소의 해외 프로그램 데이터(한 번만 읽는다) */
export const overseasData = (): OverseasData => (cached ??= loadOverseas());

export type OverseasItem = Extract<PlanItem, { kind: 'overseas' }>;

export const programOf = (data: OverseasData, id: string): OverseasProgram | null => data.programs.find((p) => p.id === id) ?? null;
export function variantOf(p: OverseasProgram, id: string | undefined): OverseasVariant | null {
  if (!p.plan) return null;
  return p.plan.variants.find((v) => v.id === id) ?? (id === undefined || id === 'default' ? p.plan.variants[0] : null);
}
/** 고른 기준(자료마다 학점이 다른 프로그램)과 형태에 맞는 학기별 학점 규칙 */
export function termRulesOf(p: OverseasProgram, variantId: string | undefined, basisId: string | undefined): TermRule[] {
  const v = variantOf(p, variantId);
  const basis = p.plan?.bases?.find((b) => b.id === basisId) ?? p.plan?.bases?.[0];
  return basis?.terms ?? v?.terms ?? [];
}

/** 학점 칸(major, liberal, free) → 판정 영역. major는 학생이 고른 전공 자리 */
export const areaOfBucket = (bucket: Bucket, majorArea: Area): Area => (bucket === 'major' ? majorArea : bucket);
export const bucketOfArea = (area: Area): Bucket => (area === 'liberal' ? 'liberal' : area === 'free' ? 'free' : 'major');

/** 프로그램을 로드맵에 넣을 때의 항목. 학점 나누기는 규칙의 처음 값(학생이 고칠 수 있다) */
export function newOverseasItem(p: OverseasProgram, opts: { variant?: string; basis?: string; majorArea: Area; partner?: string }): OverseasItem {
  const variant = variantOf(p, opts.variant);
  if (!p.plan || !variant) throw new Error(`로드맵에 넣을 수 없는 해외 프로그램: ${p.id}`);
  const basis = p.plan.bases ? (opts.basis ?? p.plan.bases[0].id) : undefined;
  const rules = termRulesOf(p, variant.id, basis);
  return {
    kind: 'overseas',
    name: p.name,
    programId: p.id,
    variant: variant.id,
    ...(basis ? { basis } : {}),
    ...(opts.partner ? { partner: opts.partner } : {}),
    terms: rules.map((r) => ({ credits: r.default.map((d) => ({ area: areaOfBucket(d.bucket, opts.majorArea), credits: d.credits })) })),
    status: 'planned',
  };
}

export interface OverseasTermPlacement {
  /** 학점이 붙는 학기 순번 */
  term: number;
  /** 그 학기를 해외에서 보냄(본교 수업을 못 들음). 방학 프로그램은 false */
  abroad: boolean;
  credits: { area: Area; credits: number }[];
  total: number;
  /** 이 학기 학점 가운데 P/N(평점에 들어가지 않는) 학점 */
  passFailCredits: number;
  rule: TermRule | null;
}
export interface OverseasPlacement {
  item: OverseasItem;
  /** 넣은 학기(떠나는 학기, 방학 프로그램은 앞 학기) */
  startTerm: number;
  program: OverseasProgram | null;
  variant: OverseasVariant | null;
  terms: OverseasTermPlacement[];
}

/**
 * 로드맵의 해외 프로그램을 학기별로 펼친다. 앞으로의 학기(completedTerms 뒤)에 있고 접지 않은 것만.
 * 학기 파견은 넣은 학기부터 학점 칸 수만큼의 학기를 해외에서 보내고, 방학 프로그램은 넣은 학기에 학점만 붙는다.
 */
export function layoutOverseas(roadmap: { terms: { term: number; items: PlanItem[] }[] }, completedTerms: number, data: OverseasData = overseasData()): OverseasPlacement[] {
  const out: OverseasPlacement[] = [];
  for (const t of [...roadmap.terms].sort((a, b) => a.term - b.term)) {
    if (t.term <= completedTerms) continue;
    for (const item of t.items) {
      if (item.kind !== 'overseas' || item.status === 'dropped') continue;
      const program = programOf(data, item.programId);
      const variant = program ? variantOf(program, item.variant) : null;
      const rules = program ? termRulesOf(program, item.variant, item.basis) : [];
      const vacation = variant?.placement === 'vacation';
      const terms = item.terms.map((x, k) => {
        const credits = x.credits.filter((c) => c.credits > 0);
        const rule = rules[k] ?? null;
        const pf = rule?.passFail ? credits.filter((c) => !rule.passFailOnly || rule.passFailOnly.includes(bucketOfArea(c.area))).reduce((a, c) => a + c.credits, 0) : 0;
        return { term: vacation ? t.term : t.term + k, abroad: !!variant && !vacation, credits, total: credits.reduce((a, c) => a + c.credits, 0), passFailCredits: pf, rule };
      });
      out.push({ item, startTerm: t.term, program, variant, terms });
    }
  }
  return out;
}

/** 한 학기 학점 나누기에서 한 칸(major, liberal, free)의 학점을 바꾼 새 항목. major는 majorArea(제1·제2트랙 등)에 넣는다 */
export function setOverseasCredits(item: OverseasItem, termIndex: number, bucket: Bucket, credits: number, majorArea: Area): OverseasItem {
  const n = Math.max(0, Math.min(21, Math.round(credits)));
  return {
    ...item,
    terms: item.terms.map((t, k) => {
      if (k !== termIndex) return t;
      const others = t.credits.filter((c) => bucketOfArea(c.area) !== bucket);
      const area = bucket === 'major' ? majorArea : bucket;
      return { credits: n > 0 ? [...others, { area, credits: n }] : others };
    }),
  };
}

/** 전공 학점을 넣을 자리를 바꾼 새 항목(제1트랙 ↔ 제2트랙) */
export function setOverseasMajorArea(item: OverseasItem, majorArea: Area): OverseasItem {
  return { ...item, terms: item.terms.map((t) => ({ credits: t.credits.map((c) => (bucketOfArea(c.area) === 'major' ? { ...c, area: majorArea } : c)) })) };
}
