'use client';

// 홈 맨 위 시기별 할 일 카드(V-3, 한 번에 하나)와 "지난 방문 뒤 바뀐 것" 한 줄. 값은 ../moment.ts·../comeBack.ts가 만들고 여기서는 그리기만 한다.
// design.md: 선만 두른 면(그림자 없음), 주요 버튼은 홈 3문장에 있어 여기는 보조 버튼, 근거는 카드 아래 보조 글자.
import { useState } from 'react';
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import { Icon } from '@/components/icons';
import { Details } from '@/components/ui';
import { Sheet, useSheetState } from '@/components/page';
import { COME_BACK_EVENTS } from '../comeBack';
import { markTermCourses, termCourses, type MomentCardView } from '../moment';
import { visitActions } from '../visits';
import { termLabel } from '@/lib/engine/graduation';
import { cur } from '@/features/demo/data';

const c = ko.comeBack;
const SECONDARY = 'hdh-press inline-flex min-h-[44px] items-center gap-1 rounded-box border border-line bg-card px-4 text-caption font-bold text-ink hover:bg-tint2';

export function MomentCard({ view }: { view: MomentCardView }) {
  const { go, log, showToast } = useApp();
  const tap = (action: string) => log(COME_BACK_EVENTS.moment, { moment: view.kind, action });
  const copy = () => {
    tap('copy');
    const text = view.copyText ?? '';
    if (!navigator.clipboard) return showToast(c.moment.copyFail);
    navigator.clipboard.writeText(text).then(
      () => showToast(c.moment.copied),
      () => showToast(c.moment.copyFail),
    );
  };
  return (
    <section aria-label={c.label} data-moment={view.kind} data-tour="home-moment" className="rounded-card border border-line bg-card p-4 lg:p-6">
      <p className="text-section font-bold text-deep" data-moment-title>
        {view.title}
      </p>
      {view.lines.map((l) => (
        <p key={l} className="mt-1 text-caption tabular-nums text-muted">
          {l}
        </p>
      ))}
      {view.warn && (
        <p className="mt-1 flex items-center gap-1 text-caption font-bold text-warn" data-moment-warn>
          <Icon name="alert" size={16} />
          {view.warn}
        </p>
      )}
      {view.courses.length > 0 && (
        <ul className="mt-2 divide-y divide-line-soft text-body text-ink" aria-label={c.moment.registration(view.courses.length)}>
          {view.courses.map((x) => (
            <li key={x.code} className="flex min-h-[44px] flex-wrap items-center gap-x-2 py-1" data-moment-course>
              <span className="min-w-0 flex-1 font-semibold">{x.name}</span>
              <span className="text-caption tabular-nums text-muted">
                {c.moment.codeCredits(x.code, x.credits)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={SECONDARY}
          onClick={() => {
            tap('go');
            if (view.action.to !== 'grades-sheet') go(view.action.to);
          }}
        >
          {view.action.label}
          <Icon name="chevron-right" size={16} />
        </button>
        {view.copyText && (
          <button type="button" className={SECONDARY} onClick={copy}>
            {c.moment.copy}
          </button>
        )}
        {view.secondary && (
          <button
            type="button"
            onClick={() => {
              tap('secondary');
              go(view.secondary!.to);
            }}
            className="hdh-press inline-flex min-h-[44px] items-center gap-1 px-2 text-caption font-bold text-ink"
          >
            {view.secondary.label}
            <Icon name="chevron-right" size={16} />
          </button>
        )}
      </div>
      {/* AC-3: 근거 줄은 "자세히" 안(처음부터 보이는 설명문 없음). 글은 DOM에 남아 화면 낭독기·테스트가 읽는다 */}
      <Details className="mt-2">
        <p data-moment-basis>{view.basis}</p>
      </Details>
    </section>
  );
}

/**
 * 시기별 할 일 시트(AM-3): "지금 할 일"의 한 줄을 누르면 열린다. 카드에 있던 문장 · 놓치면 안 되는 줄 · 단추 · 근거가 여기에 있다.
 * 성적은 과목마다 들었어요 / 못 들었어요를 고르는 시트로 바로 연다
 */
export function MomentSheet({ view, sheet }: { view: MomentCardView; sheet: ReturnType<typeof useSheetState> }) {
  const { go, log } = useApp();
  const tap = (action: string) => log(COME_BACK_EVENTS.moment, { moment: view.kind, action });
  if (view.gradesTerm !== null) return <GradesSheet view={view} term={view.gradesTerm} sheet={sheet} onSaved={() => tap('grades-save')} />;
  return (
    <Sheet open={sheet.open} onClose={sheet.close} title={view.row} closeLabel={ko.ui.close}>
      <div className="space-y-3 p-4">
        {view.lines.map((l) => (
          <p key={l} className="text-body tabular-nums text-ink">
            {l}
          </p>
        ))}
        {view.warn && <p className="text-body font-bold text-warn">{view.warn}</p>}
        <button type="button" onClick={() => sheet.closeThen(() => { tap('go'); if (view.action.to !== 'grades-sheet') go(view.action.to); })} className="hdh-press hdh-btn-primary inline-flex min-h-[48px] items-center gap-1 rounded-box px-5 text-body font-bold text-on-blue">
          {view.action.label}
          <Icon name="chevron-right" size={16} />
        </button>
        <p className="text-caption text-muted" data-moment-basis>{view.basis}</p>
      </div>
    </Sheet>
  );
}

/** 이번 학기 계획 과목을 들었어요 / 못 들었어요로 한 번에. 저장하면 못 들은 과목은 로드맵에서 접는다(../moment.ts markTermCourses) */
function GradesSheet({ view, term, sheet, onSaved }: { view: MomentCardView; term: number; sheet: ReturnType<typeof useSheetState>; onSaved: () => void }) {
  const { representative, updateRoadmap, showToast, go } = useApp();
  const [missed, setMissed] = useState<ReadonlySet<string>>(new Set());
  const courses = termCourses(representative, term, cur);
  const g = c.gradesSheet;
  const set = (code: string, miss: boolean) => setMissed((m) => (miss ? new Set([...m, code]) : new Set([...m].filter((x) => x !== code))));
  const save = () => {
    const n = missed.size;
    updateRoadmap(representative.id, (r) => markTermCourses(r, term, missed));
    onSaved();
    sheet.closeThen(() => {
      setMissed(new Set());
      showToast(g.saved(n));
    });
  };
  return (
    <Sheet open={sheet.open} onClose={sheet.close} title={g.title(termLabel(term))} closeLabel={ko.ui.close}>
      <div className="space-y-4 p-4">
        <p className="measure text-caption text-muted">{g.lead}</p>
        {courses.length === 0 ? (
          <p className="text-caption text-muted">{g.empty}</p>
        ) : (
          <ul className="divide-y divide-line-soft">
            {courses.map((x) => {
              const miss = missed.has(x.code);
              return (
                <li key={x.code} className="flex min-h-[56px] flex-wrap items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 text-body font-semibold text-ink">{x.name}</span>
                  <span role="group" aria-label={g.group(x.name)} className="flex gap-1">
                    {[false, true].map((v) => (
                      <button
                        key={String(v)}
                        type="button"
                        aria-pressed={miss === v}
                        onClick={() => set(x.code, v)}
                        className={`hdh-press inline-flex min-h-[44px] items-center rounded-box border px-3 text-caption font-bold ${miss === v ? 'border-blue bg-tint text-blue' : 'border-line bg-card text-ink'}`}
                      >
                        {v ? g.missed : g.taken}
                      </button>
                    ))}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <button type="button" disabled={courses.length === 0} onClick={save} className="hdh-press hdh-btn-primary inline-flex min-h-[48px] items-center gap-1 rounded-box px-5 text-body font-bold text-on-blue disabled:cursor-not-allowed disabled:opacity-50">
          {g.save}
        </button>
        {view.secondary && (
          <button type="button" onClick={() => sheet.closeThen(() => go(view.secondary!.to))} className="hdh-press ml-2 inline-flex min-h-[48px] items-center gap-1 px-2 text-body font-bold text-blue">
            {view.secondary.label}
            <Icon name="chevron-right" size={16} />
          </button>
        )}
        <p className="text-caption text-muted">{view.title}</p>
        <p className="text-caption text-muted" data-moment-basis>{view.basis}</p>
      </div>
    </Sheet>
  );
}

/** 지난 방문 뒤 바뀐 것 한 줄(바뀐 게 없으면 그리지 않는다). 알림함 보기 · 닫기(다음 방문까지 안 보임) */
export function SinceLine({ text }: { text: string }) {
  const { go, log } = useApp();
  const s = c.since;
  return (
    <div role="status" aria-label={s.label} data-since className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-box bg-tint px-4 py-2">
      <Icon name="bell" size={16} className="flex-none text-blue" />
      <p className="min-w-0 flex-1 text-caption text-ink">{text}</p>
      <button
        type="button"
        onClick={() => {
          log(COME_BACK_EVENTS.since, { action: 'open' });
          go('inbox');
        }}
        className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-ink"
      >
        {s.open}
        <Icon name="chevron-right" size={16} />
      </button>
      <button
        type="button"
        aria-label={s.dismissLabel}
        onClick={() => {
          log(COME_BACK_EVENTS.since, { action: 'dismiss' });
          visitActions.dismiss();
        }}
        className="hdh-press inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted"
      >
        <Icon name="x" size={16} />
      </button>
    </div>
  );
}
