'use client';

// 질문 사이의 이동(D-077): 다음은 브라우저 기록에 한 칸을 더하고, 브라우저 뒤로 가기는 앞 질문으로 간다.
// 주소는 /input 그대로 두고 기록에 표시(hdhStart)만 더한다(components/sheet.tsx useSheetState와 같은 방식. Next.js 문서 app/getting-started/linking-and-navigating.md "Native History API").
import { useEffect, useRef, useState } from 'react';
import { canOpen, nextQuestion, type Question, type StartFacts } from '../startFlow';

type Mark = { hdhStart?: Question } | null;
const markOf = (): Question | undefined => (window.history.state as Mark)?.hdhStart;

export function useStartSteps(facts: StartFacts, { inScene, first }: { inScene: boolean; first: Question }) {
  // 트랙 찾기에 갔다가 돌아오면 보던 질문부터. 새로 고쳐 답이 없으면 첫 질문부터
  const [at, setAt] = useState<Question>(() => {
    const mark = inScene ? undefined : markOf();
    return mark && canOpen(mark, facts) ? mark : first;
  });
  const now = useRef({ facts, at });
  useEffect(() => {
    now.current = { facts, at };
  });
  useEffect(() => {
    if (inScene) return;
    // 새로 고친 뒤 남은 표시를 지운다(답이 없어 그 질문을 열 수 없다)
    if (markOf() && markOf() !== now.current.at) window.history.replaceState({ ...(window.history.state as object), hdhStart: undefined }, '');
    const path = window.location.pathname;
    const onPop = () => {
      if (window.location.pathname !== path) return;
      const to = markOf() ?? first;
      setAt(canOpen(to, now.current.facts) ? to : nextQuestion(now.current.facts));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [inScene, first]);

  /** replace: 다시 돌아올 일이 없는 질문(성적표대로 바꾸기)은 기록에 남기지 않는다 */
  const open = (q: Question, replace = false) => {
    if (q === at) return;
    if (!inScene) {
      const state = { ...((window.history.state as object | null) ?? {}), hdhStart: q };
      if (replace) window.history.replaceState(state, '');
      else window.history.pushState(state, '');
    }
    setAt(q);
  };
  /** 앞 질문이 있으면 그리로 가고 true. 첫 질문이면 false */
  const back = (): boolean => {
    if (inScene || !markOf()) return false;
    window.history.back();
    return true;
  };
  return { at, open, back };
}
