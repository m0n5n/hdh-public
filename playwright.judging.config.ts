// 심사 전 전체 점검(T-4): npm run judging. 모든 화면을 PC 1440·휴대폰 375로 열어 깨짐·가로 스크롤·빈 값·서로 다른 숫자·죽은 링크를 본다.
// 화면 수가 많아(약 300번 열기) CI의 npm run e2e에는 넣지 않고 시연 전에 손으로 돌린다(docs/judging-checklist.md).
// 결과는 test-results/judging/<pc|mobile>.json, 표는 node --experimental-strip-types scripts/judging-table.mts로 만든다.
import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig({
  ...base,
  testDir: 'e2e/judging',
  testMatch: '**/*.judging.ts',
  timeout: 15 * 60_000,
  retries: 0,
  reporter: 'list',
});
