// 로드맵에 학점 출처 항목을 넣는 도우미: K-MOOC 강좌, 타대학 학점교류 과목(학기 중·계절), 상상더학기, 내가그린학기.
// 넣은 항목의 계산은 check.ts(checkRoadmap)가 하고, 여기서는 항목을 만들고 자격을 묻는 일만 한다. 원본 로드맵은 바꾸지 않는다.
import { creditSources, mySemesterProgram, type CreditSources, type MySemesterTrackId, type Recognition } from '../curriculum/credit-sources';
import { selectBundle, type Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { exchangeEligibility, imagineEligibility, kmoocCreditsFor, kmoocEligibility, type Eligibility } from '../engine/credit-sources';
import { evaluate } from '../engine/evaluate';
import type { RoadmapCheck } from './check';
import { withCombination } from './check';
import { newOverseasItem, overseasData, programOf, type OverseasData } from './overseas-data';
import { newPracticumItem, practicumRules } from './practicum';
import type { PlanItem, Roadmap } from './schema';
import { semesterOf } from './terms';

export type CustomItem = Extract<PlanItem, { kind: 'custom' }>;

/** 로드맵 안에서 겹치지 않는 직접 입력 과목 id(custom-<출처>-<학기>-<번호>). 같은 로드맵이면 늘 같은 값이 나온다 */
export function nextCustomId(roadmap: Pick<Roadmap, 'terms'>, source: string, term: number): string {
  const used = new Set(roadmap.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'custom' ? [i.id] : []))));
  let n = 1;
  while (used.has(`custom-${source}-${term}-${n}`)) n++;
  return `custom-${source}-${term}-${n}`;
}

/** K-MOOC 강좌 칸. 학점을 모르면 이수 시간(동영상 분 · 학습인정 시간)으로 정하고, 둘 다 없으면 credits 0(점검은 1학점으로 어림, lib/roadmap/kmooc.ts) */
export function newKmoocItem(roadmap: Pick<Roadmap, 'terms'>, term: number, input: { name: string; credits?: number; videoMinutes?: number; studyHours?: number; inHouse?: boolean }, rules: CreditSources = creditSources()): CustomItem {
  // 학점을 적지 않으면 이수 시간을 칸에 남겨 둔다(점검이 kmoocEstimate로 학점을 정한다: 시간이 모자라면 0, 시간도 없으면 1학점 어림)
  const credits = input.credits ?? (input.videoMinutes !== undefined || input.studyHours !== undefined ? kmoocCreditsFor({ videoMinutes: input.videoMinutes, studyHours: input.studyHours }, rules) : 0);
  return {
    kind: 'custom',
    id: nextCustomId(roadmap, 'kmooc', term),
    name: input.name,
    credits,
    source: 'kmooc',
    recognition: 'liberal',
    majorApproved: false,
    slot: 'primary',
    grade: 'P',
    ...(input.videoMinutes !== undefined ? { videoMinutes: input.videoMinutes } : {}),
    ...(input.studyHours !== undefined ? { studyHours: input.studyHours } : {}),
    ...(input.inHouse ? { inHouse: true } : {}),
    status: 'planned',
  };
}

/** 타대학 학점교류 과목 칸. 인정 구분 기본은 일반선택. season이 있으면 그 학기 뒤 계절학기 */
export function newExchangeItem(
  roadmap: Pick<Roadmap, 'terms'>,
  term: number,
  input: { name: string; credits: number; partner: string; recognition?: Exclude<Recognition, 'as-course'>; season?: 'summer' | 'winter'; majorApproved?: boolean; slot?: 'primary' | 'secondary' },
): CustomItem {
  return {
    kind: 'custom',
    id: nextCustomId(roadmap, 'exchange', term),
    name: input.name,
    credits: input.credits,
    source: 'exchange',
    recognition: input.recognition ?? 'free',
    majorApproved: input.majorApproved ?? false,
    slot: input.slot ?? 'primary',
    partner: input.partner,
    ...(input.season ? { season: input.season } : {}),
    status: 'planned',
  };
}

/** 계절학기 이름: 1학기 뒤는 여름, 2학기 뒤는 겨울 */
export function seasonAfter(student: Student, term: number): 'summer' | 'winter' {
  return semesterOf(student, term) === 1 ? 'summer' : 'winter';
}

const addTo = (roadmap: Roadmap, term: number, items: PlanItem[], patch: Partial<Roadmap['terms'][number]> = {}): Roadmap =>
  roadmap.terms.some((t) => t.term === term)
    ? { ...roadmap, terms: roadmap.terms.map((t) => (t.term === term ? { ...t, ...patch, items: [...t.items, ...items] } : t)) }
    : { ...roadmap, terms: [...roadmap.terms, { term, items, ...patch }].sort((a, b) => a.term - b.term) };

