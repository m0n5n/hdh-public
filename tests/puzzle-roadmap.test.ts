// D-078 퍼즐 로드맵: 저장된 로드맵만 보고 조각과 완성을 정한다. 숫자는 있던 계산(넣을 과목 · 과목 고르기 · 점검)의 값과 같아야 한다.
import { describe, expect, it } from 'vitest';
import { blankRoadmap, buildInitialRoadmap, cur, startRoadmap } from '../src/features/demo/data';
import { STUDENTS, STUDENT_ORDER } from '../src/features/demo/state';
import { freshPairStudent } from '../src/features/explore/pairs';
import { buildBoard, buildNext, buildPick, needBars } from '../src/features/roadmap/board';
import { buildCheckPanel, itemPlaces } from '../src/features/roadmap/checkPanel';
import { buildFinish, buildGuide, buildNeedLeft, buildPuzzle, nextPiece, pickSlots, roadmapComplete, termRoom, type PuzzleView } from '../src/features/roadmap/puzzle';
import { buildRemaining } from '../src/features/roadmap/remaining';
import { buildReviewView, reviewOf } from '../src/features/roadmap/review';
import { buildTray, hasMissing, placeRest, withTerms } from '../src/features/roadmap/tray';
import { jobById, wordHits } from '../src/lib/career';
import { goalCourseCodes } from '../src/lib/career/goalCourses';
import { addRest } from '../src/lib/change';
import { selectBundle } from '../src/lib/curriculum/load';
import type { Student } from '../src/lib/curriculum/schema';
import { autoPlanActivities, checkRoadmap, placeRemaining, remainingMajors, type Roadmap } from '../src/lib/roadmap';

const none = new Set<string>();
const look = (student: Student, roadmap: Roadmap) => {
  const check = checkRoadmap(student, roadmap, cur);
  const tray = hasMissing(roadmap, check) ? buildTray({ student, roadmap, cur, goalCodes: none }) : null;
  const puzzle = buildPuzzle({ student, roadmap, cur, check, tray });
  const review = reviewOf({ student, roadmap, cur, check });
  const next = buildNext({ roadmap, cur, check, review, view: buildReviewView(review, cur), notices: [], current: student.completedTerms + 1 });
  return { check, tray, puzzle, finish: buildFinish({ puzzle, check, review, next }) };
};
const states = (p: PuzzleView) => p.pieces.map((x) => x.state);
/** "이 학기 한 번에 넣기": 추천 과목을 넣고 칸을 고른다 */
const fillTerm = (student: Student, roadmap: Roadmap, term: number) => {
  const items = look(student, roadmap).tray?.terms.find((x) => x.term === term)?.items.map((x) => x.rest) ?? [];
  return pickSlots({ student, roadmap: items.length > 0 ? addRest(roadmap, items) : roadmap, cur }, term);
};
const start = (id: (typeof STUDENT_ORDER)[number], blank: boolean) => {
  const s = STUDENTS[id];
  const full = buildInitialRoadmap(id, s);
  return { s, r: blank ? blankRoadmap(s, full) : full };
};

