// 교양 빙고판: 교양 세부 요건 판정(liberal.ts의 liberalDetailOf 결과)을 칸과 줄로 옮긴다. 판정을 새로 하지 않는다.
// 칸 하나 = 요건 하나(교양필수 묶음, 선택필수교양 영역, 영역 학점, 자율선택, 그 밖의 학번 규칙). 줄 하나 = 같은 규칙 묶음.
// 칸을 채우려고 가짜 요건을 만들지 않는다. 남는 칸은 비운다(blank). 문장은 만들지 않는다(features/bingo/viewModel.ts).
import type { LiberalRules } from '../curriculum/schema';
import type { LiberalDetail } from './liberal';

export type BingoLineId = 'required' | 'areas' | 'free';
export type BingoCellKind = 'required' | 'area' | 'area-credits' | 'free' | 'english-exemption' | 'variant' | 'blank';
/** done 이수함, planned 로드맵대로 마치면 채움, empty 비어 있음, info 판정하지 않는 안내 칸(학번 규칙, 범위로만 안내된 자율선택) */
export type BingoState = 'done' | 'planned' | 'empty' | 'info';

export interface BingoCell {
  id: string;
  kind: BingoCellKind;
  /** 이 칸이 속한 줄. 안내 칸과 빈칸은 null */
  line: BingoLineId | null;
  /** 묶음 이름, 영역 이름, 학번 규칙 이름(variant의 who). 빈칸은 '' */
  label: string;
  state: BingoState;
  /** 영어 우수자 면제로 채운 교양필수 묶음 */
  exempt: boolean;
  /** 이 칸에 센 과목(이수함 + 계획함). 한 과목은 한 칸에만 센다(liberalDetailOf의 "한 과목은 한 묶음") */
  courses: string[];
  /** 교양필수 묶음의 인정 과목(옛 과목 포함). 다른 칸은 빈 배열 */
  options: string[];
  /** 선택필수교양 영역 칸이면 영역 이름 */
  area: string | null;
  /** 학점 칸(영역 학점, 자율선택): 지금 학점, 계획을 마친 뒤 학점, 기준(범위로만 안내되면 null) */
  credits: { earned: number; planned: number; required: number | null } | null;
}

export interface BingoLine {
  id: BingoLineId;
  cells: string[];
  /** 지금 이 줄이 다 찼는지(빙고) */
  done: boolean;
  /** 로드맵대로 마치면 다 차는지 */
  plannedDone: boolean;
  /** 영역 줄: 채워야 하는 영역 수(예: 5개 가운데 3개). 다른 줄은 null */
  needAreas: number | null;
}

export interface LiberalBingo {
  /** 학번 판 이름(예: "19~23학번") */
  label: string;
  variant: string | null;
  /** 판 크기(3~5). cells는 size×size칸(빈칸 포함, 왼쪽 위부터) */
  size: number;
  cells: BingoCell[];
  lines: BingoLine[];
  /** 교양필수 줄과 영역 줄이 모두 찼는지. liberalDetailOf의 done과 늘 같다 */
  complete: boolean;
  plannedComplete: boolean;
}

export const BINGO_MIN = 3;
export const BINGO_MAX = 5;

/** 칸 수에 맞는 판 크기: 칸을 다 담는 가장 작은 정사각형(3×3~5×5) */
export function bingoSize(count: number): number {
  const n = Math.max(BINGO_MIN, Math.ceil(Math.sqrt(count)));
  if (n > BINGO_MAX) throw new Error(`교양 빙고판: 요건 칸 ${count}개는 ${BINGO_MAX}×${BINGO_MAX}에 담기지 않는다.`);
  return n;
}

const stateOf = (now: boolean, after: boolean): BingoState => (now ? 'done' : after ? 'planned' : 'empty');

/**
 * now: 지금까지 이수한 것으로 판정한 교양 세부 요건. after: 로드맵을 다 마쳤다고 본 판정(없으면 now).
 * rules: 학번 판의 교양 규칙(영어 면제가 있는 학번인지, 소속 예외가 있는지 본다).
 */
