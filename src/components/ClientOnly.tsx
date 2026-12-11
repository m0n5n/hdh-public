'use client';

// 브라우저에서만 그리는 부분. 서버 HTML과 첫 화면이 어긋나지 않도록 서버와 첫 그리기에서는 fallback을 보여 준다.
import { useSyncExternalStore, type ReactNode } from 'react';

const subscribe = () => () => {};

export function ClientOnly({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const isClient = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return <>{isClient ? children : fallback}</>;
}
