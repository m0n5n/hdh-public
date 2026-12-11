'use client';

// 홈 맨 위 시기별 할 일 카드와 "지난 방문 뒤 바뀐 것" 값 모으기(V-3). 계산은 ./moment.ts·./comeBack.ts(→ lib/calendar·lib/inbox), 여기서는 입력만 모은다.
// 기준 날짜는 학사일정 화면의 체험 날짜(없으면 오늘). 방문 기록은 features/app/AppStatus가 더한다.
import { useMemo } from 'react';
import { changesSince } from '@/lib/inbox';
import { loadExCatalog, openRecruiting } from '@/lib/extracurricular';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { useCalendarToday } from '@/features/calendar/store';
import { calendar } from '@/features/consult/useConsult';
import { buildMomentCard } from './moment';
import { schoolDataUpdates, sinceDate, sinceLine } from './comeBack';
import { useVisits } from './visits';

const exCatalog = loadExCatalog();
const updates = schoolDataUpdates();

/** periods: 학생에게 해당하는 학사일정 신청 기간(useHub가 이미 고른 값) */
export function useComeBack(periods: readonly { id: string; start: string; end: string }[]) {
  const { student, representative } = useApp();
  const today = useCalendarToday();
  const visits = useVisits();
  const moment = useMemo(() => buildMomentCard({ student, roadmap: representative, cur, cal: calendar, catalog: exCatalog, today }), [student, representative, today]);
  const since = useMemo(() => {
    const d = sinceDate(visits);
    if (!d) return null;
    const recruits = openRecruiting(exCatalog, today).map(({ item }) => ({ id: item.no, start: item.applyPeriod.from, end: item.applyPeriod.to }));
    return sinceLine(changesSince({ since: d, today, periods, recruits, updates }));
  }, [visits, today, periods]);
  return { moment, since, today };
}
