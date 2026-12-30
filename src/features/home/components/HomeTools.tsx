'use client';

// 간단히 보기 홈의 맨 아래(D-078): 로드맵을 완성했으면 골라 쓰기 카드, 아직이면 "나중에 쓸 기능" 한 줄.
// 완성했는지는 로드맵 화면과 같은 함수로 센다. 계산 모듈이 커서 홈을 그린 뒤에 받는다(처음 받는 JS 예산).
import { useEffect, useMemo } from 'react';
import { markRoadDone } from '@/features/app/simpleView';
import { useApp } from '@/features/demo/appContext';
import { cur } from '@/features/demo/data';
import { ToolCards } from '@/features/hub/components/ToolCards';
import { roadmapComplete } from '@/features/roadmap/puzzle';
import { checkRoadmap } from '@/lib/roadmap';

export function HomeTools() {
  const { student, studentId, representative } = useApp();
  const ready = useMemo(() => roadmapComplete({ student, roadmap: representative, cur, check: checkRoadmap(student, representative, cur) }), [student, representative]);
  useEffect(() => {
    if (ready && studentId === 'me') markRoadDone();
  }, [ready, studentId]);
  return <ToolCards ready={ready} />;
}
