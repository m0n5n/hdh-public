'use client';

// 비교함 상태를 화면에서 쓰는 도우미. 다른 화면(트랙 바꾸면?, 휴학 타임머신, 졸업장 미리보기, 졸업 내비)의 "비교함에 담기"도 이것을 쓴다.
import { useMemo } from 'react';
import { ko } from '@/content/ko';
import { MAX_VARIANTS, type PlanVariant, type Tweak } from '@/lib/compare';
import { inProgressOf } from '@/lib/roadmap';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { compareActions, entryOf, useCompareStore, type CompareEntry } from './store';
import { defaultVariantList } from './viewModel';

/** 겹치지 않는 판 id(시간·난수는 화면 쪽에서만 쓴다) */
export const newVariantId = () => `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export function useCompareEntry(): CompareEntry {
  const { student, representative, studentId } = useApp();
  const saved = useCompareStore();
  return useMemo(
    () => entryOf(saved, studentId, () => defaultVariantList(student, cur, inProgressOf(student, representative).length > 0)),
    [saved, studentId, student, representative],
  );
}

/** "비교함에 담기": 판을 더하고 알린다 */
export function useAddToCompare() {
  const { studentId, showToast, log } = useApp();
  const entry = useCompareEntry();
  return (name: string, tweaks: Tweak[], base?: PlanVariant['base']): PlanVariant | null => {
    const v: PlanVariant = { id: newVariantId(), name: name.slice(0, 40), tweaks, ...(base ? { base } : {}) };
    if (!compareActions.add(studentId, entry, v)) {
      showToast(ko.whatIf.builderFull(MAX_VARIANTS));
      return null;
    }
    log('compare_add', { kinds: tweaks.map((t) => t.kind).join(',') });
    showToast(ko.whatIf.saved(v.name));
    return v;
  };
}
