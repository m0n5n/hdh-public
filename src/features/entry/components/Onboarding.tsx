'use client';

// 처음 온 학생 시작 흐름(M-1): 기본 정보 → 성적표 붙여넣기 → 이번 학기 → 목표. 단계마다 뒤로 가기·건너뛰기.
// 성적표 인식은 브라우저 안에서만 한다(lib/entry). 붙여 넣은 글과 이름·학번은 저장하지 않는다.
import { useMemo, useState } from 'react';
import { buildStudent, type Profile, type UnknownChoice } from '@/lib/entry/build-student';
import { OPEN_MAJOR } from '@/lib/curriculum/directory';
import { inferGaps, holdOpenTerm, parseTranscript, type TranscriptParse } from '@/lib/entry/parse-transcript';
import type { Area } from '@/lib/curriculum/schema';
import type { InProgressCourse } from '@/lib/roadmap';
import { blankRoadmap, buildInitialRoadmap, courseName, cur, directory, thisSemester, todayIso } from '@/features/demo/data';
import { loadJobs } from '@/lib/career';
import { loadPageCareers } from '@/lib/career/pageCareers';
import { loadTrackCareers } from '@/lib/career/trackCareers';
import { useApp, type MyInfo } from '@/features/demo/appContext';
import {
  admissionYears,
  freshmanProgram,
  NO_SECOND,
  pickAffiliationMajors,
  pickPrimary,
  pickProgram,
  pickSecond,
  type MajorPick,
  freshmanYear,
  yearRuleNote,
  affiliationOptions,
  buildSchoolCompare,
  buildTranscriptView,
  bundleProblem,
  collegeOfUnit,
  currentUnits,
  firstGroups,
  guessArea,
  jobGroups,
  nextTermAfter,
  pickedJob,
  pointsPasteView,
  previewReport,
  programOptions,
  searchCourses,
  secondGroups,
  settleAreas,
  shortCourseList,
  targetTerms,
  unitsOfAffiliation,
  type OptionGroup,
} from '@/features/entry/viewModel';
import { Button, Card, Chip, FIELD, Mark, Note, PageTitle, Select, Tag } from '@/components/ui';
import { Illustration } from '@/components/illustrations/Isometric';
import { ILLUSTRATION_SLOT } from '@/components/illustrations/slots';
import { Icon } from '@/components/icons';
import { entrySelf } from '@/content/entrySelf';
import { openMajor } from '@/content/openMajor';
import { records } from '@/content/records';
import { singleMajor } from '@/content/singleMajor';
import { build } from '@/content/build';
import { ko } from '@/content/ko';
import { markGuideSeen } from '@/features/home/guide';
import { JobPicker } from './JobPicker';

const t = ko.entry;
const known = (code: string) => cur.catalog.has(code);
const EMPTY: TranscriptParse = { header: { admissionYear: null, affiliation: null, gradeYear: null }, terms: [], courses: [], ungraded: [], overall: null, schoolCategories: null, unitRows: [], unreadLines: [] };
type Role = 'primary' | 'secondary' | 'minor';
const omit = <T,>(o: Record<string, T>, key: string): Record<string, T> => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));

// 목표 직무 목록: 고른 트랙 · 학과의 트랙가이드북 진로와 직무 → 키워드 대응표(src/data/career/jobs.json). 로드맵의 목표 시트와 같은 두 자료다. 고른 직무는 로드맵의 목표가 된다
const JOBS = loadJobs();
const CAREERS = loadTrackCareers();

