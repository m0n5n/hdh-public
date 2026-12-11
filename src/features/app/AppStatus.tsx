'use client';

// 앱처럼 쓰기(M-6): 서비스 워커 등록(배포 빌드에서만), 새 버전 알림과 다음 화면 이동 때 자동 반영(T-4), 오프라인 배너. 홈 화면에 추가 안내는 떠 있는 상자를 없애고 ./install.tsx(홈 맨 아래 한 줄·설정)로 옮겼다(AC-1). (지원 기기만, 한 번만).
// 서비스 워커는 public/sw.js(손으로 쓴 파일). 개발 모드에서는 등록하지 않고, 예전에 등록된 것도 끈다.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { store } from '@/components/storage';
import { navigateAction, newerVersion, parseVersion, shouldCheck, versionOf, waitingAction } from './update';
import { useCalendarToday } from '@/features/calendar/store';
import { visitActions } from '@/features/home/visits';

/** 새 버전으로 바꾸려고 마지막으로 새로 고친 버전(같은 버전으로 두 번 새로 고치지 않는다, T-4) */
const TRIED_KEY = 'hdh-update-tried';
const BUILD = process.env.NEXT_PUBLIC_HDH_BUILD ?? 'dev';

function subscribeOnline(cb: () => void) {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
}
const useOnline = () =>
  useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );

/** 오프라인일 때 위쪽에 작은 배너 */
function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="status" className="no-print fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-1">
      <p className="flex items-center gap-1 rounded-chip border border-warn-line bg-warn-bg px-2 py-0.5 text-small font-semibold text-warn shadow-e1">
        <Icon name="offline" size={16} />
        {ko.app.offline}
      </p>
    </div>
  );
}

/** 지금 입력 중인지(글자 칸·고르기 칸에 커서가 있으면). 이때는 화면을 새로 열지 않는다 */
const isEditing = () => {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
};
const readTried = () => store.getItem(TRIED_KEY);

/**
 * 서비스 워커를 등록하고, 새 버전을 다음 화면 이동 때 자동으로 반영한다(T-4, 판단은 ./update.ts).
 * - 기다리는 워커가 이 화면과 같은 버전이면 바로 켠다(이 화면은 이미 새 버전)
 * - 화면을 옮길 때마다(1분에 한 번까지) 서버 /version에 묻고, 워커가 바뀌면(다른 탭이 새 버전을 켬) 바로 묻는다
 * - 새 버전이 있으면 띠("새 버전이 있어요 · 새로고침")를 보이고, 누르지 않아도 다음 화면 이동 때 그 주소를 새로 연다
 */