/**
 * 이 학기를 내가그린학기로(과정 → 프로그램). 인정 학점은 그 학기에 들어간다.
 * 글로벌리더(교환·방문·어학연수·디즈니)는 해외 프로그램 항목, 산학협력의 현장실습·IPP는 현장실습 학점 칸으로 넣어
 * 해외 프로그램·현장실습 모듈과 같은 데이터로 센다(졸업장 미리보기의 글로벌리더·산학협력). 같은 활동이 이미 그 학기에 있으면 다시 넣지 않는다.
 * 그 밖의 프로그램(산학협력교육, 창업실습, 진로탐색 등)은 직접 입력 과목으로 넣는다(credits는 원문에 적힌 값 가운데 고른 것).
 */
export function withMySemester(
  roadmap: Roadmap,
  term: number,
  choice: { track: MySemesterTrackId; program: string; credits?: number; majorArea?: 'primary' | 'secondary' },
  rules: CreditSources = creditSources(),
  overseas: OverseasData = overseasData(),
): { roadmap: Roadmap; added: PlanItem | null } | null {
  const hit = mySemesterProgram(choice.track, choice.program, rules);
  if (!hit) return null;
  const { program } = hit;
  const items = roadmap.terms.find((t) => t.term === term)?.items ?? [];
  const mark = { mySemester: { track: choice.track, program: choice.program } };
  let item: PlanItem;
  if (program.link === 'overseas' && program.overseasProgram) {
    if (items.some((i) => i.kind === 'overseas' && i.programId === program.overseasProgram)) return { roadmap: addTo(roadmap, term, [], mark), added: null };
    const p = programOf(overseas, program.overseasProgram);
    if (!p?.plan) return null;
    item = newOverseasItem(p, { majorArea: choice.majorArea ?? 'primary' });
  } else if (program.link === 'practicum' && program.practicum) {
    if (items.some((i) => i.kind === 'credits' && i.practicum === program.practicum)) return { roadmap: addTo(roadmap, term, [], mark), added: null };
    item = newPracticumItem(program.practicum, practicumRules());
  } else {
    const options = program.credits ?? [];
    const credits = choice.credits !== undefined && options.includes(choice.credits) ? choice.credits : (options[0] ?? 0);
    if (items.some((i) => i.kind === 'custom' && i.mySemester?.track === choice.track && i.mySemester.program === choice.program)) return { roadmap: addTo(roadmap, term, [], mark), added: null };
    item = {
      kind: 'custom',
      id: nextCustomId(roadmap, 'my-semester', term),
      name: program.name,
      credits,
      source: 'my-semester',
      recognition: 'free',
      majorApproved: false,
      slot: choice.majorArea ?? 'primary',
      grade: 'P',
      mySemester: { track: choice.track, program: choice.program },
      status: 'planned',
    };
  }
  return { roadmap: addTo(roadmap, term, [item], mark), added: item };
}

/** 내가그린학기 표시를 지운다(넣은 항목은 그대로 둔다. 학생이 따로 뺀다) */
export function withoutMySemester(roadmap: Roadmap, term: number): Roadmap {
  return { ...roadmap, terms: roadmap.terms.map((t) => (t.term === term ? { ...t, mySemester: undefined } : t)) };
}

/** 상상더학기를 이 학기(2학기여야 함)에 열 수 있는지. 계획이 앞 1학기에 끝나면(하계 졸업) 8학기차 이상은 제외 */
export function imagineEligibilityFor(student: Student, roadmap: Roadmap, check: Pick<RoadmapCheck, 'graduationTerm'>, term: number): Eligibility {
  const s = withCombination(student, roadmap);
  const leaveNext = (s.plannedLeaves ?? []).some((l) => l.afterTerm === term - 1);
  return imagineEligibility({ semester: semesterOf(s, term), prevTerm: term - 1, summerGraduation: check.graduationTerm <= term - 1, leaveNext });
}

/** 타대학 학점교류를 이 학기(season이면 그 뒤 계절학기)에 할 수 있는지. 평점은 지금 기록의 평점 */
export function exchangeEligibilityFor(student: Student, roadmap: Roadmap, cur: Curriculum, term: number, season: boolean, rules: CreditSources = creditSources()): Eligibility {
  const s = withCombination(student, roadmap);
  const gpa = evaluate(cur, selectBundle(cur, s), s).gpa.value;
  const onLeave = season && (s.plannedLeaves ?? []).some((l) => l.afterTerm === term);
  return exchangeEligibility({ term, gpa, onLeave }, rules);
}

export const kmoocEligibilityFor = (term: number): Eligibility => kmoocEligibility(term);
