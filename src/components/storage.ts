// 브라우저 저장소(localStorage) 감싸기(M-6). 사생활 보호 모드처럼 저장이 막힌 브라우저에서는
// 이번 방문 동안 메모리에 둔다(화면을 옮겨 다녀도 유지되고, 탭을 닫으면 사라진다). 던지지 않는다.
// 모든 기능의 저장은 이 한 곳을 지난다(내 데이터 내보내기·가져오기·지우기가 같은 목록을 본다).

const memory = new Map<string, string>();
let blocked: boolean | null = null;

function real(): Storage | null {
  if (typeof window === 'undefined') return null;
  if (blocked === true) return null;
  try {
    const s = window.localStorage;
    if (blocked === null) {
      const probe = '__hdh-probe__';
      s.setItem(probe, '1');
      s.removeItem(probe);
      blocked = false;
    }
    return s;
  } catch {
    blocked = true;
    return null;
  }
}

export const store = {
  getItem(key: string): string | null {
    const s = real();
    if (s) {
      try {
        return s.getItem(key);
      } catch {
        // 아래 메모리로
      }
    }
    return memory.get(key) ?? null;
  },
  setItem(key: string, value: string): void {
    const s = real();
    if (s) {
      try {
        s.setItem(key, value);
        return;
      } catch {
        // 용량이 찼거나 막혔다: 메모리에 둔다
      }
    }
    memory.set(key, value);
  },
  removeItem(key: string): void {
    memory.delete(key);
    const s = real();
    try {
      s?.removeItem(key);
    } catch {
      // 무시
    }
  },
  /** 저장된 모든 키(메모리 포함) */
  keys(): string[] {
    const out = new Set(memory.keys());
    const s = real();
    if (s) {
      try {
        for (let i = 0; i < s.length; i++) {
          const k = s.key(i);
          if (k) out.add(k);
        }
      } catch {
        // 무시
      }
    }
    return [...out];
  },
  /** 저장이 막혀 이번 방문 동안만 기억하는지 */
  isMemoryOnly(): boolean {
    real();
    return blocked === true;
  },
};
