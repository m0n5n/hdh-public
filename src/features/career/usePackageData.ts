'use client';

// 진로 패키지 자료를 화면을 그린 뒤에 받는다. 홈과 로드맵은 졸업 시기를 먼저 보여 주고 "목표 준비" 숫자만 나중에 채운다.
import { useEffect, useState } from 'react';
import type { PackageData } from '@/lib/career';

let loaded: PackageData | null = null;
export async function loadPackageData(): Promise<PackageData> {
  loaded ??= (await import('./packageData')).packageData();
  return loaded;
}

export interface PackageDataState {
  /** 아직 받지 못했으면 null */
  data: PackageData | null;
  /** 받지 못했다(인터넷 끊김 등). 화면을 다시 열면 다시 받는다 */
  failed: boolean;
}

export function usePackageData(): PackageDataState {
  const [state, setState] = useState<PackageDataState>(() => ({ data: loaded, failed: false }));
  useEffect(() => {
    if (state.data) return;
    let alive = true;
    loadPackageData().then(
      (data) => alive && setState({ data, failed: false }),
      () => alive && setState({ data: null, failed: true }),
    );
    return () => {
      alive = false;
    };
  }, [state.data]);
  return state;
}
