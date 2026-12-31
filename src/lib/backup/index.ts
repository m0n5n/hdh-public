// 내 데이터 내보내기·가져오기(M-6). 브라우저 저장소의 HDH 항목을 JSON 한 파일로 묶고, 옛 형식은 새 형식으로 옮긴다.
// 순수 함수만 둔다(저장소를 직접 읽지 않는다: 화면이 키 → 문자열 표를 넘긴다). 문장은 만들지 않는다.
//
// 형식(schema) 이력
// - 1: { hdh: 1, savedAt, data: { 키: 저장된 문자열 그대로 } } — 저장소를 그대로 복사한 첫 형식
// - 2: { app: 'hdh', schema: 2, exportedAt, items: { 키: 값(JSON이면 풀어서) } } — 지금 형식. 사람이 읽을 수 있다
// 형식을 또 바꾸면 BACKUP_SCHEMA를 올리고 MIGRATIONS에 (n → n+1) 하나를 더한다. 옛 함수는 지우지 않는다.

export const BACKUP_SCHEMA = 2;

/** 저장 항목 종류(화면이 이름·설명을 붙인다) */
export const BACKUP_KINDS = ['me', 'demo', 'compare', 'hub', 'calendar', 'consult', 'courseStyle', 'feedback', 'search', 'tour', 'prefs', 'once', 'timetable', 'community'] as const;
export type BackupKind = (typeof BACKUP_KINDS)[number];

/** 저장소 키 → 종류. 키를 새로 만들면 여기에 한 줄을 더한다(tests/backup.test.ts가 코드 안의 키와 맞는지 본다) */
export const STORE_KEYS: Readonly<Record<string, BackupKind>> = {
  'hdh-me-v1': 'me',
  'hdh-demo-v1': 'demo',
  'hdh-compare-v1': 'compare',
  'hdh-timetable-v1': 'timetable',
  'hdh-community-v1': 'community',
  'hdh-center-v1': 'community',
  'hdh-center-data-v1': 'community',
  'hdh-hub-v1': 'hub',
  'hdh-visits-v1': 'hub',
  'hdh-calendar-v1': 'calendar',
  'hdh-consult-v1': 'consult',
  'hdh-course-style-v1': 'courseStyle',
  'hdh-feedback-v1': 'feedback',
  'hdh-search-recent-v1': 'search',
  'hdh-tour-v1': 'tour',
  'hdh-manual-v1': 'tour',
  'hdh-where-first': 'prefs',
  'hdh-intro-seen': 'prefs',
  'hdh-motion': 'prefs',
  'hdh-haptics': 'prefs',
  'hdh-install-hint': 'prefs',
  'hdh-update-tried': 'prefs',
  'hdh-guide-seen': 'prefs',
  'hdh-view': 'prefs',
  'hdh-lang': 'prefs',
  'hdh-road-done': 'prefs',
};
/** 한 번만 보이는 축하(components/celebrate.tsx). 키 뒤에 이름이 붙는다 */
export const ONCE_PREFIX = 'hdh-once:';

export function kindOf(key: string): BackupKind | null {
  if (Object.hasOwn(STORE_KEYS, key)) return STORE_KEYS[key];
  if (key.startsWith(ONCE_PREFIX) && key.length > ONCE_PREFIX.length) return 'once';
  return null;
}

export interface Backup {
  app: 'hdh';
  schema: typeof BACKUP_SCHEMA;
  /** 내보낸 때(ISO 문자열, 화면이 넘긴다) */
  exportedAt: string;
  items: Record<string, unknown>;
}

export type BackupError = 'not-json' | 'not-hdh' | 'newer-schema' | 'bad-shape' | 'empty';
export type ParseResult = { ok: true; backup: Backup; from: number; ignored: string[] } | { ok: false; error: BackupError };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 저장된 문자열 → 값. 설정값(prefs·once)은 문자열 그대로, 나머지는 JSON을 푼다(JSON이 아니면 문자열 그대로) */
function decode(key: string, raw: string): unknown {
  const kind = kindOf(key);
  if (kind === 'prefs' || kind === 'once') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}
/** 값 → 저장할 문자열(문자열은 그대로: 'reduce', '1' 같은 설정값) */
const encode = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v));

/** 저장소(키 → 문자열)에서 HDH 항목만 골라 내보낼 묶음을 만든다 */
export function buildBackup(raw: Readonly<Record<string, string>>, exportedAt: string): Backup {
  const items: Record<string, unknown> = {};
  for (const key of Object.keys(raw).sort()) if (kindOf(key)) items[key] = decode(key, raw[key]);
  return { app: 'hdh', schema: BACKUP_SCHEMA, exportedAt, items };
}

/** 묶음 → 저장소에 쓸 문자열 표 */
export function toStorage(items: Readonly<Record<string, unknown>>): Record<string, string> {
  return Object.fromEntries(Object.entries(items).map(([k, v]) => [k, encode(v)]));
}

/** 키마다 값 모양을 가볍게 본다. 자세한 검사는 각 기능이 읽을 때 한다(틀리면 처음 상태로 연다) */
function shapeOk(key: string, v: unknown): boolean {
  const kind = kindOf(key);
  if (kind === 'prefs' || kind === 'once') return typeof v === 'string';
  if (kind === 'search' || kind === 'feedback') return Array.isArray(v);
  if (kind === 'me') return isObj(v) && isObj(v.student);
  if (kind === 'demo') return isObj(v) && isObj(v.roadmaps);
  return isObj(v);
}

