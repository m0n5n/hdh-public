// 보안 헤더(docs/decisions.md 32): 배포 빌드(next start)의 응답에 헤더가 붙는지, 주요 화면이 CSP 위반 없이 그려지는지 본다.
import { test, expect } from '@playwright/test';
import { prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

test('화면·정적 파일 응답에 보안 헤더가 붙는다', async ({ request }) => {
  for (const path of ['/', '/status', '/sw.js']) {
    const res = await request.get(path);
    expect(res.ok(), path).toBe(true);
    const h = res.headers();
    expect(h['content-security-policy'], path).toContain("frame-ancestors 'none'");
    expect(h['content-security-policy'], path).toContain("object-src 'none'");
    expect(h['x-frame-options'], path).toBe('DENY');
    expect(h['x-content-type-options'], path).toBe('nosniff');
    expect(h['referrer-policy'], path).toBe('strict-origin-when-cross-origin');
    expect(h['x-powered-by'], path).toBeUndefined();
  }
});

// QR(data: 이미지), 서비스 워커, 끌어서 옮기기처럼 CSP에 걸릴 수 있는 것이 있는 화면
const SCREENS = ['/#kim', '/#kim/roadmap', '/#kim/status', '/#kim/consult-card', '/#kim/compare', '/#song/status'];

for (const path of SCREENS) {
  test(`CSP 위반 없이 그려진다 ${path}`, async ({ page }) => {
    const blocked: string[] = [];
    page.on('console', (m) => {
      if (/Content Security Policy|Refused to (load|execute|connect|apply|frame)/i.test(m.text())) blocked.push(m.text());
    });
    await page.goto(path);
    await ready(page);
    await page.waitForTimeout(400);
    expect(blocked, blocked.join('\n')).toEqual([]);
  });
}
