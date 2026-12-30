// 짜는 보드(AM-2): 막대 = 졸업요건 숫자, 숨은 칸 0, 옮길 수 있다고 한 학기는 정말 규칙을 지키고, 못 가는 학기에는 이유가 있고, 고르기가 학점을 지키는지.
import { describe, expect, it } from 'vitest';
import { STUDENTS, STUDENT_ORDER } from '../src/features/demo/state';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { buildBoard, buildMove, buildNext, buildPick, matchName, needBars } from '../src/features/roadmap/board';
import { buildCheckPanel, itemPlaces } from '../src/features/roadmap/checkPanel';
import { buildReviewView, reviewOf } from '../src/features/roadmap/review';
import { buildCreditsBoard } from '../src/features/status/boardViewModel';
import { basisTarget, openSlots, capCredits, checkRoadmap, fillSlot, moveItem, movePlan, type Roadmap } from '../src/lib/roadmap';
import { remainingMajors } from '../src/lib/roadmap/remaining';
import { cur } from './fixtures';

const of = (id: (typeof STUDENT_ORDER)[number]) => {
  const student = STUDENTS[id];
  const roadmap = buildInitialRoadmap(id, student);
  const panel = buildCheckPanel({ student, roadmap, cur, basis: undefined, inSession: null });
  const places = itemPlaces(student, panel.roadmap, cur, panel.moved, panel.hues);
  return { student, roadmap, panel, places, check: panel.check, current: student.completedTerms + 1 };
};
/** 옮기기 때문에 생기면 안 되는 문제 */
const HARD = new Set(['not-offered', 'over-credit-cap', 'prerequisite']);
const hard = (c: ReturnType<typeof checkRoadmap>) => c.problems.filter((p) => HARD.has(p.kind)).length;

describe('남은 학점 막대', () => {
  it('체험 학생 8명: 필요한 학점은 졸업요건 "로드맵대로"의 숫자와 같고, 막대 길이는 100을 넘지 않는다', () => {
    for (const id of STUDENT_ORDER) {
      const { student, panel, check } = of(id);
      const bars = needBars(student, panel.roadmap, cur, check, panel.hues);
      const board = buildCreditsBoard(student, panel.roadmap, cur, 'plan');
      // 정한 학점 + 골라야 할 학점 / 필요 = 졸업요건의 학점 / 필요
      const got = bars.map((b) => `${b.fixed + b.open}/${b.required}`);
      const want = [
        ...board.cards.map((c) => `${c.shownEarned}/${c.required}`),
        ...(['liberal', 'free'] as const).flatMap((k) => {
          const [e, r] = (board.summary.find((x) => x.id === k)?.text ?? '0/0').match(/\d+/g)!.map(Number);
          return e > 0 || r > 0 ? [`${e}/${r}`] : [];
        }),
      ];
      expect(got, id).toEqual(want);
      for (const b of bars) expect(b.parts.reduce((a, n) => a + n, 0), `${id} ${b.name}`).toBeLessThanOrEqual(100.2);
    }
  });
});

describe('전공마다 남은 필수 · 선택(D-069)', () => {
  it('8명: 적힌 학점의 합은 필요한 학점에서 정한 학점을 뺀 것보다 적지 않고, 남은 것이 없으면 적지 않는다', () => {
    for (const id of STUDENT_ORDER) {
      const { student, panel, check } = of(id);
      for (const x of needBars(student, panel.roadmap, cur, check, panel.hues)) {
        const left = x.required - x.fixed;
        if (!x.split) {
          if (x.id === 'primary' || x.id === 'secondary') expect(left, `${id} ${x.name}`).toBeLessThanOrEqual(0);
          continue;
        }
        const sum = [...x.note.matchAll(/(?:기초|필수|선택) (\d+)(?:\((\d+) 넣음\))?/g)].reduce((n, m) => n + Number(m[1]) - Number(m[2] ?? 0), 0);
        expect(sum, `${id} ${x.name} ${x.note}`).toBeGreaterThanOrEqual(Math.max(1, left));
        expect(x.aria).toContain(x.note);
      }
    }
    // 과목을 모두 비우면 필수와 선택이 따로 나온다
    const { student, panel } = of('lee');
    const empty = { ...panel.roadmap, terms: panel.roadmap.terms.map((t) => ({ ...t, items: [] })) };
    const first = needBars(student, empty, cur, checkRoadmap(student, empty, cur), panel.hues)[0];
    expect(first.note).toMatch(/^남은 학점: (기초 \d+ · )?필수 [1-9]\d* · 선택 [1-9]\d*$/);
    expect([...first.note.matchAll(/ (\d+)/g)].reduce((n, m) => n + Number(m[1]), 0)).toBe(first.required - first.fixed);
    // 필수 과목 하나를 넣어도 듣기 전이면 남은 학점은 그대로이고 "넣음"만 붙는다(문선 2026-12-30)
    const unit = remainingMajors(student, empty, cur, checkRoadmap(student, empty, cur))[0];
    const pick = unit.groups.find((g) => g.category === '전공필수')!.courses.find((c) => !c.closed)!;
    const one = { ...empty, terms: empty.terms.map((t) => (t.term === 5 ? { ...t, items: [{ kind: 'course' as const, code: pick.code, area: 'primary' as const, status: 'planned' as const }] } : t)) };
    const after = needBars(student, one, cur, checkRoadmap(student, one, cur), panel.hues)[0].note;
    expect(after).toBe(first.note.replace(`필수 ${unit.left.전공필수}`, `필수 ${unit.left.전공필수}(${pick.credits} 넣음)`));
  });
});

