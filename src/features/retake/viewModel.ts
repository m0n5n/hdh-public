// 재수강 계산기(AK-3, /retake) 화면 값. 계산은 lib/retake, 문장은 content/ko.ts.
// 평점은 이 화면에만 보인다(공유 그림 · 상담 카드 공유 링크에는 넣지 않는다. 상담 카드에는 남은 재수강 학점만).
import { ko } from '@/content/ko';
import type { Bundle, Curriculum } from '@/lib/curriculum/load';
import type { Student } from '@/lib/curriculum/schema';
import type { Report } from '@/lib/engine';
import { calendarLabel, calendarOf, semesterOf, type Roadmap } from '@/lib/roadmap';
import {
  bestRetakePlan,
  gpaAfter,
  gpaBaseOf,
  planForTarget,
  RETAKE_FACTS,
  remainingRetakeCredits,
  retakeCandidates,
  retakeGain,
  usedRetakeCredits,
  type ExpectedGrade,
  type RetakeCandidate,
  type RetakeRule,
} from '@/lib/retake';
import { courseName } from '@/features/names';
import { gpaText, truncateGpa } from '@/features/gpa';

export interface RetakeRow {
  code: string;
  /** 신청할 코드(이름이 바뀐 같은 과목이면 새 코드) */
  target: string;
  name: string;
  /** 이름이 바뀐 과목이면 "새 이름으로 신청해요" */
  renamed: string | null;
  grade: string;
  credits: number;
  expected: ExpectedGrade;
  /** "평점 +0.24"(지금 평점 → 이 과목만 재수강한 평점, 화면 표시 값끼리의 차) */
  gain: string;
  gainValue: number;
  /** F 재수강이면 "12학점 밖" */
  tag: string | null;
  next: string;
  /** 다음 개설 학기 순번(로드맵에 넣을 때 쓴다) */
  nextTerm: number | null;
  inRoadmap: boolean;
}
export interface RetakeBlockedRow {
  code: string;
  name: string;
  grade: string;
  reason: string;
}
export interface RetakeViewModel {
  lead: string;
  now: string;
  limit: { used: number; total: number; left: number; text: string };
  rows: RetakeRow[];
  blocked: RetakeBlockedRow[];
  selection: { text: string | null; credits: string | null; over: boolean };
  best: { title: string; line: string | null; codes: string[]; /** 이 조합으로 재수강한 평점(올릴 것이 없으면 null) */ after: string | null };
  target: string | null;
  assume: string;
}

