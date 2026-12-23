// 운영 대시보드 가상 통계의 화면 값(AL-1). 숫자는 모두 예시(features/demo/data.ts ADMIN_*)에서 세고, 문장 속 숫자도 여기서 센다.
import { ko } from '../../content/ko';

const u = ko.adminUsage;

export interface DayInput {
  day: string;
  users: number;
  /** 트랙 선택 주간인지 */
  peak: boolean;
}
export interface ComboInput {
  primary: string;
  secondary: string;
  simulated: number;
  chosen: number;
}

export interface DayBar {
  day: string;
  users: number;
  percent: number;
  peak: boolean;
  title: string;
}

/** 날짜별 막대와 아래 한 줄. 선택 주간이 평소의 몇 배인지는 하루 평균끼리 나눠 센다 */
export function buildDailyView(days: readonly DayInput[]): { bars: DayBar[]; average: number; caption: string } {
  const max = Math.max(1, ...days.map((d) => d.users));
  const mean = (list: readonly DayInput[]) => (list.length === 0 ? 0 : list.reduce((s, d) => s + d.users, 0) / list.length);
  const peak = mean(days.filter((d) => d.peak));
  const rest = mean(days.filter((d) => !d.peak));
  return {
    bars: days.map((d) => ({ day: d.day.split('/')[1], users: d.users, percent: (d.users / max) * 100, peak: d.peak, title: u.dayTitle(d.day, d.users, d.peak) })),
    average: Math.round(mean(days)),
    caption: peak > 0 && rest > 0 ? u.peakTimes(peak / rest) : '',
  };
}

/** 가장 많이 해 봤지만 고른 비율이 낮은 조합 한 줄(운영자가 볼 근거) */
export function comboNote(combos: readonly ComboInput[]): string | null {
  const top = [...combos].sort((a, b) => b.simulated - a.simulated)[0];
  return top ? u.comboNote(top.primary, top.secondary, top.simulated, top.chosen) : null;
}