function useServiceWorker(): { newer: string | null } {
  const pathname = usePathname();
  const [waiting, setWaiting] = useState<string | null>(null);
  const [server, setServer] = useState<string | null>(null);
  const lastCheck = useRef<number | null>(null);
  const seenPath = useRef<string | null>(null);
  const prod = process.env.NODE_ENV === 'production';

  const check = useCallback(
    (force = false) => {
      if (!prod || !navigator.onLine) return;
      const now = Date.now();
      if (!force && !shouldCheck(lastCheck.current, now)) return;
      lastCheck.current = now;
      fetch('/version', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((b) => {
          const v = parseVersion(b);
          if (v) setServer(v);
        })
        .catch(() => undefined);
    },
    [prod],
  );

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (!prod) {
      navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()), () => undefined);
      return;
    }
    let alive = true;
    const onWaiting = (w: ServiceWorker) => {
      const v = versionOf(w.scriptURL);
      if (waitingAction(BUILD, v) === 'activate') w.postMessage({ type: 'SKIP_WAITING' });
      else if (alive) setWaiting(v);
    };
    // 다른 탭이 새 워커를 켰으면 이 화면이 예전 것인지 서버에 바로 묻는다. 처음 설치(맡은 워커가 없던 화면의 clients.claim())는 묻지 않는다
    let hadController = !!navigator.serviceWorker.controller;
    const onController = () => {
      if (!hadController) {
        hadController = true;
        return;
      }
      check(true);
    };
    navigator.serviceWorker
      .register(`/sw.js?v=${encodeURIComponent(BUILD)}`, { scope: '/' })
      .then((reg) => {
        const watch = (w: ServiceWorker | null) => {
          if (!w) return;
          w.addEventListener('statechange', () => {
            if (w.state === 'installed' && navigator.serviceWorker.controller) onWaiting(w);
          });
        };
        if (reg.waiting && navigator.serviceWorker.controller) onWaiting(reg.waiting);
        watch(reg.installing);
        reg.addEventListener('updatefound', () => watch(reg.installing));
      })
      .catch(() => undefined);
    navigator.serviceWorker.addEventListener('controllerchange', onController);
    // 다시 이 탭을 볼 때도 묻는다(오래 열어 둔 탭)
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      navigator.serviceWorker.removeEventListener('controllerchange', onController);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [prod, check]);

  const facts = { build: BUILD, waiting, server, tried: null as string | null };
  // 화면을 옮긴 직후(첫 화면 말고): 새 버전이 이미 알려졌으면 이 주소를 새로 연다. 아니면 서버에 물어 둔다(다음 이동 때 쓴다)
  useEffect(() => {
    const first = seenPath.current === null;
    if (seenPath.current === pathname) return;
    seenPath.current = pathname;
    if (!prod || first) return;
    const act = navigateAction({ ...facts, tried: readTried() }, isEditing());
    if (act.kind === 'reload') {
      store.setItem(TRIED_KEY, act.version);
      window.location.reload();
      return;
    }
    check();
    // facts는 이동할 때의 값만 본다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return { newer: newerVersion(facts) };
}

/** 화면 안에서 주소가 바뀌면(문서를 새로 받지 않음) 서비스 워커에 그 주소의 문서를 저장해 두라고 알린다.
 *  그래야 메뉴로 옮겨 간 화면도 오프라인에서 다시 열 때 "마지막으로 본 화면"으로 나온다 */
function useCacheVisitedPage() {
  const pathname = usePathname();
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator) || !navigator.onLine) return;
    const send = () => navigator.serviceWorker.controller?.postMessage({ type: 'CACHE_PAGE', url: pathname });
    send();
    // 처음 방문이면 워커가 화면을 맡은 뒤(controllerchange)에 보낸다
    navigator.serviceWorker.addEventListener('controllerchange', send);
    return () => navigator.serviceWorker.removeEventListener('controllerchange', send);
  }, [pathname]);
}

/** 새 버전 알림(D-016 P-2): 화면 맨 위 얇은 띠(머리 메뉴 위, 문서 흐름 안)로 둔다(D-017: 하단 탭은 없다).
 *  누르면 지금 바로 새로 열고, 누르지 않아도 다음 화면 이동 때 새로 연다(T-4) */
function UpdateNotice({ version }: { version: string }) {
  return (
    <div role="status" data-update-strip className="no-print flex min-h-[44px] items-center justify-center gap-2 border-b border-info-line bg-info-bg px-4">
      <p className="text-caption font-semibold text-ink">{ko.app.update}</p>
      <button
        type="button"
        onClick={() => {
          store.setItem(TRIED_KEY, version);
          window.location.reload();
        }}
        className="hdh-press inline-flex min-h-[44px] items-center px-2 text-caption font-bold text-blue underline underline-offset-2"
      >
        {ko.app.reload}
      </button>
    </div>
  );
}


/** 방문 기록(V-3): 오늘(학사일정 체험 날짜가 있으면 그 날) 방문을 더한다. 같은 날 다시 오면 그대로 */
function useRecordVisit() {
  const today = useCalendarToday();
  useEffect(() => {
    visitActions.record(today);
  }, [today]);
}

export function AppStatus() {
  const { newer } = useServiceWorker();
  useCacheVisitedPage();
  useRecordVisit();
  return (
    <>
      <OfflineBanner />
      {newer && <UpdateNotice version={newer} />}
    </>
  );
}
