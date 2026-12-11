// 가로 스크롤 점검(D-012). 실제 화면 점검은 헤드리스 Chrome이 필요해서 scripts/layout-check.mts로 따로 돌린다
// (npm run dev 뒤 `node --experimental-strip-types scripts/layout-check.mts --base http://localhost:3000`).
// 여기서는 판정 기준과 점검 범위(학생 6명 × 화면 × 폭 4가지)가 줄어들지 않았는지를 확인한다.
import { describe, expect, it } from 'vitest';
import { SCREENS, STUDENTS, WIDTHS, overflows } from '../scripts/layout-check.mjs';

describe('가로 스크롤 판정(scripts/layout-check.mts)', () => {
  it('문서 폭이 화면 폭보다 크면 넘친 것(1px 반올림 차이는 봐준다)', () => {
    expect(overflows(375, 375)).toBe(false);
    expect(overflows(376, 375)).toBe(false);
    expect(overflows(377, 375)).toBe(true);
    expect(overflows(1600, 1440)).toBe(true);
  });

  it('체험 학생 6명, PC 1440·1180px와 휴대폰 375·360px를 모두 본다', () => {
    expect([...STUDENTS].sort()).toEqual(['choi', 'han', 'kim', 'lee', 'park', 'song']);
    expect([...WIDTHS]).toEqual([1440, 1180, 375, 360]);
  });

  it('D-012에서 고친 화면(이수 현황, 진로 로드맵, 졸업 내비, 트랙 바꾸면?, 교양 빙고판, Wrapped, 비교과, 상담, 대학원)이 점검 범위에 있다', () => {
    for (const s of ['status', 'roadmap', 'navigate', 'change', 'liberal-bingo', 'wrapped', 'activities', 'consult', 'grad']) expect(SCREENS).toContain(s);
  });
});
