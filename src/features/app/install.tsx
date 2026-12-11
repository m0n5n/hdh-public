'use client';

// 홈 화면에 추가(AC-1): 떠 있는 상자를 없앴다(모든 화면 오른쪽 아래에서 카드와 진단을 가렸다).
// 두 자리에만 둔다: ① 홈 맨 아래의 닫을 수 있는 작은 한 줄(두 번째 방문부터 한 번만, InstallLine) ② 설정 화면의 한 줄(InstallRow).
// 브라우저의 설치 제안(beforeinstallprompt)은 한 번만 오므로 이 파일이 받아 두고 두 자리가 함께 쓴다.
import { useState, useSyncExternalStore } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { store } from '@/components/storage';
import { showInstallHint } from '@/features/home/comeBack';
import { useVisits } from '@/features/home/visits';
import { todayIso } from '@/features/demo/data';

const INSTALL_KEY = 'hdh-install-hint';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    listeners.forEach((l) => l());
  });
}
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

type InstallWay = 'prompt' | 'ios' | 'standalone' | 'manual';
const wayNow = (): InstallWay => {
  if (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true) return 'standalone';
  if (deferred) return 'prompt';
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !/CriOS|FxiOS/.test(navigator.userAgent)) return 'ios';
  return 'manual';
};

/** 지금 기기에서 홈 화면에 추가하는 방법. 서버 그리기에서는 null */
function useInstallWay(): InstallWay | null {
  return useSyncExternalStore(subscribe, wayNow, () => null);
}

const install = (after: () => void) => {
  const p = deferred;
  if (!p) return;
  p.prompt().finally(() => {
    deferred = null;
    listeners.forEach((l) => l());
    after();
  });
};

/** 홈 맨 아래 한 줄: 두 번째 방문(다른 날)부터, 설치할 수 있는 기기에서만, 닫으면 30일 동안 안 뜬다. 내용을 가리지 않는다(글 흐름 안) */
export function InstallLine() {
  const visits = useVisits();
  const way = useInstallWay();
  // 닫은 날(YYYY-MM-DD)을 적어 두고 30일 뒤 다시 보인다(AF-4)
  const [dismissed, setDismissed] = useState(() => store.getItem(INSTALL_KEY));
  if (!showInstallHint(visits, dismissed, todayIso()) || (way !== 'prompt' && way !== 'ios')) return null;
  const close = () => {
    const today = todayIso();
    store.setItem(INSTALL_KEY, today);
    setDismissed(today);
  };
  return (
    <div data-install-hint className="no-print flex min-h-[44px] flex-wrap items-center gap-x-2 rounded-box bg-band px-3 text-caption text-ink">
      <Icon name="download" size={16} className="flex-none text-muted" />
      <p className="min-w-0 flex-1">{way === 'prompt' ? ko.app.install : ko.app.installIos}</p>
      {way === 'prompt' && (
        <button type="button" onClick={() => install(close)} className="hdh-press inline-flex min-h-[44px] items-center px-2 font-bold text-blue">
          {ko.app.installButton}
        </button>
      )}
      <button type="button" onClick={close} className="hdh-press inline-flex min-h-[44px] items-center px-2 font-semibold text-muted">
        {ko.app.dismiss}
      </button>
    </div>
  );
}

/** 설정 화면의 한 줄: 언제든 여기서 추가할 수 있다. 설치 제안이 없는 브라우저에는 방법을 글로 */
export function InstallRow() {
  const way = useInstallWay();
  const a = ko.app;
  const sub = way === 'standalone' ? a.installDone : way === 'ios' ? a.installIos : way === 'prompt' ? a.install : a.installManual;
  return (
    <div data-install-row className="flex min-h-[48px] items-center gap-2 px-2 py-1">
      <Icon name="download" className="flex-none text-blue" />
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-deep">{a.installTitle}</span>
        <span className="block text-caption text-muted">{sub}</span>
      </span>
      {way === 'prompt' && (
        <button type="button" onClick={() => install(() => undefined)} className="hdh-press inline-flex min-h-[44px] flex-none items-center rounded-box border border-line px-3 text-caption font-bold text-blue">
          {a.installButton}
        </button>
      )}
    </div>
  );
}