describe('보드', () => {
  it('8명 모두: 로드맵의 모든 항목이 칸이나 비교과 줄에 꼭 한 번 나온다(숨은 과목 0)', () => {
    for (const id of STUDENT_ORDER) {
      const { student, panel, places, check } = of(id);
      const terms = buildBoard({ student, roadmap: panel.roadmap, cur, check, places }).flatMap((y) => y.terms);
      for (const t of panel.roadmap.terms) {
        const shown = terms.find((x) => x.term === t.term)!;
        const seen = [...shown.cells.map((c) => c.index), ...(shown.etc?.items.map((i) => i.index) ?? [])].sort((a, b) => a - b);
        expect(seen, `${id} ${t.term}학기`).toEqual(t.items.map((_, i) => i));
      }
    }
  });
});

describe('옮기기', () => {
  it('8명의 모든 남은 칸: 갈 수 있다고 한 학기로 옮기면 열리는 학기 · 한도 · 먼저 들을 과목 문제가 늘지 않고, 칸은 사라지지 않는다', () => {
    let moves = 0;
    for (const id of STUDENT_ORDER) {
      const { student, roadmap, current } = of(id);
      const check = checkRoadmap(student, roadmap, cur);
      const count = roadmap.terms.reduce((n, t) => n + t.items.length, 0);
      for (const t of roadmap.terms.filter((x) => x.term >= current))
        t.items.forEach((_, index) => {
          for (const o of movePlan({ student, roadmap, cur, check }, t.term, index).options) {
            if (o.state !== 'ok' && o.state !== 'swap') continue;
            const next = moveItem(roadmap, t.term, index, o.term, o.state === 'swap' ? o.index : null);
            expect(next.terms.reduce((n, x) => n + x.items.length, 0)).toBe(count);
            expect(hard(checkRoadmap(student, next, cur)), `${id} ${t.term}:${index} → ${o.term}`).toBeLessThanOrEqual(hard(check));
            moves++;
          }
        });
    }
    expect(moves).toBeGreaterThan(50);
  });

  it('갈 수 없는 학기에는 이유가 있고, 아무 데도 갈 수 없으면 까닭과 할 일을 말한다', () => {
    for (const id of STUDENT_ORDER) {
      const { student, roadmap, check, current } = of(id);
      for (const t of roadmap.terms.filter((x) => x.term >= current))
        t.items.forEach((_, index) => {
          const v = buildMove({ student, roadmap, cur, check }, t.term, index);
          for (const c of v.choices) expect(c.note, `${id} ${t.term}:${index} → ${c.term}`).not.toBe('');
          const none = v.choices.every((c) => c.state === 'same' || c.state === 'no');
          expect(!!v.stuck, `${id} ${t.term}:${index}`).toBe(none);
        });
    }
  });

  it('같은 입력에는 같은 답이고, 입력 로드맵을 바꾸지 않는다', () => {
    const { student, roadmap, check, current } = of('lee');
    const before = JSON.stringify(roadmap);
    const a = movePlan({ student, roadmap, cur, check }, current + 1, 0);
    moveItem(roadmap, current + 1, 0, current + 3);
    expect(movePlan({ student, roadmap, cur, check }, current + 1, 0)).toEqual(a);
    expect(JSON.stringify(roadmap)).toBe(before);
  });
});