export function liberalBingo(now: LiberalDetail, after: LiberalDetail | null, rules: Pick<LiberalRules, 'englishExemption'>): LiberalBingo {
  const a = after ?? now;
  const cells: BingoCell[] = [];
  const base = { exempt: false, courses: [] as string[], options: [] as string[], area: null as string | null, credits: null as BingoCell['credits'] };

  // 1) 교양필수 묶음
  now.required.forEach((g, i) => {
    const later = a.required.find((x) => x.label === g.label) ?? g;
    const taken = g.taken ?? later.taken;
    cells.push({ ...base, id: `required:${i}`, kind: 'required', line: 'required', label: g.label, state: stateOf(g.done, later.done), exempt: g.exempt, courses: taken ? [taken] : [], options: g.options });
  });
  // 2) 선택필수교양 영역, 영역 학점
  const dist = now.distribution;
  if (dist) {
    for (const area of dist.areas) {
      const later = a.distribution?.areas.find((x) => x.name === area.name) ?? area;
      cells.push({ ...base, id: `area:${area.name}`, kind: 'area', line: 'areas', label: area.name, state: stateOf(area.done, later.done), courses: [...new Set([...area.courses, ...later.courses])], area: area.name });
    }
    if (dist.minCredits !== null) {
      const plannedCredits = a.distribution?.earnedCredits ?? dist.earnedCredits;
      cells.push({
        ...base,
        id: 'area-credits',
        kind: 'area-credits',
        line: 'areas',
        label: '',
        state: stateOf(dist.earnedCredits >= dist.minCredits, plannedCredits >= dist.minCredits),
        credits: { earned: dist.earnedCredits, planned: plannedCredits, required: dist.minCredits },
      });
    }
  }
  // 3) 자율선택: 기준 학점이 있으면 줄 하나, 범위로만 안내된 학번(19~23학번)은 판정하지 않는 안내 칸
  const free = now.free;
  const freeRequired = free.required;
  cells.push({
    ...base,
    id: 'free',
    kind: 'free',
    line: freeRequired === null ? null : 'free',
    label: '',
    state: freeRequired === null ? 'info' : stateOf(free.earned >= freeRequired, a.free.earned >= freeRequired),
    credits: { earned: free.earned, planned: a.free.earned, required: freeRequired },
  });
  // 4) 그 밖의 학번 규칙(판정하지 않는 안내 칸): 영어 우수자 면제, 소속 예외
  if (rules.englishExemption) cells.push({ ...base, id: 'english-exemption', kind: 'english-exemption', line: null, label: '', state: now.englishExempt ? 'done' : 'info' });
  if (now.variant) cells.push({ ...base, id: 'variant', kind: 'variant', line: null, label: now.variant, state: 'info' });

  const size = bingoSize(cells.length);
  for (let i = cells.length; i < size * size; i++) cells.push({ ...base, id: `blank:${i}`, kind: 'blank', line: null, label: '', state: 'empty' });

  const lineCells = (id: BingoLineId) => cells.filter((c) => c.line === id).map((c) => c.id);
  const lines: BingoLine[] = [
    { id: 'required' as const, cells: lineCells('required'), done: now.required.every((g) => g.done), plannedDone: a.required.every((g) => g.done), needAreas: null },
    ...(dist
      ? [
          {
            id: 'areas' as const,
            cells: lineCells('areas'),
            done: dist.needAreas === 0 && dist.needCredits === 0,
            plannedDone: !!a.distribution && a.distribution.needAreas === 0 && a.distribution.needCredits === 0,
            needAreas: dist.minAreas,
          },
        ]
      : []),
    ...(freeRequired !== null ? [{ id: 'free' as const, cells: ['free'], done: free.earned >= freeRequired, plannedDone: a.free.earned >= freeRequired, needAreas: null }] : []),
  ].filter((l) => l.cells.length > 0);

  const judged = lines.filter((l) => l.id !== 'free');
  return {
    label: now.label,
    variant: now.variant,
    size,
    cells,
    lines,
    complete: judged.every((l) => l.done),
    plannedComplete: judged.every((l) => l.plannedDone),
  };
}
