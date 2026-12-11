'use client';

// 지금 학생의 "왜?" 설명 묶음. 계산은 엔진(assess)이 이미 했고, 여기서는 viewModel에 넘기기만 한다.
import { useMemo } from 'react';
import { selectBundle } from '@/lib/curriculum/load';
import type { Assessment } from '@/lib/engine';
import { cur, useApp } from '@/features/demo/state';
import { explainExtracurricular, explainGraduation, explainLiberalAreas, explainRemaining, explainSlot, explainTermCap } from './viewModel';

/** basis를 주면 그 판정으로 설명한다(Y-1: 졸업요건 화면의 기준 "이번 학기 포함"·"로드맵대로"). 없으면 성적 나온 것 기준 */
export function useExplain(basis?: Assessment) {
  const app = useApp();
  const student = app.student;
  const assessment = basis ?? app.assessment;
  return useMemo(() => {
    const common = selectBundle(cur, student).common;
    return {
      remaining: explainRemaining(assessment, cur),
      graduation: explainGraduation(assessment),
      slots: assessment.report.slots.map((_, i) => explainSlot(assessment, cur, i)),
      extracurricular: explainExtracurricular(assessment),
      termCap: explainTermCap(assessment, common),
      liberalAreas: explainLiberalAreas(assessment),
    };
  }, [assessment, student]);
}
