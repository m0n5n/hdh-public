// 사용 빈도와 시점(D-059): 체험에서 누른 기록(events)을 날짜와 기능별로 센다. 기록에는 화면과 누른 것의 이름만 있고 학생이 적은 글은 없다.
// 로그인 서비스에서는 usage_events를 같은 묶음으로 세는 admin_usage_daily()가 이 자리를 채운다(docs/feature-plan.md).
import { adminText } from '../../content/admin';
import { schoolDate } from '../../lib/calendar';
import { csvOf } from './csv';

const t = adminText.usage;
export type UsageGroup = keyof typeof t.groups;
export const USAGE_GROUPS = Object.keys(t.groups) as UsageGroup[];
/** 화면에 보이는 날 수. 앞선 날은 CSV에만 */
export const USAGE_DAYS = 7;

const RULES: readonly [UsageGroup, RegExp][] = [
  ['share', /^(roadmap_share|roadmap_onepage|portfolio_|wrapped_|calendar_export|my_data|diploma_print)/],
  ['combo', /^(combo_|compare_|change_|diploma_what)/],
  ['activity', /^(program_|operated_|activities_|community_|career_package)/],
  ['ask', /^(qa_|consult_)/],
  ['roadmap', /^(roadmap_|draft_|board_|auto_plan|quick_|gap_|nav_|reassign_|retake_|leave_|bingo_)/],
];
export const usageGroupOf = (name: string): UsageGroup => RULES.find(([, re]) => re.test(name))?.[0] ?? 'other';

export interface UsageDay {
  day: string;
  total: number;
  counts: Record<UsageGroup, number>;
}
export interface UsageView {
  rows: UsageDay[];
  more: string | null;
  csv: string;
}

/** 늦은 날부터. 기록이 없으면 null */
export function buildUsageView(events: readonly { name: string; at: number }[]): UsageView | null {
  if (events.length === 0) return null;
  const days = new Map<string, UsageDay>();
  for (const e of events) {
    const day = schoolDate(e.at);
    const row = days.get(day) ?? { day, total: 0, counts: Object.fromEntries(USAGE_GROUPS.map((g) => [g, 0])) as Record<UsageGroup, number> };
    row.total += 1;
    row.counts[usageGroupOf(e.name)] += 1;
    days.set(day, row);
  }
  const all = [...days.values()].sort((a, b) => b.day.localeCompare(a.day));
  return {
    rows: all.slice(0, USAGE_DAYS),
    more: all.length > USAGE_DAYS ? t.more(all.length - USAGE_DAYS) : null,
    csv: csvOf([[t.csvNote], [t.columns.day, t.columns.total, ...USAGE_GROUPS.map((g) => t.groups[g])], ...all.map((r) => [r.day, r.total, ...USAGE_GROUPS.map((g) => r.counts[g])])]),
  };
}
