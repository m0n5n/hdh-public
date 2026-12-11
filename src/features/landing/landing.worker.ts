// 첫 화면 화면 조각 값을 화면 밖(워커)에서 센다(AA 성능): 스크롤하는 동안 계산이 화면을 멈추지 않게.
// 받는 것 { today, gradeLabel } → 보내는 것 { today, view }. 값은 글자·숫자뿐이라 그대로 건넨다.
import { computeLandingView } from './compute';

interface WorkerScope {
  onmessage: ((e: MessageEvent<{ today: string; gradeLabel: string }>) => void) | null;
  postMessage(message: unknown): void;
}
const scope = self as unknown as WorkerScope;

scope.onmessage = (e) => {
  const { today, gradeLabel } = e.data;
  scope.postMessage({ today, view: computeLandingView(today, gradeLabel) });
};
