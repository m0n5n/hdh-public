// 교양 빙고판: 학번별 판 모양, 학기에 따라 영역이 바뀐 과목, 빙고 판정이 교양 세부 요건(liberalDetailOf)과 늘 같은지, 채우는 과목 찾기.
import { describe, expect, it } from 'vitest';
import { assess, bingoSize, liberalBingo, liberalDetailOf, type LiberalDetail } from '../src/lib/engine';
import { loadCourseStyles } from '../src/lib/curriculum/style-data';
import { bingoPicks, buildBingoViewModel, shortTitle } from '../src/features/bingo/viewModel';
import { choi, cur, han, kim, lee, park, roadmapFor, withStudent } from './fixtures';

const rulesOf = (year: number) => cur.commons.find((c) => c.years.from <= year && (c.years.to === undefined || year <= c.years.to))!.liberalRules!;
const detailFor = (year: number, affiliation = '사회과학부', records: { code: string; term: string }[] = [], englishExempt = false): LiberalDetail =>
  liberalDetailOf(cur, rulesOf(year), { affiliation, admissionYear: year }, { records, extraByArea: new Map(), liberalEarned: 0, englishExempt });
const kinds = (year: number, affiliation?: string) => {
  const board = liberalBingo(detailFor(year, affiliation), null, rulesOf(year));
  return { size: board.size, kinds: board.cells.map((c) => c.kind), lines: board.lines.map((l) => [l.id, l.cells.length]) };
};

describe('학번별 판 모양(칸 하나 = 요건 하나, 가짜 요건 없음)', () => {
  it('판 크기는 칸을 다 담는 가장 작은 정사각형(3×3~5×5)', () => {
    expect([1, 9, 10, 16, 17, 25].map(bingoSize)).toEqual([3, 3, 4, 4, 5, 5]);
    expect(() => bingoSize(26)).toThrow();
  });
  it('16학번: 교양필수 6묶음 + 자율선택 = 7칸 → 3×3(남는 2칸은 비움)', () => {
    const k = kinds(2016);
    expect(k.size).toBe(3);
    expect(k.kinds).toEqual(['required', 'required', 'required', 'required', 'required', 'required', 'free', 'blank', 'blank']);
    expect(k.lines).toEqual([
      ['required', 6],
      ['free', 1],
    ]);
  });
  it('17~18학번: 교양필수 8묶음 + 자율선택 = 9칸 → 3×3', () => {
    const k = kinds(2018);
    expect(k.size).toBe(3);
    expect(k.kinds.filter((x) => x === 'required')).toHaveLength(8);
    expect(k.kinds).not.toContain('blank');
  });
  it('19~23학번: 교양필수 4묶음 + 영역 5칸(5개 가운데 3개) + 자율선택(범위로만 안내라 판정하지 않는 칸) → 4×4', () => {
    const board = liberalBingo(detailFor(2021), null, rulesOf(2021));
    expect(board.size).toBe(4);
    expect(board.cells.filter((c) => c.kind === 'required')).toHaveLength(4);
    expect(board.cells.filter((c) => c.kind === 'area').map((c) => c.label)).toEqual(['인문학', '사회과학', '자연과학 및 정보기술', '예술과 체육', '융합교양']);
    expect(board.cells.find((c) => c.kind === 'free')).toMatchObject({ line: null, state: 'info' });
    expect(board.cells.some((c) => c.kind === 'area-credits')).toBe(false);
    expect(board.lines.map((l) => [l.id, l.needAreas])).toEqual([
      ['required', null],
      ['areas', 3],
    ]);
  });
  it('24학번 이후: 교양필수 5 + 영역 5 + 영역 합계 15학점 + 자율선택 + 영어 우수자 면제 = 13칸 → 4×4', () => {
    const k = kinds(2024);
    expect(k.size).toBe(4);
    expect(k.kinds.filter((x) => x !== 'blank')).toEqual([...Array(5).fill('required'), ...Array(5).fill('area'), 'area-credits', 'free', 'english-exemption']);
    expect(k.lines).toEqual([
      ['required', 5],
      ['areas', 6],
      ['free', 1],
    ]);
  });
  it('상상력인재학부(25학번)·글로벌인재학부: E에서 넣은 소속 예외를 칸으로 알린다', () => {
    const imagine = liberalBingo(detailFor(2025, '상상력인재학부'), null, rulesOf(2025));
    expect(imagine.cells.find((c) => c.kind === 'variant')?.label).toBe('상상력인재학부(2025학번부터)');
    expect(imagine.cells.find((c) => c.label === '한성 이마기난스')!.options).toEqual(['GEN0988', 'GEN1041']);
    const global = liberalBingo(detailFor(2025, '글로벌인재학부'), null, rulesOf(2025));
    expect(global.cells.some((c) => c.kind === 'variant')).toBe(true);
    expect(global.size).toBeGreaterThanOrEqual(3);
  });
  it('영어 우수자 면제를 받으면 영어 두 칸은 면제로 채우고 규칙 칸은 이수함', () => {
    const board = liberalBingo(detailFor(2024, '사회과학부', [], true), null, rulesOf(2024));
    expect(board.cells.filter((c) => c.exempt).map((c) => c.state)).toEqual(['done', 'done']);
    expect(board.cells.find((c) => c.kind === 'english-exemption')!.state).toBe('done');
  });
});