describe('고칠 점', () => {
  it('이새로이의 "첫 칸 고르기"는 수강신청이 끝난 이번 학기가 아니라 다음 학기부터의 빈칸을 연다(진단이 센 12칸과 같은 범위)', () => {
    const { student, roadmap, check, current } = of('lee');
    const review = reviewOf({ student, roadmap, cur, check, path: null, links: null });
    const next = buildNext({ roadmap, cur, check, review, view: buildReviewView(review, cur, null), notices: [], current });
    const run = next.issues.find((i) => i.id === 'open')!.action!.run;
    expect(run.kind).toBe('open-item');
    if (run.kind === 'open-item') {
      expect(run.term).toBeGreaterThan(current);
      expect(roadmap.terms.find((t) => t.term === run.term)!.items[run.index].kind).toBe('credits');
    }
  });
});

describe('빈칸 고르기', () => {
  it('이새로이의 빈칸마다 고른 과목을 넣으면 그 학기 학점이 한도를 넘지 않고, 과목이 들어간다', () => {
    const { student, roadmap, check, current } = of('lee');
    let picked = 0;
    for (const t of roadmap.terms.filter((x) => x.term >= current))
      t.items.forEach((item, index) => {
        if (item.kind !== 'credits') return;
        const view = buildPick({ student, roadmap, cur, check }, t.term, index);
        for (const c of view!.choices.slice(0, 3)) {
          const next = fillSlot(roadmap, t.term, index, c.code, cur).terms.find((x) => x.term === t.term)!;
          expect(next.items.some((i) => i.kind === 'course' && i.code === c.code)).toBe(true);
          const cap = check.terms.find((x) => x.term === t.term)?.creditCap ?? 18;
          expect(next.items.reduce((n, i) => n + capCredits(i, cur), 0), `${t.term}학기 ${c.name}`).toBeLessThanOrEqual(cap);
          picked++;
        }
      });
    expect(picked).toBeGreaterThan(10);
  });
});

describe('바꾼 트랙으로 자동 배치를 받은 뒤', () => {
  it('보드의 막대는 로드맵의 조합으로 센다(원래 트랙으로 되돌려 세지 않는다. 홈 · 졸업요건과 같은 조합)', () => {
    const { student, roadmap } = of('choi');
    const next: Roadmap = { ...roadmap, slots: { ...roadmap.slots, secondary: 'track-bigdata' } };
    expect(basisTarget(student, next, cur)?.from ?? 'track-bigdata').toBe('track-bigdata');
  });
});

describe('과목 고르기 목록(AM-3)', () => {
  it('체험 학생 8명의 못 고른 칸: 졸업에 꼭 필요한 것 → 목표 직무와 맞는 것 → 나머지, 줄마다 이수구분 · 학점 · 이유', () => {
    let seen = 0;
    for (const id of STUDENT_ORDER) {
      const { student, panel, check, current } = of(id);
      for (const slot of openSlots(current, panel.roadmap)) {
        const t = panel.roadmap.terms.find((x) => x.term === slot.term)!;
        const index = t.items.findIndex((i) => i.kind === 'credits' && !i.practicum);
        const base = { student, roadmap: panel.roadmap, cur, check };
        const plain = buildPick(base as Parameters<typeof buildPick>[0], slot.term, index);
        if (!plain || plain.choices.length < 3) continue;
        // 맨 끝 과목을 목표 과목이라고 하면 꼭 필요한 과목 바로 뒤로 올라온다
        const goal = plain.choices.at(-1)!.code;
        const view = buildPick({ ...base, goalCodes: new Set([goal]) } as Parameters<typeof buildPick>[0], slot.term, index)!;
        const rank = (r: string) => (r === '졸업에 꼭 필요해요' ? 0 : r === '목표 직무와 맞아요' ? 1 : 2);
        const ranks = view.choices.map((c) => rank(c.reason));
        expect(ranks, `${id} ${slot.term}`).toEqual([...ranks].sort((a, b) => a - b));
        expect(view.choices.length).toBe(plain.choices.length);
        for (const c of view.choices) {
          expect(c.reason).not.toBe('');
          expect(c.line).toMatch(/^.+ · \d학점 · .+$/);
        }
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(10);
  });
  it('이름으로 찾기는 띄어쓰기와 대소문자를 보지 않는다', () => {
    const list = [{ name: 'IT와 사회' }, { name: '사랑과 가족' }];
    expect(matchName(list, 'it 와사').map((x) => x.name)).toEqual(['IT와 사회']);
    expect(matchName(list, ' ')).toEqual(list);
  });
});
