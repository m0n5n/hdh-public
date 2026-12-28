// 같은 브라우저에 앱을 두 탭 이상 열었을 때. 탭마다 저장값을 기억해 두고 바꿀 때 통째로 다시 쓰므로, 먼저 연 탭이 나중 탭에서 저장한 것을 옛 값으로 덮거나
// "모두 지우기"로 지운 것을 되살릴 수 있다. 다른 탭이 저장하면 브라우저가 storage 이벤트로 알려 주므로(쓴 탭에는 오지 않는다) 그때 저장값을 다시 읽는다.

/** 다른 탭이 keys 가운데 하나를 바꾸거나 지우면 fn을 부른다. 뒤로 가기로 되살아난 화면은 그사이 알림을 못 받았으므로 그때도 부른다. 돌려주는 함수로 그만둔다 */
export function onOtherTab(keys: readonly string[], fn: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || keys.includes(e.key)) fn();
  };
  const onShow = (e: PageTransitionEvent) => {
    if (e.persisted) fn();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener('pageshow', onShow);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('pageshow', onShow);
  };
}
