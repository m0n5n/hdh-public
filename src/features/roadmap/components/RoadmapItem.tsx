'use client';

// 로드맵 과목 카드 한 줄과 과목 시트(D-015). 카드는 [이수구분 점 + 짧은 글자] 과목명 …… 학점, 둘째 줄은 필요할 때만.
// 상태·학기 옮기기·빼기·수업 스타일·확인할 점은 카드를 누르면 올라오는 과목 시트에서 한다. 값은 Roadmap.tsx가 viewModel로 만들어 넘긴다.
import { type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { CATEGORY } from '@/components/palette';
import { useEnterClass } from '@/components/motion';
import { buttonClass, CHIP_FACE, Dot } from '@/components/ui';
import { StyleChips } from '@/features/courseStyle/components/CourseStyle';
import type { CategoryHue } from '@/lib/curriculum/hues';
import { PICK_ATTR } from './pickUp';

/** 학기 표의 열 폭(D-017 R-2, PC): 이수구분 · 과목명 · 학점 · 이유. 열 머리(TermTableHead)와 행(ItemRow)이 같이 쓴다 */
export const TERM_COLS = 'md:grid-cols-[72px_minmax(0,1fr)_56px_minmax(0,34%)]';

/** 학기 표 열 머리(PC만 보임). 행은 목록(끌어 옮기기·과목 시트)이라 화면 낭독기에는 행마다 과목 이름으로 읽는다 */
export function TermTableHead() {
  const c = ko.roadmapSimple.cols;
  return (
    <div aria-hidden className={`hidden border-b border-line border-l-4 border-l-transparent px-2 py-1 text-caption font-bold text-muted md:grid md:gap-2 ${TERM_COLS}`}>
      <span>{c.kind}</span>
      <span>{c.name}</span>
      <span className="text-right">{c.credits}</span>
      <span>{c.reason}</span>
    </div>
  );
}

export interface ItemRowView {
  name: string;
  /** 이수구분 짧은 글자(전필·전선·전기·교양·일선) 또는 항목 종류(비교과·학사제도…) */
  short: string;
  dot: string;
  /** 왼쪽 띠: 들어간 단위의 색. 없으면 띠 없음 */
  hue: CategoryHue | null;
  /** AD-2: 띠 색의 뜻("융합보안학과 전공선택"). 화면 낭독기에 읽는다(색만으로 알리지 않게) */
  hueName?: string | null;
  /** 오른쪽 끝(3학점, 40점) */
  right: string;
  /** 둘째 줄(트랙 바꾸면 자리, 수강 중, 이수하지 않음). 없으면 한 줄 */
  line2: string | null;
  line2Warn?: boolean;
}

/**
 * 과목 카드 한 줄. 카드 전체를 누르면(또는 Enter) 과목 시트가 열린다. 마우스로 끌면 다른 학기로 옮긴다(pickUp, 버튼이 아니어야 끌기가 시작된다).
 * PC는 마우스를 올리면 오른쪽에 "⋯" 하나가 보인다(같은 시트).
 */
export function ItemRow({ view, ready, leaving, pick, onPointerDown, onOpen }: { view: ItemRowView; ready: boolean; leaving: boolean; pick?: string; onPointerDown?: (e: ReactPointerEvent<HTMLLIElement>) => void; onOpen: () => void }) {
  const enter = useEnterClass(ready, 'hdh-item-in');
  const q = ko.roadmapSimple.item;
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen();
    }
  };
  return (
    <li
      data-course-row
      {...{ [PICK_ATTR]: pick }}
      onPointerDown={onPointerDown}
      className={`group relative border-b border-line-soft bg-card last:border-b-0 hover:bg-tint2 ${view.hue ? `border-l-4 ${CATEGORY[view.hue].stripe}` : 'border-l-4 border-l-transparent'} ${pick ? 'cursor-grab' : ''} ${leaving ? 'hdh-item-out' : enter}`}
    >
      {/* 휴대폰: 한 줄(+ 필요할 때 둘째 줄). PC(768px 이상): 학기 표의 한 행(이수구분 · 과목명 · 학점 · 이유, TERM_COLS) */}
      <div role="button" tabIndex={0} aria-haspopup="dialog" onClick={onOpen} onKeyDown={onKey} className={`hdh-press flex min-h-[48px] flex-col justify-center px-2 py-1 outline-offset-2 md:grid md:max-h-none md:items-center md:gap-2 ${TERM_COLS}`}>
        <span className="flex items-center gap-2 md:contents">
          <span className="inline-flex flex-none items-center gap-1 text-small font-bold text-muted">
            <Dot className={view.dot} />
            {view.short}
          </span>
          <span data-course-name className="min-w-0 flex-1 truncate text-body font-semibold text-ink">{view.name}</span>
          {view.hueName && <span className="sr-only">{view.hueName}</span>}
          {view.right && <span className="flex-none text-caption tabular-nums text-muted md:text-right lg:group-hover:invisible">{view.right}</span>}
          {!view.right && <span aria-hidden className="hidden md:block" />}
        </span>
        {view.line2 ? <span className={`truncate pl-4 text-small md:pl-0 max-md:whitespace-normal max-md:break-keep ${view.line2Warn ? 'font-semibold text-warn' : 'text-muted'}`}>{view.line2}</span> : <span aria-hidden className="hidden md:block" />}
        <span className="sr-only"> · {q.openHint}</span>
      </div>
      <button type="button" tabIndex={-1} aria-hidden onClick={onOpen} className="absolute right-1 top-1/2 hidden min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-box bg-tint2 text-blue lg:group-hover:inline-flex">
        <Icon name="more" size={20} />
        <span className="sr-only">{q.menu(view.name)}</span>
      </button>
    </li>
  );
}

