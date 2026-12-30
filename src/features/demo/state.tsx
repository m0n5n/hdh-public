'use client';

// 체험 모드의 상태: 가상 학생, 로드맵, 사용 기록. 화면은 Next.js 주소(/status, /roadmap …)로 바꾼다.
// 체험 모드의 입력은 브라우저(localStorage)에만 둔다(docs/decisions.md 8). 로그인 서비스에서는 같은 모양의 값을
// Supabase(roadmaps, usage_events)에 저장하는 저장소로 이 파일의 저장 부분만 바꾼다.
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NavContext } from '@/components/nav';
import { build } from '@/content/build';
import { ko } from '@/content/ko';
import { z } from 'zod';
import { AreaSchema, StudentSchema, type Student } from '@/lib/curriculum/schema';
import { clientSchoolData, demoStudents, type DemoStudentId } from '@/lib/school';
import { assess } from '@/lib/engine';
import type { OperatedLog } from '@/lib/extracurricular/operated';
import { MAX_ROADMAPS, RoadmapSchema, copyOfRoadmap, type Roadmap } from '@/lib/roadmap';
import { referenceRoadmap } from '@/lib/change';
import { goalCourseCodes } from '@/lib/career/goalCourses';
import { JOB_OF, blankRoadmap, buildInitialRoadmap, cur, newId, thisSemester, roadmapFromCombination } from './data';
import { currentStudentKey } from './renamed';
import { reconcileDemoRoadmaps, SEED_VERSION } from './seed';
import { roadmapFits, studentFits } from './usable';
import { buildBasisView, type BasisView } from '@/features/status/basisViewModel';
import { isDeep } from '@/features/hub/wayfinding';

import { SCREEN_IDS, SCREEN_TABS, isMerged, screenOfDestination, tabOf, type Destination, type ScreenId, type TabHost, type TabId } from './screens';
import { DEMO_STORE_KEY, MY_STORE_KEY } from './boot';
import { AppCtx, DEFAULT_STUDENT, destinationOf, pathOf, screenOf, useApp, type Ctx, type MyInfo, type Role, type SceneMode, type StudentId, type UsageEvent, type WelcomeNotice } from './appContext';
import { emptyHistory, record, redo as redoHistory, undo as undoHistory, type History } from '@/lib/history';
import { onBeforeCompareWrite, peekCompare, restoreCompare, type CompareEntry } from '@/features/compare/store';
import { store } from '@/components/storage';
import { onOtherTab } from '@/features/app/otherTabs';
export { SCREEN_IDS, type Destination, type ScreenId };
// 가벼운 자리(./appContext.ts: 주소 · 화면 이름 · useApp)로 옮긴 것을 예전 이름 그대로 내보낸다
export * from './appContext';

/** 체험 학생(가상 학생 여덟 명). 값은 학교 데이터 연결 자리(src/lib/school, demo 구현)에서 받는다 */
export type { DemoStudentId };

export const STUDENTS: Record<DemoStudentId, Student> = demoStudents();
/** 지금 연결 자리 구현(체험 모드는 demo). 통합 로그인 단추가 auth를 부른다 */
export const schoolData = clientSchoolData();
const MY_KEY = MY_STORE_KEY;
const MyInfoSchema = z.object({
  student: StudentSchema,
  enrolled: z.array(z.object({ code: z.string(), area: AreaSchema.optional() })).default([]),
  goals: z.object({ jobId: z.string().optional(), jobText: z.string().optional(), targetTerm: z.string().optional(), interests: z.array(z.string()).default([]) }).default({ interests: [] }),
  readCourses: z.number().int().min(0).default(0),
});
function loadMine(): MyInfo | null {
  try {
    const raw = store.getItem(MY_KEY);
    if (!raw) return null;
    const info = MyInfoSchema.parse(JSON.parse(raw));
    // 지금 교육과정에 없는 전공이면 계산할 수 없어 모든 화면이 멈춘다. 저장값은 두고 처음 상태로 연다
    return studentFits(info.student, cur) ? info : null;
  } catch {
    return null;
  }
}
function saveMine(info: MyInfo | null) {
  try {
    if (info) store.setItem(MY_KEY, JSON.stringify(info));
    else store.removeItem(MY_KEY);
  } catch {
    // 저장할 수 없는 환경에서는 이번 방문 동안 메모리에서만 쓴다.
  }
}

