'use client';

// 졸업요건 맨 위 "졸업까지 할 일"(AL-3): 못 채운 요건마다 한 줄(무엇이 · 왜 · 해결 버튼 하나). 처음에는 3줄, 나머지는 펼치기.
// 계산은 lib/roadmap/gaps.ts, 문장은 ../gapViewModel.ts. 넣은 뒤 달라진 값은 달라졌을 때만 한 번 보인다.
import { useMemo, useState } from 'react';
import { Button, Card, Chip, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { ko } from '@/content/ko';
import { AskLink } from '@/features/ask/components/AskLink';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { consultCardOf } from '@/features/consult/card';
import { consultActions, studentOf, useConsultStore } from '@/features/consult/store';
import { defaultQuestions } from '@/features/consult/viewModel';
import type { Report } from '@/lib/engine';
import { gapEffect, requirementGaps, withGapPick, type CriticalPath, type GapPick } from '@/lib/roadmap';
import { buildGapRows, gapEffectText, type GapPickView, type GapRow } from '../gapViewModel';

const g = ko.gaps;
const FIRST = 3;
const MAX_QUESTIONS = 5;

export function GapList({ report, attending, nav, recruits }: { report: Report; attending: boolean; nav: CriticalPath; recruits: number }) {
  const { student, studentId, assessment, representative, updateRoadmap, undo, canUndo, go, log, showToast } = useApp();
  const saved = useConsultStore();
  const questions = studentOf(saved, studentId).questions;
  const [all, setAll] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  const [done, setDone] = useState<{ text: string; effect: string | null } | null>(null);
  const rows = useMemo(
    () => buildGapRows(requirementGaps({ student, roadmap: representative, cur, report, attending, nav }), student, representative, cur, recruits),
    [student, representative, report, attending, nav, recruits],
  );
  if (rows.length === 0) return null;

  const put = (v: GapPickView) => {
    const p: GapPick = v.pick;
    const next = withGapPick(representative, p, cur);
    updateRoadmap(representative.id, () => next, `gap:${p.code}`);
    log('gap_add_course', { code: p.code, term: p.term });
    setPicking(null);
    setDone({ text: v.done, effect: gapEffectText(gapEffect(student, representative, next, cur), student, next) });
  };
  const ask = (q: string) => {
    const now = questions ?? defaultQuestions(consultCardOf({ student, assessment, representative, cur, changeReq: null }).signals);
    if (now.length >= MAX_QUESTIONS) {
      showToast(g.askFull(MAX_QUESTIONS));
      return go('consult-card');
    }
    consultActions.setQuestions(studentId, [...now, q]);
    showToast(g.asked);
  };
  const act = (r: GapRow) => {
    if (r.kind === 'put') return put(r.picks[0]);
    if (r.kind === 'pick') return setPicking(picking === r.id ? null : r.id);
    if (r.kind === 'activities') return go('activities');
    if (r.kind === 'reassign') return go('change');
    if (r.kind === 'view') return go('roadmap');
    return questions?.includes(r.question!) ? go('consult-card') : ask(r.question!);
  };

  const shown = all ? rows : rows.slice(0, FIRST);
  return (
    <Card className="mb-4">
      <section aria-labelledby="gap-title" data-gap-list>
        <h2 id="gap-title" className="text-section text-deep">
          {g.heading}
        </h2>
        {done && (
          <div role="status" data-gap-done className="mt-3 flex min-h-[44px] flex-wrap items-center gap-x-4 rounded-box bg-tint2 px-4 text-body text-ink">
            <span className="min-w-0 flex-1 py-2">
              {done.text}
              {done.effect && (
                <span className="block font-bold text-deep" data-gap-effect>
                  {done.effect}
                </span>
              )}
            </span>
            {canUndo && (
              <button
                type="button"
                data-gap-undo
                onClick={() => {
                  if (undo()) showToast(ko.undo.undone);
                  setDone(null);
                }}
                className="hdh-press inline-flex min-h-[44px] items-center gap-1 font-bold text-blue"
              >
                <Icon name="undo" size={16} /> {ko.undo.undo}
              </button>
            )}
          </div>
        )}
        <ul className="mt-2 divide-y divide-line">
          {shown.map((r) => {
            const asked = !!r.question && !!questions?.includes(r.question);
            return (
              <li key={r.id} className="py-3" data-gap={r.id} data-gap-kind={r.kind}>
                <div className="flex items-center gap-2 sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-body font-bold text-ink">
                      {r.title}
                      {r.urgent && <Tag tone="warn">{g.urgent}</Tag>}
                    </p>
                    {r.line && <p className="text-caption text-muted">{r.line}</p>}
                    {r.lookup && <AskLink question={r.lookup} />}
                  </div>
                  <span className="-mr-3 flex-none sm:mr-0" data-gap-action>
                    <Button size="sm" kind={r.kind === 'put' ? 'primary' : 'secondary'} icon={r.kind === 'put' ? 'plus' : undefined} onClick={() => act(r)}>
                      {r.kind === 'put' && <span className="sr-only">{r.picks[0].name}</span>}
                      {asked ? g.askedButton : r.button}
                      {r.kind === 'pick' && <Icon name={picking === r.id ? 'chevron-up' : 'chevron-down'} size={16} />}
                    </Button>
                  </span>
                </div>
                {picking === r.id && r.picks.length > 0 && (
                  <ul className="mt-2 grid gap-2 sm:grid-cols-3" data-gap-picks>
                    {r.picks.map((v) => (
                      <li key={v.pick.code} className="flex items-center justify-between gap-2 rounded-box bg-band px-3 py-1">
                        <span className="min-w-0 text-body font-semibold text-ink">{v.name}</span>
                        <Chip tone="action" onClick={() => put(v)}>
                          <span className="sr-only">{v.name}</span>
                          {v.button}
                        </Chip>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
        {rows.length > FIRST && (
          <button type="button" aria-expanded={all} onClick={() => setAll(!all)} data-gap-more className="hdh-press mt-1 inline-flex min-h-[44px] items-center gap-1 text-body font-bold text-blue">
            {all ? g.less : g.more(rows.length - FIRST)}
            <Icon name={all ? 'chevron-up' : 'chevron-down'} size={16} />
          </button>
        )}
      </section>
    </Card>
  );
}
