// 긴 화면의 공통 배치(D-012 → D-016 P-2): PC(1024px 이상)는 12열 틀(주 내용 8열 + 보조 4열 sticky, ./page PageGrid),
// 휴대폰은 한 줄. 오른쪽 열은 PC에서만 보인다(같은 내용은 휴대폰에서 본문이 보여 준다). 새 화면은 PageGrid를 바로 쓴다.
import type { ReactNode } from 'react';
import { PageGrid } from './page';

export function WithRail({ children, rail, label }: { children: ReactNode; /** 오른쪽 열 내용. 없으면 본문만 */ rail?: ReactNode; label: string }) {
  if (!rail) return <>{children}</>;
  return (
    <PageGrid aside={rail} asideLabel={label} stack={false}>
      {children}
    </PageGrid>
  );
}
