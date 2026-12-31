'use client';

// 처음 시작하기(/input, D-077): 은행 앱처럼 한 화면에 질문 하나. 순서와 보일 값은 ../startFlow.ts, 틀과 고르기 부품은 ./StartParts.tsx.
// 성적표 인식은 브라우저 안에서만 한다(lib/entry). 붙여 넣은 글과 이름·학번은 저장하지 않는다.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { buildStudent, type Profile, type UnknownChoice } from '@/lib/entry/build-student';
import { OPEN_MAJOR } from '@/lib/curriculum/directory';
import { inferGaps, holdOpenTerm, parseTranscript, type TranscriptParse } from '@/lib/entry/parse-transcript';
import type { Area, Student } from '@/lib/curriculum/schema';
import { buildInitialRoadmap, courseName, cur, directory, startRoadmap, thisSemester, todayIso } from '@/features/demo/data';
import { loadJobs } from '@/lib/career';
import { loadPageCareers } from '@/lib/career/pageCareers';
import { loadTrackCareers } from '@/lib/career/trackCareers';
import { useApp, type MyInfo } from '@/features/demo/appContext';
import {
  admissionYears,
  affiliationOptions,
  buildSchoolCompare,
  buildTranscriptView,
  bundleProblem,
  collegeOfUnit,
  currentUnits,
  firstGroups,
  freshmanProgram,
  freshmanYear,
  guessArea,
  jobGroups,
  NO_SECOND,
  nextTermAfter,
  pickAffiliationMajors,
  pickedJob,
  pickPrimary,
  pickProgram,
  pickSecond,
  pointsPasteView,
  previewReport,
  programOptions,
  searchCourses,
  secondGroups,
  settleAreas,
  shortCourseList,
  targetTerms,
  unitsOfAffiliation,
  yearRuleNote,
  type MajorPick,
} from '@/features/entry/viewModel';
import { Chip, Collapse, FIELD, Note, Select } from '@/components/ui';
import { useNav } from '@/components/nav';
import { Icon } from '@/components/icons';
import { start } from '@/content/start';
import { entrySelf } from '@/content/entrySelf';
import { openMajor } from '@/content/openMajor';
import { records } from '@/content/records';
import { build } from '@/content/build';
import { ko } from '@/content/ko';
import { markGuideSeen } from '@/features/home/guide';
import { nextQuestion, progressOf, schoolName, schoolOptions, summaryRows, transcriptDiffers, type Question, type StartFacts } from '../startFlow';
import { awayDraft, foundJob, keepDraft, leaveForTracks, readDraft, takeReturn, type Basic } from '../draft';
import { JobPicker } from './JobPicker';
import { ReadDetails, UnknownCourses } from './ReadDetails';
import { BigButton, FindField, Pick, PickList, QuestionFrame, SmallLink } from './StartParts';
import { useStartSteps } from './useStartSteps';

const t = ko.entry;
const known = (code: string) => cur.catalog.has(code);
const EMPTY: TranscriptParse = { header: { admissionYear: null, affiliation: null, gradeYear: null }, terms: [], courses: [], ungraded: [], overall: null, schoolCategories: null, unitRows: [], unreadLines: [] };
const NO_MAJORS: MajorPick = { program: 'convergence-1', slots: { primary: '', secondary: '', minor: '' } };

// 목표 직무 목록: 고른 트랙 · 학과의 트랙가이드북 진로와 직무 → 키워드 대응표(src/data/career/jobs.json). 로드맵의 목표 시트와 같은 두 자료다. 고른 직무는 로드맵의 목표가 된다
const JOBS = loadJobs();
const CAREERS = loadTrackCareers();

const FIRST: Basic = { freshman: null, year: null, school: '', major: NO_MAJORS, secondSeen: false, job: null };
/** 사용 가이드 장면(src/data/guide/scenes/transcript.json)은 성적표 바로 앞 질문부터 보여 준다 */
function sceneBasic(): Basic {
  const school = '사회과학부';
  return { freshman: false, year: 2024, school, major: pickAffiliationMajors(cur, NO_MAJORS, unitsOfAffiliation(directory, cur, school)), secondSeen: true, job: '' };
}

/** 내 정보를 이미 넣은 학생이 다시 들어오면 고른 답을 그대로 두고, 저장하지 않는 성적표부터 묻는다 */
function savedBasic({ student, goals }: MyInfo): Basic {
  const { primary = '', secondary = '', minor = '' } = student.slots;
  return { freshman: student.admissionYear >= freshmanYear(todayIso()), year: student.admissionYear, school: student.affiliation, major: { program: student.program, slots: { primary, secondary, minor } }, secondSeen: true, job: goals.jobId ?? '' };
}

