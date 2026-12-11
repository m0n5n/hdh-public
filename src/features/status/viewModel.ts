// 이수 현황 화면에 보여 줄 값을 계산 결과에서 뽑는다.
// 화면(컴포넌트)은 이 값만 받아 그린다. 프로토타입이 바뀌어 배치가 달라져도 이 파일과 테스트는 그대로 둔다.
import { ko } from '../../content/ko';
import { gpaText } from '../gpa';
import { creditPair, type ExpectedGraduation } from '../numbers';
import { unitHues, type CategoryHue } from '../../lib/curriculum/hues';
import type { Assessment } from '../../lib/engine';
import { loadCurriculum, type Curriculum } from '../../lib/curriculum/load';
import { CATEGORIES } from '../../lib/curriculum/schema';

export interface StatusViewModel {
  headline: string;
  detail: string;
  /** 예상 졸업 시기 한 문장(예: "4학년 2학기에 졸업해요"). 휴대폰 맨 위 요약 카드(K-5) */
  when: string;
  basis: string;
  total: { earned: number; required: number };
  /** 두 자리(제1·제2트랙, 학과 전공·제2전공)를 모두 채워야 할 때 트랙 카드 위 한 줄(AE-2). 자리가 하나면 null */
  bothRequired: string | null;
  slots: {
    /** 트랙·학과 색(이수 현황판과 같은 배정, lib/curriculum/hues) */
    hue: CategoryHue;
    label: string;
    unitName: string;
    earned: number;
    required: number;
    cells: { label: string; text: string; done: boolean }[];
    /** 다른 트랙 학점으로 센 함께 인정 과목 한 줄("○○ · 함께 인정 · 이 트랙에서는 세지 않음"). 없으면 null */
    shared: string | null;
  }[];
  extracurricular: { earned: number; target: number };
  gpa: { text: string; ok: boolean | null };
  /** 교양 학점 칸: 세부 요건까지 다 채웠으면 "완료", 아니면 "25 / 31". enoughButDetailLeft는 학점은 넘었지만 세부 요건이 남은 경우 */
  liberalCredits: { text: string; done: boolean; enoughButDetailLeft: boolean };
  /** 휴대폰 졸업요건 줄 막대(0~1, AF-2): 교양 학점 */
  liberalBar: number;
  /** 교양 세부 요건. 학번에 세부 요건이 없으면 null */
  liberal: LiberalViewModel | null;
}

/** 교양 자세히: 교양필수 묶음, 선택필수교양 영역, 학점 진행, 자율선택 */
export interface LiberalViewModel {
  done: boolean;
  /** 적용한 학번 판 안내(예: "19~23학번 기준이에요. 학번마다 교양 요건이 달라요") */
  basis: string;
  /** 소속 예외·영어 면제 등 덧붙는 안내 */
  notes: string[];
  /** 한 줄 요약(예: "선택필수교양 2 / 3개 영역", "4개 영역 중 4개, 15학점 중 12학점") */
  summary: string;
  /** 남은 것을 말하는 문장. 다 채웠으면 null */
  todo: string | null;
  /** 교양 총학점(예: "교양 22 / 28학점") */
  credits: string;
  groups: {
    label: string;
    done: boolean;
    exempt: boolean;
    /** "들음" / "남음" / "면제" */
    status: string;
    /** 들은 과목 이름 */
    taken: string | null;
    /** 남은 묶음에서 지금 열리는 인정 과목 이름 */
    options: string[];
  }[];
  areas: {
    name: string;
    /** 학업이수가이드 표기를 함께 쓴 이름(예: "인문학(인문학적 상상력)") */
    label: string;
    done: boolean;
    earned: number;
    /** 이 영역으로 센 과목 이름 */
    courses: string[];
    /** 아직 채우지 않은 영역이면 들을 수 있는 과목 안내, 아니면 null */
    suggestion: string | null;
  }[];
  /** 채워야 하는 선택필수교양 영역 수 */
  minAreas: number;
  /** 영역 칸 제목 */
  areasTitle: string;
  /** 영역 학점 진행(24학번 이후). 기준이 없으면 null */
  areaCredits: { earned: number; required: number } | null;
  /** 자율선택 줄 */
  free: string | null;
}