describe('퍼즐 조각', () => {
  it.each(STUDENT_ORDER)('%s: 마친 학기는 맞춘 조각이고, 빈 로드맵의 남은 학기는 빈 조각이다', (id) => {
    const { s, r } = start(id, true);
    const { puzzle, tray } = look(s, r);
    expect(states(puzzle).slice(0, s.completedTerms).every((x) => x === 'past')).toBe(true);
    // 넣을 과목이 있는 학기는 모두 빈 조각
    for (const t of tray!.terms) expect(puzzle.pieces[t.term - 1]).toMatchObject({ term: t.term, state: 'todo', open: true });
    expect(puzzle.next).toBe(tray!.terms[0].term);
    expect(puzzle.done).toBe(states(puzzle).filter((x) => x !== 'todo').length);
    expect(puzzle.text).toBe(`${puzzle.total}조각 중 ${puzzle.done}조각 맞췄어요`);
  });

  it('고르지 않은 칸이 남은 학기는 맞춘 조각이 아니고, 칸을 고르면 맞춘 조각이 된다', () => {
    const { s, r } = start('lee', false);
    const { check, puzzle } = look(s, r);
    const piece = puzzle.pieces.find((p) => p.slots.length > 0)!;
    expect(piece.state).toBe('todo');
    // 채우면 과목 고르기 창의 맨 위 과목이 들어간다
    const top = buildPick({ student: s, roadmap: r, cur, check }, piece.term, piece.slots[0])!.choices[0];
    const filled = pickSlots({ student: s, roadmap: r, cur }, piece.term);
    expect(filled.terms.find((t) => t.term === piece.term)!.items.some((i) => i.kind === 'course' && i.code === top.code)).toBe(true);
    expect(look(s, filled).puzzle.pieces[piece.term - 1].slots).toEqual([]);
    // 다른 학기는 건드리지 않는다
    expect(filled.terms.filter((t) => t.term !== piece.term)).toEqual(r.terms.filter((t) => t.term !== piece.term));
  });

  it('조각 수는 여덟으로 못 박지 않는다: 9학기까지 짠 로드맵은 아홉 조각', () => {
    const { s, r } = start('kim', false);
    const last = r.terms.at(-1)!;
    const course = last.items.find((i) => i.kind === 'course' || i.kind === 'credits')!;
    const nine: Roadmap = { ...r, terms: [...r.terms.slice(0, -1), { ...last, items: last.items.filter((i) => i !== course) }, { term: 9, items: [course] }] };
    const { puzzle } = look(s, nine);
    expect(puzzle.total).toBe(9);
    expect(puzzle.pieces[8].short).toBe('5-1');
    expect(puzzle.text).toContain('9조각');
  });

  it('다음 학기 맞추기: 보고 있는 학기 뒤에서 먼저 찾고, 없으면 앞에 남은 학기로 간다', () => {
    const { s, r } = start('lee', true);
    const { puzzle } = look(s, r);
    const open = puzzle.pieces.filter((p) => p.open).map((p) => p.term);
    expect(nextPiece(puzzle, open[0])).toBe(open[1]);
    expect(nextPiece(puzzle, open.at(-1)!)).toBe(open[0]);
  });
});

describe('완성까지', () => {
  const run = (id: (typeof STUDENT_ORDER)[number], blank: boolean) => {
    const { s, r: first } = start(id, blank);
    let r = first;
    let now = look(s, r);
    for (let i = 0; i < 20 && now.puzzle.next !== null; i++) {
      const term = now.puzzle.next;
      const next = look(s, fillTerm(s, r, term));
      expect(next.puzzle.pieces[term - 1].open, `${id} ${term}학기를 채우면 그 조각이 맞는다`).toBe(false);
      expect(next.puzzle.done).toBeGreaterThan(now.puzzle.done);
      // 조각이 남아 있으면 완성이라고 하지 않는다
      if (next.puzzle.next !== null) expect(next.finish.complete).toBe(false);
      r = fillTerm(s, r, term);
      now = next;
    }
    return { s, r, now };
  };

  it.each(STUDENT_ORDER.flatMap((id) => [[id, true] as const, [id, false] as const]))('%s(빈 로드맵 %s): 학기마다 채우면 끝까지 간다', (id, blank) => {
    const { s, r, now } = run(id, blank);
    expect(now.puzzle.done).toBe(now.puzzle.total);
    // 비교과가 모자라면 고칠 점 하나로 말하고, 채우면 완성
    if (!now.finish.complete) expect(now.finish.issue).not.toBeNull();
    const full = autoPlanActivities(r, s, cur, 'fill');
    const end = look(s, full);
    expect(end.finish).toMatchObject({ complete: true, issue: null });
    expect(end.check.complete).toBe(true);
    // 홈도 같은 답
    expect(roadmapComplete({ student: s, roadmap: full, cur, check: end.check })).toBe(true);
  });

  it('조각을 다 맞췄어도 졸업요건이 모자라면 완성이라고 하지 않고 고칠 점을 하나 낸다', () => {
    const { r, s } = run('lee', true);
    const noPoints: Roadmap = { ...r, terms: r.terms.map((t) => ({ ...t, items: t.items.filter((i) => i.kind !== 'activity') })) };
    const { check, puzzle, finish } = look(s, noPoints);
    expect(check.complete).toBe(false);
    expect(puzzle.done).toBe(puzzle.total);
    expect(finish.complete).toBe(false);
    expect(finish.issue?.action).toBeTruthy();
    expect(roadmapComplete({ student: s, roadmap: noPoints, cur, check })).toBe(false);
  });
});

