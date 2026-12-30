// "졸업까지 할 일" 화면 값(AL-3): 계산(lib/roadmap/gaps.ts)이 준 종류와 값 → 줄 제목 · 까닭 한 줄 · 버튼. 상대 경로만 쓴다(테스트가 바로 가져온다).
import { classHoursOf } from '../../lib/curriculum/class-hours';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { calendarLabel, calendarOf, graduationCalendar, withCombination, type GapEffect, type GapPick, type RequirementGap, type Roadmap } from '../../lib/roadmap';
import { courseRows } from '../../content/courseRows';
import { ko } from '../../content/ko';

const g = ko.gaps;

export interface GapPickView {
  pick: GapPick;
  name: string;
  button: string;
  /** 넣은 뒤 한 줄 */
  done: string;
  /** 묶음: 선택필수교양 영역 또는 이수구분. 없으면 null */
  group: string | null;
  /** "3학점 · 대면 1.5시간 · 온라인 1.5시간" */
  line: string;
}
/** 과목 고르기의 묶음(영역 · 이수구분) */
export interface GapPickGroup {
  name: string;
  picks: GapPickView[];
}

/** 선택필수교양 영역 차례(학교 안내 순서). 그 밖은 뒤에 */
const AREA_ORDER = ['인문학', '사회과학', '자연과학 및 정보기술', '예술과 체육', '융합교양'];
/** 펼친 "과목 고르기"를 영역마다 묶는다. 묶음 안의 순서는 그대로 */
export function groupPicks(picks: readonly GapPickView[]): GapPickGroup[] {
  const named = picks.some((p) => p.group !== null);
  const rest = named ? courseRows.picks.other : courseRows.picks.all;
  const by = new Map<string, GapPickView[]>();
  for (const p of picks) by.set(p.group ?? rest, [...(by.get(p.group ?? rest) ?? []), p]);
  const rank = (name: string) => (name === rest ? 99 : AREA_ORDER.includes(name) ? AREA_ORDER.indexOf(name) : 50);
  return [...by].map(([name, list]) => ({ name, picks: list })).sort((a, b) => rank(a.name) - rank(b.name));
}
export interface GapRow {
  id: string;
  urgent: boolean;
  title: string;
  line: string | null;
  button: string;
  kind: RequirementGap['action']['kind'];
  picks: GapPickView[];
  /** 상담 카드에 더할 질문(학교 확인이 필요한 줄) */
  question: string | null;
  /** 학교에 확인할 것이면 물어보기에 적어 둘 질문(AN-5) */
  lookup: string | null;
}

export function buildGapRows(gaps: readonly RequirementGap[], student: Student, roadmap: Roadmap, cur: Curriculum, recruits: number): GapRow[] {
  const s = withCombination(student, roadmap);
  const name = (code: string) => cur.catalog.get(code)?.name ?? code;
  const when = (term: number) => calendarLabel(calendarOf(s, term));
  const pickView = (p: GapPick): GapPickView => {
    const button = p.retake ? g.putRetake(when(p.term)) : g.put(when(p.term));
    return { pick: p, name: name(p.code), button, done: g.done(name(p.code), when(p.term)), group: p.category ?? cur.catalog.get(p.code)?.liberalArea ?? null, line: [courseRows.credits(cur.catalog.get(p.code)?.credits ?? 0), courseRows.hours(classHoursOf(p.code)) ?? courseRows.noHours].filter(Boolean).join(' · ') };
  };
  // 트랙은 아래 카드와 같은 "제1트랙 · 제2트랙"으로 짧게, 학과 · 부전공은 이름으로
  const short = new Map((['primary', 'secondary'] as const).flatMap((role) => {
    const unit = cur.units.get(s.slots[role] ?? '');
    return unit?.kind === 'track' ? [[unit.name, ko.slotLabel.track[role]] as const] : [];
  }));
  const unitText = (n: string) => short.get(n) ?? n;
  const titleOf = (x: RequirementGap): string => {
    switch (x.kind) {
      case 'major':
        return g.major(unitText(x.unitName ?? ''), x.category, x.amount);
      case 'liberal-group':
        return g.liberalGroup(x.unitName ?? '', x.amount);
      case 'liberal-area':
        return g.liberalArea(x.areas, x.amount);
      default:
        return g.title[x.kind](x.amount);
    }
  };
  const why = (x: RequirementGap): string | null => {
    const r = x.reason;
    if (!r) return null;
    switch (r.kind) {
      case 'counted-elsewhere':
        return g.why.elsewhere(name(r.codes[0]), r.codes.length, unitText(r.countedIn));
      case 'free-recorded':
        return g.why.freeRecorded(name(r.codes[0]), r.codes.length);
      case 'converted':
        return g.why.converted(name(r.codes[0]), r.codes.length);
      case 'one-semester':
        return g.why.oneSemester(name(r.code), r.semester);
      case 'areas':
        return g.why.areas(r.names, x.areas);
      case 'point-cap':
        return g.why.pointCap(r.cap, r.terms);
    }
  };
  return gaps.map((x) => {
    const a = x.action;
    const picks = a.kind === 'put' ? [pickView(a.pick)] : a.kind === 'pick' ? a.picks.map(pickView) : [];
    const reason = why(x);
    // 까닭이 과목 이름을 이미 말하면 과목을 다시 적지 않는다
    const named = x.reason?.kind === 'one-semester' && a.kind === 'put' && x.reason.code === a.pick.code;
    const course = a.kind === 'put' && !named ? picks[0].name : a.kind === 'ask' && x.courses.length > 0 ? g.courses(name(x.courses[0]), x.courses.length) : null;
    const planned = a.kind === 'view' && a.terms.length > 0 ? g.planned(a.terms.map(when)) : null;
    const button = a.kind === 'put' ? picks[0].button : a.kind === 'activities' ? (recruits > 0 ? g.recruits(recruits) : g.button.activities) : g.button[a.kind];
    return {
      id: x.id,
      urgent: x.urgency === 'delay',
      title: titleOf(x),
      line: [planned, course, reason].filter(Boolean).join(' · ') || null,
      button,
      kind: a.kind,
      picks,
      lookup: a.kind === 'ask' ? (x.kind === 'exam' ? ko.ask.lookup.exam : x.kind === 'gpa' ? ko.ask.lookup.gpa : ko.ask.lookup.course(titleOf(x))) : null,
      question: a.kind === 'ask' ? (x.kind === 'exam' ? g.ask.exam : x.kind === 'gpa' ? g.ask.gpa : g.ask.course(titleOf(x))) : null,
    };
  });
}

/** 넣은 뒤 달라진 값 한 줄. 달라지지 않았으면 null(달라졌다고 말하지 않는다) */
export function gapEffectText(effect: GapEffect | null, student: Student, roadmap: Roadmap): string | null {
  if (!effect) return null;
  const s = withCombination(student, roadmap);
  const degree = (term: number) => {
    const d = graduationCalendar(s, term).degree;
    return ko.nav.degree(d.year, d.month);
  };
  return [effect.term && g.effectTerm(degree(effect.term.before), degree(effect.term.after)), effect.credits && g.effectCredits(effect.credits.before, effect.credits.after)].filter(Boolean).join(' · ') || null;
}
