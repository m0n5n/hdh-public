// 시간표 격자의 모양과 끌기 상태(AF-6): 화면 조각(components/*)과 움직임(use*.ts)이 같이 쓴다. 계산은 lib/timetable.
import { ko } from "@/content/ko";
import {
  FIRST_START,
  LAST_END,
  type Day,
  type Meeting,
  type PlanEntry,
  type Section as TtSection,
  type Slot,
} from "@/lib/timetable";
import { conflictText } from "./viewModel";

export const t = ko.timetable;

export const hours = Array.from(
  { length: Math.ceil((LAST_END - FIRST_START) / 60) + 1 },
  (_, i) => FIRST_START + i * 60,
).filter((m) => m <= LAST_END);
export const hhmm = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** 격자 안의 자리(px). ppm은 1분의 높이 */
export const posOf = (m: Pick<Meeting, "start" | "end">, ppm: number) => ({
  top: (m.start - FIRST_START) * ppm,
  height: Math.max(18, (m.end - m.start) * ppm),
});

/** 집은 것: 목록의 카드이거나 격자에 놓인 수업 */
export type DragSource =
  | { kind: "card"; code: string }
  | { kind: "block"; code: string; index: number };
/** 격자 위의 한 곳 */
export interface Spot {
  day: Day;
  minute: number;
}
export interface DragState {
  src: DragSource;
  x: number;
  y: number;
  dx: number;
  dy: number;
  w: number;
  h: number;
  at: Spot | null;
  overList: boolean;
}
export interface KbState {
  src: DragSource;
  day: Day;
  /** 시간 칸 순번(시간 정보 없는 과목) 또는 분반 순번(분반이 있는 과목) */
  idx: number;
}
export interface Notice {
  code: string;
  text: string;
  alt:
    | { kind: "section"; section: TtSection; label: string }
    | { kind: "slot"; slot: Slot; index: number; label: string }
    | null;
}

/** 겹친 과목 코드 */
export function conflictedCodes(entries: readonly PlanEntry[]): string[] {
  return entries.filter((e) => conflictText(entries, e.code, (c) => c)).map((e) => e.code);
}