describe('칸을 채워도 졸업이 나빠지지 않는다', () => {
  // 목표 직무의 낱말이 든 교양이 맨 위에 오면, 그대로 넣었을 때 선택필수교양 한 영역이 비어 9학기로 늦어지던 조합들
  const CASES: [string, string, string][] = [
    ['track-sclscn-5269', 'track-engineering-4994', 'consult'],
    ['track-biz-econ', 'track-econ-fin', 'data'],
    ['track-bigdata', 'track-sclscn-5269', 'museum'],
    ['track-engineering-4889', 'track-design-5105', 'fin-data'],
    // 한 학기에 1학점 칸과 3학점 칸이 함께 있어, 작은 칸을 3학점 과목으로 먼저 채우면 옆 영역이 비던 조합(D-079)
    ['track-design-5140', 'track-sclscn-5262', 'museum'],
  ];
  it.each(CASES)('%s + %s, 목표 %s: 칸을 모두 골라도 여덟 학기에 졸업한다', (a, b, jobId) => {
    const s = freshPairStudent(a, b, 2026, () => undefined);
    const blank = blankRoadmap(s, buildInitialRoadmap('me', s));
    const goalCodes = new Set(goalCourseCodes(s, blank, cur, jobId));
    const words = jobById(jobId)!.keywords;
    const pick = { goalCodes, goalWord: (name: string) => wordHits(jobId, name, words).length > 0 };
    let r = addRest(blank, buildTray({ student: s, roadmap: blank, cur, goalCodes }).terms.flatMap((t) => t.items.map((x) => x.rest)));
    expect(checkRoadmap(s, r, cur).graduationTerm).toBe(8);
    for (let term = 1; term <= 8; term++) r = pickSlots({ student: s, roadmap: r, cur }, term, pick);
    const after = checkRoadmap(s, r, cur);
    expect(after.graduationTerm).toBe(8);
    expect(after.shortfall).toMatchObject({ credits: 0, units: [], liberal: 0, liberalAreas: 0 });
  });
});

describe('더 넣을 학점과 맞춘 까닭(D-087)', () => {
  const needsOf = (student: Student, roadmap: Roadmap) => {
    const { check } = look(student, roadmap);
    return buildNeedLeft(needBars(student, roadmap, cur, check, {}));
  };
  it('빈 로드맵의 1학년: 트랙마다 기초 3 · 필수 15 · 선택 21, 필수 과목을 넣으면 그 트랙의 필수만 준다', () => {
    const s = freshPairStudent('track-biz-econ', 'track-econ-fin', 2026, () => undefined);
    const r = blankRoadmap(s, buildInitialRoadmap('me', s));
    const shorts = (x: Roadmap) => needsOf(s, x).filter((n) => n.items.length === 3).map((n) => n.items.map((i) => i.short));
    expect(shorts(r)).toEqual([[3, 15, 21], [3, 15, 21]]);
    const row = buildRemaining(s, r, cur, checkRoadmap(s, r, cur))[0].groups.find((g) => g.category === '전공필수')!.rows[0];
    const one = placeRemaining(r, row, row.offered.includes(1) ? 1 : 2, cur);
    expect(shorts(one)).toEqual([[3, 12, 21], [3, 15, 21]]);
  });
  it.each(STUDENT_ORDER)('%s: 전공의 모자란 학점은 졸업요건 점검의 값과 같다', (id) => {
    const { s, r } = start(id, true);
    const left = remainingMajors(s, r, cur, checkRoadmap(s, r, cur));
    const needs = needsOf(s, r);
    for (const u of left) for (const g of u.groups) expect(needs.find((n) => n.id === u.area)!.items.find((i) => i.id === g.category)?.short ?? 0).toBe(g.short);
  });
  it('맞춘 학기에 더 넣을 수 있는 학점은 그 학기의 한도에서 뺀 값이다', () => {
    expect(termRoom({ terms: [{ term: 7, credits: 12, creditCap: 18 }] } as never, 7)).toBe('지금 12학점 · 6학점 더 넣을 수 있어요');
    expect(termRoom({ terms: [{ term: 7, credits: 18, creditCap: 18 }] } as never, 7)).toBe('지금 18학점 · 이 학기 한도를 다 채웠어요');
  });
});