type Migration = (input: Record<string, unknown>) => Record<string, unknown>;
/** n → n+1 변환. 인덱스 n-1 */
const MIGRATIONS: Migration[] = [
  // 1 → 2: 문자열 그대로 담던 data를 풀어 items로, savedAt → exportedAt
  (v1) => {
    const data = isObj(v1.data) ? v1.data : {};
    const items = Object.fromEntries(Object.entries(data).map(([key, raw]) => [key, typeof raw === 'string' ? decode(key, raw) : raw]));
    return { app: 'hdh', schema: 2, exportedAt: typeof v1.savedAt === 'string' ? v1.savedAt : '', items };
  },
];

/** 파일 내용(JSON 문자열 또는 값) → 지금 형식. 모르는 키는 버리고 ignored로 알려 준다 */
export function parseBackup(input: string | unknown): ParseResult {
  let v: unknown = input;
  if (typeof input === 'string') {
    try {
      v = JSON.parse(input);
    } catch {
      return { ok: false, error: 'not-json' };
    }
  }
  if (!isObj(v)) return { ok: false, error: 'not-hdh' };
  let schema: number;
  if (v.app === 'hdh' && typeof v.schema === 'number') schema = v.schema;
  else if (typeof v.hdh === 'number') schema = v.hdh;
  else return { ok: false, error: 'not-hdh' };
  if (!Number.isInteger(schema) || schema < 1) return { ok: false, error: 'bad-shape' };
  if (schema > BACKUP_SCHEMA) return { ok: false, error: 'newer-schema' };
  const from = schema;
  let cur: Record<string, unknown> = v;
  for (let s = schema; s < BACKUP_SCHEMA; s++) cur = MIGRATIONS[s - 1](cur);
  if (!isObj(cur.items)) return { ok: false, error: 'bad-shape' };
  const items: Record<string, unknown> = {};
  const ignored: string[] = [];
  for (const [k, val] of Object.entries(cur.items)) {
    if (kindOf(k) && shapeOk(k, val)) items[k] = val;
    else ignored.push(k);
  }
  if (Object.keys(items).length === 0) return { ok: false, error: 'empty' };
  return { ok: true, backup: { app: 'hdh', schema: BACKUP_SCHEMA, exportedAt: typeof cur.exportedAt === 'string' ? cur.exportedAt : '', items }, from, ignored: ignored.sort() };
}

export type ImportMode = 'merge' | 'replace';
export interface ImportPlan {
  /** 가져온 뒤 저장소에 있을 HDH 항목(키 → 문자열) */
  next: Record<string, string>;
  added: string[];
  changed: string[];
  /** 덮어쓰기에서 지워지는 항목 */
  removed: string[];
  /** 그대로 남는 항목 */
  kept: string[];
}

/**
 * 가져오기 계획. merge: 파일에 있는 항목만 바꾸고 나머지는 그대로. replace: HDH 항목을 모두 지우고 파일 내용만 둔다.
 * current에 HDH가 아닌 키가 있어도 건드리지 않는다(결과에서 빠진다).
 */
export function planImport(current: Readonly<Record<string, string>>, backup: Backup, mode: ImportMode): ImportPlan {
  const mine = Object.fromEntries(Object.entries(current).filter(([k]) => kindOf(k)));
  const incoming = toStorage(backup.items);
  const added: string[] = [];
  const changed: string[] = [];
  for (const [k, v] of Object.entries(incoming)) {
    if (!(k in mine)) added.push(k);
    else if (mine[k] !== v) changed.push(k);
  }
  const notInFile = Object.keys(mine).filter((k) => !(k in incoming));
  const next = mode === 'replace' ? incoming : { ...mine, ...incoming };
  return {
    next,
    added: added.sort(),
    changed: changed.sort(),
    removed: mode === 'replace' ? notInFile.sort() : [],
    kept: mode === 'merge' ? notInFile.sort() : Object.keys(incoming).filter((k) => mine[k] === incoming[k]).sort(),
  };
}

export interface BackupSummaryRow {
  kind: BackupKind;
  keys: string[];
  /** 담긴 것 수: 배열이면 길이, 객체면 칸 수, 문자열이면 1. 로드맵은 학생별 로드맵 수의 합 */
  count: number;
}

const sizeOf = (key: string, v: unknown): number => {
  if (kindOf(key) === 'demo' && isObj(v) && isObj(v.roadmaps)) return Object.values(v.roadmaps).reduce<number>((n, l) => n + (Array.isArray(l) ? l.length : 0), 0);
  if (kindOf(key) === 'me') return 1;
  if (Array.isArray(v)) return v.length;
  if (isObj(v)) return Object.keys(v).length;
  return 1;
};

/** 미리보기: 종류별로 묶어 BACKUP_KINDS 순서로 */
export function summarize(items: Readonly<Record<string, unknown>>): BackupSummaryRow[] {
  const rows = new Map<BackupKind, BackupSummaryRow>();
  for (const [k, v] of Object.entries(items)) {
    const kind = kindOf(k);
    if (!kind) continue;
    const row = rows.get(kind) ?? { kind, keys: [], count: 0 };
    row.keys.push(k);
    row.count += sizeOf(k, v);
    rows.set(kind, row);
  }
  return BACKUP_KINDS.filter((k) => rows.has(k)).map((k) => ({ ...rows.get(k)!, keys: rows.get(k)!.keys.sort() }));
}

/** 모두 지우기: 지울 키(HDH 항목만) */
export const keysToClear = (keys: readonly string[]): string[] => keys.filter((k) => kindOf(k)).sort();

/** 내보낼 파일 이름(날짜는 화면이 넘긴다, 예: 2026-11-27). 한글 이름은 일부 브라우저가 "download"로 바꿔 영문으로 둔다 */
export const backupFileName = (ymd: string): string => `hdh-my-data-${ymd}.json`;
