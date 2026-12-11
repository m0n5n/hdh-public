// 새 버전 자동 반영(T-4): 언제 새 화면으로 바꿀지 정하는 순수 함수. 화면(AppStatus.tsx)은 사실만 모아 넘기고 결과대로 한다(tests/app-update.test.ts).
// 버전 = 빌드 값(next.config.ts의 NEXT_PUBLIC_HDH_BUILD). 이 화면의 자바스크립트가 가진 값(build)과
// 서버의 /version 값(또는 기다리는 서비스 워커의 등록 주소 ?v=)이 다르면 이 화면은 예전 버전이다.
// 지금 화면을 맡은 워커의 버전은 쓰지 않는다: 새 화면이 막 열려 새 워커가 켜지기 전에는 워커가 화면보다 예전이라
// 값이 달라도 어느 쪽이 새것인지 모른다. 대신 워커가 바뀌면(controllerchange) 서버에 바로 다시 묻는다.
// - 입력 중인 화면은 건드리지 않는다: 바꾸는 때는 "다음 화면 이동" 한 번뿐이다(이동한 직후, 새 화면에 아직 입력이 없을 때)
// - 같은 버전으로 두 번 다시 열지 않는다(tried): 서버와 화면 값이 계속 어긋나도 무한히 새로 고치지 않는다

/** 서비스 워커 주소(/sw.js?v=…)의 버전. 없으면 null */
export function versionOf(scriptURL: string | null | undefined): string | null {
  if (!scriptURL) return null;
  try {
    return new URL(scriptURL, 'http://x').searchParams.get('v') || null;
  } catch {
    return null;
  }
}

export interface UpdateFacts {
  /** 이 화면(자바스크립트 묶음)의 버전. 'dev'면 개발 모드라 아무것도 하지 않는다 */
  build: string;
  /** 설치되고 기다리는 서비스 워커의 버전 */
  waiting: string | null;
  /** 서버가 알려 준 지금 버전(/version) */
  server: string | null;
  /** 이미 그 버전으로 바꾸려고 한 번 새로 고친 적이 있으면 그 버전 */
  tried: string | null;
}

/** 이 화면보다 새 버전이 있으면 그 버전. 서버 값을 알면 서버 값만 믿고(같으면 새 버전 없음), 모르면(오프라인 등) 기다리는 워커 값 */
export function newerVersion(f: UpdateFacts): string | null {
  if (f.build === 'dev') return null;
  if (f.server !== null) return f.server !== f.build ? f.server : null;
  return f.waiting && f.waiting !== f.build ? f.waiting : null;
}

/**
 * 기다리는 서비스 워커를 어떻게 할까.
 * - 이 화면과 같은 버전이면 바로 켠다(activate): 이 화면이 이미 새 버전이라 다시 열 필요가 없다. 다른 탭의 예전 화면은 다음 이동 때 바뀐다
 * - 다른 버전이면 다음 화면 이동 때 바꾼다(later)
 */
export function waitingAction(build: string, waiting: string | null): 'activate' | 'later' | 'none' {
  if (!waiting || build === 'dev') return 'none';
  return waiting === build ? 'activate' : 'later';
}

/** 화면을 옮긴 직후: 새 버전이 있고 입력 중이 아니면 새로 연다. 같은 버전으로 이미 한 번 열었으면 그대로 둔다 */
export function navigateAction(f: UpdateFacts, editing: boolean): { kind: 'stay' } | { kind: 'reload'; version: string } {
  const v = newerVersion(f);
  if (!v || editing || v === f.tried) return { kind: 'stay' };
  return { kind: 'reload', version: v };
}

/** 서버에 버전을 물어볼 때인지(화면 이동·다시 보기마다 묻되, 너무 자주는 아니게) */
export const CHECK_EVERY_MS = 60_000;
export function shouldCheck(lastAt: number | null, now: number, every = CHECK_EVERY_MS): boolean {
  return lastAt === null || now - lastAt >= every;
}

/** /version 응답에서 버전을 읽는다(모양이 다르면 null) */
export function parseVersion(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const b = (body as { build?: unknown }).build;
  return typeof b === 'string' && b.length > 0 && b.length <= 64 ? b : null;
}
