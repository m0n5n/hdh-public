'use client';

// 과목 시트의 아래쪽(D-015 → AM-2): 상태 · 수업 스타일 · 확인할 점. 값은 RoadmapEditor가 만들어 넘긴다.
import { type ReactNode } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { AskLink } from '@/features/ask/components/AskLink';
import { CHIP_FACE } from '@/components/ui';
import { CourseReviews } from './CourseReviews';
import { StyleChips } from '@/features/courseStyle/components/CourseStyle';

export interface ItemSheetView {
  name: string;
  /** 자리·학점 출처 등 더 적을 것 */
  sub: string | null;
  moved: string | null;
  recommended: boolean;
  link: string | null;
  isCourse: boolean;
  past: boolean;
  /** 지난 학기 과목: 이수했는지 */
  done: boolean | null;
  code: string | null;
  /** 놓인 학기가 1학기인지 2학기인지(담당 교수를 찾는 데 쓴다) */
  semester: 1 | 2;
  checks: string[];
  /** 확인할 점이 있는 과목이면 물어보기에 적어 둘 질문(AN-5) */
  lookup: string | null;
}

/** 과목 시트 아래쪽: 상태 · 수업 스타일 · 확인할 점(옮기기 · 바꾸기 · 빼기는 BoardSheet) */
export function ItemSheetBody({
  view,
  status,
  statusOptions,
  onStatus,
  extra,
}: {
  view: ItemSheetView;
  status: string | null;
  statusOptions: { id: string; label: string }[];
  onStatus: (s: string) => void;
  /** 상상더학기로 옮기기·학과 승인 같은 그 항목만의 칸 */
  extra?: ReactNode;
}) {
  const q = ko.roadmapSimple.item;
  const label = 'mb-1 text-caption font-bold text-muted';
  return (
    <div className="space-y-3">
      <div>
        {view.sub && <p className="mt-1 text-caption text-muted">{view.sub}</p>}
        {view.moved && (
          <p className="mt-1 inline-flex items-center gap-1 text-caption font-semibold text-ink">
            <Icon name="swap" size={16} className="text-blue" />
            {view.moved}
          </p>
        )}
        {view.recommended && <p className="mt-1 text-caption font-semibold text-blue">{q.recommended}</p>}
        <div className="mt-1 flex flex-wrap gap-x-4">
          {view.link ? (
            <a href={view.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue underline underline-offset-2">
              {q.link}
              <Icon name="external" size={16} />
            </a>
          ) : null}
        </div>
      </div>

      {view.past ? (
        <p className="text-caption text-muted">
          {view.done === null ? null : view.done ? <b className="text-ink">{q.done}</b> : <b className="text-warn">{q.notDone}</b>}
          {view.done !== null && ' · '}
          {q.pastNote}
        </p>
      ) : null}
      {view.past ? extra : (
        <>
          {status !== null && statusOptions.length > 0 && (
            <div role="radiogroup" aria-label={q.status}>
              <p className={label}>{q.status}</p>
              <div className="flex flex-wrap gap-1">
                {statusOptions.map((o) => (
                  <button key={o.id} type="button" role="radio" aria-checked={status === o.id} onClick={() => onStatus(o.id)} className="hdh-press inline-flex min-h-[44px] items-center">
                    <span className={`${CHIP_FACE} border ${status === o.id ? 'border-blue bg-blue text-on-blue' : 'border-line bg-card text-ink'}`}>{o.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {extra}
        </>
      )}

      {view.code && <CourseReviews key={view.code} code={view.code} semester={view.semester} />}
      {view.code && (
        <div>
          <p className={label}>{q.style}</p>
          <StyleChips code={view.code} limit={6} />
        </div>
      )}

      <div>
        <p className={label}>{q.checks}</p>
        {view.checks.length === 0 ? (
          <p className="text-caption text-muted">{q.noChecks}</p>
        ) : (
          <ul className="space-y-1">
            {view.checks.map((c) => (
              <li key={c} className="flex items-start gap-1 text-caption font-semibold text-ink">
                <Icon name="alert" size={16} className="mt-1 flex-none text-warn" />
                {c}
              </li>
            ))}
          </ul>
        )}
        {view.lookup && <AskLink question={view.lookup} />}
      </div>
    </div>
  );
}