const isDeptUnit = (id: string) => cur.units.get(id)?.kind === 'department';
const rolesOf = (year: number, program: string) => programOptions(cur, year).find((p) => p.id === program)?.roles ?? ['primary'];
/** 과목표가 짧은 전공은 고를 때 알린다. 이수 과정 규칙을 고를 만큼만 채운 빈 학생으로 센다 */
function shortNote(b: Basic, year: number): string | null {
  if (!b.major.slots.primary) return null;
  try {
    const { primary, secondary } = b.major.slots;
    return shortCourseList(cur, buildStudent(EMPTY, { displayName: t.meName, admissionYear: year, affiliation: b.school, college: collegeOfUnit(directory, primary), program: b.major.program, slots: { primary, ...(secondary ? { secondary } : {}) } }));
  } catch {
    return null;
  }
}

export function Onboarding() {
  const { saveMe, me, clearMe, go, inScene } = useApp();
  const nav = useNav();
  const thisYear = Number(todayIso().slice(0, 4));
  const nowTerm = thisSemester();
  const [basic, setBasicState] = useState<Basic>(() => (inScene ? sceneBasic() : (readDraft() ?? (me ? savedBasic(me) : FIRST))));
  const setBasic = (b: Basic) => {
    setBasicState(b);
    if (!inScene) keepDraft(b);
  };
  const { freshman, school, major, job: picked } = basic;
  const { program, slots } = major;
  const year = basic.year ?? (freshman ? freshmanYear(todayIso()) : thisYear);

  // 성적표
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<{ text: string; parse: TranscriptParse; held: number } | null>(null);
  const [noGrades, setNoGrades] = useState(false);
  const [readOk, setReadOk] = useState(false);
  const [matchOk, setMatchOk] = useState(false);
  const [choices, setChoices] = useState<Record<string, UnknownChoice>>({});
  // 이번 학기 · 비교과. area가 null이면 고른 전공으로 그때그때 정한다
  const [taking, setTaking] = useState<{ code: string; area: Area | null }[]>([]);
  const [nowOk, setNowOk] = useState(false);
  const [points, setPoints] = useState('');
  const [pointsOk, setPointsOk] = useState(false);
  // 더 자세히
  const [leave, setLeave] = useState('');
  const [target, setTarget] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [jobText, setJobText] = useState(inScene ? '' : (me?.goals.jobText ?? ''));
  const [find, setFind] = useState('');
  const [query, setQuery] = useState('');
  /** 펴 둔 접기의 이름 */
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 신입생에게는 지금 뽑는 트랙만 보인다. 재학생은 옛 트랙도 듣고 있을 수 있어 모두 보인다
  const offered = useMemo(() => currentUnits(cur, CAREERS, freshman ? year : 0), [freshman, year]);
  const schools = useMemo(() => affiliationOptions(directory, cur, offered), [offered]);
  const units = unitsOfAffiliation(directory, cur, school, offered);
  const isDept = isDeptUnit(slots.primary);
  const deptSchool = units.length > 0 && units.every((u) => isDeptUnit(u.id));
  const years = admissionYears(cur, freshman ? Math.max(thisYear, freshmanYear(todayIso())) : thisYear);
  // 신입생으로 바꿔 답하면 앞서 읽은 성적표 · 휴학 · 비교과는 쓰지 않는다
  const parse = freshman ? null : (parsed?.parse ?? null);
  const differs = parse && !freshman ? transcriptDiffers(parse, { year, school }, years, schools) : null;

  const slotIdsOf = (b: Basic, y: number): Profile['slots'] => {
    const { primary, secondary, minor } = b.major.slots;
    const roles = rolesOf(y, b.major.program);
    return { primary, ...((b.freshman || roles.includes('secondary')) && secondary ? { secondary } : {}), ...(!b.freshman && roles.includes('minor') && minor ? { minor } : {}) };
  };
  const jobsOf = (b: Basic, y: number) => {
    const { primary, secondary } = slotIdsOf(b, y);
    return jobGroups(cur, CAREERS, JOBS, [primary, secondary], loadPageCareers());
  };
  const secondOk = (b: Basic, y: number) => (isDeptUnit(b.major.slots.primary) ? b.secondSeen && (!rolesOf(y, b.major.program).includes('secondary') || !!b.major.slots.secondary) : !!b.major.slots.secondary);
  /** 바꾼 답으로 다음 질문을 정할 수 있게, 방금 바꾼 것을 덮어써서 센다 */
  const factsOf = (b: Basic, over: Partial<StartFacts> = {}): StartFacts => {
    const y = b.year ?? thisYear;
    return {
      freshman: b.freshman,
      year: b.year !== null,
      school: b.school !== '',
      manyFirst: unitsOfAffiliation(directory, cur, b.school, offered).length > 1,
      first: b.major.slots.primary !== '',
      asksSecond: isDeptUnit(b.major.slots.primary) || rolesOf(y, b.major.program).includes('secondary'),
      second: secondOk(b, y),
      // 트랙을 바꿔 목록에 없어진 진로는 다시 묻는다
      job: b.job === '' || b.job === 'own' || (b.job !== null && (!!foundJob(b) || !!pickedJob(jobsOf(b, y), b.job))),
      // 받은 성적이 없다는 답은 올해 입학한 학생만 쓸 수 있다(지난 학번은 졸업 시기가 지난 날짜로 나온다)
      paste: parse !== null || (noGrades && y >= thisYear),
      parsed: parse !== null,
      read: readOk,
      differs: differs !== null,
      match: matchOk,
      now: nowOk,
      points: pointsOk,
      ...over,
    };
  };
  const facts = factsOf(basic);
  // 트랙을 고르고 돌아왔으면 답한 질문은 건너뛰고 남은 질문부터
  const [first] = useState<Question>(() => (inScene ? 'job' : awayDraft() ? nextQuestion(facts) : 'who'));
  useEffect(() => {
    if (!inScene) takeReturn();
  }, [inScene]);
  const { at, open: openQuestion, back } = useStartSteps(facts, { inScene, first });

  const advance = (b: Basic = basic, over: Partial<StartFacts> = {}, replace = false) => {
    setError(null);
    setFind('');
    openQuestion(nextQuestion(factsOf(b, over)), replace);
  };
  /** 하나만 고르는 질문: 고르면 바로 다음으로. 알릴 것이 있는 전공만 멈춰서 보여 준다 */
  const choose = (b: Basic) => {
    setBasic(b);
    if (at !== 'job' && b.major.slots !== slots && shortNote(b, year)) return;
    advance(b);
  };

  const slotIds = slotIdsOf(basic, year);
  const jobs = jobsOf(basic, year);
  // 트랙을 바꿔 목록에 없어진 진로는 고르지 않은 것으로 본다
  const job = pickedJob(jobs, picked ?? '') ?? foundJob(basic);
  const jobId = picked === 'own' ? 'own' : (job?.id ?? '');
  const jobName = jobId === 'own' ? jobText.trim() || null : (job?.name ?? null);
  const profile: Profile = {
    displayName: t.meName,
    admissionYear: year,
    affiliation: school,
    college: collegeOfUnit(directory, slots.primary),
    program: freshman ? freshmanProgram(slots.secondary) : program,
    slots: slotIds,
    leaveTerms: freshman || leave === '' ? undefined : Math.max(0, Math.min(12, Number(leave) || 0)),
    extracurricularPoints: freshman || points === '' ? undefined : Math.max(0, Math.floor(Number(points) || 0)),
    targetJob: jobName ?? undefined,
  };
  const make = (p: TranscriptParse): Student | null => {
    try {
      return settleAreas(cur, buildStudent(p, profile, choices), p);
    } catch {
      return null;
    }
  };
  // 고른 값이 바뀔 때마다 다시 만든다(과목 수십 개라 가볍다)
  const student = make(parse ?? EMPTY);
  const areaOf = (c: { code: string; area: Area | null }): Area => c.area ?? (student ? guessArea(cur, student, c.code) : 'free');

  const pickWho = (v: boolean) => {
    if (v === freshman) return advance();
    // 고를 수 있는 트랙이 달라 소속부터 다시 고른다
    choose({ ...FIRST, freshman: v, year: v ? freshmanYear(todayIso()) : null });
  };
  const pickYear = (y: number) => {
    const next = { ...basic, year: y };
    if (!freshman) return choose(next);
    // 입학연도를 바꾸면 그 해에 고를 수 없는 옛 트랙은 비운다
    const ok = currentUnits(cur, CAREERS, y);
    const kept = affiliationOptions(directory, cur, ok).some((o) => o.id === school);
    const keep = (id: string) => (kept && id && ok(id) ? id : '');
    choose({ ...next, school: kept ? school : '', major: { ...major, slots: { ...slots, primary: keep(slots.primary), secondary: keep(slots.secondary) } } });
  };
  /** 소속을 바꾸면 트랙을 다시 고른다. 고를 것이 하나뿐인 학과만 그 학과로 둔다 */
  const withSchool = (b: Basic, id: string): Basic => {
    if (id === b.school) return b;
    const list = unitsOfAffiliation(directory, cur, id, offered);
    // 바꾼 소속에도 있는 트랙이면 그대로 둔다(상상력인재학부에서 옮겨 간 학생)
    if (list.some((u) => u.id === b.major.slots.primary)) return { ...b, school: id };
    return { ...b, school: id, secondSeen: false, major: list.length === 1 ? pickPrimary(cur, NO_MAJORS, list[0].id) : NO_MAJORS };
  };
  const pickFirst = (id: string) => choose(id === slots.primary ? basic : { ...basic, secondSeen: false, major: pickPrimary(cur, major, id) });
  const pickOther = (id: string) => choose({ ...basic, secondSeen: true, major: isDept ? pickSecond(major, id) : { program, slots: { ...slots, secondary: id } } });

  const read = () => {
    if (parsed?.text === text) return advance();
    const { parse: p, held } = holdOpenTerm(parseTranscript(text));
    if (p.courses.length === 0 && p.ungraded.length === 0) return setError(t.paste.nothing);
    if (p.courses.length === 0 && year < thisYear) return setError(t.basic.noRecords);
    const before = parsed?.parse.ungraded ?? [];
    setParsed({ text, parse: p, held: held.length });
    setChoices({});
    setReadOk(false);
    setMatchOk(false);
    // 수강 중(성적 없음) 과목은 이번 학기 질문에 미리 넣는다. 직접 넣은 과목은 그대로 둔다
    if (p.ungraded.length > 0 || before.length > 0) {
      setTaking((x) => [...p.ungraded.map((c) => ({ code: c.code, area: c.area as Area | null })), ...x.filter((c) => !before.some((b) => b.code === c.code) && !p.ungraded.some((u) => u.code === c.code))]);
      setNowOk(false);
    }
    setError(null);
    openQuestion('read');
  };
  const acceptTranscript = () => {
    if (!differs) return;
    const b = withSchool({ ...basic, year: differs.year ?? year }, differs.school ?? school);
    setBasic(b);
    setMatchOk(true);
    advance(b, { differs: false, match: true }, true);
  };

  const finish = () => {
    const missing = nextQuestion(facts);
    if (missing !== 'done') return openQuestion(missing);
    // 마침으로 읽은 과목을 이번 학기 수강 중에도 직접 넣었으면 같은 학기가 둘로 갈라진다. 그 학기를 수강 중으로 둔다(결정 78)
    const settled = parse ? holdOpenTerm(parse, taking.map((c) => c.code)) : null;
    const mine = settled && settled.held.length > 0 ? make(settled.parse) : student;
    const enrolled = [...taking.map((c) => ({ code: c.code, area: areaOf(c) })), ...(settled?.held ?? []).filter((c) => !taking.some((e) => e.code === c.code)).map((c) => ({ code: c.code, area: c.area }))];
    if (!mine) return setError(t.basic.bundleError);
    const problem = bundleProblem(cur, mine);
    if (problem) return setError(problem);
    const readCourses = mine.records.length + mine.customRecords.length;
    // 성적표 없이 지난 학번으로 끝내면 입학한 학기부터 계획이 놓여 졸업 시기가 지난 날짜로 나온다
    if (!freshman && year < thisYear && readCourses === 0) {
      setError(t.basic.noRecords);
      return openQuestion('paste');
    }
    markGuideSeen();
    if (!inScene) keepDraft(null);
    const info: MyInfo = { student: mine, enrolled: freshman ? [] : enrolled, goals: { jobId: jobId || undefined, jobText: jobId === 'own' ? jobText.trim() || undefined : undefined, targetTerm: freshman || !target ? undefined : target, interests: freshman ? [] : interests }, readCourses };
    // 신입생도 재학생도 빈 로드맵에서 하나씩 짠다(AO-1, D-079). 마친 학기와 지금 듣는 과목만 들어 있고, 나머지는 학생이 "자동으로 채우기"를 눌러야 채운다. 1학년은 필수 교양만 미리 넣는다(D-088)
    saveMe(info, 'roadmap', { ...startRoadmap(mine, buildInitialRoadmap('me', mine, info.enrolled)), title: build.title, ...(jobId && jobId !== 'own' ? { goalJobId: jobId } : {}) });
  };

  const short = at === 'school' || at === 'first' || at === 'second' || at === 'done' ? shortNote(basic, year) : null;
  const unsure = (
    <SmallLink name="unsure" onClick={() => {
        if (!inScene) leaveForTracks();
        go('explore');
      }}>
      {start.unsure}
    </SmallLink>
  );
  const notice = (body: string) => (
    <p className="mb-2 flex items-start gap-1 text-caption text-ink" data-short-list>
      <Icon name="alert" size={16} className="mt-0.5 flex-none text-warn" />
      {body}
    </p>
  );
  const nextButton = (ready: boolean, label: string = start.next, onClick: () => void = () => advance()) => (
    <BigButton onClick={onClick} disabled={!ready} guide="entry-next">
      {label}
    </BigButton>
  );

  /** 지금 질문: 제목 · 한 문장 · 답하는 칸 하나 · 아래 큰 단추 */
  const question = ((): { title: string; sub?: string | null; body: ReactNode; foot: ReactNode } => {
    if (at === 'who')
      return {
        title: start.who.title,
        body: (
          <>
            <div className="space-y-3">
              <Pick id="freshman" on={freshman === true} onClick={() => pickWho(true)} label={start.who.freshman} note={start.who.freshmanSub(freshmanYear(todayIso()))} />
              <Pick id="current" on={freshman === false} onClick={() => pickWho(false)} label={start.who.current} note={start.who.currentSub} />
            </div>
            {me && (
              <p className="mt-6 text-caption text-muted">
                {t.reenterSub} ·{' '}
                <button
                  type="button"
                  onClick={() => {
                    setBasic(FIRST);
                    clearMe();
                  }}
                  className="min-h-[44px] font-bold text-blue underline underline-offset-4"
                >
                  {t.clearMine}
                </button>
              </p>
            )}
          </>
        ),
        foot: nextButton(freshman !== null),
      };

    if (at === 'year')
      return {
        title: start.year.title,
        body: (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {years.map((y) => (
                <Pick key={y} id={String(y)} on={basic.year === y} onClick={() => pickYear(y)} label={start.year.option(y)} />
              ))}
            </div>
            {!freshman && (
              <p className="mt-4 text-caption text-muted" data-transfer-note>
                {t.basic.transfer}
              </p>
            )}
          </>
        ),
        foot: nextButton(basic.year !== null),
      };

    if (at === 'school') {
      const found = schoolOptions(schools, (id) => unitsOfAffiliation(directory, cur, id, offered), find);
      return {
        title: start.school.title,
        body: (
          <>
            <FindField value={find} onChange={setFind} label={start.school.find} />
            {found.length === 0 && <p role="status" className="text-body text-muted">{start.noMatch}</p>}
            <ul className="space-y-2">
              {found.map((o) => (
                <li key={o.id}>
                  <Pick id={o.id} on={o.id === school} onClick={() => choose(withSchool(basic, o.id))} label={o.label} note={o.note} />
                </li>
              ))}
            </ul>
          </>
        ),
        foot: (
          <>
            {short && notice(short)}
            {nextButton(school !== '')}
          </>
        ),
      };
    }

    if (at === 'first')
      return {
        title: deptSchool ? start.first.dept : start.first.title,
        sub: school === OPEN_MAJOR ? (freshman ? openMajor.freshman : openMajor.current) : start.first.sub,
        body: <PickList key={school} groups={firstGroups(directory, school, units) ?? [{ label: school, options: units }]} value={slots.primary} onPick={pickFirst} />,
        foot: (
          <>
            {short ? notice(short) : unsure}
            {nextButton(slots.primary !== '')}
          </>
        ),
      };

    if (at === 'second')
      return {
        title: isDept ? start.second.dept : start.second.title,
        sub: start.first.sub,
        body: (
          <PickList
            key={slots.primary}
            groups={secondGroups(directory, cur, school, slots.primary, offered)}
            value={slots.secondary}
            onPick={pickOther}
            top={isDept ? <Pick id={NO_SECOND} on={!slots.secondary && !rolesOf(year, program).includes('secondary')} onClick={() => pickOther(NO_SECOND)} label={start.second.one} note={start.second.oneSub} /> : undefined}
          />
        ),
        foot: (
          <>
            {short ? notice(short) : !isDept && unsure}
            {nextButton(secondOk({ ...basic, secondSeen: true }, year), start.next, () => {
              const b = { ...basic, secondSeen: true };
              setBasic(b);
              advance(b);
            })}
          </>
        ),
      };

    if (at === 'job')
      return {
        title: start.job.title,
        sub: start.job.sub,
        body: (
          <>
            <Pick id="none" on={picked === ''} onClick={() => choose({ ...basic, job: '' })} label={start.job.none} />
            <div className="mt-6">
              {/* 고른 것을 다시 누르면(빈 값) 그대로 두고 다음으로 */}
              <JobPicker groups={jobs} value={jobId} onPick={(id) => choose({ ...basic, job: id || jobId })}>
                {!freshman && (
                  <Chip on={jobId === 'own'} onClick={() => setBasic({ ...basic, job: jobId === 'own' ? '' : 'own' })}>
                    {t.goal.jobOwn}
                  </Chip>
                )}
              </JobPicker>
              {jobId === 'own' && <input value={jobText} onChange={(e) => setJobText(e.target.value.slice(0, 60))} placeholder={t.goal.jobPlaceholder} aria-label={t.goal.jobOwn} className={`mt-2 w-full ${FIELD}`} />}
            </div>
          </>
        ),
        foot: nextButton(facts.job && (jobId !== 'own' || jobText.trim() !== '')),
      };

    if (at === 'paste')
      return {
        title: start.paste.title,
        sub: start.paste.how,
        body: (
          <>
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
              placeholder={t.paste.placeholder}
              aria-label={start.paste.title}
              spellCheck={false}
              autoComplete="off"
              data-guide="entry-paste"
              className="h-56 w-full rounded-box border border-field bg-card p-4 font-mono text-caption text-ink"
            />
            <p className="mt-2 flex items-start gap-1 text-caption text-muted">
              <Icon name="info" size={16} className="mt-0.5 flex-none" />
              {t.privacy}
            </p>
          </>
        ),
        foot: (
          <>
            {year >= thisYear ? (
              <SmallLink
                name="no-grades"
                onClick={() => {
                  setNoGrades(true);
                  setParsed(null);
                  advance(basic, { paste: true, parsed: false });
                }}
              >
                {start.paste.none}
              </SmallLink>
            ) : (
              !parse && (
                <SmallLink name="trial" onClick={() => go('login')}>
                  {start.paste.trial}
                </SmallLink>
              )
            )}
            <BigButton onClick={read} disabled={!text.trim()} guide="entry-read">
              {t.paste.read}
            </BigButton>
          </>
        ),
      };

    if (at === 'read' && parse) {
      const view = buildTranscriptView(parse, known, isDept);
      const report = student ? previewReport(cur, student) : null;
      const warn = [view.any && view.overall.tone === 'warn' ? view.overall.text : null, view.heavy, view.unread.length > 0 ? t.paste.unreadTitle(view.unread.length) : null].filter((x): x is string => x !== null);
      return {
        title: view.any ? start.read.title(view.summary) : start.read.onlyNow(parse.ungraded.length),
        sub: view.any ? (view.overall.status === 'match' ? t.paste.status.match : null) : start.read.onlyNowSub,
        body: (
          <div className="space-y-4">
            {warn.map((w) => (
              <p key={w} className="flex items-start gap-1 text-body font-semibold text-warn" data-read-warn>
                <Icon name="alert" size={20} className="mt-0.5 flex-none" />
                {w}
              </p>
            ))}
            <UnknownCourses view={view} choices={choices} setChoices={setChoices} />
            <Fold open={open} onToggle={setOpen} label={start.read.details} name="read-details">
              <ReadDetails view={view} compare={report ? buildSchoolCompare(parse, report, isDept) : null} />
            </Fold>
          </div>
        ),
        foot: (
          <>
            <SmallLink name="paste-again" onClick={() => openQuestion('paste')}>
              {start.read.again}
            </SmallLink>
            {nextButton(true, start.read.yes, () => {
              setReadOk(true);
              advance(basic, { read: true });
            })}
          </>
        ),
      };
    }

    if (at === 'match' && differs)
      return {
        title: start.match.title(differs.what),
        sub: start.match.sub,
        body: (
          <div className="space-y-3">
            <Pick id="use" on={false} onClick={acceptTranscript} label={start.match.use} />
            <Pick
              id="keep"
              on={matchOk}
              onClick={() => {
                setMatchOk(true);
                advance(basic, { match: true });
              }}
              label={start.match.keep}
              note={[start.year.option(year), schoolName(directory, school)].join(' · ')}
            />
          </div>
        ),
        foot: nextButton(matchOk),
      };

    if (at === 'now') {
      const found = searchCourses(cur, query).filter((o) => !taking.some((c) => c.code === o.id));
      return {
        title: taking.length > 0 ? start.now.check : start.now.title,
        sub: parsed && parsed.held > 0 ? records.held(parsed.held) : null,
        body: (
          <>
            {taking.length > 0 && (
              <ul className="mb-4 divide-y divide-line-soft" data-taking>
                {taking.map((c) => (
                  <li key={c.code} className="flex min-h-[56px] items-center gap-2">
                    <span className="min-w-0 flex-1">
                      <span className="block text-body font-bold text-deep">{courseName(c.code)}</span>
                      <span className="block text-caption text-muted">
                        {c.code} · {(isDept ? t.paste.areaDept : t.paste.area)[areaOf(c)]}
                      </span>
                    </span>
                    <button type="button" aria-label={start.now.pull(courseName(c.code))} className="hdh-press min-h-[44px] px-2 text-caption font-semibold text-ink underline underline-offset-4" onClick={() => setTaking((x) => x.filter((y) => y.code !== c.code))}>
                      {t.term.remove}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <FindField value={query} onChange={setQuery} label={t.term.search} />
            {query.trim() && found.length === 0 && <p role="status" className="text-body text-muted">{t.term.noMatch}</p>}
            {query.trim() && (
              <ul className="space-y-2">
                {found.map((o) => (
                  <li key={o.id}>
                    <Pick
                      id={o.id}
                      on={false}
                      onClick={() => {
                        setTaking((x) => [...x, { code: o.id, area: null }]);
                        setQuery('');
                      }}
                      label={o.label}
                    />
                  </li>
                ))}
              </ul>
            )}
          </>
        ),
        foot: nextButton(true, taking.length > 0 ? start.now.yes : start.now.none, () => {
          setNowOk(true);
          setQuery('');
          advance(basic, { now: true });
        }),
      };
    }

    if (at === 'points')
      return {
        title: start.points.title,
        sub: start.points.sub,
        body: <PointsField points={points} setPoints={setPoints} />,
        foot: nextButton(true, points === '' ? start.points.later : start.next, () => {
          setPointsOk(true);
          advance(basic, { points: true });
        }),
      };

    const earned = parse ? buildTranscriptView(parse, known, isDept) : null;
    const nameOf = (id: string) => cur.units.get(id)?.name ?? '';
    const rows = summaryRows({
      freshman: freshman === true,
      year,
      school: schoolName(directory, school),
      first: units.length > 1 ? nameOf(slots.primary) || start.done.pick : null,
      second: slotIds.secondary ? nameOf(slotIds.secondary) : facts.asksSecond && !facts.second ? 'missing' : 'none',
      dept: isDept,
      job: jobName,
      record: earned?.any ? { courses: earned.courses.length, credits: earned.courses.reduce((n, c) => n + c.credits, 0) } : null,
      now: taking.length,
      points: points === '' ? null : Number(points),
    });
    const yearNote = yearRuleNote(cur, year);
    return {
      title: start.done.title,
      body: (
        <>
          <dl className="divide-y divide-line-soft" data-start-summary>
            {rows.map((r) => (
              <div key={r.q} className="flex min-h-[48px] items-center gap-2" data-row={r.q}>
                <dt className="w-24 flex-none text-caption text-muted">{r.label}</dt>
                <dd className="flex min-w-0 flex-1 items-center gap-2 text-body font-bold text-deep">
                  <span className="min-w-0 flex-1">{r.value}</span>
                  <button type="button" aria-label={start.editOf(r.label)} onClick={() => openQuestion(r.q)} className="hdh-press min-h-[44px] flex-none px-2 text-caption font-semibold text-ink underline underline-offset-4">
                    {start.edit}
                  </button>
                </dd>
              </div>
            ))}
          </dl>
          {yearNote && (
            <p className="mt-2 text-caption text-muted" data-year-note>
              {yearNote}
            </p>
          )}
          {!freshman && (
            <Fold open={open} onToggle={setOpen} label={start.done.more} name="more">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-caption text-muted">
                  {t.basic.program}
                  <Select label={t.basic.program} value={program} onChange={(v) => setBasic({ ...basic, major: pickProgram(major, v) })} className="mt-1 w-full">
                    {programOptions(cur, year).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </Select>
                </label>
                {rolesOf(year, program).includes('minor') && (
                  <label className="text-caption text-muted">
                    {t.basic.slot.minor}
                    <Select label={t.basic.slot.minor} value={slots.minor} onChange={(v) => setBasic({ ...basic, major: { program, slots: { ...slots, minor: v } } })} className="mt-1 w-full">
                      <option value="">-</option>
                      {secondGroups(directory, cur, school, slots.primary, offered).map((g) => (
                        <optgroup key={g.label} label={g.label}>
                          {g.options.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </Select>
                  </label>
                )}
                <label className="text-caption text-muted">
                  {t.goal.target}
                  <Select label={t.goal.target} value={target} onChange={setTarget} className="mt-1 w-full">
                    <option value="">{t.goal.targetNone}</option>
                    {targetTerms(nextTermAfter(parse, nowTerm ? `${nowTerm.year}-${nowTerm.semester}` : `${thisYear}-1`)).map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                </label>
                <label className="text-caption text-muted">
                  {t.term.leave}
                  <input type="number" min={0} max={12} inputMode="numeric" value={leave} onChange={(e) => setLeave(e.target.value)} placeholder={String(gapsOf(parse))} className={`mt-1 w-full ${FIELD}`} />
                  <span className="mt-1 block">{t.term.leaveHint(gapsOf(parse))}</span>
                </label>
                <div className="text-caption text-muted">
                  {t.goal.interests}
                  <div className="mt-1 flex flex-wrap gap-2">
                    {t.goal.interestOptions.map((x) => (
                      <Chip key={x} on={interests.includes(x)} onClick={() => setInterests((all) => (all.includes(x) ? all.filter((y) => y !== x) : [...all, x]))}>
                        {x}
                      </Chip>
                    ))}
                  </div>
                </div>
              </div>
            </Fold>
          )}
        </>
      ),
      foot: (
        <>
          {short && notice(short)}
          <p className="mb-2 text-center text-caption text-muted">{t.storedHere}</p>
          {nextButton(true, start.done.go, finish)}
        </>
      ),
    };
  })();

  return (
    <QuestionFrame
      id={at}
      progress={progressOf(at, facts)}
      onBack={() => back() || (nav.canGoBack ? nav.back() : go('home'))}
      title={question.title}
      sub={question.sub}
      inScene={inScene}
      foot={
        <>
          {error && (
            <div className="mb-2" role="alert">
              <Note>{error}</Note>
            </div>
          )}
          {question.foot}
        </>
      }
    >
      {question.body}
    </QuestionFrame>
  );
}

const gapsOf = (parse: TranscriptParse | null) => inferGaps(parse ?? EMPTY).reduce((n, g) => n + g.terms, 0);

/** 접어 둔 것: 보고 싶을 때만 편다 */
function Fold({ open, onToggle, label, name, children }: { open: string | null; onToggle: (name: string | null) => void; label: string; name: string; children: ReactNode }) {
  const on = open === name;
  return (
    <div>
      <button type="button" aria-expanded={on} aria-controls={`start-${name}`} data-start-fold={name} onClick={() => onToggle(on ? null : name)} className="hdh-press flex min-h-[48px] w-full items-center justify-between gap-2 text-left text-body font-bold text-ink">
        {label}
        <Icon name="chevron-down" size={20} className="hdh-chevron flex-none" />
      </button>
      <Collapse open={on} id={`start-${name}`} className="pb-4 pt-2">
        {children}
      </Collapse>
    </div>
  );
}

/** 비교과 포인트: 숫자를 적거나 학교 화면을 붙여 넣는 한 칸. 붙여 넣은 글에서 졸업 인정 점수를 찾으면 글은 지우고 숫자만 남긴다 */
function PointsField({ points, setPoints }: { points: string; setPoints: (v: string) => void }) {
  const p = entrySelf.points;
  const [text, setText] = useState(points);
  const view = pointsPasteView(text);
  const write = (v: string) => {
    const read = pointsPasteView(v)?.points ?? null;
    setText(read === null ? v : String(read));
    setPoints(read === null ? '' : String(read));
  };
  return (
    <div data-points-paste>
      <textarea value={text} onChange={(e) => write(e.target.value)} rows={1} inputMode="numeric" placeholder={start.points.placeholder} aria-label={p.number} spellCheck={false} autoComplete="off" className={`h-14 w-full resize-none py-3 text-section ${FIELD}`} />
      <p role="status" className={`mt-2 text-caption font-semibold ${view?.ok ? 'text-success' : 'text-warn'}`}>
        {view ? view.note : p.blank}
      </p>
    </div>
  );
}
