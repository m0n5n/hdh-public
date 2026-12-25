// 상담 카드 공유: 학생이 고른 범위만 담은 요약판(스냅숏), 주소 # 뒤에 담는 압축 문자열, 만료·취소 확인.
// 체험 모드에서는 이 문자열이 주소의 # 뒤(fragment)에만 있어 서버로 보내지지 않는다.
// QR이 너무 촘촘해지지 않게 요약판은 이름 대신 id(트랙·과목 코드)와 숫자만 담고, 보는 화면이 교육과정 데이터로 이름을 찾는다.
// 지금 시각(now, 밀리초)과 공유 id는 화면이 넘겨 준다(이 모듈은 시계를 읽지 않는다).
import type { ConsultCard } from './card';
import { SHARE_SCOPES, SIGNAL_SCOPE, type RiskKind, type RiskSignal, type ShareScope } from './signals';

export const SHARE_DAYS = [1, 7, 30] as const;
export type ShareDays = (typeof SHARE_DAYS)[number];
const DAY_MS = 86_400_000;
/** 질문 한 줄의 최대 글자 수(QR이 너무 촘촘해지지 않게) */
export const QUESTION_MAX = 100;
export const QUESTIONS_MAX = 5;

type Pair = [number, number];

/** 공유 요약판. 이름·학번 전체·상담 기록·학교 확인 필요 항목은 없다 */
export interface ShareSnapshot {
  v: 1;
  id: string;
  /** 초 단위로 자른 밀리초 */
  createdAt: number;
  expiresAt: number;
  scopes: ShareScope[];
  basis: { admissionYear: number; programId: string; rulesUpdatedAt: string };
  student: { affiliation: string; units: { role: string; unitKind: string; unitId: string }[]; additions: { type: 'minor' | 'md'; unitId: string }[]; completedTerms: number };
  credits?: {
    total: Pair;
    remaining: number;
    remainingMajor: number;
    slots: { role: string; unitKind: string; unitId: string; byCategory: [Pair, Pair, Pair]; missingRequired: string[] }[];
    liberal: Pair;
    liberalAreas: Pair | null;
    graduationTerm: number;
    /** 재수강 한도: 남은 학점, 한도(AK-3). 예전 링크에는 없다 */
    retake?: Pair;
  };
  extracurricular?: { earned: number; target: number; remaining: number; perTermCap: number };
  roadmap?: { graduationTerm: number; terms: { term: number; courses: number; credits: number }[] } | null;
  signals: RiskSignal[];
  /** 숫자는 위험 신호(signals)의 순번: 그 신호의 미리 정한 질문. 글은 학생이 고치거나 더한 질문 */
  questions?: (number | string)[];
}

export interface ShareOptions {
  id: string;
  now: number;
  days: ShareDays;
  scopes: readonly ShareScope[];
  /** 질문: 숫자면 카드의 위험 신호 순번(미리 정한 질문), 글이면 학생이 고친 질문. 질문 범위를 골랐을 때만 담는다 */
  questions: readonly (number | string)[];
}

/**
 * 학생이 고른 범위만 남긴 요약판. 학생 기본(입학 연도, 소속, 트랙 조합, 마친 학기)과 적용 기준은 늘 담고,
 * 이름·학번 전체·상담 기록·학교 확인 필요 항목은 담지 않는다.
 */