/**
 * expected: "예상 졸업"(features/numbers.ts, 대표 로드맵대로 졸업 내비). 주면 when은 "2029년 2월 졸업 · 정규보다 2학기 늦어요"로 홈과 같은 값.
 * 주지 않으면(테스트·로드맵 없는 화면) 엔진 어림(지금 기록만, "4학년 2학기에 졸업해요")
 */
export function buildStatusViewModel({ report, graduation }: Assessment, cur: Curriculum = loadCurriculum(), expected?: ExpectedGraduation): StatusViewModel {
  const when = expected ? ko.numbers.when(expected.sentence, expected.note) : graduation.delayedTerms > 0 ? ko.status.delayed(graduation.label, graduation.delayedTerms) : ko.status.onTrack(graduation.label);
  const unitOf = (role: string) => report.slots.find((x) => x.role === role)?.unitId;
  const hues = unitHues({ slots: { primary: unitOf('primary') ?? '', secondary: unitOf('secondary'), minor: unitOf('minor') }, additions: report.additions.map((a) => ({ type: a.type, unit: a.unitId })) });
  return {
    headline: ko.status.headline(report.remaining.credits, report.extracurricular.remaining),
    detail: report.remaining.majorCredits > 0 ? `${ko.status.majorPart(report.remaining.majorCredits)}. ${when}` : when,
    when,
    basis: ko.status.basis(report.admissionYear, report.programName),
    total: report.total,
    // AE-2: 두 자리를 모두 채워야 졸업(이수 과정 데이터의 자리별 최소 학점 그대로)
    bothRequired: (() => {
      const [p, s] = [report.slots.find((x) => x.role === 'primary'), report.slots.find((x) => x.role === 'secondary')];
      return p && s ? ko.board.bothRequired(p.unitKind === 'track' && s.unitKind === 'track', p.required, s.required) : null;
    })(),
    slots: report.slots.map((s) => ({
      hue: hues.get(s.unitId) ?? 'blue',
      label: (s.unitKind === 'track' ? ko.slotLabel.track : ko.slotLabel.other)[s.role],
      unitName: s.unitName,
      earned: s.earned,
      required: s.required,
      cells: CATEGORIES.map((c) => ({
        label: ko.category[c],
        text: ko.progress(s.byCategory[c].earned, s.byCategory[c].required),
        done: s.byCategory[c].earned >= s.byCategory[c].required,
      })),
      // 두 트랙에 함께 인정되는 과목은 한 번만 센다(엔진 counted-elsewhere): 다른 트랙 학점으로 들어가 이 트랙에서는 세지 않은 과목
      shared: (() => {
        const others = new Set(report.slots.filter((x) => x.unitName !== s.unitName).map((x) => x.unitName));
        const codes = [...new Set(report.issues.flatMap((i) => (i.kind === 'counted-elsewhere' && i.unitName === s.unitName && others.has(i.countedIn) ? [i.code] : [])))];
        return codes.length > 0 ? ko.board.notice.sharedNotHere(cur.catalog.get(codes[0])?.name ?? codes[0], codes.length) : null;
      })(),
    })),
    extracurricular: { earned: report.extracurricular.earned, target: report.extracurricular.target },
    gpa: { text: gpaText(report.gpaExact), ok: report.gpa.ok },
    liberalCredits: liberalCreditsOf(report),
    liberalBar: barRatio(report.liberal.earned, report.liberal.required),
    liberal: buildLiberalViewModel(report, cur),
  };
}