describe('학기에 따라 영역이 바뀐 과목', () => {
  it('미술의 이해와 감상(GEN0386): 2023-1에 들으면 인문학 칸, 2024-1에 들으면 예술과 체육 칸을 채운다', () => {
    const at = (term: string) => liberalBingo(detailFor(2021, '사회과학부', [{ code: 'GEN0386', term }]), null, rulesOf(2021)).cells.filter((c) => c.state === 'done').map((c) => c.label);
    expect(at('2023-1')).toEqual(['인문학']);
    expect(at('2024-1')).toEqual(['예술과 체육']);
  });
});

describe('빙고 판정 = 교양 세부 요건 판정', () => {
  const students = [kim, park, lee, han, choi];
  it('가상 학생 다섯 명: 판이 다 찼는지와 칸마다의 이수 여부가 liberalDetailOf 결과와 같다', () => {
    for (const s of students) {
      const d = assess(s, cur).report.liberalDetail!;
      const board = liberalBingo(d, null, rulesOf(s.admissionYear));
      expect(board.complete).toBe(d.done);
      d.required.forEach((g, i) => expect(board.cells.find((c) => c.id === `required:${i}`)!.state === 'done').toBe(g.done));
      d.distribution?.areas.forEach((a) => expect(board.cells.find((c) => c.id === `area:${a.name}`)!.state === 'done').toBe(a.done));
      expect(board.lines.find((l) => l.id === 'required')!.done).toBe(d.required.every((g) => g.done));
      if (d.distribution) expect(board.lines.find((l) => l.id === 'areas')!.done).toBe(d.distribution.needAreas === 0 && d.distribution.needCredits === 0);
    }
  });
  it('기록을 하나씩 빼도 늘 같다(판정을 새로 하지 않는다)', () => {
    for (const s of [kim, han, choi]) {
      for (let i = 0; i < s.records.length; i++) {
        const t = withStudent(s, { records: s.records.filter((_, j) => j !== i) });
        const d = assess(t, cur).report.liberalDetail!;
        expect(liberalBingo(d, null, rulesOf(t.admissionYear)).complete).toBe(d.done);
      }
    }
  });
  it('19~23학번: 5개 영역 가운데 3개만 채워도 영역 줄은 빙고', () => {
    const recs = ['GEN0386', 'GEN0702'].map((code) => ({ code, term: '2020-1' }));
    const d = detailFor(2021, '사회과학부', recs);
    const board = liberalBingo(d, null, rulesOf(2021));
    expect(board.lines.find((l) => l.id === 'areas')!.done).toBe(d.distribution!.needAreas === 0);
  });
});