export function makeSnapshot(card: ConsultCard, o: ShareOptions): ShareSnapshot {
  const has = (s: ShareScope) => o.scopes.includes(s);
  const scopes = SHARE_SCOPES.filter(has);
  if (scopes.length === 0) throw new Error('공유 범위를 하나 이상 골라야 해요');
  const createdAt = Math.floor(o.now / 1000) * 1000;
  const kept = card.signals.map((s, i) => ({ s, i })).filter((x) => has(SIGNAL_SCOPE[x.s.kind]));
  const snap: ShareSnapshot = {
    v: 1,
    id: o.id,
    createdAt,
    expiresAt: createdAt + o.days * DAY_MS,
    scopes,
    basis: { admissionYear: card.basis.admissionYear, programId: card.basis.programId, rulesUpdatedAt: card.basis.rulesUpdatedAt },
    student: {
      affiliation: card.student.affiliation,
      units: card.student.units.map((u) => ({ role: u.role, unitKind: u.unitKind, unitId: u.unitId })),
      additions: card.student.additions.map((a) => ({ type: a.type, unitId: a.unitId })),
      completedTerms: card.student.completedTerms,
    },
    signals: kept.map((x) => x.s),
  };
  if (has('credits')) {
    const c = card.credits;
    snap.credits = {
      total: c.total,
      remaining: c.remaining,
      remainingMajor: c.remainingMajor,
      slots: c.slots.map((s) => ({ role: s.role, unitKind: s.unitKind, unitId: s.unitId, byCategory: [s.byCategory.전공기초, s.byCategory.전공필수, s.byCategory.전공선택], missingRequired: s.missingRequired })),
      liberal: c.liberal,
      liberalAreas: c.liberalAreas,
      graduationTerm: c.graduationTerm,
      ...(c.retake ? { retake: c.retake } : {}),
    };
  }
  if (has('extracurricular')) snap.extracurricular = { ...card.extracurricular };
  if (has('roadmap')) snap.roadmap = card.roadmap ? { graduationTerm: card.roadmap.graduationTerm, terms: card.roadmap.terms.map((t) => ({ term: t.term, courses: t.courses, credits: t.credits })) } : null;
  if (has('questions')) {
    // 미리 정한 질문은 공유에 담긴 신호의 새 순번으로 바꾼다(빠진 신호의 질문은 뺀다)
    const qs = o.questions.flatMap((q): (number | string)[] => {
      if (typeof q === 'number') {
        const j = kept.findIndex((x) => x.i === q);
        return j >= 0 ? [j] : [];
      }
      const t = q.trim().slice(0, QUESTION_MAX);
      return t ? [t] : [];
    });
    snap.questions = qs.slice(0, QUESTIONS_MAX);
  }
  return snap;
}

export type ShareStatus = 'ok' | 'expired' | 'revoked';

/** 만료·취소 확인. revoked는 학생이 끈 공유 id들(체험 모드에서는 같은 브라우저의 기록) */
export function shareStatus(snap: Pick<ShareSnapshot, 'id' | 'expiresAt'>, now: number, revoked: ReadonlySet<string> = new Set()): ShareStatus {
  if (revoked.has(snap.id)) return 'revoked';
  return now >= snap.expiresAt ? 'expired' : 'ok';
}

// ---------- 짧은 배열 형식(주소에 담는 모양) ----------
/** 신호 종류마다 값의 순서. 주소에는 [종류 번호, 값…]만 담는다 */
export const SIGNAL_FIELDS: Record<RiskKind, readonly string[]> = {
  'converted-to-free': ['credits', 'count'],
  'change-converted': ['toUnit', 'credits'],
  'change-later': ['toUnit', 'extraTerms', 'label'],
  'liberal-areas': ['done', 'min'],
  'liberal-required': ['groups'],
  'heavy-term': ['term', 'credits', 'cap', 'onTime'],
  delayed: ['label', 'delayedTerms'],
  'not-recently-offered': ['term', 'code', 'lastTerm'],
  'not-offered': ['term', 'code', 'semester'],
  prerequisite: ['term', 'code', 'requires'],
  'extracurricular-tight': ['remaining', 'termsLeft', 'perTermCap'],
  'gpa-low': ['value', 'min'],
  'change-pending': ['toUnit', 'credits'],
  'change-last-chance': ['toUnit', 'term'],
};
const KINDS = Object.keys(SIGNAL_FIELDS) as RiskKind[];
const ROLES = ['primary', 'secondary', 'minor'];
const UNIT_KINDS = ['track', 'department', 'major', 'minor', 'md'];

type Packed = unknown[];
const idx = (list: readonly string[], v: string) => (list.indexOf(v) >= 0 ? list.indexOf(v) : v);
const unIdx = (list: readonly string[], v: unknown) => (typeof v === 'number' ? list[v] : String(v));

export function pack(s: ShareSnapshot): Packed {
  const scopeBits = SHARE_SCOPES.reduce((b, sc, i) => (s.scopes.includes(sc) ? b | (1 << i) : b), 0);
  const c = s.credits;
  return [
    s.v,
    s.id,
    s.createdAt / 1000,
    (s.expiresAt - s.createdAt) / 1000,
    scopeBits,
    [s.basis.admissionYear, s.basis.programId, s.basis.rulesUpdatedAt],
    [s.student.affiliation, s.student.units.map((u) => [idx(ROLES, u.role), idx(UNIT_KINDS, u.unitKind), u.unitId]), s.student.additions.map((a) => [a.type === 'md' ? 1 : 0, a.unitId]), s.student.completedTerms],
    c ? [c.total, c.remaining, c.remainingMajor, c.slots.map((x) => [idx(ROLES, x.role), idx(UNIT_KINDS, x.unitKind), x.unitId, x.byCategory, x.missingRequired]), c.liberal, c.liberalAreas, c.graduationTerm, ...(c.retake ? [c.retake] : [])] : 0,
    s.extracurricular ? [s.extracurricular.earned, s.extracurricular.target, s.extracurricular.remaining, s.extracurricular.perTermCap] : 0,
    s.roadmap === undefined ? 0 : s.roadmap === null ? 1 : [s.roadmap.graduationTerm, s.roadmap.terms.map((t) => [t.term, t.courses, t.credits])],
    s.signals.map((sig) => [KINDS.indexOf(sig.kind), ...SIGNAL_FIELDS[sig.kind].map((f) => (sig as unknown as Record<string, unknown>)[f])]),
    s.questions ?? 0,
  ];
}

