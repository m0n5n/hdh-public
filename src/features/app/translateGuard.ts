// 브라우저 번역(크롬 · 엣지 · 삼성 인터넷)을 켜고 쓰는 학생을 위한 안전장치. 외국인 유학생이 번역을 켜고 쓸 때가 많다.
// 번역은 화면의 글자(텍스트 노드)를 떼어 내고 <font>로 바꿔 끼운다. React는 떼어 낸 글자를 계속 들고 있어서,
// 그 글자를 고치면 화면의 숫자가 안 바뀌고(졸업요건 103/130이 그대로), 빼려고 하면 오류 화면이 뜬다(react#11538).
// 그래서 어떤 글자가 어떤 <font>로 바뀌었는지 기억했다가, 앱이 그 글자를 건드리기 직전에 원래 글자를 제자리에 돌려놓는다.
// 돌려놓은 글자는 번역이 다시 번역한다. 번역을 안 켜면 기억할 것이 없어 아무 일도 하지 않는다.

/** 화면이 뜨기 전에 한 번만 부른다(src/instrumentation-client.ts) */
export function installTranslateGuard() {
  const fontOf = new WeakMap<Node, Node>();
  const textsOf = new WeakMap<Node, Text[]>();

  new MutationObserver((records) => {
    // 이번에 한꺼번에 들어온 <font>만 본다. 앱이 스스로 뺀 글자가 옆에 있던 <font>와 엮이지 않게
    const fresh = new Set<Node>();
    for (const r of records) for (const n of r.addedNodes) if (n.nodeName === 'FONT') fresh.add(n);
    if (fresh.size === 0) return;
    for (const r of records) {
      for (const n of r.removedNodes) {
        if (n.nodeType !== Node.TEXT_NODE || n.isConnected) continue;
        const near = [...r.addedNodes, r.previousSibling, r.nextSibling].filter((x): x is Node => !!x && fresh.has(x));
        // 글자 여러 개를 한 문장으로 묶어 번역하면 <font> 하나에 글자가 여럿이다
        const font = near.find((x) => !textsOf.has(x)) ?? near[0];
        if (!font) continue;
        fontOf.set(n, font);
        textsOf.set(font, [...(textsOf.get(font) ?? []), n as Text]);
      }
    }
  }).observe(document, { childList: true, subtree: true });

  const proto = Node.prototype;
  const { removeChild, insertBefore, appendChild } = proto;
  const nodeValue = Object.getOwnPropertyDescriptor(proto, 'nodeValue')!;

  const restore = (n: Node | null) => {
    const font = n && fontOf.get(n);
    if (!font) return;
    const texts = textsOf.get(font) ?? [];
    textsOf.delete(font);
    for (const t of texts) {
      fontOf.delete(t);
      if (font.parentNode && !t.isConnected) insertBefore.call(font.parentNode, t, font);
    }
    if (font.parentNode) removeChild.call(font.parentNode, font);
  };

  proto.removeChild = function <T extends Node>(this: Node, child: T): T {
    restore(child);
    return removeChild.call(this, child) as T;
  };
  proto.insertBefore = function <T extends Node>(this: Node, node: T, before: Node | null): T {
    // 원문 보기(번역이 <font> 자리에 원래 글자를 되돌림)는 돌려놓는 것만으로 끝난다
    const undo = !!before && fontOf.get(node) === before;
    restore(node);
    if (undo) return node;
    restore(before);
    return insertBefore.call(this, node, before) as T;
  };
  proto.appendChild = function <T extends Node>(this: Node, node: T): T {
    restore(node);
    return appendChild.call(this, node) as T;
  };
  Object.defineProperty(proto, 'nodeValue', {
    ...nodeValue,
    set(this: Node, value: string | null) {
      restore(this);
      nodeValue.set!.call(this, value);
    },
  });
}