function Options({ groups }: { groups: readonly OptionGroup[] }) {
  return groups.map((g) => (
    <optgroup key={g.label} label={g.label}>
      {g.options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </optgroup>
  ));
}

/** 학교 홈페이지에 과목이 일부만 있는 전공(계약학과): 로드맵의 빈칸은 학과에 확인할 것이라고 고를 때 알린다 */
function ShortList({ text }: { text: string }) {
  return (
    <p className="mt-2 flex items-start gap-1 text-caption text-ink" data-short-list>
      <Icon name="alert" size={16} className="mt-0.5 flex-none text-warn" />
      {text}
    </p>
  );
}

export function Onboarding() {
  const { saveMe, me, clearMe, go } = useApp();
  const thisYear = Number(todayIso().slice(0, 4));
  const nowTerm = thisSemester();
  const [step, setStep] = useState(0);
  // 신입생 시작(AK-2): 성적표 없이 입학연도 · 학부 · 관심 진로만 받고 바로 4년 초안
  const [freshman, setFreshman] = useState(false);
  // 1단계
  const [year, setYear] = useState(Math.min(thisYear, 2024));
  // 신입생에게는 지금 뽑는 트랙만 보인다. 재학생은 옛 트랙도 듣고 있을 수 있어 모두 보인다
  const offered = useMemo(() => currentUnits(cur, CAREERS, freshman ? year : 0), [freshman, year]);
  const affiliations = useMemo(() => affiliationOptions(directory, cur, offered), [offered]);
  const [affiliation, setAffiliation] = useState(affiliations[0]?.id ?? '');
  const programs = programOptions(cur, year);
  const [program, setProgram] = useState(programs[0]?.id ?? 'convergence-1');
  const units = unitsOfAffiliation(directory, cur, affiliation, offered);
  const [slots, setSlots] = useState<Record<Role, string>>({ primary: units[0]?.id ?? '', secondary: units[1]?.id ?? '', minor: '' });
  const [prefilled, setPrefilled] = useState(false);
  // 2단계
  const [text, setText] = useState('');
  const [parse, setParse] = useState<TranscriptParse | null>(null);
  /** 성적이 덜 나와 수강 중으로 둔 과목 수 */
  const [held, setHeld] = useState(0);
  const [yearAnswered, setYearAnswered] = useState(false);
  const [choices, setChoices] = useState<Record<string, UnknownChoice>>({});
  // 3단계
  const [enrolled, setEnrolled] = useState<(InProgressCourse & { area: Area })[]>([]);
  const [query, setQuery] = useState('');
  const [leave, setLeave] = useState('');
  const [points, setPoints] = useState('');
  const [pointsText, setPointsText] = useState('');
  // 4단계
  const [picked, setPicked] = useState<string>('');
  const [jobText, setJobText] = useState('');
  const [target, setTarget] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const roles = programs.find((p) => p.id === program)?.roles ?? ['primary'];
  const isDept = cur.units.get(slots.primary)?.kind === 'department';
  const shownRoles: Role[] = isDept && program === 'deep' ? ['primary', 'secondary'] : roles;
  const slotIds: Profile['slots'] = { primary: slots.primary, ...((freshman || roles.includes('secondary')) && slots.secondary ? { secondary: slots.secondary } : {}), ...(!freshman && roles.includes('minor') && slots.minor ? { minor: slots.minor } : {}) };
  const groups = jobGroups(cur, CAREERS, JOBS, [slotIds.primary, slotIds.secondary], loadPageCareers());
  // 트랙을 바꿔 목록에 없어진 진로는 고르지 않은 것으로 본다
  const job = pickedJob(groups, picked);
  const jobId = picked === 'own' ? picked : (job?.id ?? '');
  const profile: Profile = {
    displayName: t.meName,
    admissionYear: year,
    affiliation,
    college: collegeOfUnit(directory, slots.primary),
    program: freshman ? freshmanProgram(slots.secondary) : program,
    slots: slotIds,
    leaveTerms: leave === '' ? undefined : Math.max(0, Math.min(12, Number(leave) || 0)),
    extracurricularPoints: points === '' ? undefined : Math.max(0, Math.floor(Number(points) || 0)),
    targetJob: jobId === 'own' ? jobText.trim() || undefined : job?.name,
  };
  // 고른 값이 바뀔 때마다 다시 만든다(과목 수십 개라 가볍다)
  const made = (() => {
    try {
      return settleAreas(cur, buildStudent(parse ?? EMPTY, profile, choices), parse ?? EMPTY);
    } catch {
      return null;
    }
  })();

  const student = made;

  const pickMajors = (next: MajorPick) => {
    setProgram(next.program);
    setSlots(next.slots);
  };
  const pickAffiliation = (a: string) => {
    setAffiliation(a);
    const list = unitsOfAffiliation(directory, cur, a, offered);
    // 신입생(AN-1): 트랙을 저절로 고르지 않는다. 고를 것이 하나뿐인 학과만 그 학과로 둔다
    if (freshman) return setSlots({ primary: list.length === 1 ? list[0].id : '', secondary: '', minor: '' });
    // 상상력인재학부는 어느 전공인지 알 수 없어 첫 전공을 대신 고르지 않는다
    if (a === OPEN_MAJOR) return pickMajors({ program: 'convergence-1', slots: { primary: '', secondary: '', minor: '' } });
    pickMajors(pickAffiliationMajors(cur, { program, slots }, list));
  };
  const read = () => {
    const { parse: p, held: open } = holdOpenTerm(parseTranscript(text));
    setHeld(open.length);
    setParse(p);
    setChoices({});
    setYearAnswered(false);
    // 수강 중(성적 없음) 과목은 3단계에 미리 넣는다
    if (p.ungraded.length > 0 && enrolled.length === 0) setEnrolled(p.ungraded.map((c) => ({ code: c.code, area: c.area })));
  };
  const acceptYear = () => {
    if (!parse) return;
    if (parse.header.admissionYear) setYear(parse.header.admissionYear);
    const a = parse.header.affiliation;
    // 성적표의 소속이 상상력인재학부면 1단계에서 고른 전공은 그대로 두고 소속만 맞춘다
    if (a === OPEN_MAJOR) setAffiliation(a);
    else if (a && affiliations.some((o) => o.id === a) && a !== affiliation) pickAffiliation(a);
    setPrefilled(true);
    setYearAnswered(true);
  };
  const finish = () => {
    markGuideSeen();
    // 마침으로 읽은 과목을 이번 학기 수강 중에도 직접 넣었으면 같은 학기가 둘로 갈라진다. 그 학기를 수강 중으로 둔다(결정 78)
    const settled = parse ? holdOpenTerm(parse, enrolled.map((c) => c.code)) : null;
    const student = settled && settled.held.length > 0 ? settleAreas(cur, buildStudent(settled.parse, profile, choices), settled.parse) : made;
    const taking = [...enrolled, ...(settled?.held ?? []).filter((c) => !enrolled.some((e) => e.code === c.code))];
    if (!student) return setError(t.basic.bundleError);
    const problem = bundleProblem(cur, student);
    if (problem) {
      setError(problem);
      setStep(0);
      return;
    }
    // 성적표 없이 지난 학번으로 끝내면 입학한 학기부터 계획이 놓여 졸업 시기가 지난 날짜로 나온다
    if (!freshman && year < thisYear && student.records.length + student.customRecords.length === 0) {
      setError(t.basic.noRecords);
      setStep(1);
      return;
    }
    const info: MyInfo = {
      student,
      enrolled: taking.map((c) => ({ code: c.code, area: c.area })),
      goals: { jobId: jobId || undefined, jobText: jobId === 'own' ? jobText.trim() || undefined : undefined, targetTerm: target || undefined, interests },
      readCourses: student.records.length + student.customRecords.length,
    };
    // 신입생은 빈 로드맵에서 하나씩 짠다(AO-1). 이수 내역이 있는 학생은 남은 학기를 채운 답을 먼저 본다
    if (freshman) saveMe(info, 'roadmap', { ...blankRoadmap(student, buildInitialRoadmap('me', student, [])), title: build.title, ...(jobId && jobId !== 'own' ? { goalJobId: jobId } : {}) });
    else saveMe(info);
  };
  const firsts = firstGroups(directory, affiliation, units);
  const seconds = secondGroups(directory, cur, affiliation, slots.primary, offered);
  const short = made ? shortCourseList(cur, made) : null;
  const next = () => (step === 3 || freshman ? finish() : setStep(step + 1));
  const f = t.freshman;
  // 트랙은 두 개를 골라야 4년 계획을 만든다. 학과는 학과 전공만으로도 된다(심화전공)
  const freshmanReady = !!slots.primary && (isDept || !!slots.secondary);
  // 트랙제는 두 번째 트랙까지, 상상력인재학부는 첫 전공부터 직접 골라야 한다
  const basicReady = !!slots.primary && (!roles.includes('secondary') || !!slots.secondary);
  const yearNote = yearRuleNote(cur, year);
  // 입학연도를 바꾸면 그 해에 고를 수 없는 옛 트랙은 비운다
  const pickFreshmanYear = (y: number) => {
    const ok = currentUnits(cur, CAREERS, y);
    setYear(y);
    if (affiliation && !affiliationOptions(directory, cur, ok).some((o) => o.id === affiliation)) setAffiliation('');
    setSlots((v) => ({ ...v, primary: v.primary && ok(v.primary) ? v.primary : '', secondary: v.secondary && ok(v.secondary) ? v.secondary : '' }));
  };
  const toggleFreshman = () => {
    const on = !freshman;
    setFreshman(on);
    if (on) {
      setYear(freshmanYear(todayIso()));
      setParse(null);
      setAffiliation('');
      setSlots({ primary: '', secondary: '', minor: '' });
    } else {
      setYear(Math.min(thisYear, 2024));
      const first = affiliations[0]?.id ?? '';
      const list = unitsOfAffiliation(directory, cur, first);
      setAffiliation(first);
      pickMajors(pickAffiliationMajors(cur, { program, slots: { primary: '', secondary: '', minor: '' } }, list));
    }
  };

  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <PageTitle title={freshman ? f.pageTitle : t.title} sub={freshman ? f.title : `${t.progress(step + 1, 4)} · ${t.steps[step]}`} />
        {/* 온보딩 단계 머리의 일러스트 자리(D-014, 한 화면에 하나). 휴대폰에서는 자리를 아끼려고 숨긴다 */}
        <Illustration name={ILLUSTRATION_SLOT.onboarding} size={88} className="hidden flex-none md:block" />
      </div>
      <div className="mb-3">
        <Chip on={freshman} onClick={toggleFreshman}>
          <span data-freshman-toggle>{f.toggle}</span>
        </Chip>
      </div>
      <div className={`mb-4 ${freshman ? 'hidden' : ''}`} data-tour="entry-steps" data-guide="entry-steps">
        <div className="flex gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step + 1} aria-label={t.progress(step + 1, 4)}>
          {t.steps.map((name, i) => (
            <div key={name} className="min-w-0 flex-1">
              <div className={`h-2 rounded-full ${i <= step ? 'bg-blue' : 'bg-tint'}`} />
              <p className={`mt-1 truncate text-caption ${i === step ? 'font-bold text-deep' : 'text-muted'}`}>{name}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 flex items-start gap-1 text-caption text-muted">
          <Icon name="info" size={16} className="mt-0.5 flex-none" />
          {t.privacy}
        </p>
        {me && (
          <p className="mt-1 text-caption text-muted">
            {t.reenterSub} ·{' '}
            <button type="button" onClick={clearMe} className="min-h-[44px] font-bold text-blue underline underline-offset-4">
              {t.clearMine}
            </button>
          </p>
        )}
      </div>
      {error && (
        <div className="mb-4">
          <Note title={error}>{t.basic.sub}</Note>
        </div>
      )}

      {freshman && (
        <Card>
          <div data-freshman-form>
            <p className="text-section text-deep">{f.title}</p>
            <p className="mb-4 text-caption text-muted">{affiliation === OPEN_MAJOR ? openMajor.sub : isDept ? f.subDept : f.sub}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-caption text-muted">
                {t.basic.year}
                <Select label={t.basic.year} value={String(year)} onChange={(v) => pickFreshmanYear(Number(v))} className="mt-1 w-full">
                  {admissionYears(cur, Math.max(thisYear, freshmanYear(todayIso()))).map((y) => (
                    <option key={y} value={y}>
                      {t.basic.yearOption(y)}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="text-caption text-muted">
                {t.basic.affiliation}
                <Select label={t.basic.affiliation} value={affiliation} onChange={pickAffiliation} className="mt-1 w-full">
                  <option value="">{f.pick}</option>
                  {affiliations.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </Select>
              </label>
            </div>
            {yearNote && (
              <p className="mt-2 text-caption text-muted" data-year-note>
                {yearNote}
              </p>
            )}
            {affiliation === OPEN_MAJOR && <p className="mt-2 text-caption text-muted" data-open-major>{openMajor.freshman}</p>}
            {affiliation && units.length === 0 && <p className="mt-2 text-caption text-muted">{t.basic.noUnits}</p>}
            {affiliation && units.length > 0 && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2" data-freshman-tracks>
                {(['primary', 'secondary'] as const).map((role) => {
                  return (
                    <label key={role} className="text-caption text-muted">
                      {(isDept ? f.slotDept : f.slot)[role]}
                      <Select label={(isDept ? f.slotDept : f.slot)[role]} value={slots[role]} onChange={(v) => setSlots((s) => ({ ...s, [role]: v, ...(role === 'primary' && s.secondary === v ? { secondary: '' } : {}) }))} className="mt-1 w-full">
                        <option value="">{role === 'secondary' && isDept ? singleMajor.none : f.pick}</option>
                        {role === 'secondary' ? (
                          <Options groups={seconds} />
                        ) : firsts ? (
                          <Options groups={firsts} />
                        ) : (
                          units.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.label}
                            </option>
                          ))
                        )}
                      </Select>
                    </label>
                  );
                })}
              </div>
            )}
            {short && <ShortList text={short} />}
            <button type="button" data-freshman-unsure onClick={() => go('explore')} className="mt-2 min-h-[44px] text-left text-caption font-bold text-blue">
              {f.unsure}
            </button>
            <p className="mt-4 text-body font-bold text-deep">{f.job}</p>
            <JobPicker groups={groups} value={jobId} onPick={setPicked} />
            <p className="mt-4 text-caption text-muted">{t.storedHere}</p>
          </div>
        </Card>
      )}

      {!freshman && step === 0 && (
        <Card>
          <p className="text-section text-deep">{t.basic.title}</p>
          <p className="text-caption text-muted">{t.basic.sub}</p>
          <p className="mb-4 text-caption text-muted" data-transfer-note>{t.basic.transfer}</p>
          {prefilled && <p className="mb-2 text-caption font-semibold text-blue">{t.basic.fromTranscript}</p>}
          {yearNote && <p className="mb-2 text-caption text-muted" data-year-note>{yearNote}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-caption text-muted">
              {t.basic.year}
              <Select label={t.basic.year} value={String(year)} onChange={(v) => setYear(Number(v))} className="mt-1 w-full">
                {admissionYears(cur, thisYear).map((y) => (
                  <option key={y} value={y}>
                    {t.basic.yearOption(y)}
                  </option>
                ))}
              </Select>
            </label>
            <label className="text-caption text-muted">
              {t.basic.affiliation}
              <Select label={t.basic.affiliation} value={affiliation} onChange={pickAffiliation} className="mt-1 w-full">
                {affiliations.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="text-caption text-muted">
              {t.basic.program}
              <Select label={t.basic.program} value={program} onChange={(v) => pickMajors(pickProgram({ program, slots }, v))} className="mt-1 w-full">
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </label>
            {shownRoles.map((role) => {
              // 학과 학생은 제2전공 칸에서 바로 "없음"을 고른다(이수 과정 이름을 몰라도 되게)
              const canSkip = role === 'secondary' && isDept;
              const pick = (v: string) => pickMajors(role === 'primary' ? pickPrimary(cur, { program, slots }, v) : canSkip ? pickSecond({ program, slots }, v) : { program, slots: { ...slots, [role]: v } });
              return (
                <label key={role} className="text-caption text-muted">
                  {t.basic.slot[role]}
                  <Select label={t.basic.slot[role]} value={canSkip && program === 'deep' ? NO_SECOND : slots[role]} onChange={pick} className="mt-1 w-full">
                    {role === 'primary' && !slots.primary && <option value="">{f.pick}</option>}
                    {role !== 'primary' && !(canSkip && (program === 'deep' || slots.secondary)) && <option value="">{canSkip ? f.pick : '-'}</option>}
                    {canSkip && <option value={NO_SECOND}>{singleMajor.none}</option>}
                    {role !== 'primary' ? (
                      <Options groups={seconds} />
                    ) : firsts ? (
                      <Options groups={firsts} />
                    ) : (
                      units.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))
                    )}
                  </Select>
                  {role === 'primary' && units.length === 0 && <span className="mt-1 block">{t.basic.noUnits}</span>}
                  {canSkip && <span className="mt-1 block" data-same-dept>{singleMajor.sameDept}</span>}
                </label>
              );
            })}
          </div>
          {affiliation === OPEN_MAJOR && <p className="mt-2 text-caption text-muted" data-open-major>{openMajor.current}</p>}
          {short && <ShortList text={short} />}
        </Card>
      )}

      {!freshman && step === 1 && <PasteStep held={held} text={text} setText={setText} read={read} parse={parse} yearAnswered={yearAnswered} acceptYear={acceptYear} rejectYear={() => { setYearAnswered(true); setStep(0); }} choices={choices} setChoices={setChoices} student={student} isDept={isDept} />}

      {!freshman && step === 2 && (
        <Card>
          <p className="text-section text-deep">{t.term.title}</p>
          <p className="mb-4 text-caption text-muted">{t.term.sub}</p>
          <p className="text-body font-bold text-deep">{t.term.enrolled}</p>
          {enrolled.length === 0 ? (
            <p className="mt-1 text-caption text-muted">{t.term.none}</p>
          ) : (
            <ul className="mt-1 space-y-1">
              {enrolled.map((c) => (
                <li key={c.code} className="flex flex-wrap items-center gap-2 rounded-box bg-tint2 px-2 text-caption">
                  <b>{courseName(c.code)}</b>
                  <span className="text-muted">
                    {c.code} · {(isDept ? t.paste.areaDept : t.paste.area)[c.area]}
                  </span>
                  <button type="button" className="ml-auto min-h-[44px] px-2 text-muted" onClick={() => setEnrolled((x) => x.filter((y) => y.code !== c.code))}>
                    {t.term.remove}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.term.search} aria-label={t.term.search} className={`mt-2 w-full ${FIELD}`} />
          {query.trim() && (
            <ul className="mt-1 space-y-1">
              {searchCourses(cur, query).length === 0 && <li className="text-caption text-muted">{t.term.noMatch}</li>}
              {searchCourses(cur, query)
                .filter((o) => !enrolled.some((c) => c.code === o.id))
                .map((o) => (
                  <li key={o.id}>
                    <button
                      type="button"
                      className="flex min-h-[44px] w-full items-center gap-2 rounded-box border border-line px-2 text-left text-caption"
                      onClick={() => {
                        setEnrolled((x) => [...x, { code: o.id, area: student ? guessArea(cur, student, o.id) : 'free' }]);
                        setQuery('');
                      }}
                    >
                      <Icon name="plus" size={16} className="text-blue" />
                      <span className="min-w-0 flex-1">{o.label}</span>
                      <span className="font-bold text-blue">{t.term.add}</span>
                    </button>
                  </li>
                ))}
            </ul>
          )}
          <div className="mt-4 grid gap-4">
            <label className="text-caption text-muted">
              {t.term.leave}
              <input type="number" min={0} max={12} inputMode="numeric" value={leave} onChange={(e) => setLeave(e.target.value)} placeholder={String(inferGaps(parse ?? EMPTY).reduce((n, g) => n + g.terms, 0))} className={`mt-1 w-full ${FIELD}`} />
              <span className="mt-1 block">{t.term.leaveHint(inferGaps(parse ?? EMPTY).reduce((n, g) => n + g.terms, 0))}</span>
            </label>
          </div>
          <PointsPaste text={pointsText} setText={setPointsText} points={points} setPoints={setPoints} />
        </Card>
      )}

      {!freshman && step === 3 && (
        <Card>
          <p className="text-section text-deep">{t.goal.title}</p>
          <p className="mb-4 text-caption text-muted">{t.goal.sub}</p>
          <p className="text-body font-bold text-deep">{t.goal.job}</p>
          <JobPicker groups={groups} value={jobId} onPick={setPicked}>
            <Chip on={jobId === 'own'} onClick={() => setPicked(jobId === 'own' ? '' : 'own')}>
              {t.goal.jobOwn}
            </Chip>
          </JobPicker>
          {jobId === 'own' && <input value={jobText} onChange={(e) => setJobText(e.target.value.slice(0, 60))} placeholder={t.goal.jobPlaceholder} aria-label={t.goal.jobOwn} className={`mt-2 w-full ${FIELD}`} />}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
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
          <p className="mt-4 text-caption text-muted">{t.storedHere}</p>
        </Card>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <Button kind="ghost" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0 || freshman}>
          <Icon name="chevron-left" size={16} /> {t.back}
        </Button>
        <div className="flex flex-wrap gap-2">
          {step < 3 && !freshman && (
            <Button kind="secondary" onClick={() => setStep(step + 1)}>
              {t.skip}
            </Button>
          )}
          <Button onClick={next} disabled={freshman ? !freshmanReady : step === 0 && !basicReady} guide="entry-next">
            {freshman ? f.finish : step === 3 ? t.finish : t.next} {step < 3 && !freshman && <Icon name="chevron-right" size={16} />}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** 비교과 포인트: 학교 화면을 붙여 넣으면 졸업 인정 점수를 찾아 숫자 칸에 넣는다. 붙여 넣은 글은 저장하지 않는다 */
function PointsPaste({ text, setText, points, setPoints }: { text: string; setText: (v: string) => void; points: string; setPoints: (v: string) => void }) {
  const p = entrySelf.points;
  const view = pointsPasteView(text);
  const paste = (v: string) => {
    setText(v);
    const read = pointsPasteView(v);
    if (read && read.points !== null) setPoints(String(read.points));
  };
  return (
    <div className="mt-6" data-points-paste>
      <p className="text-body font-bold text-deep">{p.title}</p>
      <p className="text-caption text-muted">{p.how}</p>
      <div className="mt-2 grid gap-4 sm:grid-cols-2">
        <div>
          <textarea
            value={text}
            onChange={(e) => paste(e.target.value)}
            placeholder={p.placeholder}
            aria-label={p.paste}
            spellCheck={false}
            autoComplete="off"
            className="h-28 w-full rounded-box border border-line bg-sunken p-4 text-caption text-ink"
          />
          <p role="status" className={`text-caption font-semibold ${view?.ok ? 'text-success' : 'text-warn'}`}>
            {view?.note}
          </p>
        </div>
        <label className="text-caption text-muted">
          {p.number}
          <input type="number" min={0} inputMode="numeric" value={points} onChange={(e) => setPoints(e.target.value)} className={`mt-1 w-full ${FIELD}`} />
          {points === '' && <span className="mt-1 block font-semibold text-warn">{p.blank}</span>}
        </label>
      </div>
    </div>
  );
}

function PasteStep({
  held,
  text,
  setText,
  read,
  parse,
  yearAnswered,
  acceptYear,
  rejectYear,
  choices,
  setChoices,
  student,
  isDept,
}: {
  held: number;
  text: string;
  setText: (v: string) => void;
  read: () => void;
  parse: TranscriptParse | null;
  yearAnswered: boolean;
  acceptYear: () => void;
  rejectYear: () => void;
  choices: Record<string, UnknownChoice>;
  setChoices: (fn: (c: Record<string, UnknownChoice>) => Record<string, UnknownChoice>) => void;
  student: ReturnType<typeof buildStudent> | null;
  isDept: boolean;
}) {
  const p = t.paste;
  const view = parse ? buildTranscriptView(parse, known, isDept) : null;
  const report = student ? previewReport(cur, student) : null;
  const compare = parse && report ? buildSchoolCompare(parse, report, isDept) : null;
  const toneClass = { ok: 'text-success', warn: 'text-warn', muted: 'text-muted' } as const;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
      <Card>
        <p className="text-section text-deep">{p.title}</p>
        <p className="text-caption text-muted">{p.how}</p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={p.placeholder}
          aria-label={p.title}
          spellCheck={false}
          autoComplete="off"
          data-guide="entry-paste"
          className="mt-2 h-56 w-full rounded-box border border-line bg-sunken p-4 font-mono text-caption text-ink"
        />
        <div className="mt-2">
          <Button onClick={read} disabled={!text.trim()} guide="entry-read">
            {p.read}
          </Button>
        </div>
      </Card>
      <div className="min-w-0 space-y-4">
        {!view ? (
          <Card>
            <p className="text-caption text-muted">{p.empty}</p>
          </Card>
        ) : (
          <>
            <Card>
              <p className="flex flex-wrap items-center gap-2 text-section text-deep">
                {view.summary}
                {view.any && view.overall.status === 'match' && <Tag tone="success" icon="check">{view.overall.text}</Tag>}
              </p>
              {view.yearAsk && !yearAnswered && (
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-box bg-tint2 p-2 text-caption">
                  <span className="min-w-0 flex-1 basis-48 font-bold text-deep">
                    {view.yearAsk}
                    {view.affiliation && <span className="ml-1 font-normal text-muted">({p.affiliationSeen(view.affiliation)})</span>}
                  </span>
                  <Button size="sm" onClick={acceptYear}>
                    {p.yearYes}
                  </Button>
                  <Button size="sm" kind="secondary" onClick={rejectYear}>
                    {p.yearNo}
                  </Button>
                </div>
              )}
              {view.any && (
                <>
                  <p className="mt-4 text-body font-bold text-deep">{p.termsTitle}</p>
                  <p className="text-caption text-muted">{p.termsSub}</p>
                  <ul className="mt-2 divide-y divide-line text-caption">
                    {[...view.terms, view.overall].map((r) => (
                      <li key={r.key} className={`flex flex-wrap items-center gap-x-2 py-2 ${r.key === 'overall' ? 'font-bold' : ''}`}>
                        <span className="w-36 flex-none text-deep">{r.label}</span>
                        <span className="text-ink">{r.line}</span>
                        <span className={`ml-auto inline-flex items-center gap-1 font-semibold ${toneClass[r.tone]}`}>
                          <Icon name={r.tone === 'ok' ? 'check' : r.tone === 'warn' ? 'alert' : 'info'} size={16} />
                          {r.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {view.heavy && <p className="mt-1 text-caption font-semibold text-warn" data-heavy-term>{view.heavy}</p>}
                  {held > 0 && <p className="mt-1 text-caption text-muted" data-held-term>{records.held(held)}</p>}
                  {view.seasonNote && <p className="mt-1 text-caption text-muted">{view.seasonNote}</p>}
                </>
              )}
            </Card>

            {view.unknown.length > 0 && (
              <Card>
                <p className="text-body font-bold text-warn">{p.unknownTitle(view.unknown.length)}</p>
                <p className="text-caption text-muted">{p.unknownSub}</p>
                <ul className="mt-2 space-y-1">
                  {view.unknown.map((u) => {
                    const chosen = choices[u.key];
                    return (
                      <li key={u.key} className="flex flex-wrap items-center gap-2 rounded-box bg-tint2 px-2 py-1 text-caption">
                        <span className="min-w-0 flex-1 basis-48">
                          <b>{u.name}</b> <span className="text-muted">{u.code} · {u.term} · {u.credits}학점 · {u.grade}</span>
                          {chosen && <span className="ml-1 font-semibold text-deep">· {chosen === 'custom' ? p.chosenCustom : p.chosenDrop}</span>}
                        </span>
                        {chosen ? (
                          <Button size="sm" kind="ghost" onClick={() => setChoices((c) => omit(c, u.key))}>
                            {p.undo}
                          </Button>
                        ) : (
                          <>
                            <Button size="sm" kind="secondary" onClick={() => setChoices((c) => ({ ...c, [u.key]: 'custom' }))}>
                              {p.asCustom}
                            </Button>
                            <Button size="sm" kind="ghost" onClick={() => setChoices((c) => ({ ...c, [u.key]: 'drop' }))}>
                              {p.drop}
                            </Button>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}

            {view.unread.length > 0 && (
              <Card>
                <p className="text-body font-bold text-warn">{p.unreadTitle(view.unread.length)}</p>
                <p className="text-caption text-muted">{p.unreadSub}</p>
                <ul className="mt-1 list-disc pl-4 font-mono text-caption text-ink">
                  {view.unread.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </Card>
            )}

            {view.ungraded.length > 0 && (
              <Card>
                <p className="text-body font-bold text-deep">{p.ungradedTitle(view.ungraded.length)}</p>
                <p className="text-caption text-muted">{p.ungradedSub}</p>
                <p className="mt-1 text-caption text-ink">{view.ungraded.map((c) => c.name || c.code).join(', ')}</p>
              </Card>
            )}

            {compare && (
              <Card>
                <p className="text-body font-bold text-deep">{p.compareTitle}</p>
                <p className="text-caption text-muted">{p.compareSub}</p>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[320px] text-caption">
                    <thead>
                      <tr className="bg-tint text-left text-deep">
                        <th className="p-2">{p.compareCol.item}</th>
                        <th className="p-2 text-right">{p.compareCol.school}</th>
                        <th className="p-2 text-right">{p.compareCol.site}</th>
                        <th className="p-2">
                          <span className="sr-only">{p.compareSame}</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {compare.rows.map((r) => (
                        <tr key={r.label} className={`border-b border-tint ${r.same ? '' : 'bg-tint2 font-bold'}`}>
                          <td className="p-2">{r.label}</td>
                          <td className="p-2 text-right tabular-nums">{r.school}</td>
                          <td className="p-2 text-right tabular-nums">{r.site}</td>
                          <td className="p-2">{r.same ? <Mark tone="success" icon="check">{p.compareSame}</Mark> : <Mark tone="warn" icon="alert">{p.compareDiff}</Mark>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className={`mt-2 text-caption ${compare.allSame ? 'text-success' : 'text-warn'}`}>{compare.conclusion}</p>
              </Card>
            )}

            {view.any && (
              <Card>
                <p className="text-body font-bold text-deep">{p.coursesTitle}</p>
                <div className="mt-2 max-h-96 overflow-auto">
                  <table className="w-full min-w-[420px] text-caption">
                    <thead className="sticky top-0">
                      <tr className="bg-tint text-left text-deep">
                        <th className="p-2">{p.col.term}</th>
                        <th className="p-2">{p.col.name}</th>
                        <th className="p-2">{p.col.credits}</th>
                        <th className="p-2">{p.col.grade}</th>
                        <th className="p-2">{p.col.area}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {view.courses.map((c) => (
                        <tr key={c.key} className="border-b border-tint align-top">
                          <td className="p-2 whitespace-nowrap text-muted">{c.term}</td>
                          <td className="p-2">
                            {c.name}
                            {c.retake && (
                              <span className="ml-1">
                                <Tag tone="gray">{p.retake}</Tag>
                              </span>
                            )}
                            <span className="block text-muted">{c.code}</span>
                          </td>
                          <td className="p-2">{c.credits}</td>
                          <td className="p-2">{c.grade}</td>
                          <td className="p-2">
                            {c.category && <span className="text-muted">{c.category} · </span>}
                            {c.area}
                            {c.note && <span className="block text-warn">{c.note}</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
}
