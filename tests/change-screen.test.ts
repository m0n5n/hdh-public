// 트랙 바꾸면? 첫 화면 네 덩어리(AN-4): 결과 셋 · 전후 그림 · 확인할 것. 숫자는 점검(checkChangeWith)과 졸업 가능 여부(graduationOutlook)가 센 그대로다.
import { describe, expect, it } from 'vitest';
import { buildChangeLine } from '../src/features/change/line';
import { buildChangeChecks, buildChangeImpact, buildChangeViewModel, seasonFigure } from '../src/features/change/viewModel';
import { changeRoadmap, checkChangeWith, graduationOutlook, type ChangeRequest } from '../src/lib/change';
import { checkRoadmap, inProgressOf } from '../src/lib/roadmap';
import { buildInitialRoadmap, JOB_OF } from '../src/features/demo/data';
import { cur, song } from './fixtures';

const security = [...cur.units.values()].find((u) => u.name === '융합보안학과')!;
const request: ChangeRequest = { type: 'slot', role: 'secondary', unit: security.id };
const before = buildInitialRoadmap('song', song);
const check = checkChangeWith(song, before, request, cur);
const made = changeRoadmap(song, before, request, cur)!;

describe('송바름: 제2트랙을 융합보안학과로', () => {
  it('결과 셋: 51 → 42학점, 졸업 시기 그대로, 계절학기 6학점이면 2028년 2월', () => {
    const impact = JSON.stringify(buildChangeImpact(check, song));
    expect(impact).toContain('51');
    expect(impact).toContain('42');
    const after = graduationOutlook(song, cur, { inProgress: inProgressOf(song, before), request });
    expect(seasonFigure(after, check, song)).toEqual({ label: '계절학기 6학점을 더하면', value: '2028년 2월' });
  });

  it('전후 그림: 제1트랙은 그대로, 다음 학기(4-1)부터 새 전공. 지난 학기 · 이번 학기 과목은 지금 로드맵 그대로', () => {
    const line = buildChangeLine({ student: song, before, after: made.roadmap, request, graduationTerm: check.graduation!.after, cur })!;
    expect(line.keep).toEqual({ name: '금융·데이터분석트랙', role: 'primary' });
    expect([line.from.replace(/\s/g, ''), line.to]).toEqual(['기업ㆍ경제분석트랙', '융합보안학과']);
    expect(line.startsAt).toBe(6);
    expect(line.stops.map((s) => s.label)).toEqual(['1-1', '1-2', '2-1', '2-2', '3-1', '3-2', '4-1', '4-2', '추가']);
    expect(line.stops.filter((s) => s.now).map((s) => s.label)).toEqual(['3-2']);
    const names = (term: number, area: string, r: typeof before) => (r.terms.find((t) => t.term === term)?.items ?? []).flatMap((i) => (i.kind === 'course' && i.area === area ? [cur.catalog.get(i.code)!.name] : []));
    for (const s of line.stops) expect(s.change).toEqual(names(s.term, 'secondary', s.term <= 6 ? before : made.roadmap));
  });

  it('바꾼 로드맵은 원본을 고치지 않고, 만든 로드맵의 자리도 새 전공이다. 같은 입력이면 같은 결과', () => {
    const copy = JSON.stringify(before);
    const again = changeRoadmap(song, before, request, cur)!;
    expect(JSON.stringify(before)).toBe(copy);
    expect(again.roadmap.terms).toEqual(made.roadmap.terms);
    expect(made.roadmap.slots.secondary).toBe(security.id);
    expect(checkRoadmap(song, made.roadmap, cur)).toBeTruthy();
  });

  it('확인할 것은 많아야 세 줄: 이수구분 변경 15학점 → 일반선택 6학점 → 학과 확인', () => {
    const lines = buildChangeChecks(check, buildChangeViewModel(check, cur, '2027-01-11'), '확인 문장');
    expect(lines.map((l) => l.id)).toEqual(['pending', 'converted', 'dept']);
    expect(lines[0].title).toContain(`${check.credits!.pendingCredits}학점`);
    expect(check.credits).toMatchObject({ pendingCredits: 15, convertedCredits: 6 });
    expect(lines[1].title).toContain('6학점');
  });
});

describe('두 선으로 그리지 않는 경우', () => {
  it('부전공 더하기는 자리가 갈라지지 않아 그림이 없다', () => {
    const minor: ChangeRequest = { type: 'slot', role: 'minor', unit: security.id };
    expect(buildChangeLine({ student: song, before, after: before, request: minor, graduationTerm: 9, cur })).toBeNull();
  });
});