export interface ItemSheetView {
  name: string;
  /** 세어지는 자리(예: 융합보안학과 전공필수)나 항목 종류 */
  place: string;
  right: string;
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
  checks: string[];
}

/** 과목 시트 안: 상태 · 학기 옮기기 · 빼기 · 수업 스타일 · 확인할 점 */
export function ItemSheetBody({
  view,
  status,
  statusOptions,
  onStatus,
  term,
  termOptions,
  onMove,
  onRemove,
  onEclass,
  extra,
}: {
  view: ItemSheetView;
  status: string | null;
  statusOptions: { id: string; label: string }[];
  onStatus: (s: string) => void;
  term: number;
  termOptions: { value: number; label: string }[];
  onMove: (to: number) => void;
  onRemove: () => void;
  onEclass: () => void;
  /** 상상더학기로 옮기기·학과 승인 같은 그 항목만의 칸 */
  extra?: ReactNode;
}) {
  const q = ko.roadmapSimple.item;
  const label = 'mb-1 text-caption font-bold text-muted';
  return (
    <div className="space-y-4 p-4">
      <div>
        <p className="text-caption text-muted">
          {q.place} · <b className="text-ink">{view.place}</b>
          {view.right && <span className="tabular-nums"> · {view.right}</span>}
        </p>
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
          ) : view.isCourse ? (
            <button type="button" onClick={onEclass} className="inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
              {q.eclass}
              <Icon name="external" size={16} />
            </button>
          ) : null}
        </div>
      </div>

      {view.past ? (
        <p className="text-caption text-muted">
          {view.done === null ? null : view.done ? <b className="text-ink">{q.done}</b> : <b className="text-warn">{q.notDone}</b>}
          {view.done !== null && ' · '}
          {q.pastNote}
        </p>
      ) : (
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
          <label className="block">
            <span className={`block ${label}`}>{q.move}</span>
            <select aria-label={q.moveAria(view.name)} value={term} onChange={(e) => onMove(Number(e.target.value))} className="min-h-[48px] w-full rounded-box border border-field bg-card px-2 text-body text-ink">
              {termOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          {extra}
        </>
      )}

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
      </div>

      {!view.past && (
        <button type="button" onClick={onRemove} aria-label={q.removeAria(view.name)} className={`${buttonClass('secondary')} w-full`}>
          {q.remove}
        </button>
      )}
    </div>
  );
}