interface Session {
  studentId: StudentId;
  signedIn: boolean;
  role: Role;
}

interface Saved {
  /** 바꾼 적 있는 학생의 로드맵만 둔다. 없는 체험 학생은 처음 로드맵(initialFor)을 그 학생을 볼 때 만든다(T-4: 첫 화면에서 8명을 다 만들지 않는다).
   *  me는 내 정보가 있을 때만 있다 */
  roadmaps: Partial<Record<DemoStudentId, Roadmap[]>> & { me?: Roadmap[] };
  events: UsageEvent[];
  session?: Session;
  /** 체험 데이터 버전(seed.ts SEED_VERSION). 없거나 옛 버전이면 체험 학생 로드맵을 지금 시드로 다시 만든다 */
  seedVersion?: number;
  /** 읽을 때 다시 만든 체험 학생이 있으면 true(저장하지 않는 값, 화면에 한 줄 알림) */
  reseeded?: boolean;
}

const STORE_KEY = DEMO_STORE_KEY;
const DEFAULT_SESSION: Session = { studentId: DEFAULT_STUDENT, signedIn: false, role: 'student' };

function loadSaved(mine: MyInfo | null): Saved | null {
  try {
    const raw = store.getItem(STORE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Saved;
    v.roadmaps = v.roadmaps ?? {};
    // 지금 체험 학생이 아닌 키(이름을 바꾼 옛 학생 등)의 로드맵은 버린다(새 학생은 지금 시드로 시작)
    for (const id of Object.keys(v.roadmaps)) if (id !== 'me' && !(id in STUDENTS)) delete (v.roadmaps as Record<string, unknown>)[id];
    if (v.session) v.session.studentId = currentStudentKey(v.session.studentId) as StudentId;
    const known = (code: string) => cur.catalog.has(code);
    for (const id of Object.keys(STUDENTS) as DemoStudentId[]) {
      const parsed = (v.roadmaps[id] ?? []).map((r) => RoadmapSchema.parse(r)).filter((r) => roadmapFits(STUDENTS[id], r, cur));
      // 옛 체험 데이터(버전·조합·없는 과목코드)는 지금 시드로 다시 만든다(AE-1, seed.ts)
      const fixed = parsed.length > 0 ? reconcileDemoRoadmaps(parsed, STUDENTS[id], v.seedVersion, known, () => buildInitialRoadmap(id, STUDENTS[id])) : null;
      if (fixed?.reason) v.reseeded = true;
      const list = fixed?.roadmaps ?? [];
      if (list.length > 0) v.roadmaps[id] = list;
      else delete v.roadmaps[id];
    }
    v.seedVersion = SEED_VERSION;
    if (mine) {
      const list = (v.roadmaps?.me ?? []).map((r) => RoadmapSchema.parse(r)).filter((r) => roadmapFits(mine.student, r, cur));
      v.roadmaps.me = list.length > 0 ? list : [buildInitialRoadmap('me', mine.student, mine.enrolled)];
    } else delete (v.roadmaps as Partial<Saved['roadmaps']>).me;
    if (v.session && !(v.session.studentId in STUDENTS) && !(v.session.studentId === 'me' && mine)) v.session = undefined;
    return v;
  } catch {
    return null;
  }
}

/**
 * 이 탭에서 보는 학생(sessionStorage라 탭마다 따로, 탭을 닫으면 사라진다). 탭 두 개로 다른 학생을 볼 때 새로 고쳐도 그 탭의 학생을 이어서 본다.
 * seen은 그때 저장소에 적혀 있던 학생이다. 지금과 다르면(백업을 가져왔거나 모두 지움) 저장소를 따른다
 */
const TAB_SESSION = 'hdh-tab';
function loadTab(saved: Saved | null, mine: MyInfo | null): Session | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(TAB_SESSION) ?? 'null') as { session: Session; seen: string } | null;
    if (!v || !saved?.session || v.seen !== JSON.stringify(saved.session)) return null;
    return v.session.studentId in STUDENTS || (v.session.studentId === 'me' && mine) ? v.session : null;
  } catch {
    return null;
  }
}
function saveTab(session: Session, stored: Session) {
  try {
    sessionStorage.setItem(TAB_SESSION, JSON.stringify({ session, seen: JSON.stringify(stored) }));
  } catch {
    // 저장할 수 없으면 새로 고칠 때 마지막에 고른 학생으로 연다
  }
}

