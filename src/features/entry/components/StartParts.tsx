'use client';

// 처음 시작하기(D-077)의 틀과 고르기 부품: 위에는 뒤로 가기와 얇은 진행 막대, 가운데 큰 질문 한 줄, 아래 큰 단추 하나.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Collapse, FIELD } from '@/components/ui';
import { Icon } from '@/components/icons';
import { start } from '@/content/start';
import { filterGroups, type StartProgress } from '../startFlow';
import type { OptionGroup } from '../viewModel';

/** 질문 하나의 틀. id가 바뀌면 맨 위에서 다시 열고 초점을 새 질문으로 옮긴다 */
export function QuestionFrame({ id, progress, onBack, title, sub, foot, inScene, children }: { id: string; progress: StartProgress; onBack: () => void; title: string; sub?: string | null; /** 아래에 붙는 큰 단추(와 작은 글씨 하나) */ foot: ReactNode; inScene: boolean; children?: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(id);
  useEffect(() => {
    if (shown.current === id) return;
    shown.current = id;
    if (inScene) return;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    // 뒤로 가기는 브라우저가 앞 화면의 스크롤 자리를 되살린다. 그 뒤에 한 번 더 맨 위로
    const again = window.requestAnimationFrame(() => window.scrollTo(0, 0));
    return () => window.cancelAnimationFrame(again);
  }, [id, inScene]);
  return (
    <div className={`mx-auto flex w-full max-w-[520px] flex-col ${inScene ? '' : 'min-h-[100svh] lg:min-h-0 lg:pt-8'}`} data-start={id}>
      <div className="sticky top-0 z-10 flex items-center gap-1 bg-page py-2">
        <button type="button" onClick={onBack} aria-label={start.back} data-start-back className="hdh-press -ml-3 inline-flex h-11 w-11 flex-none items-center justify-center rounded-full text-ink">
          <Icon name="chevron-left" size={24} />
        </button>
        <div className="flex flex-1 gap-1" role="progressbar" aria-valuemin={0} aria-valuemax={progress.of} aria-valuenow={progress.at} aria-label={start.progress(progress.at, progress.of)} data-tour="entry-steps" data-guide="entry-steps">
          {progress.bars.map((n, i) => (
            <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-tint">
              <span className="block h-full rounded-full bg-blue" style={{ width: `${n * 100}%` }} />
            </span>
          ))}
        </div>
      </div>
      <div key={id} className="hdh-page flex-1 pb-6 pt-4">
        <h1 ref={heading} tabIndex={-1} className="text-title text-deep outline-none">
          {title}
        </h1>
        {sub && <p className="mt-2 text-body text-muted">{sub}</p>}
        {children && <div className="mt-6">{children}</div>}
      </div>
      <div className="sticky bottom-0 z-10 bg-page pb-[calc(env(safe-area-inset-bottom)+16px)] pt-2">{foot}</div>
    </div>
  );
}

/** 큰 단추. 아직 답하지 않았으면 잠근다. 잠긴 동안은 안내(data-guide)가 가리키지 않는다 */
export function BigButton({ children, onClick, disabled = false, guide }: { children: ReactNode; onClick: () => void; disabled?: boolean; guide?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} data-start-go data-guide={disabled ? undefined : guide} className="hdh-press hdh-pill hdh-btn-primary flex min-h-[56px] w-full items-center justify-center px-6 text-body font-bold text-on-blue disabled:opacity-40">
      {children}
    </button>
  );
}

/** 큰 단추 위의 작은 글씨 하나 */
export function SmallLink({ children, onClick, name }: { children: ReactNode; onClick: () => void; name: string }) {
  return (
    <button type="button" onClick={onClick} data-start-small={name} className="hdh-press mx-auto mb-1 flex min-h-[44px] items-center px-2 text-caption font-semibold text-ink underline underline-offset-4">
      {children}
    </button>
  );
}

/** 고를 것 하나. 누르면 바로 다음 질문으로 간다 */
export function Pick({ id, on, onClick, label, note }: { id: string; on: boolean; onClick: () => void; label: string; note?: string | null }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} data-start-pick={id} className={`hdh-press flex min-h-[56px] w-full items-center gap-2 rounded-card border px-4 py-2 text-left ${on ? 'border-blue bg-tint' : 'border-line bg-card hover:bg-tint2'}`}>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-bold text-deep">{label}</span>
        {note && <span className="block text-caption text-muted">{note}</span>}
      </span>
      {on && <Icon name="check" size={20} className="flex-none text-blue" />}
    </button>
  );
}

/** 이보다 길면 찾기 칸을 둔다 */
const SEARCH_FROM = 8;
export function FindField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} autoComplete="off" className={`mb-3 w-full ${FIELD}`} />;
}

/** 전공 목록: 길면 이름으로 찾고, 첫 묶음(같은 학부)만 펴 둔다 */
export function PickList({ groups, value, onPick, top }: { groups: readonly OptionGroup[]; value: string; onPick: (id: string) => void; /** 목록보다 먼저 보일 것 */ top?: ReactNode }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<readonly string[]>(() => (groups.length <= 2 && !top ? groups.slice(0, 1) : []).concat(groups.filter((g) => g.options.some((o) => o.id === value))).map((g) => g.label));
  const base = useId();
  const shown = filterGroups(groups, query);
  const many = groups.reduce((n, g) => n + g.options.length, 0) > SEARCH_FROM;
  const finding = query.trim() !== '';
  const list = (g: OptionGroup) => (
    <ul className="space-y-2">
      {g.options.map((o) => (
        <li key={o.id}>
          <Pick id={o.id} on={o.id === value} onClick={() => onPick(o.id)} label={o.label} />
        </li>
      ))}
    </ul>
  );
  return (
    <div>
      {top && <div className="mb-6">{top}</div>}
      {many && <FindField value={query} onChange={setQuery} label={start.find} />}
      {finding && shown.length === 0 && <p role="status" className="text-body text-muted">{start.noMatch}</p>}
      <div className="space-y-3">
        {shown.map((g, i) => {
          if (groups.length === 1 && !top) return <div key={g.label}>{list(g)}</div>;
          const on = finding || open.includes(g.label);
          const id = `${base}-${i}`;
          return (
            <section key={g.label}>
              <button
                type="button"
                aria-expanded={on}
                aria-controls={id}
                data-pick-group={g.label}
                onClick={() => setOpen(on ? open.filter((l) => l !== g.label) : [...open, g.label])}
                className="hdh-press flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-body font-bold text-ink"
              >
                {start.group(g.label, g.options.length)}
                <Icon name="chevron-down" size={20} className="hdh-chevron flex-none" />
              </button>
              <Collapse open={on} id={id} className="pb-2 pt-1">
                {list(g)}
              </Collapse>
            </section>
          );
        })}
      </div>
    </div>
  );
}
