'use client';

// 읽은 성적표 자세히(D-077): 학기별 검산 · 학교 화면과 비교 · 과목표. 질문 화면에서는 접어 두고 보고 싶을 때만 편다.
import type { ReactNode } from 'react';
import type { UnknownChoice } from '@/lib/entry/build-student';
import { Button, Mark, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { ko } from '@/content/ko';
import { start } from '@/content/start';
import type { CompareView, TranscriptView } from '../viewModel';

const p = ko.entry.paste;
const toneClass = { ok: 'text-success', warn: 'text-warn', muted: 'text-muted' } as const;
const omit = <T,>(o: Record<string, T>, key: string): Record<string, T> => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));
const Part = ({ children }: { children: ReactNode }) => <div className="border-t border-line-soft pt-4">{children}</div>;

/** 과목 사전에 없는 코드: 직접 입력 과목으로 넣거나 버린다. 답이 필요해 접지 않는다 */
export function UnknownCourses({ view, choices, setChoices }: { view: TranscriptView; choices: Record<string, UnknownChoice>; setChoices: (fn: (c: Record<string, UnknownChoice>) => Record<string, UnknownChoice>) => void }) {
  if (view.unknown.length === 0) return null;
  return (
    <div data-unknown-courses>
      <p className="text-body font-bold text-warn">{p.unknownTitle(view.unknown.length)}</p>
      <p className="text-caption text-muted">{p.unknownSub}</p>
      <ul className="mt-2 space-y-1">
        {view.unknown.map((u) => {
          const chosen = choices[u.key];
          return (
            <li key={u.key} className="flex flex-wrap items-center gap-2 rounded-box bg-tint2 px-2 py-1 text-caption">
              <span className="min-w-0 flex-1 basis-48">
                <b>{u.name}</b> <span className="text-muted">{u.code} · {u.term} · {u.credits}학점 · {u.grade}</span>
                {chosen && <span className="ml-1 font-semibold text-deep">· {chosen === 'custom' ? p.chosenCustom : p.chosenDrop}</span>}
              </span>
              {chosen ? (
                <Button size="sm" kind="ghost" onClick={() => setChoices((c) => omit(c, u.key))}>
                  {p.undo}
                </Button>
              ) : (
                <>
                  <Button size="sm" kind="secondary" onClick={() => setChoices((c) => ({ ...c, [u.key]: 'custom' }))}>
                    {p.asCustom}
                  </Button>
                  <Button size="sm" kind="ghost" onClick={() => setChoices((c) => ({ ...c, [u.key]: 'drop' }))}>
                    {p.drop}
                  </Button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ReadDetails({ view, compare }: { view: TranscriptView; compare: CompareView | null }) {
  return (
    <div className="space-y-4" data-read-details>
      {view.any && (
        <div>
          <p className="text-body font-bold text-deep">{p.termsTitle}</p>
          <p className="text-caption text-muted">{p.termsSub}</p>
          <ul className="mt-2 divide-y divide-line text-caption">
            {[...view.terms, view.overall].map((r) => (
              <li key={r.key} className={`flex flex-wrap items-center gap-x-2 py-2 ${r.key === 'overall' ? 'font-bold' : ''}`}>
                <span className="w-36 flex-none text-deep">{r.label}</span>
                <span className="text-ink">{r.line}</span>
                <span className={`ml-auto inline-flex items-center gap-1 font-semibold ${toneClass[r.tone]}`}>
                  <Icon name={r.tone === 'ok' ? 'check' : r.tone === 'warn' ? 'alert' : 'info'} size={16} />
                  {r.text}
                </span>
              </li>
            ))}
          </ul>
          {view.seasonNote && <p className="mt-1 text-caption text-muted">{view.seasonNote}</p>}
        </div>
      )}

      {view.unread.length > 0 && (
        <Part>
          <p className="text-body font-bold text-warn">{p.unreadTitle(view.unread.length)}</p>
          <p className="text-caption text-muted">{p.unreadSub}</p>
          <ul className="mt-1 list-disc pl-4 font-mono text-caption text-ink">
            {view.unread.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </Part>
      )}

      {view.ungraded.length > 0 && (
        <Part>
          <p className="text-body font-bold text-deep">{p.ungradedTitle(view.ungraded.length)}</p>
          <p className="text-caption text-muted">{p.ungradedSub}</p>
          <p className="mt-1 text-caption text-ink">{view.ungraded.map((c) => c.name || c.code).join(', ')}</p>
        </Part>
      )}

      {compare && (
        <Part>
          <p className="text-body font-bold text-deep">{p.compareTitle}</p>
          <p className="text-caption text-muted">{p.compareSub}</p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[320px] text-caption">
              <thead>
                <tr className="bg-tint text-left text-deep">
                  <th className="p-2">{p.compareCol.item}</th>
                  <th className="p-2 text-right">{p.compareCol.school}</th>
                  <th className="p-2 text-right">{p.compareCol.site}</th>
                  <th className="p-2">
                    <span className="sr-only">{p.compareSame}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {compare.rows.map((r) => (
                  <tr key={r.label} className={`border-b border-tint ${r.same ? '' : 'bg-tint2 font-bold'}`}>
                    <td className="p-2">{r.label}</td>
                    <td className="p-2 text-right tabular-nums">{r.school}</td>
                    <td className="p-2 text-right tabular-nums">{r.site}</td>
                    <td className="p-2">{r.same ? <Mark tone="success" icon="check">{p.compareSame}</Mark> : <Mark tone="warn" icon="alert">{p.compareDiff}</Mark>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={`mt-2 text-caption ${compare.allSame ? 'text-success' : 'text-warn'}`}>{compare.conclusion}</p>
        </Part>
      )}

      {view.any && (
        <Part>
          <p className="text-body font-bold text-deep">{p.coursesTitle}</p>
          <div role="region" aria-label={start.read.details} tabIndex={0} className="mt-2 max-h-96 overflow-auto">
            <table className="w-full min-w-[420px] text-caption">
              <thead className="sticky top-0">
                <tr className="bg-tint text-left text-deep">
                  <th className="p-2">{p.col.term}</th>
                  <th className="p-2">{p.col.name}</th>
                  <th className="p-2">{p.col.credits}</th>
                  <th className="p-2">{p.col.grade}</th>
                  <th className="p-2">{p.col.area}</th>
                </tr>
              </thead>
              <tbody>
                {view.courses.map((c) => (
                  <tr key={c.key} className="border-b border-tint align-top">
                    <td className="p-2 whitespace-nowrap text-muted">{c.term}</td>
                    <td className="p-2">
                      {c.name}
                      {c.retake && (
                        <span className="ml-1">
                          <Tag tone="gray">{p.retake}</Tag>
                        </span>
                      )}
                      <span className="block text-muted">{c.code}</span>
                    </td>
                    <td className="p-2">{c.credits}</td>
                    <td className="p-2">{c.grade}</td>
                    <td className="p-2">
                      {c.category && <span className="text-muted">{c.category} · </span>}
                      {c.area}
                      {c.note && <span className="block text-warn">{c.note}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Part>
      )}
    </div>
  );
}
