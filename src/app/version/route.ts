// 지금 배포의 버전(T-4 새 버전 자동 반영). 빌드 때 한 번 만드는 정적 응답이다(바깥 값·요청 값을 읽지 않는다).
// 예전 화면을 연 채로 있는 탭이 화면을 옮길 때 이 값을 물어 자기 버전과 다르면 다음 이동 때 새 화면을 연다(src/features/app/update.ts).
export function GET() {
  return Response.json({ build: process.env.NEXT_PUBLIC_HDH_BUILD ?? 'dev' }, { headers: { 'Cache-Control': 'no-cache' } });
}
