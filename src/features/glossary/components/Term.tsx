'use client';

// 화면 속 학사 용어(M-4): 점선 밑줄 → 누르면 짧은 뜻 말풍선. 한 화면에서 같은 용어는 처음 한 번만 밑줄을 긋는다
// (그린 뒤 화면에서 같은 용어 가운데 첫 번째인지 보고 data-first를 단다. 밑줄은 globals.css .hdh-term).
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ko } from '@/content/ko';
import { termById, termHref } from '../viewModel';

export function Term({ id, children }: { id: string; children?: ReactNode }) {
  const t = termById(id);
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const popId = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const first = document.querySelector(`main [data-term="${id}"]`) === el;
    el.dataset.first = first ? 'true' : 'false';
  });
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  if (!t) return <>{children}</>;
  return (
    <span ref={ref} data-term={id} className="hdh-term relative inline">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={popId} aria-label={ko.glossary.popLabel(t.term)} className="hdh-term-btn text-inherit">
        {children ?? t.term}
      </button>
      {open && (
        <span id={popId} role="tooltip" className="absolute left-0 top-full z-30 mt-1 block w-[min(18rem,80vw)] rounded-box border border-line bg-overlay p-2 text-left text-caption font-normal text-ink shadow-e3">
          <span className="block font-bold text-deep">{t.term}</span>
          <span className="mt-0.5 block">{t.short}</span>
          {t.unverified && <span className="mt-0.5 block font-semibold text-warn">{ko.glossary.unverified}</span>}
          <Link href={termHref(t.id)} className="mt-1 inline-flex min-h-[32px] items-center font-bold text-blue underline underline-offset-2">
            {ko.glossary.more}
          </Link>
        </span>
      )}
    </span>
  );
}

/** 화면 위쪽의 "이 화면의 용어" 한 줄: 용어마다 점선 밑줄 + 말풍선 */
export function TermsLine({ ids, className = '' }: { ids: readonly string[]; className?: string }) {
  return (
    <p className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted ${className}`}>
      <span className="font-bold">{ko.glossary.onScreen}</span>
      {ids.map((id) => (
        <Term key={id} id={id} />
      ))}
    </p>
  );
}
