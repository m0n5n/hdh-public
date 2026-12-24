'use client';

// 다른 화면의 "비교함에 담기" 버튼: 보고 있던 바꾸기를 판 하나로 비교함에 넣는다. 넣은 뒤에는 "비교함 열기"가 보인다.
import { useState } from 'react';
import { ko } from '@/content/ko';
import type { Tweak } from '@/lib/compare';
import { useApp } from '@/features/demo/appContext';
import { isRetired } from '@/features/demo/screens';
import { Button } from '@/components/ui';
import { useAddToCompare } from '../useCompare';

/** AN-4: 비교함을 내린 동안에는 그리지 않는다(screens.ts RETIRED에서 지우면 되살아난다) */
export function AddToCompare(props: { name: string; tweaks: Tweak[]; disabled?: boolean }) {
  return isRetired('compare') ? null : <AddButton {...props} />;
}

function AddButton({ name, tweaks, disabled = false }: { name: string; tweaks: Tweak[]; disabled?: boolean }) {
  const add = useAddToCompare();
  const { go } = useApp();
  const [added, setAdded] = useState(false);
  return (
    <span className="no-print inline-flex flex-wrap gap-2">
      <Button
        kind="secondary"
        size="sm"
        icon="list"
        disabled={disabled || tweaks.length === 0}
        onClick={() => {
          if (add(name, tweaks)) setAdded(true);
        }}
      >
        {ko.whatIf.addButton}
      </Button>
      {added && (
        <Button kind="ghost" size="sm" onClick={() => go('compare')}>
          {ko.whatIf.openBox}
        </Button>
      )}
    </span>
  );
}
