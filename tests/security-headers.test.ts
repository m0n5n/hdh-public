// 보안 헤더(docs/decisions.md 32): next.config.ts가 모든 경로에 붙이는 헤더 값을 확인한다.
// 실제 응답에 붙는지와 화면이 CSP 위반 없이 그려지는지는 e2e/security-headers.e2e.ts가 본다.
import { describe, expect, it } from 'vitest';
import nextConfig, { securityHeaders } from '../next.config';

const get = (key: string) => securityHeaders.find((h) => h.key === key)?.value ?? '';
const directives = () => new Map(get('Content-Security-Policy').split(';').map((d) => {
  const [name, ...values] = d.trim().split(/\s+/);
  return [name, values] as const;
}));

describe('보안 헤더', () => {
  it('모든 경로에 같은 헤더를 붙이고, X-Powered-By는 보내지 않는다', async () => {
    const rules = await nextConfig.headers!();
    expect(rules).toEqual([{ source: '/:path*', headers: securityHeaders }]);
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it('다른 사이트의 끼워 넣기·플러그인·base 바꾸기를 막는다', () => {
    const d = directives();
    expect(d.get('frame-ancestors')).toEqual(["'none'"]);
    expect(d.get('object-src')).toEqual(["'none'"]);
    expect(d.get('base-uri')).toEqual(["'self'"]);
    expect(d.get('form-action')).toEqual(["'self'"]);
    expect(get('X-Frame-Options')).toBe('DENY');
    expect(get('X-Content-Type-Options')).toBe('nosniff');
  });

  it('스크립트·이미지·전송은 이 사이트로만 간다', () => {
    const d = directives();
    expect(d.get('default-src')).toEqual(["'self'"]);
    // 개발 서버가 아니면 eval을 허용하지 않는다
    expect(d.get('script-src')).toEqual(["'self'", "'unsafe-inline'"]);
    expect(d.get('img-src')).toEqual(["'self'", 'blob:', 'data:']);
    expect(d.get('connect-src')).toEqual(["'self'"]);
    // 아무 곳이나 허용하는 값(*, http:, https:)과 별표 주소(*.supabase.co처럼 남이 만든 프로젝트도 맞는 것)가 없다
    for (const [, values] of directives()) {
      for (const v of values) {
        expect(['*', 'http:', 'https:']).not.toContain(v);
        expect(v).not.toContain('*');
      }
    }
  });

  it('쓰지 않는 기기 권한은 끄고, 클립보드 복사는 막지 않는다', () => {
    const p = get('Permissions-Policy');
    for (const f of ['camera=()', 'microphone=()', 'geolocation=()']) expect(p).toContain(f);
    expect(p).not.toContain('clipboard');
    expect(get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
  });
});
