'use client';

// 트랙 조합(/explore, AN-3 · D-058): 하고 싶은 일로 트랙을 찾거나 트랙 두 개를 고르면 진로 → 4년 과목 → 함께 들을 때가 한 화면에 나온다.
// 값과 문장은 features/explore/pairs.ts가 만들고 여기서는 그리기만 한다. 고른 조합은 주소(?a=…&b=…)에만 남기고 학생 정보는 넣지 않는다.
import { useSearchParams } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/icons';
import { isReducedMotion } from '@/components/motion';
import { Button, Card, Chip, Collapse, Dot, FIELD, PageTitle, SectionTitle, Select } from '@/components/ui';
import { markGuideSeen } from '@/features/home/guide';
import { interestText } from '@/content/interest';
import { singleMajor } from '@/content/singleMajor';
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import { cur, directory, startRoadmap, todayIso } from '@/features/demo/data';
import { Basis } from '@/features/demo/Basis';
import { awayDraft, bringPair } from '@/features/entry/draft';
import { admissionYears, freshmanYear, yearRuleNote } from '@/features/entry/viewModel';
import {
  buildCareerSearch,
  buildPairView,
  buildPartners,
  canBeSingle,
  countsByRecord,
  FIRST_PAIR,
  firstTracks,
  freshPairStudent,
  isFresh,
  mateOf,
  NONE,
  pickFromSearch,
  searchElsewhere,
  withOwnTracks,
  type CareerSearchView,
  type PartnerFilter,
  type PlaceOf,
  type SearchRow,
} from '@/features/explore/pairs';
import { build } from '@/content/build';
import { start } from '@/content/start';
import { simple as simpleText } from '@/content/simple';
import { useSimpleView } from '@/features/app/simpleView';
import { freshCareerPlan } from '@/features/explore/freshPlan';
import { buildInterestSearch, INTEREST_MAX, INTERESTS } from '@/features/explore/interest';
import { OPEN_MAJOR } from '@/lib/curriculum/directory';
import { bookGoalId, withGoalJob } from '@/lib/career';
import type { Roadmap } from '@/lib/roadmap';
import { loadTrackCareers } from '@/lib/career/trackCareers';
import { firstMajorUnits, pairRoadmap, pairUnits, type PairUnit } from '@/lib/pairs';
import { RecommendBody } from './Plan';
import { HUE, TrackSelect } from './TrackSelect';

