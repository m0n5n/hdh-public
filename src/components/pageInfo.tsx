'use client';

// 기준·출처 시트(D-016 P-2): 화면마다 흩어져 있던 기준일 배지·각주·출처·과목표 안내를 화면 머리 오른쪽 ⓘ 하나로 모은다.
// - 체험 틀(Shell)이 PageInfoHost로 감싼다. 시트 몸통은 화면 밖에 떠 있는 DOM 한 칸(holder)이고, 시트를 열 때 그 칸을 시트 안에 붙인다.
// - 각 화면의 근거 줄(features/demo/Basis)은 PageInfoPortal로 그 칸에 그린다. 그래서 내용은 화면 상태를 따라 그대로 바뀌고, 닫혀 있어도 사라지지 않는다.
// - ⓘ(InfoButton)는 PageTitle·PageHeader 오른쪽에 하나. PageTitle이 없는 화면(홈)은 화면이 직접 InfoButton을 둔다.
// 시트는 공통 Sheet(포커스 이동·Esc·바깥 누르기·뒤로 가기로 닫기)를 그대로 쓴다.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ko } from '@/content/ko';
import { Icon } from './icons';
import { Sheet, useSheetState } from './sheet';

interface PageInfo {
  holder: HTMLElement;
  open: () => void;
}
const PageInfoContext = createContext<PageInfo | null>(null);

/** 시트 머리 바로 아래 공통 한 줄(적용 학번·규칙 갱신일·자료 출처 이동). 체험 틀이 준다 */
export function PageInfoHost({ head, children }: { head?: ReactNode; children: ReactNode }) {
  const sheet = useSheetState();
  // 브라우저에서만 그린다(체험 틀은 ClientOnly 안). 시트가 닫혀 있어도 이 칸은 남아 있어 근거 줄이 계속 그려진다
  const [holder] = useState(() => document.createElement('div'));
  const attach = useCallback(
    (el: HTMLDivElement | null) => {
      if (el && holder.parentElement !== el) el.appendChild(holder);
    },
    [holder],
  );
  const value = useMemo(() => ({ holder, open: sheet.show }), [holder, sheet.show]);
  return (
    <PageInfoContext.Provider value={value}>
      {children}
      <Sheet open={sheet.open} onClose={sheet.close} title={ko.ui.info} closeLabel={ko.ui.close}>
        <div className="space-y-2 p-4 text-caption text-ink" data-page-info>
          {head}
          <div ref={attach} />
        </div>
      </Sheet>
    </PageInfoContext.Provider>
  );
}

/** 이 화면의 근거·각주를 기준·출처 시트 안에 그린다. 체험 틀 밖이면 제자리에 그린다 */
export function PageInfoPortal({ children }: { children: ReactNode }) {
  const c = useContext(PageInfoContext);
  if (!c) return <>{children}</>;
  return createPortal(children, c.holder);
}

/** ⓘ 대신 메뉴 줄에서 기준·출처 시트를 열 때(로드맵 ⋯) */
export const useOpenPageInfo = (): (() => void) => useContext(PageInfoContext)?.open ?? (() => {});

/** 화면 머리 오른쪽 ⓘ(누르는 영역 44px). 누르면 기준·출처 시트 */
export function InfoButton({ className = '' }: { className?: string }) {
  const c = useContext(PageInfoContext);
  if (!c) return null;
  return (
    <button type="button" onClick={c.open} aria-label={ko.ui.info} title={ko.ui.info} data-info-button className={`hdh-press inline-flex h-11 w-11 flex-none items-center justify-center rounded-full text-muted hover:text-blue ${className}`}>
      <Icon name="info" size={20} />
    </button>
  );
}
