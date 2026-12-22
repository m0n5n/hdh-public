// 홈 허브 묶음을 부르는 곳은 여기 하나다. 체험 틀(demo/Shell.tsx)이 미리 부르고 HomePage가 그린다.
// import()를 두 파일에 따로 쓰면 번들러가 묶음을 둘로 만들어, 미리 받은 것과 별개로 다시 받는다.
export const loadHomeHub = () => import('./components/HomeHub');
