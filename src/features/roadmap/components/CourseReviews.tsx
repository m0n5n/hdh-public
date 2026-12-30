'use client';

// 과목 시트의 담당 교수와 수강평 자리(결정 88). 수강평은 아직 연결하지 않아 준비 중이라고만 적는다. 바깥으로 요청을 보내지 않는다.
import { professors as t } from '@/content/professors';
import { simple } from '@/content/simple';
import { useApp } from '@/features/demo/appContext';
import { TIMETABLE_LOOKUP_URL } from '@/lib/timetable/links';
import { teacherView } from '../teachers';
import { useProfessors } from '../useProfessors';

export function CourseReviews({ code, semester }: { code: string; semester: 1 | 2 | null }) {
  const { student } = useApp();
  const { file, failed } = useProfessors();
  const v = teacherView(code, semester, student.shift, file) ?? teacherView(code, null, student.shift, file);
  return (
    <section aria-label={t.title} data-course-teacher className="space-y-1 rounded-box border border-line px-3 py-2">
      <p className="text-caption font-bold text-muted">{t.title}</p>
      <p className="text-body font-semibold text-ink">{v ? (v.names.length > 1 ? v.names.map(t.one).join(', ') : v.text) : file ? t.none : failed ? t.failed : t.loading}</p>
      {v?.blocked && <p className="text-caption font-bold text-warn">{v.blocked}</p>}
      {v && <p className="text-caption text-muted">{v.basis}</p>}
      <a href={TIMETABLE_LOOKUP_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center text-caption font-bold text-blue underline underline-offset-4">
        {t.lookup}
      </a>
      <p className="border-t border-line-soft pt-2 text-caption font-bold text-muted">{t.review}</p>
      <p className="text-caption text-muted">{t.reviewSoon}</p>
    </section>
  );
}

/** 내 학적(주간 · 야간) 고르기. 내 정보로 시작한 학생만 */
export function ShiftPick({ onPicked }: { onPicked?: () => void } = {}) {
  const { me, student, studentId, roadmaps, openRoadmapId, fixMe } = useApp();
  const { failed } = useProfessors();
  if (studentId !== 'me' || !me) return null;
  const roadmap = roadmaps.find((r) => r.id === openRoadmapId) ?? roadmaps[0];
  return (
    <div data-shift={student.shift ?? 'none'} className="mb-2">
      <div role="group" aria-label={t.shift.label} className="flex items-center gap-1 rounded-box bg-band p-1">
        <span className="px-2 text-caption font-bold text-muted">{t.shift.label}</span>
        {(['day', 'night'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={student.shift === k} onClick={() => { fixMe({ ...me, student: { ...student, shift: student.shift === k ? undefined : k } }, roadmap); onPicked?.(); }} className={`hdh-press min-h-[44px] flex-1 rounded-box text-caption font-bold ${student.shift === k ? 'bg-card text-deep' : 'text-muted'}`}>
            {t.shift[k]}
          </button>
        ))}
      </div>
      {student.shift && failed && <p className="mt-1 text-caption font-bold text-warn">{t.shift.failed}</p>}
      {!student.shift && <p className="mt-1 text-caption text-muted">{t.shift.ask}</p>}
    </div>
  );
}

/** 간단히 보기(D-078): 학적은 처음 한 번만 묻고, 그 뒤에는 한 줄로 접는다. 접힌 줄을 누르면 다시 고른다 */
export function ShiftOnce({ ask, onPicked }: { ask: boolean; onPicked: () => void }) {
  const { studentId, student } = useApp();
  if (studentId !== 'me') return null;
  if (ask) return <ShiftPick onPicked={onPicked} />;
  return (
    <details data-shift-fold className="text-caption">
      <summary className="inline-flex min-h-[44px] cursor-pointer items-center font-bold text-muted underline underline-offset-4">{student.shift ? simple.road.shift.chosen(t.shift[student.shift]) : simple.road.shift.fold}</summary>
      <ShiftPick />
    </details>
  );
}
