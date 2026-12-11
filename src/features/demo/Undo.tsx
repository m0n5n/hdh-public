'use client';

// 되돌리기 / 다시하기(M-6): 로드맵 편집·비교함에 두는 버튼 두 개와 단축키(Ctrl/⌘+Z, Shift+Ctrl/⌘+Z, Ctrl+Y).
// 기록은 state.tsx(학생마다 최근 20개). 입력칸 안에서는 브라우저의 글자 되돌리기를 그대로 둔다.
import { useEffect, useRef } from 'react';
import { ko } from '@/content/ko';
import { Button } from '@/components/ui';
import { Icon } from '@/components/icons';
import { shortcutOf } from '@/lib/history';
import { useApp } from './appContext';

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/** 단축키(Ctrl/⌘+Z 등)를 건다. 입력칸 안에서는 브라우저의 글자 되돌리기를 그대로 둔다 */
function useUndoKeys() {
  const { undo, redo, showToast } = useApp();
  const act = useRef({ undo, redo, showToast });
  useEffect(() => {
    act.current = { undo, redo, showToast };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      const what = shortcutOf(e);
      if (!what) return;
      e.preventDefault();
      const a = act.current;
      if (what === 'undo' ? a.undo() : a.redo()) a.showToast(what === 'undo' ? ko.undo.undone : ko.undo.redone);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export function UndoBar({ className = '' }: { className?: string }) {
  const { undo, redo, canUndo, canRedo, showToast } = useApp();
  useUndoKeys();
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`} role="group" aria-label={ko.undo.keys}>
      <Button size="sm" kind="secondary" icon="undo" disabled={!canUndo} onClick={() => undo() && showToast(ko.undo.undone)}>
        {ko.undo.undo}
      </Button>
      <Button size="sm" kind="secondary" icon="redo" disabled={!canRedo} onClick={() => redo() && showToast(ko.undo.redone)}>
        {ko.undo.redo}
      </Button>
      <span className="hidden text-small text-muted md:inline">{ko.undo.keys}</span>
    </div>
  );
}

/** 되돌리기·다시하기 아이콘 두 개(D-015 로드맵 머리). 되돌릴 것·다시 할 것이 없으면 그 아이콘은 숨긴다 */
export function UndoIcons() {
  const { undo, redo, canUndo, canRedo, showToast } = useApp();
  useUndoKeys();
  const icon = 'hdh-press inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-box text-blue';
  return (
    <>
      {canUndo && (
        <button type="button" aria-label={ko.undo.undo} title={`${ko.undo.undo} (Ctrl/⌘+Z)`} onClick={() => undo() && showToast(ko.undo.undone)} className={icon}>
          <Icon name="undo" size={20} />
        </button>
      )}
      {canRedo && (
        <button type="button" aria-label={ko.undo.redo} title={`${ko.undo.redo} (Shift+Ctrl/⌘+Z)`} onClick={() => redo() && showToast(ko.undo.redone)} className={icon}>
          <Icon name="redo" size={20} />
        </button>
      )}
    </>
  );
}
