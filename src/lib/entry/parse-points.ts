// 스마트자기관리시스템 비교과 포인트 화면에서 복사한 글에서 "졸업 인정" 점수를 찾는다. 브라우저 안에서만 쓴다.
// 학교 화면의 글 배열은 확인하지 못했다(확인 필요). 그래서 칸 이름 바로 옆 · 아래에 있는 숫자만 읽고, 어느 숫자인지 확실하지 않으면 읽지 않는다.
// 활동별 점수를 더하지 않는다: 학기 한도 · 이월 · 소멸 때문에 더한 값은 졸업 인정과 다르다.

export type PointsRead =
  | { kind: 'read'; points: number }
  /** 졸업 인정은 없고 전체 누적만 있다. 사라진 포인트가 섞일 수 있어 채우지 않는다 */
  | { kind: 'total'; total: number }
  | { kind: 'none' };

const NUMBER = '(\\d{1,3}(?:,\\d{3})+|\\d{1,4})';
const UNIT = '(?:점|포인트|points?|pt|p)?';
/** 숫자만 있는 칸: "640" "1,015점" "640 / 800" */
const ONLY_NUMBER = new RegExp(`^${NUMBER}\\s*${UNIT}(?:\\s*/\\s*${NUMBER}\\s*${UNIT})?$`, 'i');
/** 칸 이름 뒤에 붙은 말과 구분 기호 */
const FILLER = /^(?:\s|비교과|포인트|점수|점|합계|누적|[:()-])+/;
/** 칸 이름 바로 뒤의 숫자. 뒤에는 아무것도 없거나 다른 칸 이름이 온다 */
const LEADING = new RegExp(`^${NUMBER}\\s*${UNIT}(?:\\s*/\\s*${NUMBER}\\s*${UNIT})?(?=$|\\s)`, 'i');
/** 기준 · 남은 점수처럼 졸업 인정 점수가 아닌 칸 */
const NOT_MINE = /기준|요건|필요|한도|부족|남은|잔여|이상|미달/;

const LABELS = {
  recognized: /졸업\s*인정/,
  total: /(?:전체|총)\s*누적|누적\s*(?:비교과\s*)?포인트/,
} as const;
/** 같은 화면에 있는 다른 칸 이름(docs/extracurricular-import.md의 6칸) */
const OTHER = /이번\s*학기|지난\s*학기|다음\s*학기|이월|소멸|취득/;

const valueOf = (cell: string | undefined): number | null => {
  const m = cell?.trim().match(ONLY_NUMBER);
  return m ? Number(m[1].replace(/,/g, '')) : null;
};
const isLabel = (cell: string) => LABELS.recognized.test(cell) || LABELS.total.test(cell) || OTHER.test(cell);

export function parsePoints(text: string): PointsRead {
  const rows = text
    .normalize('NFKC')
    .split(/\r?\n/)
    .map((line) => line.split(/\t|\||\s{2,}/).map((c) => c.trim()).filter(Boolean))
    .filter((cells) => cells.length > 0);
  // 숫자만 복사했다
  if (rows.length === 1 && rows[0].length === 1) {
    const alone = valueOf(rows[0][0]);
    if (alone !== null) return { kind: 'read', points: alone };
  }
  const recognized = find(rows, LABELS.recognized);
  if (recognized !== null) return { kind: 'read', points: recognized };
  const total = find(rows, LABELS.total);
  return total !== null ? { kind: 'total', total } : { kind: 'none' };
}

/** 칸 이름에 붙은 숫자. 서로 다른 숫자가 둘 이상 나오면 어느 것인지 몰라 null */
function find(rows: string[][], label: RegExp): number | null {
  const found = new Set<number>();
  const step = direction(rows);
  rows.forEach((cells, r) => {
    // 숫자로 시작하는 줄은 숫자가 이름 앞에 있는 배열이라 옆 숫자가 다른 칸의 것일 수 있다
    const nameFirst = valueOf(cells[0]) === null && !/^\d/.test(cells[0]);
    cells.forEach((cell, i) => {
      const m = cell.match(label);
      if (!m || NOT_MINE.test(cell)) return;
      const beside = nameFirst ? (leading(cell.slice(m.index! + m[0].length)) ?? valueOf(cells[i + 1])) : null;
      const value = beside ?? (step === 0 ? null : across(rows, r, i, step));
      if (value !== null) found.add(value);
    });
  });
  return found.size === 1 ? [...found][0] : null;
}

/** "졸업 인정 포인트: 640점", "졸업 인정 640 소멸 0" */
function leading(after: string): number | null {
  const rest = after.replace(FILLER, '');
  const m = rest.match(LEADING);
  if (!m) return null;
  const tail = rest.slice(m[0].length).trim();
  return tail === '' || isLabel(tail) ? Number(m[1].replace(/,/g, '')) : null;
}

const numeric = (cells: string[] | undefined): cells is string[] => !!cells && cells.every((c) => valueOf(c) !== null);

/** 이름 줄의 위나 아래에 있는 값 줄. 칸 수가 같고 모두 숫자일 때만. 값 줄이 이어서 또 있으면 학기별 표라 읽지 않는다 */
function across(rows: string[][], r: number, i: number, step: 1 | -1): number | null {
  const cells = rows[r];
  const [near, far] = [rows[r + step], rows[r + step * 2]];
  if (cells.some((c) => valueOf(c) !== null) || !numeric(near) || near.length !== cells.length) return null;
  if (numeric(far) && far.length === near.length) return null;
  return valueOf(near[i]);
}

/** 숫자가 칸 이름의 아래(1)에 있는지 위(-1)에 있는지. 첫 이름 위와 마지막 이름 아래에 모두 숫자가 있으면 알 수 없다(0) */
function direction(rows: string[][]): 1 | -1 | 0 {
  const labels = rows.flatMap((cells, r) => (cells.some(isLabel) ? [r] : []));
  if (labels.length === 0) return 0;
  const over = numeric(rows[labels[0] - 1]);
  const under = numeric(rows[labels.at(-1)! + 1]);
  return over === under ? 0 : over ? -1 : 1;
}
