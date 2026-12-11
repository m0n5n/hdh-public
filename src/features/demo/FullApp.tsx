'use client';

// 전체 체험 상태(AF-1): 교육과정 자료와 계산 모듈을 담은 묶음. ./Shell.tsx가 필요할 때만 불러온다(처음 방문자 첫 화면에서는 받지 않는다).
// 가벼운 상태에서 미뤄 둔 일(체험 시작 등, pending)은 전체 상태가 그려진 뒤 한 번 한다.
import { useEffect, useRef, type ReactNode } from 'react';
import { AppProvider } from './state';
import { useApp } from './appContext';
import type { Pending } from './LiteProvider';

function RunPending({ pending }: { pending: Pending | null }) {
  const ctx = useApp();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !pending) return;
    done.current = true;
    pending(ctx);
  }, [ctx, pending]);
  return null;
}

export function FullApp({ children, pending }: { children: ReactNode; pending: Pending | null }) {
  return (
    <AppProvider>
      <RunPending pending={pending} />
      {children}
    </AppProvider>
  );
}