describe('1학년의 4년 추천(D-088)', () => {
  const guideOf = (s: Student, r: Roadmap) => {
    const { check, tray } = look(s, r);
    const panel = buildCheckPanel({ student: s, roadmap: r, cur });
    const places = itemPlaces(s, panel.roadmap, cur, panel.moved, panel.hues);
    const terms = buildBoard({ student: s, roadmap: tray ? withTerms(r, tray.terms.map((t) => t.term)) : r, cur, check, places }).flatMap((y) => y.terms);
    return { tray, guide: buildGuide(s, terms, tray) };
  };
  it('여덟 학기의 추천이 모두 있고, 하나 넣으면 그 자리에 넣음으로 남는다', () => {
    const s = freshPairStudent('track-biz-econ', 'track-econ-fin', 2026, () => undefined);
    const r = blankRoadmap(s, buildInitialRoadmap('me', s));
    const { guide, tray } = guideOf(s, r);
    expect(guide!.map((g) => g.term)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(guide!.reduce((n, g) => n + g.items.length, 0)).toBe(tray!.count);
    const third = guide![2];
    const after = guideOf(s, placeRest(r, third.items[0].item.rest, 3)).guide!;
    expect(after[2].put.map((x) => x.name)).toEqual([third.items[0].item.name]);
    expect(after[2].items.map((i) => i.item.key)).not.toContain(third.items[0].item.key);
    expect(after[2].count).toMatch(/^\d+개 중 1개 넣음$/);
  });
  it('시작하면 필수 교양만 들어 있고, 선필교 칸 → 전공 → 일반선택 순서로 남는다', () => {
    const s = freshPairStudent('track-biz-econ', 'track-econ-fin', 2026, () => undefined);
    const r = startRoadmap(s, buildInitialRoadmap('me', s));
    const required = selectBundle(cur, s).common.liberalRules!.required;
    const codes = r.terms.flatMap((t) => t.items.map((i) => (i.kind === 'course' ? i.code : i.kind)));
    // 필수 교양 묶음마다 한 과목씩, 그 밖에는 없다
    expect(codes.length).toBe(required.length);
    for (const g of required) expect(codes.filter((c) => g.oneOf.includes(c)).length).toBe(1);
    const { guide } = guideOf(s, r);
    expect(guide!.flatMap((g) => g.put).every((p) => p.pinned)).toBe(true);
    const notes = guide!.flatMap((g) => g.items.map((i) => i.note));
    expect(notes).toContain('선필교 · 듣고 싶은 과목 고르기');
    expect(notes).toContain('전공기초');
    for (const g of guide!) {
      const order = g.items.map((i) => (i.item.need === 'liberal' ? 0 : i.item.need === 'free' ? 2 : 1));
      expect(order).toEqual([...order].sort());
    }
    // 재학생은 전처럼 비어 있다
    const song = STUDENTS.song;
    const full = buildInitialRoadmap('song', song);
    expect(startRoadmap(song, full)).toEqual(blankRoadmap(song, full));
  });
  it('2학년부터는 나오지 않는다', () => {
    expect(buildGuide({ completedTerms: 2 }, [], { terms: [], credits: 0, count: 0 })).toBeNull();
    expect(buildGuide({ completedTerms: 0 }, [], null)).toBeNull();
  });
});