/** 남은 영역에서 이름을 보여 줄 과목 수 */
const SUGGEST_NAMES = 3;

export function buildLiberalViewModel(report: Assessment['report'], cur: Curriculum = loadCurriculum()): LiberalViewModel | null {
  const d = report.liberalDetail;
  if (!d) return null;
  const rules = cur.commons.find((c) => c.liberalRules?.label === d.label)?.liberalRules;
  const name = (code: string) => cur.catalog.get(code)?.name ?? code;
  const open = (code: string) => {
    const c = cur.catalog.get(code);
    return !!c && !c.retired;
  };
  const dist = d.distribution;
  const missingGroups = d.required.filter((g) => !g.done).map((g) => g.label);
  const todo = [
    ...(missingGroups.length > 0 ? [ko.plan.liberalGroups(missingGroups)] : []),
    ...(dist && dist.needAreas > 0 ? [ko.liberal.needAreas(dist.needAreas, dist.areas.filter((a) => !a.done).map((a) => a.name))] : []),
    ...(dist && dist.needCredits > 0 ? [ko.liberal.needCredits(dist.needCredits)] : []),
  ];
  const offeredIn = (area: string) => [...cur.catalog.values()].filter((c) => c.liberalArea === area && !c.retired);
  return {
    done: d.done,
    basis: ko.liberal.basis(d.label),
    notes: [...(d.variant ? [ko.liberal.variant(d.variant)] : []), ...(d.englishExempt ? [ko.liberal.englishExempt] : []), ...(dist && dist.minCredits === null ? [ko.liberal.rangeNote] : [])],
    summary: dist ? (dist.minCredits ? ko.liberal.areasWithCredits(dist.minAreas, dist.doneAreas, dist.minCredits, dist.earnedCredits) : ko.liberal.areas(dist.doneAreas, dist.minAreas)) : ko.liberal.title,
    todo: todo.length > 0 ? todo.join(' · ') : null,
    credits: liberalCreditsText(report),
    groups: d.required.map((g) => ({
      label: g.label,
      done: g.done,
      exempt: g.exempt,
      status: g.exempt ? ko.liberal.exempt : g.done ? ko.liberal.taken : ko.liberal.left,
      taken: g.taken ? name(g.taken) : null,
      options: g.done ? [] : g.options.filter(open).map(name),
    })),
    areas:
      dist?.areas.map((a) => {
        const offered = a.done ? [] : offeredIn(a.name);
        return {
          name: a.name,
          label: ko.liberal.areaName(a.name, rules?.areaAliases[a.name]?.[0] ?? null),
          done: a.done,
          earned: a.earned,
          courses: a.courses.map(name),
          suggestion: a.done ? null : ko.liberal.areaSuggest(offered.length, offered.slice(0, SUGGEST_NAMES).map((c) => c.name)),
        };
      }) ?? [],
    minAreas: dist?.minAreas ?? 0,
    areasTitle: dist ? ko.liberal.areasTitle(dist.minAreas, dist.minCredits) : '',
    areaCredits: dist?.minCredits ? { earned: dist.earnedCredits, required: dist.minCredits } : null,
    free: d.free.required !== null ? ko.liberal.free(d.free.earned, d.free.required) : rules?.freeNote ? ko.liberal.freeRange(d.free.earned, rules.freeNote) : null,
  };
}

/** 교양 세부의 학점 한 줄: 홈·이수 현황판과 같은 creditPair(V-1) */
function liberalCreditsText(report: Assessment['report']): string {
  const p = creditPair(report.liberal.earned, report.liberal.required);
  return ko.liberal.creditsProgress(p.shown, p.required, p.over);
}

function liberalCreditsOf(report: Assessment['report']): StatusViewModel['liberalCredits'] {
  const enough = report.liberal.earned >= report.liberal.required;
  const detailDone = report.liberalDetail?.done ?? true;
  const done = enough && detailDone;
  return { text: done ? ko.requirementsScreen.small.liberalDone : creditPair(report.liberal.earned, report.liberal.required).text, done, enoughButDetailLeft: enough && !detailDone };
}

