'use client';

// 담당 교수 자료를 화면을 그린 뒤에 받는다(결정 88). 여러 곳에서 불러도 한 번만 받고, 실패하면 화면을 다시 열 때 다시 받는다.
import { useEffect, useState } from 'react';
import { parseProfessors, type ProfessorFile } from '@/lib/timetable/professors';

let loaded: ProfessorFile | null = null;
let loading: Promise<ProfessorFile> | null = null;
function load(): Promise<ProfessorFile> {
  loading ??= import('@/data/timetable/professors.json').then(
    (m) => (loaded = parseProfessors(m.default)),
    (e: unknown) => {
      loading = null;
      throw e;
    },
  );
  return loading;
}

export function useProfessors(): { file: ProfessorFile | null; failed: boolean } {
  const [state, setState] = useState(() => ({ file: loaded, failed: false }));
  useEffect(() => {
    if (state.file) return;
    let alive = true;
    load().then(
      (file) => alive && setState({ file, failed: false }),
      () => alive && setState((s) => (s.failed ? s : { file: null, failed: true })),
    );
    return () => {
      alive = false;
    };
  }, [state.file]);
  return state;
}