const num = (v: unknown): number => {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('숫자가 아니다');
  return v;
};
const str = (v: unknown): string => {
  if (typeof v !== 'string') throw new Error('글이 아니다');
  return v;
};
const arr = (v: unknown): unknown[] => {
  if (!Array.isArray(v)) throw new Error('목록이 아니다');
  return v;
};
/** 신호 값 하나하나의 종류. 여기 없는 값은 숫자다. 링크는 누구나 고칠 수 있어서, 문장으로 만들 수 없는 값이면 카드를 받지 않는다 */
const SIGNAL_VALUE: Partial<Record<string, (v: unknown) => unknown>> = {
  toUnit: (v) => str(v),
  label: (v) => str(v),
  code: (v) => str(v),
  requires: (v) => str(v),
  groups: (v) => arr(v).map(str),
  lastTerm: (v) => (v === null ? null : str(v)),
  onTime: (v) => {
    if (typeof v !== 'boolean') throw new Error('예/아니요가 아니다');
    return v;
  },
};
const signalValue = (field: string, v: unknown): unknown => (SIGNAL_VALUE[field] ?? num)(v);
const pair = (v: unknown): Pair => {
  const a = arr(v);
  return [num(a[0]), num(a[1])];
};

/** pack의 반대. 모양이 틀리면 예외 */
export function unpack(p: unknown): ShareSnapshot {
  const a = arr(p);
  if (a[0] !== 1) throw new Error('모르는 판');
  const createdAt = num(a[2]) * 1000;
  const expiresAt = createdAt + num(a[3]) * 1000;
  if (Number.isNaN(new Date(createdAt).getTime()) || Number.isNaN(new Date(expiresAt).getTime())) throw new Error('날짜가 아니다');
  const bits = num(a[4]);
  const scopes = SHARE_SCOPES.filter((_, i) => bits & (1 << i));
  if (scopes.length === 0) throw new Error('공유 범위가 없다');
  const id = str(a[1]);
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) throw new Error('공유 id 모양이 틀리다');
  const basis = arr(a[5]);
  const st = arr(a[6]);
  const snap: ShareSnapshot = {
    v: 1,
    id,
    createdAt,
    expiresAt,
    scopes,
    basis: { admissionYear: num(basis[0]), programId: str(basis[1]), rulesUpdatedAt: str(basis[2]) },
    student: {
      affiliation: str(st[0]),
      units: arr(st[1]).map((u) => {
        const x = arr(u);
        return { role: unIdx(ROLES, x[0]), unitKind: unIdx(UNIT_KINDS, x[1]), unitId: str(x[2]) };
      }),
      additions: arr(st[2]).map((u) => {
        const x = arr(u);
        return { type: x[0] === 1 ? ('md' as const) : ('minor' as const), unitId: str(x[1]) };
      }),
      completedTerms: num(st[3]),
    },
    signals: arr(a[10]).map((v) => {
      const x = arr(v);
      const kind = KINDS[num(x[0])];
      if (!kind) throw new Error('모르는 신호');
      return Object.fromEntries([['kind', kind], ...SIGNAL_FIELDS[kind].map((f, i) => [f, signalValue(f, x[i + 1])])]) as RiskSignal;
    }),
  };
  if (a[7] !== 0) {
    const c = arr(a[7]);
    snap.credits = {
      total: pair(c[0]),
      remaining: num(c[1]),
      remainingMajor: num(c[2]),
      slots: arr(c[3]).map((v) => {
        const x = arr(v);
        const by = arr(x[3]);
        return { role: unIdx(ROLES, x[0]), unitKind: unIdx(UNIT_KINDS, x[1]), unitId: str(x[2]), byCategory: [pair(by[0]), pair(by[1]), pair(by[2])], missingRequired: arr(x[4]).map(str) };
      }),
      liberal: pair(c[4]),
      liberalAreas: c[5] === null ? null : pair(c[5]),
      graduationTerm: num(c[6]),
      ...(c[7] !== undefined ? { retake: pair(c[7]) } : {}),
    };
  }
  if (a[8] !== 0) {
    const e = arr(a[8]);
    snap.extracurricular = { earned: num(e[0]), target: num(e[1]), remaining: num(e[2]), perTermCap: num(e[3]) };
  }
  if (a[9] === 1) snap.roadmap = null;
  else if (a[9] !== 0) {
    const r = arr(a[9]);
    snap.roadmap = {
      graduationTerm: num(r[0]),
      terms: arr(r[1]).map((v) => {
        const x = arr(v);
        return { term: num(x[0]), courses: num(x[1]), credits: num(x[2]) };
      }),
    };
  }
  if (a[11] !== 0) snap.questions = arr(a[11]).slice(0, QUESTIONS_MAX).map((q) => (typeof q === 'number' ? q : str(q).slice(0, QUESTION_MAX)));
  // 범위 밖의 값이 들어 있으면 받지 않는다(학생이 고르지 않은 정보는 보이지 않게)
  const has = (sc: ShareScope) => scopes.includes(sc);
  if ((snap.credits && !has('credits')) || (snap.extracurricular && !has('extracurricular')) || (snap.roadmap !== undefined && !has('roadmap')) || (snap.questions && !has('questions'))) throw new Error('공유 범위 밖의 값');
  if (snap.signals.some((s) => !has(SIGNAL_SCOPE[s.kind]))) throw new Error('공유 범위 밖의 신호');
  return snap;
}

