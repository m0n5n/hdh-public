'use client';

// 느린 네트워크(M-6): 기다리는 중(waiting)이 ms(기본 3초)를 넘으면 true. 화면이 "시간이 걸리고 있어요"를 보인다.
import { useEffect, useState } from 'react';

export function useSlow(waiting: boolean, ms = 3000): boolean {
  const [slow, setSlow] = useState(false);
  const [prev, setPrev] = useState(waiting);
  if (prev !== waiting) {
    setPrev(waiting);
    if (!waiting) setSlow(false);
  }
  useEffect(() => {
    if (!waiting) return;
    const id = window.setTimeout(() => setSlow(true), ms);
    return () => window.clearTimeout(id);
  }, [waiting, ms]);
  return waiting && slow;
}