/** 체험 학생의 처음 로드맵(자동 초안). 같은 학생이면 같은 값이라 한 번 만든 것을 다시 쓴다(첫 화면에서는 보는 학생 한 명만 만든다, T-4) */
const initialCache = new Map<DemoStudentId, Roadmap[]>();
function initialFor(id: DemoStudentId): Roadmap[] {
  let list = initialCache.get(id);
  if (!list) {
    list = [buildInitialRoadmap(id, STUDENTS[id])];
    initialCache.set(id, list);
  }
  return list;
}

function initialRoadmaps(mine: MyInfo | null = null): Saved['roadmaps'] {
  return mine ? { me: [buildInitialRoadmap('me', mine.student, mine.enrolled)] } : {};
}

/** 검토용 바로가기: 주소 끝에 #park/design, #admin 처럼 붙이면 그 학생, 그 화면으로 시작한다. */
function fromHash(): (Session & { screen: Destination }) | null {
  const [raw, b] = window.location.hash.replace(/^#\/?/, '').split('/');
  // 옛 바로가기(#yoon 등)는 새 체험 학생으로 넘기고 주소도 바꿔 둔다(renamed.ts)
  const a = currentStudentKey(raw);
  if (a !== raw) window.history.replaceState(null, '', `#${[a, b].filter(Boolean).join('/')}`);
  if (a === 'admin') return { studentId: 'kim', signedIn: true, role: 'admin', screen: 'admin' };
  if (a === 'advisor') return { studentId: 'kim', signedIn: true, role: 'advisor', screen: 'advisor' };
  if (a === 'me' && loadMine()) return { studentId: 'me', signedIn: true, role: 'student', screen: b ? destinationOf(b) : 'home' };
  if (!a || !(a in STUDENTS)) return null;
  return { studentId: a as StudentId, signedIn: true, role: 'student', screen: b ? destinationOf(b) : 'home' };
}

/** 바로가기가 지금 보는 화면이면 고른 탭(?tab=)을 그대로 둔다: /admin?tab=data#admin */
const keepTab = (path: string) => (window.location.pathname === path ? path + window.location.search : path);

/** 되돌리기 한 칸: 그 학생의 로드맵 목록과 비교함 판 목록 */
interface UndoSnap {
  roadmaps: Roadmap[];
  compare: CompareEntry | undefined;
  /** 내 정보로 볼 때: 트랙 조합에서 계획을 다시 만들면 고른 트랙도 바뀌므로 로드맵과 함께 되돌린다(AN-3) */
  me?: MyInfo;
}

/** 운영 기록을 넣으면 바뀌는 학생 값 */
type OperatedPatch = Pick<Student, 'completedOperated' | 'completedPrograms' | 'extracurricularPoints' | 'currentTermPoints'>;


/**
 * scene(G-1 가이드 장면): 실제 화면 부품을 가이드 안에 그릴 때 쓰는 격리된 상태. 주소를 읽거나 바꾸지 않고(화면 이동은 장면 안의 값만 바꾼다),
 * 저장한 체험 상태를 읽거나 쓰지 않는다(늘 그 학생의 처음 로드맵에서 시작). 보통 화면에서는 주지 않는다
 */
export function AppProvider({ children, scene }: { children: ReactNode; scene?: SceneMode }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [sceneAt, setSceneAt] = useState<Destination | null>(scene?.screen ?? null);
  const screen = sceneAt ? screenOfDestination(sceneAt) : screenOf(pathname);
  const tab: TabId | ScreenId = sceneAt ? (isMerged(sceneAt) ? (sceneAt as TabId) : screen) : screen in SCREEN_TABS ? tabOf(screen as TabHost, search.get('tab')) : screen;
  /** 화면 옮기기: 장면이면 장면 안의 값만, 아니면 주소 */
  const move = (s: Destination, how: 'push' | 'replace' = 'push') => {
    if (scene) setSceneAt(s);
    else if (how === 'push') router.push(pathOf(s));
    else router.replace(pathOf(s));
  };
  const [boot] = useState(() => {
    if (scene) return { mine: null, saved: null, stored: null, session: scene.studentId ? ({ studentId: scene.studentId, signedIn: true, role: 'student' } as Session) : DEFAULT_SESSION, jump: null };
    const mine = loadMine();
    const saved = loadSaved(mine);
    const hash = fromHash();
    const session = hash ?? loadTab(saved, mine) ?? saved?.session ?? DEFAULT_SESSION;
    return { mine, saved, stored: hash ? null : (saved?.session ?? null), session, jump: hash?.screen ?? null };
  });
  const [me, setMe] = useState<MyInfo | null>(boot.mine);
  const [welcome, setWelcome] = useState<WelcomeNotice | null>(null);
  const [rawSession, setSession] = useState<Session>(boot.session);
  // 내 정보를 지운 뒤에는 me 자리로 들어갈 수 없다
  const session = rawSession.studentId === 'me' && !me ? DEFAULT_SESSION : rawSession;
  // 옛 체험 데이터를 다시 만들었으면 첫 알림으로 한 번(AE-1)
  const [toast, setToast] = useState<string | null>(() => (boot.saved?.reseeded ? ko.seed.reseeded : null));
  const [roadmapsBy, setRoadmapsBy] = useState<Saved['roadmaps']>(() => boot.saved?.roadmaps ?? initialRoadmaps(boot.mine));
  const [events, setEvents] = useState<UsageEvent[]>(boot.saved?.events ?? []);
  const [openId, setOpenId] = useState<string>('');
  const [pushes, setPushes] = useState(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const { studentId, signedIn, role } = session;
  const [englishExemptBy, setEnglishExemptBy] = useState<Partial<Record<StudentId, boolean>>>({});
  const exempt = englishExemptBy[studentId];
  const [customBy, setCustomBy] = useState<Partial<Record<StudentId, Student['customRecords']>>>({});
  const customs = customBy[studentId];
  const [operatedBy, setOperatedBy] = useState<Partial<Record<StudentId, { logs: OperatedLog[]; patch: OperatedPatch }>>>({});
  const operated = operatedBy[studentId];
  const baseStudent = useMemo(() => {
    const original = studentId === 'me' && me ? me.student : STUDENTS[studentId === 'me' ? 'kim' : studentId];
    const base = exempt === undefined ? original : { ...original, englishExempt: exempt };
    return customs === undefined ? base : { ...base, customRecords: customs };
  }, [studentId, exempt, customs, me]);
  const student = useMemo(() => (operated ? { ...baseStudent, ...operated.patch } : baseStudent), [baseStudent, operated]);
  const assessment = useMemo(() => assess(student), [student]);
  // 저장한 로드맵 목록(되돌리기 기록은 이 값으로 남긴다)
  const stored = useMemo(
    () => roadmapsBy[studentId] ?? (studentId === 'me' ? (me ? [buildInitialRoadmap('me', me.student, me.enrolled)] : (roadmapsBy.kim ?? initialFor('kim'))) : initialFor(studentId)),
    [roadmapsBy, studentId, me],
  );
  const savedRep = stored.find((r) => r.representative) ?? stored[0];
  // 목표를 적지 않은 옛 로드맵은 체험 학생의 희망 직무·내 정보의 목표 직무를 목표로 본다(로드맵 화면 roadmapGoal과 같은 순서).
  // 기준 계획에 목표를 담아 두면 자동 배치(목표 과목 먼저, AE-2)와 목표 준비 숫자가 모든 화면에서 같은 목표로 센다
  const fallbackJob = JOB_OF[studentId] ?? (studentId === 'me' ? me?.goals.jobId : undefined);
  const storedRep = useMemo(() => (savedRep.goalJobId || !fallbackJob ? savedRep : { ...savedRep, goalJobId: fallbackJob }), [savedRep, fallbackJob]);
  // 기준 계획(T-1): 고른 적 없는 대표 로드맵이면 지금 학생 값으로 다시 자동 배치한 안(목표 과목을 졸업 필수 다음에 먼저)
  const reference = useMemo(() => referenceRoadmap(student, storedRep, cur, ko.autoPlan.customName, goalCourseCodes(student, storedRep, cur)), [student, storedRep]);
  const representative = reference.roadmap;
  const roadmaps = useMemo(() => stored.map((r) => (r.id === storedRep.id ? representative : r)), [stored, storedRep, representative]);

  // 되돌리기 기록(M-6). 한 번의 이벤트 처리 안에서 여러 번 바꾸면(패키지 담기·판 적용) 한 기록이 된다
  const [historyBy, setHistoryBy] = useState<Partial<Record<StudentId, History<UndoSnap>>>>({});
  const history = historyBy[studentId] ?? emptyHistory<UndoSnap>();
  const group = useRef({ n: 0, pending: false });
  const latest = useRef({ studentId, roadmaps: stored });
  useEffect(() => {
    latest.current = { studentId, roadmaps: stored };
  });
  const remember = (key: string, sid: StudentId = latest.current.studentId, list: Roadmap[] = latest.current.roadmaps) => {
    const g = group.current;
    if (!g.pending) {
      g.pending = true;
      queueMicrotask(() => {
        g.pending = false;
        g.n += 1;
      });
    }
    const snap: UndoSnap = { roadmaps: list, compare: peekCompare(sid), ...(sid === 'me' && me ? { me } : {}) };
    setHistoryBy((all) => ({ ...all, [sid]: record(all[sid] ?? emptyHistory<UndoSnap>(), snap, { key, at: Date.now(), group: g.n }) }));
  };
  const rememberRef = useRef(remember);
  useEffect(() => {
    rememberRef.current = remember;
  });
  useEffect(() => {
    onBeforeCompareWrite((sid) => {
      if (sid === latest.current.studentId) rememberRef.current('compare');
    });
    return () => onBeforeCompareWrite(null);
  }, []);
  const applySnap = (snap: UndoSnap) => {
    setRoadmapsBy((all) => ({ ...all, [studentId]: snap.roadmaps }));
    restoreCompare(studentId, snap.compare);
    if (studentId === 'me' && snap.me) {
      setMe(snap.me);
      if (!scene) saveMine(snap.me);
    }
  };
  const current = (): UndoSnap => ({ roadmaps: stored, compare: peekCompare(studentId), ...(studentId === 'me' && me ? { me } : {}) });

  // 바로가기(#kim/roadmap)로 들어왔거나 보는 중에 주소 끝을 바꾸면 그 학생, 그 화면으로 옮긴다.
  useEffect(() => {
    if (scene) return;
    if (boot.jump) router.replace(keepTab(pathOf(boot.jump)));
    const onHash = () => {
      const h = fromHash();
      if (!h) return;
      setSession({ studentId: h.studentId, signedIn: h.signedIn, role: h.role });
      setPushes(0);
      router.replace(keepTab(pathOf(h.screen)));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [boot.jump, router, scene]);

  /** 저장소와 마지막으로 맞춘 값(이 탭이 쓴 값이나 다른 탭에서 받은 값). 그대로면 다시 쓰지 않는다 */
  const synced = useRef<{ roadmaps: Saved['roadmaps']; events: UsageEvent[]; session: Session } | null>(null);
  /** 저장소에 적힌 "보는 학생". 이 탭에서 학생을 바꿨을 때만 바꾼다(먼저 연 탭이 화면만 옮겨도 다른 탭에서 들어간 내 정보를 밀어내지 않게) */
  const storedSession = useRef<Session | null>(boot.stored);
  useEffect(() => {
    if (scene) return;
    const last = synced.current;
    if (last && last.roadmaps === roadmapsBy && last.events === events && last.session === session) return;
    if (!storedSession.current || (last && last.session !== session)) storedSession.current = session;
    synced.current = { roadmaps: roadmapsBy, events, session };
    saveTab(session, storedSession.current);
    try {
      store.setItem(STORE_KEY, JSON.stringify({ roadmaps: roadmapsBy, events: events.slice(-500), session: storedSession.current, seedVersion: SEED_VERSION }));
    } catch {
      // 저장할 수 없는 환경(사생활 보호 모드 등)에서는 화면 안에서만 유지한다.
    }
  }, [roadmapsBy, events, session, scene]);

  // 다른 탭이 저장하거나 지웠으면 그 값을 받는다. 받은 값은 다시 쓰지 않는다(탭끼리 서로 계속 쓰지 않게). 보는 학생은 이 탭 것을 지킨다
  const meNow = useRef(me);
  useEffect(() => {
    meNow.current = me;
  });
  useEffect(() => {
    if (scene) return;
    return onOtherTab([STORE_KEY, MY_KEY], () => {
      const last = synced.current;
      if (!last) return;
      const mine = loadMine();
      const saved = loadSaved(mine);
      const next = saved?.roadmaps ?? initialRoadmaps(mine);
      const own = JSON.stringify(meNow.current);
      const sameMe = own === JSON.stringify(mine) || own === store.getItem(MY_KEY);
      const roadmaps = sameMe && JSON.stringify(last.roadmaps) === JSON.stringify(next) ? last.roadmaps : next;
      const heard = saved?.events ?? [];
      if (saved?.session) storedSession.current = saved.session;
      synced.current = { ...last, roadmaps, events: heard };
      if (storedSession.current) saveTab(last.session, storedSession.current);
      setEvents(heard);
      setRoadmapsBy(roadmaps);
      if (sameMe && roadmaps === last.roadmaps) return;
      // 옛 값으로 되돌리면 다른 탭에서 바꾼 것이 사라지므로 되돌리기 기록을 비운다
      setHistoryBy({});
      if (sameMe) return;
      setMe(mine);
      setEnglishExemptBy((all) => ({ ...all, me: undefined }));
      setCustomBy((all) => ({ ...all, me: undefined }));
      setOperatedBy((all) => ({ ...all, me: undefined }));
    });
  }, [scene]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  // 옛 체험 데이터를 지금 시드로 다시 만들었으면 한 번 알린다(AE-1)
  useEffect(() => {
    if (!boot.saved?.reseeded) return;
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, [boot.saved]);

  // 첫 화면 알림: 그 화면에 들어가면 seen, 그 뒤 다른 화면으로 가면 지운다(화면이 바뀔 때 그리는 중에 맞춘다)
  const [prevScreen, setPrevScreen] = useState(screen);
  if (prevScreen !== screen) {
    setPrevScreen(screen);
    if (welcome && screen === welcome.screen && !welcome.seen) setWelcome({ ...welcome, seen: true });
    else if (welcome && screen !== welcome.screen && welcome.seen) setWelcome(null);
  }

  const log: Ctx['log'] = (name, props) => setEvents((e) => [...e, { name, screen, props, at: Date.now() }]);
  const setMine = (fn: (list: Roadmap[]) => Roadmap[], key = 'roadmaps') => {
    remember(key, studentId, stored);
    setRoadmapsBy((all) => ({ ...all, [studentId]: fn(all[studentId] ?? stored) }));
  };
  const showToast = (t: string) => {
    setToast(t);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  };
  const go = (s: Destination) => {
    // 같은 화면·같은 탭이면 그대로. 탭을 품은 화면 자신(status)은 첫 탭과 같다
    if (s === tab || (s === screen && tab === screen)) return;
    setEvents((e) => [...e, { name: 'screen_view', screen: screenOfDestination(s), ...(isMerged(s) ? { props: { tab: s } } : {}), at: Date.now() }]);
    setPushes((n) => n + 1);
    move(s);
  };
  const jumpTo = (s: Destination, next: Session) => {
    setSession(next);
    setPushes(0);
    move(s);
  };

  // 기준 학기 표시는 부르는 화면이 있을 때만 센다(AF-1: 전에는 부르는 곳마다 useMemo로 셌다. 값은 같다)
  const basisView = useMemo(() => {
    let v: BasisView | null = null;
    return () => (v ??= buildBasisView(student, representative, assessment.report, thisSemester(), cur));
  }, [student, representative, assessment]);

  const value: Ctx = {
    screen,
    tab,
    studentId,
    student,
    assessment,
    setEnglishExempt: (v) => setEnglishExemptBy((all) => ({ ...all, [studentId]: v })),
    setCustomRecords: (records) => setCustomBy((all) => ({ ...all, [studentId]: records })),
    operatedLogs: operated?.logs ?? [],
    baseStudent,
    setOperated: (logs, s) =>
      setOperatedBy((all) => ({
        ...all,
        [studentId]: { logs, patch: { completedOperated: s.completedOperated, completedPrograms: s.completedPrograms, extracurricularPoints: s.extracurricularPoints, currentTermPoints: s.currentTermPoints } },
      })),
    signedIn,
    role,
    isDept: assessment.report.slots[0]?.unitKind === 'department',
    admissionYear: assessment.report.admissionYear,
    inScene: scene !== undefined,
    go,
    back: () => {
      setPushes((n) => Math.max(0, n - 1));
      if (!scene) router.back();
    },
    canGoBack: pushes > 0,
    signIn: (id, to = 'home', note) => {
      jumpTo(to, { studentId: id, signedIn: true, role: 'student' });
      if (note) showToast(note);
    },
    startTrial: (id, as = 'blank') => {
      // 1학년: 먼저 보던 학생이 남아 있으면 그 학생의 조합이 보인다. 처음 온 사람으로 돌려놓고 연다
      if (id === null) return jumpTo('explore', DEFAULT_SESSION);
      const started = (list: Roadmap[] | undefined) => list?.length === 1 && list[0].title === build.title;
      if (as === 'example') {
        // 빈 로드맵에서 짜던 것이 있어도 예시는 다 짠 것으로 연다
        setRoadmapsBy((all) => (started(all[id]) ? { ...all, [id]: undefined } : all));
        return jumpTo('home', { studentId: id, signedIn: true, role: 'student' });
      }
      setRoadmapsBy((all) => ({ ...all, [id]: [{ ...blankRoadmap(STUDENTS[id], initialFor(id)[0]), title: build.title }] }));
      jumpTo('roadmap', { studentId: id, signedIn: true, role: 'student' });
    },
    signInAdmin: () => jumpTo('admin', { studentId, signedIn: true, role: 'admin' }),
    signInAdvisor: (to) => {
      setSession({ studentId, signedIn: true, role: 'advisor' });
      setPushes(0);
      if (scene) setSceneAt('advisor');
      else router.push(to ?? pathOf('advisor'));
    },
    signOut: () => jumpTo('home', DEFAULT_SESSION),
    me,
    saveMe: (info, to = 'plan-quick', roadmap) => {
      // 이미 내 정보로 보고 있었으면 바꾸기 전 계획으로 되돌릴 수 있게 남긴다
      if (roadmap && me && studentId === 'me') remember('pair', 'me', stored);
      setMe(info);
      if (!scene) saveMine(info);
      setRoadmapsBy((all) => ({ ...all, me: [roadmap ? RoadmapSchema.parse({ ...roadmap, chosen: true }) : buildInitialRoadmap('me', info.student, info.enrolled)] }));
      setEnglishExemptBy((all) => ({ ...all, me: undefined }));
      setCustomBy((all) => ({ ...all, me: undefined }));
      setOperatedBy((all) => ({ ...all, me: undefined }));
      if (!roadmap || info.readCourses > 0) setWelcome({ courses: info.readCourses, screen: 'home', seen: false });
      log('onboarding_done', { courses: info.readCourses });
      // 성적표 붙여넣기를 마치면 바로 질문 3개로 계획 만들기(T-1). 신입생 시작(AK-2)은 4년 초안이 바로 있는 홈으로. 홈 알림은 홈에 들어갈 때 한 번
      jumpTo(to, { studentId: 'me', signedIn: true, role: 'student' });
    },
    fixMe: (info, roadmap) => {
      remember('records', 'me', stored);
      setMe(info);
      if (!scene) saveMine(info);
      setCustomBy((all) => ({ ...all, me: undefined }));
      setRoadmapsBy((all) => ({ ...all, me: [RoadmapSchema.parse(roadmap), ...stored.filter((r) => r.id !== roadmap.id && roadmapFits(info.student, r, cur))] }));
      log('records_fix');
    },
    clearMe: () => {
      setMe(null);
      if (!scene) saveMine(null);
      setRoadmapsBy((all) => ({ ...all, me: undefined }));
      // 지운 내 정보가 되돌리기 기록에 남지 않게 한다
      setHistoryBy((all) => ({ ...all, me: undefined }));
      setWelcome(null);
      jumpTo('input', DEFAULT_SESSION);
    },
    welcome,
    dismissWelcome: () => setWelcome(null),
    toast,
    showToast,
    roadmaps,
    representative,
    reference,
    openRoadmapId: roadmaps.some((r) => r.id === openId) ? openId : representative.id,
    openRoadmap: (id) => setOpenId(id),
    createRoadmap: (combo, title) => {
      if (roadmaps.length >= MAX_ROADMAPS) {
        showToast(`로드맵은 ${MAX_ROADMAPS}개까지 만들 수 있어요`);
        return null;
      }
      const r = roadmapFromCombination(student, combo, title, representative);
      setMine((list) => [...list, r]);
      setOpenId(r.id);
      log('roadmap_create', { primary: r.slots.primary, secondary: r.slots.secondary ?? '' });
      log('combo_simulate', { primary: r.slots.primary, secondary: r.slots.secondary ?? '' });
      return r;
    },
    addRoadmap: (r) => {
      if (roadmaps.length >= MAX_ROADMAPS) {
        showToast(`로드맵은 ${MAX_ROADMAPS}개까지 만들 수 있어요`);
        return false;
      }
      setMine((list) => [...list, r]);
      setOpenId(r.id);
      return true;
    },
    updateRoadmap: (id, fn, step) => {
      // 대표 로드맵은 보이는 기준 계획(자동 배치 안일 수 있음)에서 고치고, 고친 로드맵은 학생이 고른 계획이 된다(T-1)
      setMine((list) => list.map((r) => (r.id === id ? RoadmapSchema.parse({ ...fn(r.id === representative.id ? representative : r), chosen: true }) : r)), step ? `edit:${id}:${step}` : `edit:${id}`);
      log('roadmap_edit');
    },
    copyRoadmap: (id) => {
      if (roadmaps.length >= MAX_ROADMAPS) {
        showToast(`로드맵은 ${MAX_ROADMAPS}개까지 만들 수 있어요`);
        return false;
      }
      const src = id === representative.id ? representative : roadmaps.find((r) => r.id === id);
      if (!src) return false;
      const copy = copyOfRoadmap(src, newId(), ko.roadmapPicker.copyTitle);
      setMine((list) => [...list, copy], `copy:${copy.id}`);
      setOpenId(copy.id);
      return true;
    },
    deleteRoadmap: (id) => {
      setMine((list) => {
        const rest = list.filter((r) => r.id !== id);
        if (rest.length > 0 && !rest.some((r) => r.representative)) rest[0] = { ...rest[0], representative: true };
        return rest.length > 0 ? rest : list;
      }, `delete:${id}`);
    },
    setRepresentative: (id) => {
      setMine((list) => list.map((r) => ({ ...(r.id === representative.id ? representative : r), representative: r.id === id, ...(r.id === id ? { chosen: true } : {}) })), `representative:${id}`);
      log('roadmap_set_representative');
    },
    resetDemo: () => {
      setRoadmapsBy(initialRoadmaps(me));
      setOperatedBy({});
      setEvents([]);
      showToast('체험 데이터를 처음 상태로 되돌렸어요');
    },
    undo: () => {
      const r = undoHistory(history, current());
      if (!r) return false;
      applySnap(r.state);
      setHistoryBy((all) => ({ ...all, [studentId]: r.history }));
      return true;
    },
    redo: () => {
      const r = redoHistory(history, current());
      if (!r) return false;
      applySnap(r.state);
      setHistoryBy((all) => ({ ...all, [studentId]: r.history }));
      return true;
    },
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    basisView,
    events,
    log,
  };
  // AC-2: 경로 표시는 없다(위 메뉴의 밑줄이 그 일을 한다). 전체 메뉴에서만 들어가는 깊은 화면에만 "← 돌아가기" 하나.
  // 돌아갈 곳이 없으면(주소로 바로 들어옴) 홈으로 간다. 로그인 전·운영자·교수 화면은 예전처럼 지나온 화면이 있을 때만
  const student_ = role === 'student' && signedIn;
  const canGoBack = student_ ? isDeep(screen) : pushes > 0;
  const back = () => (student_ && pushes === 0 ? go('home') : value.back());
  return (
    <AppCtx.Provider value={value}>
      <NavContext.Provider value={{ canGoBack, back }}>{children}</NavContext.Provider>
    </AppCtx.Provider>
  );
}


export { cur };

/** 기준 학기 표시(K-5): 지금 학생·대표 로드맵·오늘 날짜로 만든 기준 문장(맨 위 요약, 학생 칩, 졸업 내비) */
export function useBasisView(): BasisView {
  return useApp().basisView();
}
