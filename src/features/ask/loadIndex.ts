// 학교 원문 색인(src/data/qa/qa-index.json, 약 490KB)은 처음 쓸 때 한 번만 불러온다(첫 화면 번들에 넣지 않는다). 물어보기와 통합 검색이 함께 쓴다.
import { buildQaIndex, type QaIndex, type QaIndexRaw } from '@/lib/qa';

let loading: Promise<QaIndex> | null = null;
export function loadIndex(): Promise<QaIndex> {
  loading ??= import('@/data/qa/qa-index.json').then(
    (m) => buildQaIndex((m.default ?? m) as unknown as QaIndexRaw),
    (e) => {
      // 실패를 기억하지 않는다(다시 누르면 다시 받는다)
      loading = null;
      throw e;
    },
  );
  return loading;
}