describe('화면 값(빙고판·채우는 과목)', () => {
  const styles = loadCourseStyles();
  it('계획한 과목은 옅은 칸(planned)이고, 판의 칸 수는 size×size', () => {
    const vm = buildBingoViewModel({ student: lee, roadmap: roadmapFor(lee), cur })!;
    expect(vm.cells).toHaveLength(vm.size * vm.size);
    expect(vm.basis).toBe('24학번 이후 교양 규칙으로 만든 판이에요. 학번마다 판이 달라요');
    const empty = vm.board.cells.find((c) => c.kind === 'required' && c.state === 'empty')!;
    const code = empty.options.find((c) => cur.catalog.has(c) && !cur.catalog.get(c)!.retired)!;
    const planned = buildBingoViewModel({ student: lee, roadmap: roadmapFor(lee, [{ term: lee.completedTerms + 2, items: [{ kind: 'course', code, area: 'liberal', status: 'planned' }] }]), cur })!;
    expect(planned.board.cells.find((c) => c.id === empty.id)!.state).toBe('planned');
    expect(planned.cells.find((c) => c.id === empty.id)!.stateText).toBe('계획함');
  });
  it('빈칸을 누르면 그 칸을 채우는 과목: 다음 학기 개설 여부, 그 학기의 영역, 학점, 수업 스타일 칩, 로드맵에 넣기', () => {
    const vm = buildBingoViewModel({ student: lee, roadmap: roadmapFor(lee), cur })!;
    const area = vm.board.cells.find((c) => c.kind === 'area' && c.state === 'empty')!;
    const p = bingoPicks(area.id, vm, { student: lee, roadmap: roadmapFor(lee), cur, styles });
    expect(p.title).toBe(`"${area.label}" 칸을 채우는 과목`);
    expect(p.picks.length).toBeGreaterThan(0);
    expect(p.picks.length).toBeLessThanOrEqual(8);
    const first = p.picks[0];
    expect(first.offered).toMatch(/^\d{4}-[12](에는 안 열려요| 열려요)/);
    expect(first.chips.length).toBeGreaterThan(0);
    expect(first.credits).toBeGreaterThan(0);
    // 다음 학기에 열리는 과목이 먼저
    const flags = p.picks.map((x) => x.offeredNext);
    expect(flags).toEqual([...flags].sort((a, b) => Number(b) - Number(a)));
    // 영역 칸의 과목은 그 학기에 들으면 그 영역(아니면 안내)
    for (const x of p.picks) expect(x.areaWarn === null).toBe(x.areaText === `${x.areaText!.slice(0, 6)}에 들으면 ${area.label} 영역`);
  });
  it('이수한 칸은 누를 수 없고, 한 과목은 한 칸만 채운다는 안내가 있다', () => {
    const vm = buildBingoViewModel({ student: kim, roadmap: roadmapFor(kim), cur })!;
    expect(vm.cells.filter((c) => c.state === 'done').every((c) => !c.pickable)).toBe(true);
    expect(vm.oneCourse).toContain('한 과목은 한 칸만');
    expect(vm.complete).toBe(assess(kim, cur).report.liberalDetail!.done);
  });
});

describe('휴대폰 칸의 짧은 이름(D-012)', () => {
  it('영어커뮤니케이션 묶음은 "영어 …", "및"은 가운뎃점으로 줄이고 나머지는 그대로', () => {
    expect(shortTitle('영어커뮤니케이션 독해·작문')).toBe('영어 독해·작문');
    expect(shortTitle('영어커뮤니케이션 청취/회화')).toBe('영어 청취/회화');
    expect(shortTitle('자연과학 및 정보기술')).toBe('자연과학·정보기술');
    expect(shortTitle('AI와 SW 기초 또는 코딩')).toBe('AI와 SW 기초·코딩');
    expect(shortTitle('사고와 표현')).toBe('사고와 표현');
  });

  it('빙고판의 모든 칸에 짧은 이름이 있고, 자세한 이름(title)은 바뀌지 않는다', () => {
    const vm = buildBingoViewModel({ student: kim, roadmap: roadmapFor(kim), cur })!;
    for (const c of vm.cells) {
      expect(c.short).toBe(shortTitle(c.title));
      expect(c.short.length).toBeLessThanOrEqual(c.title.length);
    }
    expect(vm.cells.some((c) => c.title.startsWith('영어커뮤니케이션') && c.short.startsWith('영어 '))).toBe(true);
  });
});