const signed = (n: number): string => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(2)}`;

/** from 학기(순번)부터 그 과목이 열리는 첫 학기. 최대 8학기 앞까지 본다 */
export function nextOfferedTerm(cur: Curriculum, student: Student, code: string, from: number): number | null {
  const offered = cur.catalog.get(code)?.offered ?? [];
  for (let t = from; t < from + 8; t++) if (offered.includes(semesterOf(student, t))) return t;
  return null;
}

/** 로드맵에 재수강으로 이미 넣은 과목 코드 */
export const retakesInRoadmap = (roadmap: Pick<Roadmap, 'terms'>): Set<string> =>
  new Set(roadmap.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.retake && i.status !== 'dropped' ? [i.code] : []))));

export interface RetakeInput {
  cur: Curriculum;
  bundle: Bundle;
  student: Student;
  report: Pick<Report, 'gpaExact' | 'gpaCredits'>;
  roadmap: Pick<Roadmap, 'terms'>;
  /** 과목마다 고른 예상 성적(없으면 A0) */
  expected: Readonly<Record<string, ExpectedGrade>>;
  /** 고른 과목 코드 */
  picked: readonly string[];
  /** 목표 평점 글자(비우면 계산하지 않음) */
  target: string;
  /** 재수강을 넣을 수 있는 첫 학기 순번(지금 수강 중인 학기가 있으면 그다음 학기). 없으면 completedTerms + 1 */
  from?: number;
  /** 최근 시간표에 있는 과목 코드(학기별). 없으면 "최근 시간표에 없어요"를 붙인다 */
  inTimetable?: (code: string, semester: 1 | 2) => boolean;
}

export function buildRetakeViewModel(input: RetakeInput): RetakeViewModel | null {
  const { cur, bundle, student, report, roadmap, expected, picked } = input;
  const rule: RetakeRule | undefined = bundle.common.retake;
  if (!rule) return null;
  const t = ko.retake;
  const list = retakeCandidates(cur, rule, student);
  const eligible = list.filter((c) => c.eligible);
  const base = gpaBaseOf(report);
  const now = gpaText(report.gpaExact);
  const used = usedRetakeCredits(cur, student.records);
  const left = remainingRetakeCredits(rule, used);
  const expOf = (c: RetakeCandidate): ExpectedGrade => expected[c.code] ?? 'A0';
  const gainOf = (c: RetakeCandidate) => retakeGain(cur, rule, student.records, c, expOf(c));
  const shown = (v: number | null) => (v === null ? 0 : truncateGpa(v));
  const inPlan = retakesInRoadmap(roadmap);

  const rows: RetakeRow[] = eligible
    .map((c) => {
      const after = gpaAfter(base, [gainOf(c)]);
      const diff = shown(after) - shown(report.gpaExact);
      const nextTerm = nextOfferedTerm(cur, student, c.target, input.from ?? student.completedTerms + 1);
      const sem = nextTerm === null ? null : semesterOf(student, nextTerm);
      const nextLabel = nextTerm === null ? t.nextNone : t.next(calendarLabel(calendarOf(student, nextTerm)));
      const missing = sem !== null && input.inTimetable && !input.inTimetable(c.target, sem);
      return {
        code: c.code,
        target: c.target,
        name: courseName(cur, c.code),
        renamed: c.target !== c.code ? t.renamed(courseName(cur, c.target)) : null,
        grade: c.grade,
        credits: c.credits,
        expected: expOf(c),
        gain: t.gain(signed(diff)),
        gainValue: diff,
        tag: c.isF ? t.fTag : null,
        next: missing ? `${nextLabel} · ${t.notInTimetable}` : nextLabel,
        nextTerm,
        inRoadmap: inPlan.has(c.target) || inPlan.has(c.code),
      };
    })
    .sort((a, b) => b.gainValue - a.gainValue || a.code.localeCompare(b.code));

  const blocked: RetakeBlockedRow[] = list.filter((c) => !c.eligible).map((c) => ({ code: c.code, name: courseName(cur, c.code), grade: c.grade, reason: t.block[c.block!] }));

  // 고른 과목
  const pickedRows = eligible.filter((c) => picked.includes(c.code));
  const pickedLimit = pickedRows.filter((c) => !c.isF).reduce((a, c) => a + c.credits, 0);
  const pickedGpa = pickedRows.length > 0 ? gpaAfter(base, pickedRows.map(gainOf)) : null;
  const selection = {
    text: pickedRows.length > 0 ? t.selection(now, gpaText(pickedGpa)) : null,
    credits: pickedRows.length > 0 ? (pickedLimit > left ? t.selectionOver(pickedLimit, left) : t.selectionCredits(pickedLimit, left - pickedLimit)) : null,
    over: pickedLimit > left,
  };

  // 12학점으로 가장 많이 올리기
  const best = bestRetakePlan(base, list, gainOf, left);
  const bestNames = best.codes.map((code) => courseName(cur, code)).join(' · ');
  const bestUseful = best.codes.length > 0 && best.gpa !== null && best.gpa > (report.gpaExact ?? 0) + 1e-9;

  // 목표 평점
  let target: string | null = null;
  const goal = Number(input.target);
  if (input.target.trim() !== '' && Number.isFinite(goal) && goal > 0 && goal <= bundle.common.gpaScale) {
    const plan = planForTarget(base, list, gainOf, left, goal);
    if (plan.reachable && plan.codes.length === 0) target = t.targetAlready(now);
    else if (plan.reachable) {
      const credits = plan.codes.reduce((a, code) => a + (eligible.find((c) => c.code === code)?.credits ?? 0), 0);
      target = t.targetReach(plan.codes.map((code) => courseName(cur, code)).join(' · '), credits, gpaText(plan.gpa));
    } else target = t.targetMiss(gpaText(plan.gpa));
  }

  const grades = new Set(eligible.map(expOf));
  return {
    lead: t.lead(eligible.length),
    now,
    limit: { used, total: rule.totalCredits, left, text: t.limit(left, rule.totalCredits) },
    rows,
    blocked,
    selection,
    best: { title: t.bestTitle(rule.totalCredits), line: bestUseful ? t.bestLine(bestNames, now, gpaText(best.gpa)) : null, codes: bestUseful ? best.codes : [], after: bestUseful ? gpaText(best.gpa) : null },
    target,
    assume: grades.size > 1 ? t.assumeMixed : t.assume([...grades][0] ?? 'A0'),
  };
}

/** 졸업요건 화면의 "재수강 가능" 칩(과목 수, 없으면 null) */
export function retakeChip(cur: Curriculum, bundle: Pick<Bundle, 'common'>, student: Pick<Student, 'records' | 'admissionYear'>): string | null {
  const rule = bundle.common.retake;
  if (!rule) return null;
  const n = retakeCandidates(cur, rule, student).filter((c) => c.eligible).length;
  return n > 0 ? ko.retake.chip(n) : null;
}

export const RETAKE_SOURCE = { url: RETAKE_FACTS.url, points: RETAKE_FACTS.points, line: ko.retake.rulesSource(RETAKE_FACTS.updated) };
