// vitest 설정: 기본값 그대로 두고, 저장소에 들어 있는 다른 도구의 시험 파일만 뺀다.
// .claude/skills/hallmark/scripts/*.test.mjs는 node:test로 쓰인 디자인 스킬(#64)의 시험이라 vitest가 돌리면 "No test suite found"로 실패한다.
import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  // '@/…' 경로(tsconfig paths)를 테스트에서도 풀어 준다: 체험 모드의 처음 로드맵(features/demo/data.ts buildInitialRoadmap)을 앱과 같은 함수로 만들기 위해(X-1)
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    exclude: [...configDefaults.exclude, '.claude/**'],
  },
});