// ---------- 주소에 담기 ----------
const PREFIX_DEFLATE = 'c1.';
const PREFIX_PLAIN = 'c0.';

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromBase64Url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** 링크(주소 # 뒤) 하나의 최대 길이(문자). 정상 요약판은 압축 700자, 비압축도 수천 자 안쪽이다 */
export const SHARE_MAX_FRAGMENT = 16_384;
/** 링크를 풀었을 때의 최대 크기(바이트). 넘으면 더 풀지 않고 멈춘다(작은 링크가 수백 MB로 풀리는 압축 폭탄 막기) */
export const SHARE_MAX_DECODED = 65_536;

/** 스트림에 bytes를 넣고 결과를 모은다. 결과가 limit 바이트를 넘으면 읽기를 멈추고 오류를 낸다 */
async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit = Number.POSITIVE_INFINITY): Promise<Uint8Array> {
  const reader = stream.readable.getReader();
  const w = stream.writable.getWriter();
  // 쓰기와 읽기를 함께 돌린다. 읽기를 멈추면 쓰기는 실패하므로 그 오류는 여기서 삼킨다
  const writing = w.write(bytes as BufferSource).then(() => w.close()).catch(() => undefined);
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      throw new Error('공유 링크가 너무 크게 풀린다');
    }
    chunks.push(value);
  }
  await writing;
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

const canCompress = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

/** 요약판 → 주소 # 뒤에 붙일 문자열. 브라우저가 압축을 지원하면 deflate로 줄인다 */
export async function encodeShare(snap: ShareSnapshot, opts: { compress?: boolean } = {}): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(pack(snap)));
  if ((opts.compress ?? true) && canCompress()) return PREFIX_DEFLATE + toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw')));
  return PREFIX_PLAIN + toBase64Url(bytes);
}

export type DecodeResult = { ok: true; snapshot: ShareSnapshot } | { ok: false; reason: 'empty' | 'broken' };

/** 주소 # 뒤 문자열 → 요약판. 형식이 틀리면 broken */
export async function decodeShare(fragment: string): Promise<DecodeResult> {
  const s = fragment.replace(/^#/, '').trim();
  if (!s) return { ok: false, reason: 'empty' };
  if (s.length > SHARE_MAX_FRAGMENT) return { ok: false, reason: 'broken' };
  try {
    let bytes: Uint8Array;
    if (s.startsWith(PREFIX_DEFLATE)) {
      if (!canCompress()) return { ok: false, reason: 'broken' };
      bytes = await pipe(fromBase64Url(s.slice(PREFIX_DEFLATE.length)), new DecompressionStream('deflate-raw'), SHARE_MAX_DECODED);
    } else if (s.startsWith(PREFIX_PLAIN)) bytes = fromBase64Url(s.slice(PREFIX_PLAIN.length));
    else return { ok: false, reason: 'broken' };
    return { ok: true, snapshot: unpack(JSON.parse(new TextDecoder().decode(bytes))) };
  } catch {
    return { ok: false, reason: 'broken' };
  }
}
