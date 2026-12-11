// 평점 표시. 학교 종합정보시스템 성적 화면은 평균평점을 소수 셋째 자리에서 버린 값으로 보여 준다
// (3.735 → 3.73, 3.4167 → 3.41, 3.875 → 3.87. 종합정보시스템 성적 화면에서 관찰, 규정 확인 필요 — docs/verified-facts.md).
// 계산 모듈의 값(Report.gpa.value, 졸업 판정에 쓰는 반올림 값)은 그대로 두고, 화면에 보일 글자만 여기서 만든다.

/** 소수 둘째 자리까지 버린 값. 부동소수 오차(3.5를 3.4999…로 계산)로 한 자리 덜 버려지지 않게 아주 작은 값을 더한다 */
export function truncateGpa(value: number): number {
  return Math.floor(value * 100 + 1e-9) / 100;
}

/** 화면에 보일 평점 글자(예: "3.73"). 반올림 전 값(Report.gpaExact, TermGpa.exact)을 넘긴다. 값이 없으면 "-" */
export function gpaText(exact: number | null): string {
  return exact === null ? '-' : truncateGpa(exact).toFixed(2);
}
