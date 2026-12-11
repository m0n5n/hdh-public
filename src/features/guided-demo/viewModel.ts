import { checkRoadmap, calendarOf, type Roadmap, type RoadmapCheck } from '@/lib/roadmap';
import { alternativeSections, place, summarize, timetableData, WEEKDAYS, type PlanEntry, type TimetableCourse } from '@/lib/timetable';
import { reflectPlan } from '@/lib/timetable/reflect';
import { demoStudents } from '@/lib/school/demo';
import { buildInitialRoadmap, cur, requiredForNextTerm, requiredGaps } from '@/features/demo/data';
import { guessArea } from '@/features/entry/viewModel';
import { limitOf } from '@/features/timetable/viewModel';

function snapshot(check: RoadmapCheck) {
  if (!check.projected || !check.shortfall) return null;
  return {
    total: check.projected.report.total,
    remaining: check.shortfall.credits,
    requiredCredits: requiredGaps(check.projected).reduce((total, gap) => total + gap.credits, 0),
    points: check.shortfall.points,
  };
}

function schedule(courses: readonly TimetableCourse[], cap: number, avoidDay?: number) {
  let entries: PlanEntry[] = [];
  let credits = 0;
  for (const course of courses) {
    if (credits + course.credits > cap) continue;
    const section = alternativeSections(course, entries).find((option) => option.meetings.every((meeting) => meeting.day !== avoidDay));
    if (!section) continue;
    entries = place(entries, course, { section });
    credits += course.credits;
  }
  return entries;
}

export function guidedDemoView() {
  const student = demoStudents().kim;
  const draft = buildInitialRoadmap('kim', student);
  const term = student.completedTerms + 1;
  const calendar = calendarOf(student, term);
  const timetable = timetableData(calendar.semester);
  const baseline: Roadmap = { ...draft, terms: draft.terms.filter((item) => item.term < term) };
  const baselineCheck = checkRoadmap(student, baseline, cur);
  const before = snapshot(baselineCheck);
  if (!before || !baselineCheck.projected) return null;

  const required = requiredForNextTerm(student, baselineCheck.projected).map((item) => item.code);
  const drafted = draft.terms.find((item) => item.term === term)?.items.flatMap((item) => item.kind === 'course' ? [item.code] : []) ?? [];
  const courses = new Map(timetable.courses.map((course) => [course.code, course]));
  const options = [...new Set([...required, ...drafted])].flatMap((code) => {
    const course = courses.get(code);
    return course?.sections.length ? [{ ...course, credits: cur.catalog.get(code)?.credits ?? course.credits }] : [];
  });
  const limit = limitOf(checkRoadmap(student, draft, cur), term);
  const focused = schedule(options, Math.min(limit, 15));
  const lighterLimit = Math.min(limit, 9);
  const lighter = [schedule(options, lighterLimit), ...WEEKDAYS.map((day) => schedule(options, lighterLimit, day))]
    .map((entries) => ({ entries, summary: summarize(entries, limit) }))
    .filter(({ entries }) => entries.length > 0)
    .sort((a, b) => b.summary.credits - a.summary.credits || b.summary.daysOff.length - a.summary.daysOff.length)[0]?.entries ?? [];
  if (!focused.length || !lighter.length || summarize(focused, limit).credits <= summarize(lighter, limit).credits) return null;

  const plans = ([['full', focused], ['light', lighter]] as const).flatMap(([id, entries]) => {
    const { roadmap } = reflectPlan(baseline, term, entries, (code) => guessArea(cur, student, code));
    const after = snapshot(checkRoadmap(student, roadmap, cur));
    if (!after) return [];
    return [{
      id, after, roadmap, entries, summary: summarize(entries, limit),
      courses: entries.map((entry) => ({ ...entry, name: cur.catalog.get(entry.code)?.name ?? entry.code, required: required.includes(entry.code) })),
    }];
  });
  if (plans.length !== 2) return null;
  return { before, plans, admissionYear: student.admissionYear, term: { ...calendar, term }, timetable };
}