const t = ko.pairs;
const careers = loadTrackCareers();
const withGoal = (r: Roadmap, career: string): Roadmap => withGoalJob(r, bookGoalId(career));
const placeOf: PlaceOf = (id) => directory.byUnit.get(id);
const UNITS = pairUnits(cur, careers, (id) => placeOf(id)?.college ?? null);
const FIRST_MAJORS = firstMajorUnits(cur, careers, (id) => placeOf(id)?.college ?? null);
const SHOWN = 8;
const JOBS_SHOWN = 6;
const FOUND_SHOWN = 6;
function Jobs({ title, jobs, places, slot, career, pick }: { title: string; jobs: string[]; places: string | null; slot: keyof typeof HUE | null; career: string | null; pick: (job: string) => void }) {
  const [more, setMore] = useState(false);
  // 고른 진로가 접힌 쪽에 있으면 함께 보인다
  const shown = more ? jobs : jobs.filter((j, i) => i < JOBS_SHOWN || j === career);
  return (
    <div className="min-w-0">
      <h3 className="flex items-center gap-2 text-body font-bold text-deep">
        {slot && <Dot className={HUE[slot].solid} />}
        {title}
      </h3>
      {places && <p className="mt-2 text-caption text-ink">{places}</p>}
      {jobs.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2" data-pair-jobs>
          {shown.map((j) => (
            <Chip key={j} on={career === j} onClick={() => pick(j)}>
              {j}
            </Chip>
          ))}
          {jobs.length > shown.length || more ? (
            <button type="button" aria-expanded={more} onClick={() => setMore((o) => !o)} className="min-h-[44px] px-2 text-caption font-bold text-blue">
              {more ? t.less : t.more(jobs.length - shown.length)}
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** wide: PC에서 두 줄로(진로 찾기 결과) */
function PartnerRows({ rows, picked, onPick, wide = false, shownCount = SHOWN }: { wide?: boolean; shownCount?: number; rows: { key: string; title: string; why: string; on: boolean; pick: () => void }[]; picked: string; onPick?: () => void }) {
  const [more, setMore] = useState(false);
  const shown = more ? rows : rows.filter((r, i) => i < shownCount || r.on);
  return (
    <>
      <ul className={wide ? 'mt-1 grid gap-x-6 md:grid-cols-2' : 'divide-y divide-line-soft'}>
        {shown.map((r) => (
          <li key={r.key} className={wide ? 'border-b border-line-soft' : undefined}>
            <button
              type="button"
              aria-pressed={r.on}
              data-partner={r.key}
              onClick={() => {
                r.pick();
                onPick?.();
              }}
              className={`flex min-h-[56px] w-full items-center gap-2 px-2 py-2 text-left ${r.on ? 'rounded-box bg-tint' : ''}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-body font-bold text-deep [overflow-wrap:anywhere]">{r.title}</span>
                <span className="block text-caption text-muted [overflow-wrap:anywhere]">{r.why}</span>
              </span>
              {r.on && (
                <span className="flex flex-none items-center gap-1 text-caption font-bold text-blue">
                  <Icon name="check" size={16} />
                  {picked}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {rows.length > shownCount && (
        <button type="button" aria-expanded={more} onClick={() => setMore((o) => !o)} className="min-h-[44px] w-full text-caption font-bold text-blue">
          {more ? t.less : t.more(rows.length - shown.length)}
        </button>
      )}
    </>
  );
}

/**
 * 하고 싶은 일부터(D-058): 책자의 진로 이름으로 찾으면 그 일이 적힌 트랙과 학교 추천 조합이 나오고, 누르면 두 자리와 목표가 함께 정해진다.
 * 책자에 없는 말은 같은 뜻의 말로 한 번 더 찾고, 그래도 없으면 없다고 한다(다른 직업으로 돌리지 않는다)
 */
function CareerFinder({ text, setText, interests, toggleInterest, found, isOn, onPick }: { text: string; setText: (v: string) => void; interests: readonly string[]; toggleInterest: (id: string) => void; found: CareerSearchView | null; isOn: (r: SearchRow) => boolean; onPick: (r: SearchRow) => void }) {
  return (
    <section aria-label={t.findTitle} className="mb-6 rounded-card border border-line bg-raised p-4 lg:p-6" data-career-finder>
      <label className="block text-body font-bold text-deep">
        {t.search}
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={t.searchHint} className={`mt-2 w-full font-normal ${FIELD}`} />
      </label>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t.fieldsLabel}>
        {t.fields.map((f) => (
          <Chip key={f} on={text.trim() === f} onClick={() => setText(text.trim() === f ? '' : f)}>
            {f}
          </Chip>
        ))}
      </div>
      <InterestPicker picked={interests} onToggle={toggleInterest} />
      {found && (
        <div className="mt-4 border-t border-line pt-3" data-pair-found>
          <p role="status" className="text-caption font-bold text-deep">
            {found.rows.length > 0 ? t.searchFound(found.rows.length) : (searchElsewhere(cur, text) ?? t.searchNone)}
            {found.as && found.rows.length > 0 && <span className="block font-normal text-muted">{t.searchAs(text.trim(), found.as)}</span>}
          </p>
          <PartnerRows key={text || interests.join()} wide shownCount={FOUND_SHOWN} picked={t.picked} rows={found.rows.map((r) => ({ key: r.key, title: r.title, why: r.why, on: isOn(r), pick: () => onPick(r) }))} />
        </div>
      )}
    </section>
  );
}

/** 하고 싶은 일이 떠오르지 않는 학생(D-060): 해 보고 싶은 활동을 셋까지 고르면 위 칸과 같은 자리에 결과가 나온다 */
function InterestPicker({ picked, onToggle }: { picked: readonly string[]; onToggle: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="mt-2" data-interests>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className="inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
        {interestText.open}
        <Icon name="chevron-down" size={16} className="hdh-chevron" />
      </button>
      <Collapse open={open} id={id}>
        <p className="text-caption font-bold text-deep">{interestText.title}</p>
        <p className="text-caption text-muted">{interestText.sub(INTEREST_MAX)}</p>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={interestText.title}>
          {INTERESTS.map((i) => (
            <Chip key={i.id} on={picked.includes(i.id)} onClick={() => onToggle(i.id)}>
              {i.text}
            </Chip>
          ))}
        </div>
      </Collapse>
    </div>
  );
}

/** 두 책자 쪽에 같은 진로가 적혀 있으면 이름은 한 번만, 출처는 둘 다 보인다 */
const mergeFields = (fields: { text: string; source: string }[]): { text: string; sources: string[] }[] =>
  [...new Set(fields.map((f) => f.text))].map((text) => ({ text, sources: fields.filter((f) => f.text === text).map((f) => f.source) }));

export function Pairs() {
  const app = useApp();
  const { signedIn, role, student, representative, me, saveMe, updateRoadmap, go, showToast, signIn, isDept, inScene } = app;
  const query = useSearchParams();
  // 로그인하지 않았으면 학생 기록을 쓰지 않는다(체험 학생의 숫자가 내 것처럼 보이지 않게)
  const person = signedIn && role === 'student' ? student : null;
  const counted = person && countsByRecord(person, cur) ? person : null;
  const dept = person && !counted && isDept ? person : null;
  // 시작 질문에서 트랙을 찾으러 온 학생(D-081): 답한 입학연도 · 소속을 지키고, 고르면 남은 질문으로 돌려보낸다
  const [asked] = useState(() => (inScene ? null : awayDraft()));
  const resume = counted && !isFresh(counted) ? null : asked;
  // 상상력인재학부(자유전공) 신입생은 조합을 바꿔도 소속이 그대로다. 제2전공은 예술학부까지 고른다
  const open = resume ? resume.school === OPEN_MAJOR : !!person && person.affiliation === OPEN_MAJOR && isFresh(person);
  const place = useMemo<PlaceOf>(() => (open ? (id) => ({ college: placeOf(id)?.college ?? null, affiliation: OPEN_MAJOR }) : placeOf), [open]);
  const units = useMemo(() => withOwnTracks(open ? [...UNITS, ...FIRST_MAJORS] : UNITS, counted, cur, placeOf), [counted, open]);
  const firsts = useMemo(() => {
    const own = counted ? units.filter((u) => u.id === counted.slots.primary) : [];
    const list = firstTracks(open ? units : [...units, ...FIRST_MAJORS], (resume?.school || (counted ?? dept)?.affiliation) ?? null, placeOf);
    return [...own.filter((o) => !list.includes(o)), ...list];
  }, [units, counted, dept, open, resume]);

  const [picked, setPicked] = useState<{ a: string | null; b: string | null }>(() => (inScene ? { a: null, b: null } : { a: query.get('a'), b: query.get('b') }));
  // 제2트랙을 직접 골랐는지. 고르지 않았으면 제1트랙을 바꿀 때 짝도 같은 학부로 따라 바뀐다(D-067)
  const [ownSecond, setOwnSecond] = useState(() => !inScene && !!query.get('b'));
  const [career, setCareer] = useState<string | null>(null);
  const [filter, setFilter] = useState<PartnerFilter>('book');
  const [text, setTextOnly] = useState('');
  const [interests, setInterests] = useState<readonly string[]>([]);
  // 이름으로 찾기와 해 보고 싶은 것은 한 번에 하나만 쓴다
  const setText = (v: string) => {
    setTextOnly(v);
    setInterests([]);
  };
  const toggleInterest = (id: string) => {
    if (!interests.includes(id) && interests.length >= INTEREST_MAX) return showToast(interestText.max(INTEREST_MAX));
    setTextOnly('');
    setInterests(interests.includes(id) ? interests.filter((x) => x !== id) : [...interests, id]);
  };
  const [year, setYear] = useState(() => asked?.year ?? freshmanYear(todayIso()));
  const [direct, setDirect] = useState(false);

  const has = (list: readonly PairUnit[], id: string | null | undefined) => list.find((u) => u.id === id);
  const a = has(firsts, picked.a) ?? has(firsts, (counted ?? dept)?.slots.primary) ?? has(firsts, FIRST_PAIR[0]) ?? firsts[0];
  // 학과 · 전공은 제2전공 없이도 된다. 직접 "없음"을 골랐거나, 학과만 고르고 제2전공은 아직 고르지 않았을 때(D-065)
  const canSkip = canBeSingle(cur, a.id);
  const single = canSkip && (picked.b === NONE || (!picked.b && (!dept || dept.program === 'deep')));
  const b = single ? null : [picked.b, (counted ?? dept)?.slots.secondary, FIRST_PAIR[1], FIRST_PAIR[0]].map((id) => has(units, id)).find((u) => u && u.id !== a.id) ?? units.find((u) => u.id !== a.id)!;

  const choose = (next: { a?: string; b?: string }) => {
    // 트랙에서 학과로 바꾸면 제2전공은 비운다. 학과는 하나로도 졸업한다(D-065)
    const alone = !!next.a && !next.b && canBeSingle(cur, next.a) && !canSkip;
    const follow = !!next.a && !next.b && !alone && !counted && !dept && (!ownSecond || !b) ? mateOf(careers, units, has(firsts, next.a)!, null) : null;
    const to = { a: next.a ?? a.id, b: next.b ?? (alone ? NONE : (follow ?? b?.id ?? NONE)) };
    // 같은 트랙을 두 자리에 고르면 나머지 자리와 맞바꾼다(제1트랙으로 고를 수 있을 때만)
    if (to.a === to.b) {
      if (next.b && b && has(firsts, b.id)) to.a = b.id;
      else to.b = a.id;
    }
    if (next.b) setOwnSecond(!next.a);
    setPicked(to);
  };
  useEffect(() => {
    if (inScene || !picked.a || !picked.b) return;
    window.history.replaceState(null, '', `${window.location.pathname}?a=${encodeURIComponent(a.id)}&b=${encodeURIComponent(b?.id ?? NONE)}`);
  }, [inScene, picked, a.id, b?.id]);

  const view = useMemo(
    () => buildPairView({ cur, careers, a, b, admissionYear: year, career, placeOf: place, mine: counted ? { student: counted, roadmap: representative } : null }),
    [a, b, year, career, counted, representative, place],
  );
  // 직접 고른 진로. 조합을 바꿔 그 진로가 없어지면 고르지 않은 것으로 본다(대신 보이는 첫 진로는 목표가 아니다)
  const chosen = career !== null && career === view.career ? career : null;
  const partners = useMemo(() => buildPartners(careers, units, a, view.career), [units, a, view.career]);
  const found = useMemo(() => (text.trim() ? buildCareerSearch(careers, units, firsts, text) : interests.length > 0 ? buildInterestSearch(careers, units, firsts, interests) : null), [units, firsts, text, interests]);
  // 아직 아무것도 고르지 않은 사람에게는 처음 짝이 예시라고 밝힌다(D-058)
  const isExample = !inScene && !counted && !dept && !picked.a && !picked.b;
  // 예시로 놓인 짝에는 "고름"을 붙이지 않는다. 트랙 한 줄은 그 트랙이 제1트랙일 때만(다니는 학생은 제2트랙 자리도)
  const isOn = (r: SearchRow) => !isExample && (r.a ? (r.a === a.id && r.b === b?.id) || (r.a === b?.id && r.b === a.id) : r.b === a.id || (!!(counted ?? dept) && r.b === b?.id));
  const pickFound = (r: SearchRow) => {
    choose(pickFromSearch(r, { careers, units, firsts, own: (counted ?? dept) ? a.id : null }));
    setCareer(r.career);
    setShowStart((n) => n + 1);
  };
  // 고르면 시작 단추가 목록 아래에 생긴다. 화면 밖이면 보일 만큼만 내린다
  const startCard = useRef<HTMLElement>(null);
  const [showStart, setShowStart] = useState(0);
  useEffect(() => {
    if (showStart > 0) startCard.current?.scrollIntoView({ block: 'nearest', behavior: isReducedMotion() ? 'auto' : 'smooth' });
  }, [showStart]);
  const shownFilter: PartnerFilter = filter === 'book' && partners.counts.book === 0 ? 'all' : filter;

  // 기록이 있는 내 정보를 저장해 둔 채 로그인하지 않았으면 덮어쓰지 않고, 이어서 보기를 먼저 권한다
  const savedMine = !signedIn && me && !isFresh(me.student);
  const deptOnly = !!person && !counted && isDept && !isFresh(person);
  const [making, setMaking] = useState(false);
  const make = async () => {
    const prefer = view.electives.flatMap((e) => e.items.map((x) => x.code));
    const labels = ko.autoPlan.customName;
    if (counted && b && !isFresh(counted)) {
      const made = pairRoadmap(counted, representative, a.id, b.id, cur, { prefer, labels });
      if (!made) return showToast(t.failed);
      // 직접 누른 진로만 목표로 바꾼다(누르지 않았으면 이미 정한 목표를 지킨다)
      updateRoadmap(representative.id, () => (chosen ? withGoal(made.roadmap, chosen) : made.roadmap));
      showToast(t.made(a.name, b.name));
      return go('roadmap');
    }
    // 진로를 직접 골랐을 때만 목표로 정한다. 고르지 않았으면 이미 정한 목표를 지키고, 없으면 비워 둔다(로드맵에서 고른다)
    const goal = chosen ?? (me?.goals.jobId ? null : (me?.goals.jobText ?? null));
    const fresh = { ...freshPairStudent(a.id, b?.id ?? null, counted?.admissionYear ?? year, place), ...(goal ? { targetJob: goal } : {}) };
    setMaking(true);
    const full = await freshCareerPlan(fresh, goal, prefer, me?.goals.jobId);
    setMaking(false);
    if (!full) return showToast(t.failed);
    saveMe({ student: fresh, enrolled: [], goals: { ...(me?.goals ?? { interests: [] }), ...(goal ? { jobId: undefined, jobText: goal } : {}) }, readCourses: 0 }, 'roadmap', { ...startRoadmap(fresh, full), title: build.title }); // 필수 교양만 넣어 둔 로드맵에서 하나씩 짠다(AO-1, D-088). 다 짠 계획은 로드맵의 "자동으로 채우기"가 같은 계산으로 만든다
    markGuideSeen(); // 방금 계획을 만든 학생에게 "처음이에요" 안내를 또 보이지 않는다
    showToast(build.started);
  };

  /** 답하던 시작 질문으로: 고른 두 전공과 진로만 얹는다 */
  const bringBack = () => {
    bringPair(cur, a.id, b?.id ?? null, chosen);
    go('input');
  };

  const yearNote = counted || resume ? null : yearRuleNote(cur, year);
  // 처음 온 사람(AO-1): 일을 고르기 전에는 찾는 칸만, 고르면 조합과 시작 단추가 맨 위에
  const early = isExample && !career && !direct;
  // 간단히 보기(AO-5): 처음 짜는 학생이 조합을 고르면 고른 조합과 시작 단추만. 진로 전체 · 4년 과목 · 함께 들을 트랙은 눌러야 나온다
  const [detail, setDetail] = useState(false);
  const brief = useSimpleView() && !detail && !dept && (!counted || isFresh(counted));
  // 찾아서 고른 사람에게는 고르기 칸 두 개를 접어 둔다(직접 고르기나 제2전공 더하기를 누르면 나온다)
  const showPicks = !brief || direct || (!career && showStart === 0);
  const maker = (
      <div className="flex flex-wrap items-end gap-3" data-pair-make>
        {resume ? (
          <Button onClick={bringBack}>
            <span data-pair-back>{start.withPair}</span>
          </Button>
        ) : savedMine ? (
          <>
            <p className="w-full text-caption text-muted">{t.saved}</p>
            <Button onClick={() => signIn('me', 'explore')}>{t.savedGo}</Button>
          </>
        ) : deptOnly ? (
          <Button onClick={() => go('design')}>{t.deptGo}</Button>
        ) : (
          <>
            {!counted && (
              <label className="text-caption text-muted">
                {t.makeYear}
                <Select label={t.makeYear} value={String(year)} onChange={(v) => setYear(Number(v))} className="mt-1 block">
                  {admissionYears(cur, freshmanYear(todayIso())).map((y) => (
                    <option key={y} value={y}>
                      {ko.entry.basic.yearOption(y)}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            <Button onClick={() => void make()} disabled={making}>{!counted || isFresh(counted) ? build.start : b ? t.make : singleMajor.make}</Button>
            {yearNote && <p className="w-full text-caption text-muted">{yearNote}</p>}
          </>
        )}
      </div>
  );
  return (
    <div data-pairs>
      <PageTitle title={t.title} sub={t.sub} crumb={t.page} />
      <CareerFinder text={text} setText={setText} interests={interests} toggleInterest={toggleInterest} found={found} isOn={isOn} onPick={pickFound} />
      {early ? (
        <button type="button" onClick={() => setDirect(true)} data-pair-direct className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-body font-bold text-blue">
          {build.direct}
          <Icon name="chevron-right" size={16} />
        </button>
      ) : (
        <>
          {(!counted || isFresh(counted)) && !(isExample && !career) && (
            <section ref={startCard} aria-label={build.pick} data-pair-start className="mb-6 scroll-mb-20 rounded-card border-2 border-blue bg-card p-4 lg:p-6">
              <p className="text-caption font-bold text-blue">{build.pick}</p>
              <p className="text-section text-deep [overflow-wrap:anywhere]">{b ? `${a.name} + ${b.name}` : a.name}</p>
              {chosen && <p className="mb-3 text-body text-ink">{build.pickGoal(chosen)}</p>}
              {single && (
                <div className="mb-3 flex flex-wrap items-center gap-x-3" data-pair-single>
                  <p className="text-body text-ink">{singleMajor.enough}</p>
                  {!showPicks && (
                    <button type="button" onClick={() => setDirect(true)} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
                      <Icon name="plus" size={16} />
                      {singleMajor.add}
                    </button>
                  )}
                </div>
              )}
              {maker}
            </section>
          )}
          {showPicks && (
          <div className="grid gap-4 sm:grid-cols-2" data-pair-picks>
            <TrackSelect label={t.first} hue="primary" value={a.id} units={firsts} off="" onChange={(id) => choose({ a: id })} />
            <TrackSelect label={t.second} hue="secondary" value={b?.id ?? NONE} units={units} off={a.id} none={canSkip ? singleMajor.none : undefined} check school={a.school} onChange={(id) => choose({ b: id })} />
          </div>
          )}
          {isExample && (
            <p className="mt-2 flex items-center gap-1 text-caption text-muted" data-pair-example>
              <Icon name="info" size={16} className="flex-none" />
              {t.example}
            </p>
          )}

          {brief ? (
            <button type="button" data-pair-detail onClick={() => setDetail(true)} className="hdh-press mt-2 inline-flex min-h-[44px] items-center gap-1 text-body font-bold text-blue">
              {simpleText.pairs.detail}
              <Icon name="chevron-right" size={16} />
            </button>
          ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
            <div className="min-w-0 space-y-6 lg:col-start-2 lg:row-start-1">
              <section aria-label={t.career} data-pair-career>
                <Card>
                  <p className={`text-caption font-bold ${view.inBook ? 'text-blue' : 'text-muted'}`} data-pair-label>
                    {view.label}
                  </p>
                  {mergeFields(view.fields).map((f) => (
                    <div key={f.text} className="mt-1">
                      <button type="button" aria-pressed={view.career === f.text} onClick={() => setCareer(f.text)} className="block min-h-[44px] text-left text-section text-deep [overflow-wrap:anywhere]" data-pair-field>
                        {f.text}
                      </button>
                      {f.sources.map((x) => (
                        <p key={x} className="text-caption text-muted">
                          {x}
                        </p>
                      ))}
                    </div>
                  ))}
                  {view.shared.length > 0 && (
                    <div className="mt-4" data-pair-shared-jobs>
                      <Jobs key={`${a.id}-${b?.id}-shared`} title={t.sharedJobs} jobs={view.shared} places={null} slot={null} career={view.career} pick={setCareer} />
                    </div>
                  )}
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    {view.groups.map((g, i) => (
                      <Jobs key={`${i === 0 ? a.id : b?.id}-${g.slot}`} title={g.title} jobs={g.jobs} places={g.places} slot={g.slot} career={view.career} pick={setCareer} />
                    ))}
                  </div>
                  {view.careerSource && (
                    <p className="mt-4 text-caption text-muted">
                      {view.careerSource}
                      {view.career ? ` · ${t.careerHint}` : ''}
                    </p>
                  )}
                </Card>
              </section>

              <section data-pair-required>
                <SectionTitle>{t.required}</SectionTitle>
                <p className="mb-3 text-caption text-muted">{view.requiredNote}</p>
                <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {view.years.map((y) => (
                    <li key={y.title} className="hdh-card min-w-0 rounded-card border border-edge bg-raised px-3 py-3">
                      <h3 className="text-body font-bold text-deep">{y.title}</h3>
                      {y.items.length === 0 && <p className="mt-2 text-caption text-muted">{t.none}</p>}
                      <ul className="mt-2 space-y-3">
                        {y.items.map((c) => (
                          <li key={c.code} className={`border-l-4 pl-2 ${HUE[c.slot].stripe}`} data-pair-course={c.code}>
                            <span className="block text-body font-semibold text-ink [overflow-wrap:anywhere]">{c.name}</span>
                            <span className="block text-caption text-muted">
                              {c.when} · {c.track}
                            </span>
                            {c.note && <span className="block text-caption font-semibold text-warn">{c.note}</span>}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ol>
              </section>

              <section data-pair-near>
                <SectionTitle>{t.near}</SectionTitle>
                {view.career && !view.nearNone && <p className="mb-3 text-caption text-muted">{t.nearFor(view.career)}</p>}
                {view.nearNone ? (
                  <p className="text-body text-ink" data-pair-near-none>
                    {view.nearNone}
                  </p>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {view.electives.map((e) => (
                      <div key={e.slot} className="min-w-0">
                        <h3 className="flex items-center gap-2 text-caption font-bold text-deep">
                          <Dot className={HUE[e.slot].solid} />
                          {e.track}
                        </h3>
                        {e.items.length === 0 && <p className="mt-2 text-caption text-muted">{t.nearNoneTrack}</p>}
                        <ul className="mt-2 space-y-2">
                          {e.items.map((c) => (
                            <li key={c.code} data-pair-elective={c.code}>
                              <span className="block text-body font-semibold text-ink [overflow-wrap:anywhere]">{c.name}</span>
                              <span className="block text-caption text-muted">{c.why}</span>
                              {c.note && <span className="block text-caption font-semibold text-warn">{c.note}</span>}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section data-pair-facts>
                <SectionTitle>{b ? t.together : singleMajor.together}</SectionTitle>
                <dl className="grid gap-4 md:grid-cols-3">
                  {view.facts.map((f) => (
                    <div key={f.id} data-pair-fact={f.id}>
                      <dt className="text-body font-bold text-deep">{f.title}</dt>
                      <dd className="text-caption text-muted">{f.text}</dd>
                    </div>
                  ))}
                </dl>
                {view.sharedNames.length > 0 && (
                  <details className="mt-2">
                    <summary className="flex min-h-[44px] cursor-pointer items-center text-caption font-bold text-blue">{t.sharedList}</summary>
                    <p className="text-caption text-ink">{view.sharedNames.join(' · ')}</p>
                  </details>
                )}
                {view.checks.map((c) => (
                  <p key={c} className="mt-2 flex items-start gap-1 text-caption text-ink">
                    <Icon name="alert" size={16} className="mt-1 flex-none text-warn" />
                    {c}
                  </p>
                ))}
              </section>

              {view.mine && (
                <Card>
                  <div data-pair-mine>
                    <p className="text-caption font-bold text-muted">{t.mine}</p>
                    <p className="text-section text-deep">{view.mine.title}</p>
                    <p className="text-caption text-muted">{view.mine.text}</p>
                  </div>
                </Card>
              )}

              {counted && !isFresh(counted) && maker}
            </div>

            <aside aria-label={t.partners} className="min-w-0 lg:col-start-1 lg:row-start-1" data-pair-partners>
              <SectionTitle>{t.partners}</SectionTitle>
              <div className="my-3 flex flex-wrap gap-2">
                {(['book', 'all', 'other'] as const).map((id) => (
                  <Chip key={id} on={shownFilter === id} onClick={() => setFilter(id)}>
                    {t.filter[id](partners.counts[id])}
                  </Chip>
                ))}
              </div>
              {partners.counts.book === 0 && <p className="mb-2 px-2 text-caption text-muted">{t.noBook}</p>}
              <PartnerRows key={`${a.id}-${shownFilter}`} picked={ko.pairs.picked} rows={partners.rows[shownFilter].map((r) => ({ key: r.id, title: r.name, why: r.why, on: r.id === b?.id, pick: () => choose({ b: r.id }) }))} />
              <button type="button" onClick={() => go('career')} className="mt-2 min-h-[44px] px-2 text-left text-caption font-bold text-blue">
                {t.prepare}
              </button>
            </aside>
          </div>
          )}
        </>
      )}

      {counted && (
        <details className="mt-10 border-t border-line pt-4" data-pair-record>
          <summary className="flex min-h-[44px] cursor-pointer flex-wrap items-center gap-x-2 text-body font-bold text-deep">
            {t.byRecord}
            <span className="text-caption font-normal text-muted">{t.byRecordSub}</span>
          </summary>
          <div className="mt-4">
            <RecommendBody />
          </div>
        </details>
      )}
      <Basis>{t.basis}</Basis>
    </div>
  );
}
