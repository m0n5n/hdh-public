'use client';

// 넣을 과목(AO-1): 빈 로드맵을 학기마다 채우는 목록. PC는 학기 칸으로 끌어 놓거나 누르고, 휴대폰은 누르면 들어간다. 값은 ../tray.ts가 만든다.
import { type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { build } from '@/content/build';
import { simple } from '@/content/simple';
import { Icon } from '@/components/icons';
import { Button } from '@/components/ui';
import type { BoardTone } from '../board';
import type { TrayItem, TrayView } from '../tray';
import { ShiftPick } from './CourseReviews';
import { toneOf } from './RoadmapBoard';

const t = build.tray;

/** 추천 과목 한 줄: 누르면 넣고, PC에서는 끌어 놓는다 */
export function TrayRow({ item: x, goal = null, tone, addTo, onAdd, onGrab }: { item: TrayItem; /** 목표 진로의 이름. 있으면 이어진 과목에 글로 적는다(D-083) */ goal?: string | null; tone: BoardTone; /** "1학년 1학기에 넣기" */ addTo: string; onAdd: () => void; onGrab: (e: ReactPointerEvent<HTMLElement>) => void }) {
  return (
    <button
      type="button"
      data-tray-item={x.key}
      onClick={onAdd}
      onPointerDown={onGrab}
      className={`hdh-press flex min-h-[52px] w-full select-none items-center gap-2 rounded-box border px-3 py-1 text-left hover:border-blue lg:cursor-grab ${x.slot ? `border-dashed bg-card ${toneOf(tone).border}` : `border-transparent ${toneOf(tone).bg}`}`}
    >
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 text-body font-semibold text-ink">
          <span className="min-w-0 [overflow-wrap:anywhere] [word-break:keep-all]">{x.name}</span>
          {x.goal && (
            <>
              <Icon name="target" size={16} className="flex-none text-blue" />
              {!goal && <span className="sr-only">{t.goal}</span>}
            </>
          )}
        </span>
        <span className="block text-caption text-muted">
          {x.kind && <b className={x.required ? toneOf(tone).text : 'font-semibold'}>{x.kind} · </b>}
          {x.line}
          {x.goal && goal && <b data-goal-text className="block text-blue">{simple.road.goalCourse(goal)}</b>}
          {x.teacher && <span data-teacher className="block">{x.teacher}</span>}
        </span>
      </span>
      <Icon name="plus" size={16} className="flex-none text-blue" />
      <span className="sr-only">{addTo}</span>
    </button>
  );
}

export function CourseTray({ view, tones, term, onTerm, onAdd, onAddAll, onFill, onOther, onGrab, tabs }: {
  view: TrayView;
  /** 자리(막대의 id) → 색. 보드의 칸과 같은 색이라 어느 막대가 차는지 보인다 */
  tones: Record<string, BoardTone>;
  /** 보고 있는 학기 */
  term: number;
  onTerm: (term: number) => void;
  onAdd: (item: TrayItem) => void;
  onAddAll: () => void;
  onFill: () => void;
  onOther: () => void;
  /** 추천 과목 · 남은 과목을 오가는 탭 */
  tabs?: ReactNode;
  /** index: 지금 보이는 목록의 순서 */
  onGrab: (e: ReactPointerEvent<HTMLElement>, index: number) => void;
}) {
  const at = view.terms.findIndex((x) => x.term === term);
  const now = view.terms[at];
  if (!now) return null;
  const arrow = (to: number, icon: 'chevron-left' | 'chevron-right', label: string) => (
    <button type="button" aria-label={label} disabled={!view.terms[to]} onClick={() => onTerm(view.terms[to].term)} className="hdh-press inline-flex h-11 w-11 flex-none items-center justify-center rounded-box text-blue disabled:opacity-30">
      <Icon name={icon} size={20} />
    </button>
  );
  return (
    <section aria-label={t.label} data-tray={now.term} className="mb-3 self-start rounded-card bg-card p-3 lg:sticky lg:top-20 lg:mb-0">
      {tabs}
      <ShiftPick />
      <div className="flex items-center">
        {arrow(at - 1, 'chevron-left', t.prev)}
        <h2 className="min-w-0 flex-1 text-center text-body font-bold text-deep" aria-live="polite">
          {t.title(now.label)}
        </h2>
        {arrow(at + 1, 'chevron-right', t.next)}
      </div>
      <p className="mb-2 text-center text-caption text-muted">
        <span className="max-lg:hidden">{t.hintDrag}</span>
        <span className="lg:hidden">{t.hintTap}</span>
      </p>
      <ul className="space-y-1">
        {now.items.map((x, i) => (
          <li key={x.key}>
            <TrayRow item={x} tone={tones[x.need] ?? 'free'} addTo={t.addTo(now.label)} onAdd={() => onAdd(x)} onGrab={(e) => onGrab(e, i)} />
          </li>
        ))}
      </ul>
      <div className="mt-3 grid gap-2">
        <Button size="sm" kind="secondary" onClick={onAddAll}>
          <span data-tray-all>{t.all(now.items.length)}</span>
        </Button>
        <Button size="sm" onClick={onFill}>
          <span data-tray-fill>{t.fill}</span>
        </Button>
        <button type="button" onClick={onOther} data-tray-other className="hdh-press min-h-[44px] text-caption font-bold text-blue">
          {t.other}
        </button>
      </div>
    </section>
  );
}

/** 짜는 순서 세 칸: 목표 → 과목 → 졸업 확인. 지금 할 칸 하나만 진하게 */
export function BuildSteps({ goal, credits, onGoal, onCheck }: { goal: string | null; credits: number; onGoal: () => void; onCheck: () => void }) {
  const s = build.steps;
  const rows = [
    { id: 'goal', title: s.goal, text: goal ?? s.goalNone, done: goal !== null, now: goal === null, run: onGoal },
    { id: 'courses', title: s.courses, text: s.coursesLeft(credits), done: false, now: goal !== null, run: null },
    { id: 'check', title: s.check, text: s.checkWait, done: false, now: false, run: onCheck },
  ];
  return (
    <ol aria-label={s.label} data-build-steps className="my-2 grid grid-cols-3 gap-1 rounded-card bg-card p-1">
      {rows.map((r, i) => {
        const body = (
          <>
            <span aria-hidden className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-caption font-bold tabular-nums ${r.done ? 'bg-success-bg text-success' : r.now ? 'bg-blue text-on-blue' : 'bg-band text-muted'}`}>
              {r.done ? <Icon name="check" size={16} /> : i + 1}
            </span>
            <span className="min-w-0">
              <span className={`block text-body font-bold ${r.now ? 'text-deep' : 'text-ink'}`}>
                {r.title}
                {(r.done || r.now) && <span className="sr-only"> · {r.done ? s.done : s.now}</span>}
              </span>
              <span className="block text-caption text-muted [overflow-wrap:anywhere] max-md:hidden">{r.text}</span>
            </span>
          </>
        );
        const face = `flex min-h-[48px] w-full items-center gap-2 rounded-box px-3 py-1 text-left max-md:px-2 ${r.now ? 'bg-tint' : ''}`;
        return (
          <li key={r.id} data-build-step={r.id} data-now={r.now ? '' : undefined}>
            {r.run ? (
              <button type="button" onClick={r.run} className={`hdh-press ${face}`}>
                {body}
              </button>
            ) : (
              <div className={face}>{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
