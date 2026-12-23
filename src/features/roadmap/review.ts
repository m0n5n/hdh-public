// 로드맵 진단(RM-2) 화면 값 "이 로드맵, 잘 짰을까요?". 판단은 lib/roadmap/review.ts(규칙)가 하고, 여기서는 그 재료를 모으고 문장만 만든다.
// 재료: 로드맵 점검(checkRoadmap), 졸업 내비(criticalPath), 목표 준비(lib/career goalLinks), 바꾸려는 계획의 신청 가능 학기(change-rules, calendarProfile).
// 점수·등급은 없다. 맨 위 한 문장은 "7개 중 4개는 좋아요 · 2개는 살펴봐요 · 1개는 고쳐야 해요".
import { ko } from '../../content/ko';
import type { GoalLinks } from '../../lib/career';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { termLabel } from '../../lib/engine/graduation';
import {
  calendarLabel,
  calendarOf,
  checkRoadmap,
  criticalPath,
  earliestTermFor,
  isExtraTerm,
  reviewRoadmap,
  withCombination,
  type CriticalPath,
  type ReviewAction,
  type ReviewId,
  type ReviewItem,
  type ReviewStatus,
  type ReviewTiming,
  type Roadmap,
  type RoadmapCheck,
  type RoadmapReview,
} from '../../lib/roadmap';
import { calendarProfile } from '../calendar/viewModel';
import { courseName, unitName } from '../names';

const q = ko.roadmapReview;

export interface ReviewCard {
  id: ReviewId;
  status: ReviewStatus;
  statusText: string;
  name: string;
  /** 이유 한 문장 */
  text: string;
  /** 그 밖의 이유(있을 때만) */
  detail: string | null;
  /** 지도에서 강조할 학기 */
  terms: number[];
  /** 고치기 버튼 */
  action: { label: string; run: ReviewAction; toast?: string } | null;
}

export interface ReviewView {
  /** 맨 위 한 문장 */
  summary: string;
  /** 선배 로드맵 가져오기·공개할 때 쓰는 짧은 한 줄 */
  short: string;
  cards: ReviewCard[];
  /** 자료가 없어 끈 항목 한 줄(없으면 null) */
  off: string | null;
  counts: RoadmapReview['counts'];
  /** 가장 나쁜 상태(요약 아이콘) */
  worst: ReviewStatus;
}

/** 바꾸려는 계획(plannedChange)의 신청 학기와 신청할 수 있는 학기(change-rules). 계획이 없으면 빈 목록: 항목을 끈다 */
export function reviewTiming(student: Student, roadmap: Pick<Roadmap, 'program' | 'slots' | 'additions' | 'leaves'>, cur: Curriculum): ReviewTiming[] {
  const change = student.plannedChange;
  if (!change) return [];
  const s = withCombination(student, roadmap);
  for (let term = student.completedTerms + 1; term <= 12; term++) {
    if (calendarLabel(calendarOf(s, term)) === change.applyTerm) return [{ kind: 'track-change', term, range: calendarProfile(student, cur).trackChange, unitName: unitName(cur, change.to) }];
  }
  return [];
}

export interface ReviewSource {
  student: Student;
  roadmap: Roadmap;
  cur: Curriculum;
  /** 이미 센 점검·졸업 내비(없으면 여기서 센다) */
  check?: RoadmapCheck;
  path?: CriticalPath | null;
  /** 목표 준비(대응표에 있는 직무일 때만) */
  links?: GoalLinks | null;
}

/** 진단에 넣을 재료를 모아 규칙(lib/roadmap/review.ts)을 돌린다 */
export function reviewOf({ student, roadmap, cur, check: given, path: givenPath, links }: ReviewSource): RoadmapReview {
  const check = given ?? checkRoadmap(student, roadmap, cur);
  const path = givenPath !== undefined ? givenPath : check.combinationError ? null : criticalPath(student, roadmap, cur, { check });
  return reviewRoadmap({
    student,
    roadmap,
    check,
    path,
    goal: links && links.total > 0 ? { total: links.total, done: links.done, planned: links.planned, missing: links.items.filter((i) => i.state === 'missing').map((i) => ({ kind: i.kind, key: i.key, name: i.name })) } : null,
    timing: reviewTiming(student, roadmap, cur),
    placeOf: (code) => {
      const at = earliestTermFor(student, roadmap, code, cur);
      return at.ok ? at.term : null;
    },
  });
}

