// 화면이 뜨기 전에 브라우저에서 한 번 도는 자리(Next.js instrumentation-client). 모든 화면이 처음에 함께 받으므로 여기에는 부르는 줄만 둔다.
// 번역 안전장치는 처음 받는 JS 예산(/guide)에 들지 않게 바로 뒤이어 받는다. 번역은 화면이 다 뜬 뒤에 시작해서 늦지 않다. 못 받아도 앱은 그대로 뜬다.
import('@/features/app/translateGuard').then((m) => m.installTranslateGuard()).catch(() => {});
