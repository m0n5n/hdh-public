// 과목의 주당 대면 · 온라인 수업 시간(src/data/timetable/hours.json, scripts/timetable/build.mts가 만든다).
// 학교 시간표의 교시와 "온라인강좌 n시간" 표기에서 센 값이고, 시간표에 없는 과목은 null(시간을 어림하지 않는다).
import hoursJson from '../../data/timetable/hours.json';

export interface ClassHours {
  /** 주당 대면 시간 */
  face: number;
  /** 주당 온라인 시간. 온라인 100%인데 시간이 적혀 있지 않으면 null */
  online: number | null;
  /** 분반마다 달라 가장 많은 분반의 값인지 */
  varies: boolean;
}

const VARY: ReadonlySet<string> = new Set(hoursJson.vary);
const BY_CODE: ReadonlyMap<string, ClassHours> = new Map(
  Object.entries(hoursJson.kinds as Record<string, string[]>).flatMap(([key, codes]) => {
    const [face, online] = key.split('/');
    return codes.map((code): [string, ClassHours] => [code, { face: Number(face), online: online === '?' ? null : Number(online), varies: VARY.has(code) }]);
  }),
);

export const classHoursOf = (code: string): ClassHours | null => BY_CODE.get(code) ?? null;