function cardOf(i: ReviewItem, cur: Curriculum, reason: string | null): Pick<ReviewCard, 'text' | 'detail' | 'action'> {
  // 9학기부터는 "추가 학기"(자동 배치·지도와 같은 이름)
  const tn = (t: number) => (isExtraTerm(t) ? ko.autoPlan.extraTerm : termLabel(t));
  const cn = (code: string) => courseName(cur, code);
  switch (i.id) {
    case 'graduation': {
      if (i.status === 'good') return { text: q.graduation.good, detail: null, action: null };
      if (i.onlyPoints) return { text: q.graduation.onlyPoints(i.points), detail: null, action: null };
      return { text: reason ? q.graduation.fix(reason) : q.graduation.fixPlain(i.credits, i.blocking), detail: null, action: i.action ? { label: q.graduation.act, run: i.action } : null };
    }
    case 'load': {
      const lines = [
        ...i.overCap.map((t) => q.load.overCap(tn(t))),
        ...(i.uneven && i.max && i.min ? [q.load.uneven(tn(i.max.term), i.max.credits, tn(i.min.term), i.min.credits)] : []),
        ...(i.requiredHeavy ? [q.load.heavy(tn(i.requiredHeavy.term), i.requiredHeavy.count)] : []),
        ...(i.lastRequired ? [q.load.last(tn(i.lastRequired.term), i.lastRequired.codes.length)] : []),
      ];
      if (lines.length === 0) return { text: q.load.good(i.max?.credits ?? 0, i.min?.credits ?? 0), detail: null, action: null };
      return { text: lines[0], detail: lines.slice(1).join(' · ') || null, action: i.action?.kind === 'open-term' ? { label: q.load.act(tn(i.action.term)), run: i.action } : null };
    }
    case 'early': {
      const c = i.courses[0];
      return c
        ? { text: q.early.look(cn(c.code), c.year, tn(c.term), i.courses.length - 1), detail: null, action: i.action?.kind === 'open-term' ? { label: q.load.act(tn(i.action.term)), run: i.action } : null }
        : { text: q.early.good, detail: null, action: null };
    }
    case 'open':
      return i.slots > 0
        ? { text: q.open.look(i.slots, i.credits), detail: null, action: i.action?.kind === 'open-term' ? { label: q.load.act(tn(i.action.term)), run: i.action } : null }
        : { text: q.open.good, detail: null, action: null };
    case 'critical': {
      if (i.late.length > 0) {
        const l = i.late[0];
        return { text: q.critical.late(cn(l.code), l.delayTerms, i.late.length - 1), detail: i.unplaced.length > 0 ? q.critical.unplaced(cn(i.unplaced[0].code), i.unplaced.length - 1) : null, action: i.action?.kind === 'open-term' ? { label: q.critical.actOpen(tn(i.action.term)), run: i.action } : null };
      }
      if (i.unplaced.length > 0) {
        const a = i.action;
        return {
          text: q.critical.unplaced(cn(i.unplaced[0].code), i.unplaced.length - 1),
          detail: null,
          action: a?.kind === 'add-course' ? { label: q.critical.actAdd(tn(a.term)), run: a, toast: q.critical.added(cn(a.code), tn(a.term)) } : null,
        };
      }
      return { text: q.critical.good(i.onTime), detail: null, action: null };
    }
    case 'points': {
      if (i.short > 0) return { text: q.points.short(i.short), detail: i.lost > 0 ? q.points.lost(tn(i.lostTerms[0]), i.lost) : null, action: i.action ? { label: q.points.actFill, run: i.action, toast: q.points.filled } : null };
      if (i.lost > 0) return { text: q.points.lost(tn(i.lostTerms[0]), i.lost), detail: null, action: i.action?.kind === 'open-term' ? { label: q.points.actOpen(tn(i.action.term)), run: i.action } : null };
      return { text: q.points.good, detail: null, action: null };
    }
    case 'goal':
      return i.missing.length > 0
        ? { text: q.goal.look(i.missing.length, i.missing.map((m) => m.name)), detail: null, action: i.action ? { label: q.goal.act, run: i.action } : null }
        : { text: q.goal.good, detail: null, action: null };
    case 'timing': {
      const bad = i.plans.find((p) => !p.ok);
      const p = bad ?? i.plans[0];
      return { text: (bad ? q.timing.fix : q.timing.good)(p.unitName, tn(p.term), p.range.from, p.range.to), detail: null, action: i.action ? { label: q.timing.act, run: i.action } : null };
    }
    case 'after': {
      if (i.status === 'good') return { text: q.after.good(i.filled, i.seniorPrep), detail: null, action: null };
      const lines = [...(i.filled === 0 ? [q.after.empty] : []), ...(i.seniorPrep === 0 ? [q.after.noPrep] : [])];
      const a = i.action;
      return { text: lines[0], detail: lines[1] ?? null, action: a ? { label: a.kind === 'edit-after' ? q.after.actAfter : a.kind === 'open-term' ? q.after.actPrep(tn(a.term)) : '', run: a } : null };
    }
  }
}

/**
 * 진단 화면 값. reason은 졸업 항목의 까닭(점검판 판정의 가장 큰 까닭, 예: "융합보안학과 전공필수 15학점 부족"). 없으면 모자란 학점만 적는다.
 * 카드 순서: 고쳐야 해요 → 살펴봐요 → 좋아요(같은 상태 안에서는 정해진 항목 순서)
 */
export function buildReviewView(review: RoadmapReview, cur: Curriculum, reason: string | null = null): ReviewView {
  const order: Record<ReviewStatus, number> = { fix: 0, look: 1, good: 2 };
  const cards: ReviewCard[] = review.items
    .map((i) => ({ id: i.id, status: i.status, statusText: q.status[i.status], name: q.name[i.id], terms: i.terms, ...cardOf(i, cur, reason) }))
    .sort((a, b) => order[a.status] - order[b.status]);
  const total = review.items.length;
  const { good, look, fix } = review.counts;
  return {
    summary: q.summary(total, good, look, fix),
    short: q.short(total, good, look, fix),
    cards,
    off: review.off.length > 0 ? q.off(review.off.map((id) => q.name[id])) : null,
    counts: review.counts,
    worst: fix > 0 ? 'fix' : look > 0 ? 'look' : 'good',
  };
}

/** 선배·추천 로드맵을 가져올 때와 공개할 때 보이는 진단 요약 한 줄과 고칠 것(상태가 좋아요가 아닌 항목의 이유) */
export function reviewSummary(source: ReviewSource, reason: string | null = null): { short: string; summary: string; worst: ReviewStatus; issues: string[] } | null {
  const review = reviewOf(source);
  if (review.items.length === 0) return null;
  const v = buildReviewView(review, source.cur, reason);
  return { short: v.short, summary: v.summary, worst: v.worst, issues: v.cards.filter((c) => c.status !== 'good').map((c) => `${c.name}: ${c.text}`) };
}