/** 이수 현황 맨 위 숫자 하나(D-016 P-5): "75" + "/ 130학점 · 2029년 2월 졸업", 늦으면 보조 줄 "정규보다 2학기 늦어요". 총 학점은 보기 전환을 따른다(이수 현황판 total) */
export interface StatusSummary {
  value: number;
  unit: string;
  note: string | null;
  /** 화면 낭독기용 한 문장 */
  aria: string;
}

export function statusSummary(total: { earned: number; required: number }, graduation: ExpectedGraduation | null | undefined): StatusSummary {
  const unit = ko.statusScreen.summary.unit(total.required, graduation?.sentence ?? null);
  return {
    value: total.earned,
    unit,
    note: graduation?.note ?? null,
    aria: `${ko.statusScreen.summary.total} ${total.earned} ${unit}${graduation?.note ? ` · ${graduation.note}` : ''}`,
  };
}

/** 접힌 한 줄로 보일 요건(교양·일반선택·평점·비교과). 총 학점은 맨 위 숫자에 있으니 뺀다(같은 숫자는 한 화면에 한 번) */
export function requirementRows<T extends { id: string }>(summary: readonly T[]): T[] {
  return summary.filter((item) => item.id !== 'total');
}

/** 표 한 줄(D-017 R-2): 이름 · 이수 / 기준 · 남음 · 자세히(트랙은 펼침, 교양·비교과는 그 화면, 평점은 없음) */
export interface StatusTableRow {
  id: string;
  name: string;
  value: string;
  left: string;
  /** 다 채웠는지(남음 칸 색) */
  done: boolean;
  detail: { kind: 'expand' } | { kind: 'go'; to: 'requirements' | 'activities' } | null;
}

/**
 * 이수 현황 표 하나: 트랙·학과(카드) → 교양 · 일반선택 · 평점 · 비교과. 총 학점은 맨 위 숫자에 있으니 뺀다(같은 숫자 한 번).
 * 숫자는 현황판 값(boardViewModel) 그대로이고, 남음은 기준 − 이수(0 아래로 내려가지 않음)
 */
export function statusTable(board: {
  cards: readonly { id: string; label: string; unitName: string; totalText: string; shownEarned: number; required: number }[];
  summary: readonly { id: string; label: string; text: string; done: boolean; to: 'requirements' | 'activities' | null; left: { n: number; unit: 'credits' | 'points' } | { gpa: 'ok' | 'low' | 'none'; min: string } | { areas: true } }[];
}): StatusTableRow[] {
  const t = ko.statusScreen.table;
  const cards: StatusTableRow[] = board.cards.map((c) => {
    const n = Math.max(0, c.required - c.shownEarned);
    return { id: c.id, name: `${c.label} ${c.unitName}`, value: c.totalText, left: t.credits(n), done: n === 0, detail: { kind: 'expand' } };
  });
  const rest: StatusTableRow[] = requirementRows(board.summary).map((r) => {
    const l = r.left;
    const left = 'n' in l ? (l.unit === 'points' ? t.points(l.n) : t.credits(l.n)) : 'gpa' in l ? (l.gpa === 'ok' ? t.gpaOk : l.gpa === 'low' ? t.gpaLow(l.min) : t.gpaNone) : t.liberalAreas;
    return { id: r.id, name: r.label, value: r.text, left, done: r.done, detail: r.to ? { kind: 'go', to: r.to } : null };
  });
  return [...cards, ...rest];
}

/** 막대 길이(0~1): 목표가 0이면 다 찬 것으로(AF-2 휴대폰 졸업요건 줄) */
export function barRatio(earned: number, target: number): number {
  if (target <= 0) return 1;
  return Math.max(0, Math.min(1, earned / target));
}
